import type { HomeHooks } from "./hooks";
import { accountName, accountNumberFromString } from "../../../CommonApi/common/packages/common-lib/src/account-number";
import { PROFILE_APP, throughHome } from "./asks";

// Only a confirmed, same-account photo at Profiles' fixed path. A hashed
// account is spelled with a leading #, which must survive as a path segment.
export function portraitPath(viewer: string, picture: string, block: number): string {
    const id = accountNumberFromString(viewer);
    if (!id || !Number.isSafeInteger(block) || block < 0) return "";
    const name = accountName(id);
    if (picture !== "/avatar/" + name) return "";
    return throughHome(viewer, PROFILE_APP, "/avatar/" + encodeURIComponent(name) + (block ? "?v=" + block : "")) ?? "";
}

// A render can create a whole account switcher synchronously. Group by
// requested size, coalesce duplicate names and keep only recent results.
export function pictureQueue<T>(read: (accounts: string[], size: number) => Promise<T[]>, size: number) {
    const cache = new Map<string, Promise<T | undefined>>();
    const loading = new Map<string, Promise<T | undefined>>();
    let pending = new Map<string, (value: T | undefined) => void>();
    function flush() {
        const waiting = pending;
        pending = new Map();
        const names = [...waiting.keys()];
        for (let start = 0; start < names.length; start += 64) {
            const group = names.slice(start, start + 64);
            void read(group, size).catch(() => []).then((svgs) => {
                group.forEach((name, index) => {
                    const svg = svgs.length === group.length ? svgs[index] : undefined;
                    loading.delete(name);
                    if (svg) {
                        cache.set(name, Promise.resolve(svg));
                        if (cache.size > 128) cache.delete(cache.keys().next().value!);
                    }
                    waiting.get(name)!(svg);
                });
            });
        }
    }
    return (name: string) => {
        let answer = cache.get(name) ?? loading.get(name);
        if (!answer) {
            if (!pending.size) queueMicrotask(flush);
            answer = new Promise<T | undefined>((resolve) => pending.set(name, resolve));
            loading.set(name, answer);
        }
        return answer;
    };
}

export function avatarPainter(hooks: Pick<HomeHooks, "pictures" | "rings">) {
    const queues = (size: number) => ({
        picture: pictureQueue(hooks.pictures, size),
        ring: pictureQueue(hooks.rings, size),
    });
    const row = queues(24);
    const large = queues(48);
    return (badge: HTMLElement, account: string, photo: string) => {
        const key = account + "|" + photo;
        badge.dataset.avatar = key;
        const current = () => badge.isConnected && badge.dataset.avatar === key;
        const art = badge.classList.contains("big") ? large : row;
        const show = (svg?: string) => {
            if (!current() || !svg?.startsWith("<svg ")) return;
            const base = new Image();
            base.alt = "";
            base.src = "data:image/svg+xml," + encodeURIComponent(svg);
            badge.classList.add("coin");
            badge.replaceChildren(base);
        };
        const fallback = () => {
            if (current()) void art.picture(account).then(show);
        };
        if (!photo) {
            // The badge may not be in the document until this render completes.
            void art.picture(account).then(show);
            return;
        }
        void art.ring(account).then((ring) => {
            if (!current()) return;
            const image = new Image();
            image.alt = "";
            image.className = "portrait";
            if (!ring?.svg.startsWith("<svg ") || !Number.isInteger(ring.inside) || ring.inside <= 0 || ring.inside > 10000) {
                // No ring is drawn (the base's Accounts draws none): the photo alone, once it has come. Until then,
                // and where it does not come, the badge stays as it was made.
                image.style.width = image.style.height = "100%";
                image.addEventListener("load", () => {
                    if (!current()) return;
                    badge.classList.add("coin");
                    badge.replaceChildren(image);
                }, { once: true });
                image.addEventListener("error", fallback, { once: true });
                image.src = photo;
                return;
            }
            show(ring.svg);
            image.style.width = image.style.height = ring.inside / 100 + "%";
            image.addEventListener("error", () => {
                if (!current() || image.parentElement !== badge) return;
                image.remove();
                fallback();
            }, { once: true });
            image.src = photo;
            badge.append(image);
        });
    };
}

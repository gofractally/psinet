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

type Read = (accounts: string[], size: number) => Promise<string[]>;

// A render can create a whole account switcher synchronously. Group by
// requested size, coalesce duplicate names and keep only recent results.
export function pictureQueue(read: Read, size: number) {
    const cache = new Map<string, Promise<string>>();
    const loading = new Map<string, Promise<string>>();
    let pending = new Map<string, (svg: string) => void>();
    function flush() {
        const waiting = pending;
        pending = new Map();
        const names = [...waiting.keys()];
        for (let start = 0; start < names.length; start += 64) {
            const group = names.slice(start, start + 64);
            void read(group, size).catch(() => []).then((svgs) => {
                group.forEach((name, index) => {
                    const svg = svgs.length === group.length ? svgs[index] : "";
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
            answer = new Promise<string>((resolve) => pending.set(name, resolve));
            loading.set(name, answer);
        }
        return answer;
    };
}

export function avatarPainter(read: Read) {
    const row = pictureQueue(read, 24);
    const large = pictureQueue(read, 48);
    return (badge: HTMLElement, account: string, photo: string) => {
        // The panel compares markup before the answer arrives. A recycled
        // badge must never show a previous user's picture.
        const key = account + "|" + photo;
        badge.dataset.avatar = key;
        const art = badge.classList.contains("big") ? large : row;
        void art(account).then((svg) => {
            if (!svg.startsWith("<svg ") || !badge.isConnected || badge.dataset.avatar !== key) return;
            const robot = new Image();
            robot.alt = "";
            robot.src = "data:image/svg+xml," + encodeURIComponent(svg);
            badge.classList.add("coin");
            badge.replaceChildren(robot);
            if (!photo) return;
            // Fit the photo inside the final field outline in the 100-unit viewBox.
            const edge = /<circle cx="50" cy="50" r="([\d.]+)" fill="none" stroke="[^"]+" stroke-width="([\d.]+)"\/><\/svg>$/.exec(svg);
            if (!edge) return;
            const width = 2 * Number(edge[1]) - Number(edge[2]);
            if (!(width > 0 && width <= 100)) return;
            const image = new Image();
            image.alt = "";
            image.className = "portrait";
            image.style.width = image.style.height = width + "%";
            image.addEventListener("error", () => image.remove(), { once: true });
            image.src = photo;
            badge.append(image);
        });
    };
}

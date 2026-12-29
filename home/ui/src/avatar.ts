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

type Art = { src: string; inset: number };
const cache = new Map<string, Promise<Art>>();
function artFor(account: string, large: boolean, photo: boolean): Promise<Art> {
    const key = account + (large ? "/large" : "/row") + (photo ? "/rim" : "/robot");
    let result = cache.get(key);
    if (!result) {
        result = import("./portrait/art").then(({ draw }) => draw(account, large, photo));
        cache.set(key, result);
        if (cache.size > 48) cache.delete(cache.keys().next().value!);
        result.catch(() => cache.delete(key));
    }
    return result;
}

export function paintAvatar(badge: HTMLElement, account: string, photo: string) {
    // The panel compares markup synchronously, before the artwork loads.
    // Include the account and photo version in that comparison.
    badge.dataset.avatar = account + "|" + photo;
    const large = badge.classList.contains("big");
    const paint = (src: string) => {
        void artFor(account, large, !!src).then(({ src: art, inset }) => {
            if (!badge.isConnected) return;
            const rim = new Image();
            rim.alt = "";
            rim.src = art;
            badge.classList.add("coin");
            badge.replaceChildren(rim);
            if (!src) return;
            const image = new Image();
            image.alt = "";
            image.className = "portrait";
            image.style.width = image.style.height = (100 - 2 * inset) + "%";
            image.addEventListener("error", () => paint(""), { once: true });
            image.src = src;
            badge.append(image);
        }).catch(() => { /* Keep the letter if the offline artwork is unavailable. */ });
    };
    paint(photo);
}

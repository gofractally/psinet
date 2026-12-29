import type { NetworkIdentity } from "./network-identity";
import type { Meta } from "./sw-core";

let last: { worker: ServiceWorker; meta: Meta } | undefined;
/** Home and the standalone installation guide share the same install identity. */
export function installIdentity(identity: NetworkIdentity, scheme: Meta["scheme"]) {
    const title = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (title && title.content !== identity.name) title.content = identity.name;
    for (const rel of ["icon", "apple-touch-icon"]) {
        const link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
        const href = rel === "apple-touch-icon" && identity.bundled ? "/icons/apple-touch-icon.png" : identity.logo;
        if (link && link.getAttribute("href") !== href) link.setAttribute("href", href);
    }
    const worker = navigator.serviceWorker?.controller;
    if (!worker) return;
    const meta = { name: identity.name, scheme, icon: identity.bundled ? undefined : identity.logo };
    if (last?.worker === worker && last.meta.name === meta.name && last.meta.scheme === scheme && last.meta.icon === meta.icon) return;
    last = { worker, meta };
    worker.postMessage({ type: "meta", meta });
}

// Only this public route can run before a user or a dock session exists.
// Strip the fragment before loading any app or the normal Home router.
import "./privacy.css";
import "./dock.css";
import "./roles.css";

const join = /^\/@invite\/i\/([0-9a-z]{1,7})$/.exec(location.pathname);
if (join && top === window) {
    const secret = location.hash.slice(1);
    history.replaceState(null, "", location.pathname);
    const main = document.createElement("main");
    main.id = "signup";
    document.body.replaceChildren(main);
    document.title = "Create account";
    const host = location.host.slice(location.host.indexOf(".") + 1);
    const invite = `https://invite.${host}`;
    const vault = `https://vault.${host}`;
    const user = document.createElement("iframe");
    user.title = "Accept invitation";
    user.src = invite + "/join.html";
    user.sandbox.add("allow-scripts", "allow-same-origin", "allow-forms");
    const keys = document.createElement("iframe");
    keys.hidden = true;
    keys.src = vault + "/enter.html";
    const request = crypto.randomUUID();
    let sent = false;
    let issued = "";
    let pending: { id: string; stage: string; address: string; timer: number } | undefined;
    const loaded = new Promise<void>((resolve) => (keys.onload = () => resolve()));
    const tell = (body: object) => user.contentWindow?.postMessage({ v: 1, request, ...body }, invite);
    const fail = () => {
        pending = undefined;
        tell({ type: "join/failed" });
    };
    window.addEventListener("message", (event) => {
        const m = event.data;
        if (m?.v !== 1) return;
        if (event.origin === vault && event.source === keys.contentWindow && pending && m.id === pending.id) {
            const { stage, address, timer } = pending;
            clearTimeout(timer);
            pending = undefined;
            if (m.type !== "enter/invited" || m.stage !== stage) return fail();
            if (stage === "keys") {
                issued = address;
                tell({ type: "join/keys", owner: m.owner, active: m.active });
            } else {
                const going = stage === "begin" ? address : address.replace("#join=", "#done=");
                location.replace(going);
            }
            return;
        }
        if (event.origin !== invite || event.source !== user.contentWindow) return;
        if (m.type === "join/ready" && !sent) {
            sent = true;
            tell({ type: "join/show", id: join[1], secret });
            return;
        }
        if (!sent || pending || m.request !== request || m.type !== "join/relay" || typeof m.address !== "string") return;
        const { stage, address } = m;
        if (stage !== "begin" && stage !== "keys" && stage !== "complete") return;
        if (stage === "complete" && issued !== address) return;
        let url: URL;
        try { url = new URL(address); } catch { return fail(); }
        if (url.origin !== vault || url.username || url.password || url.pathname !== "/passkey.html" ||
            url.searchParams.get("do") !== "invite" || url.searchParams.get("app") !== "home" ||
            url.searchParams.get("return") !== `${invite}/i/${join[1]}` ||
            !/^#join=i[0-9a-f]{20}\.[A-Za-z0-9_-]{22}$/.test(url.hash)) return fail();
        const id = crypto.randomUUID();
        pending = { stage, id, address, timer: window.setTimeout(fail, 15000) };
        void loaded.then(() => {
            if (pending?.id !== id) return;
            keys.contentWindow?.postMessage({ v: 1, type: "enter/invite", stage, id, address, created: m.created === true }, vault);
        });
    });
    main.append(user, keys);
} else {
    // Cross-network windows are only used by the signed-in dock.
    const opener = document.getElementById("opener");
    if (opener instanceof HTMLIFrameElement) opener.src = "/opener.html";
    void import("./main");
}

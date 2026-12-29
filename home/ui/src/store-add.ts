// The Store and Home have different lists. A grant lets a confirmed Store
// addition put ONE icon on Home. It never changes the Store or opens a page.
import { isApp, MAX_APPS, type HomeSettings } from "./desk";
import { added } from "./grid";
import { STORE_APP } from "./store";
import type { Watch } from "./hooks";

export const listingTarget = (route: string) => {
    const name = /^\/app\/([^/?#]+)\/?(?:[?#].*)?$/.exec(route)?.[1];
    return isApp(name) && name !== STORE_APP && name !== "home" ? name : undefined;
};

export type StoreView = { user: string; settings: object; frame: object; target: string };
export type Choice = "once" | "always" | "cancel";
export interface StorePort {
    view(): StoreView | undefined;
    watch(app: string): Watch<boolean>;
    read(): { apps: readonly string[]; trusted: boolean; ready: boolean };
    write(values: Partial<HomeSettings>): void;
    prompt(target: string, answer: (choice: Choice) => void): () => void;
}

const same = (a: StoreView, b: StoreView | undefined) =>
    b !== undefined && a.user === b.user && a.settings === b.settings && a.frame === b.frame && a.target === b.target;

export function storeAdd(port: StorePort) {
    type Visit = { at: StoreView; mine?: boolean; stop?: () => void; dismiss?: () => void; opening?: boolean };
    let visit: Visit | undefined;
    const current = (v: Visit) => v === visit && same(v.at, port.view());
    const eligible = (v: Visit) => {
        const { ready, apps } = port.read();
        return current(v) && v.mine === true && ready && apps.length < MAX_APPS && !apps.includes(v.at.target);
    };
    const dismiss = (v: Visit) => {
        const close = v.dismiss;
        v.dismiss = undefined;
        close?.();
    };
    function commit(v: Visit, choice: Choice) {
        if (choice === "cancel" || !eligible(v)) return;
        port.write({ ...added(port.read().apps, v.at.target), ...(choice === "always" ? { storeAdds: true } : {}) });
    }
    function offer(v: Visit, fresh: boolean) {
        v.opening = false;
        if (v.dismiss || !eligible(v)) return;
        // Even with a grant, never undo a removal on reload, on a deep link,
        // or merely because an app was already in the public Store list.
        if (fresh && port.read().trusted) return commit(v, "once");
        const close = port.prompt(v.at.target, (choice) => {
            if (v.dismiss !== close) return;
            dismiss(v);
            commit(v, choice);
        });
        v.dismiss = close;
    }
    function sync() {
        const at = port.view();
        if (visit && same(visit.at, at)) {
            if (visit.dismiss && !eligible(visit)) dismiss(visit);
            return;
        }
        const previous = visit;
        visit = undefined;
        if (previous) {
            previous.stop?.();
            dismiss(previous);
        }
        if (!at) return;
        const v: Visit = { at };
        visit = v;
        v.stop = port.watch(at.target)((item) => {
            if (!current(v)) return;
            if (item.pending) return;
            if (item.error || item.data === undefined) {
                v.mine = undefined;
                dismiss(v);
                return;
            }
            const fresh = v.mine === false && item.data;
            v.mine = item.data;
            if (!v.mine) dismiss(v);
            else if (fresh || v.opening) offer(v, fresh);
        });
    }
    return {
        sync,
        // Older Store entries may already be marked added. Keep Home's
        // existing carried destination and ask on a direct Store Open.
        open(target: string) {
            sync();
            if (!visit || visit.at.target !== target) return;
            visit.opening = true;
            if (visit.mine) offer(visit, false);
        },
    };
}

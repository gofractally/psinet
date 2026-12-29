import { describe, expect, it, vi } from "vitest";
import { cleanSettings, MAX_APPS, type HomeSettings } from "./desk";
import { listingTarget, storeAdd, type Choice, type StoreView } from "./store-add";
import { resourceCandidates } from "./billing";
import type { Live } from "./hooks";

function setup() {
    let view: StoreView | undefined = { user: "alice", settings: {}, frame: {}, target: "contacts" };
    const state = { trusted: false, ready: true, apps: ["tokens"] };
    const writes: Partial<HomeSettings>[] = [];
    let answer: ((choice: Choice) => void) | undefined;
    let item: (event: Live<boolean>) => void;
    const close = vi.fn();
    const stop = vi.fn();
    const prompt = vi.fn((_app: string, decide: (choice: Choice) => void) => {
        answer = decide;
        return close;
    });
    const store = storeAdd({
        view: () => view,
        watch: () => (next) => { item = next; return stop; },
        read: () => state,
        write: (next) => writes.push(next),
        prompt,
    });
    store.sync();
    const send = (data?: boolean, pending = false) => item({ pending, followed: true, data });
    return {
        state, store, send, writes, prompt, stop, close,
        answer: (choice: Choice) => answer?.(choice),
        visit: (change?: Partial<StoreView>) => {
            view = change && view ? { ...view, ...change } : undefined;
            store.sync();
        },
        old: () => item,
    };
}

describe("App Store permission", () => {
    it("only follows an exact app detail route", () => {
        expect(listingTarget("/app/contacts?from=chat")).toBe("contacts");
        for (const route of ["/", "/app/contacts/terms", "/app/appstore", "/app/home", "/app/BAD", "/app/%2f", "/app//a", "//app/chat"])
            expect(listingTarget(route)).toBeUndefined();
    });
    it("requires a literal boolean, including on revocation", () => {
        expect(cleanSettings({ storeAdds: true }).storeAdds).toBe(true);
        expect(cleanSettings({ storeAdds: false }).storeAdds).toBe(false);
        for (const value of [1, "true", {}, undefined]) expect(cleanSettings({ storeAdds: value }).storeAdds).toBeUndefined();
    });
    it.each(["once", "always", "cancel"] as const)("a confirmed Add asks once and handles %s", (choice) => {
        const t = setup();
        t.send(false);
        t.send(true, true);
        expect(t.prompt).not.toHaveBeenCalled();
        t.send(true);
        t.send(true);
        expect(t.prompt).toHaveBeenCalledTimes(1);
        expect(t.writes).toEqual([]);
        t.answer(choice);
        t.answer("always");
        t.send(true);
        expect(t.close).toHaveBeenCalledOnce();
        expect(t.writes).toEqual(choice === "cancel" ? [] : [{ apps: ["tokens", "contacts"], ...(choice === "always" ? { storeAdds: true } : {}) }]);
    });
    it("a grant authorizes future additions, never a replay of existing membership", () => {
        const t = setup();
        t.state.trusted = true;
        t.send(true);
        t.send(true);
        expect(t.writes).toEqual([]);
        t.send(false);
        t.send(true);
        expect(t.writes).toEqual([{ apps: ["tokens", "contacts"] }]);
        t.state.trusted = false;
        t.send(false);
        t.send(true);
        expect(t.prompt).toHaveBeenCalledOnce();
    });
    it("an explicit Open after a Home removal asks instead of silently putting the app back", () => {
        const t = setup();
        t.state.trusted = true;
        t.send(true);
        t.store.open("chat");
        expect(t.prompt).not.toHaveBeenCalled();
        t.store.open("contacts");
        expect(t.prompt).toHaveBeenCalledOnce();
        expect(t.writes).toEqual([]);
    });
    it("a gap or removal invalidates a decision and a new snapshot is not an Add", () => {
        const t = setup();
        t.send(false);
        t.send(true);
        t.send();
        t.answer("always");
        t.send(true);
        expect(t.prompt).toHaveBeenCalledOnce();
        t.send(false);
        t.send(true);
        t.send(false);
        t.answer("once");
        expect(t.writes).toEqual([]);
    });
    it.each([undefined, { frame: {} }, { settings: {} }, { user: "bob" }, { target: "chat" }])("drops prior watches and stale answers on a context change %j", (change) => {
        const t = setup();
        t.send(false);
        t.send(true);
        const previous = t.old();
        t.visit(change);
        previous({ pending: false, followed: true, data: true });
        t.answer("always");
        expect(t.writes).toEqual([]);
        expect(t.close).toHaveBeenCalledOnce();
        expect(t.stop).toHaveBeenCalledOnce();
    });
    it("rechecks capacity, availability and duplicates at the time of the decision", () => {
        for (const change of [{ ready: false }, { apps: ["contacts"] }, { apps: Array<string>(MAX_APPS).fill("x") }]) {
            const t = setup();
            t.send(false);
            t.send(true);
            Object.assign(t.state, change);
            t.answer("always");
            expect(t.writes).toEqual([]);
        }
    });
});

it("uses the network's resource provider only once in the starter grid", () => {
    const names = ["tokens", "$billing", "chat"];
    expect(resourceCandidates(names, "fuel")).toEqual(["tokens", "fuel", "chat"]);
    expect(resourceCandidates(names, "vserver")).toEqual(["tokens", "vserver", "chat"]);
    expect(resourceCandidates(names, null)).toEqual(["tokens", "chat"]);
    expect(() => resourceCandidates(names, undefined)).toThrow("billingService");
    expect(resourceCandidates([...names, "fuel"], "fuel")).toEqual(["tokens", "fuel", "chat"]);
});

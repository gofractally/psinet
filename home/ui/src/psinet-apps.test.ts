import { describe, expect, it } from "vitest";
import names from "../../../../../rust/psibase_client_plugin/apps.txt?raw";
import { STORE_ASKS } from "./arrive";
import { billing } from "./billing";
import { gridList } from "./grid";
import { askTillAnswered } from "./roles-core";
import { appsOf, isIcon } from "./desk";
import { appPicture, candidateNames, startingApps } from "./psinet-apps";
import { calledBy, cardOf, namedOf } from "./store";

describe("psinet launchers", () => {
    it("names Tokens before the Store loads and lets a live listing win", () => {
        const base = appsOf(names);
        const candidates = candidateNames(base);
        expect(candidates.slice(0, base.length).map((a) => a.app)).toEqual(base.map((a) => a.app));
        expect(calledBy(new Map(), candidates)("fuel")?.name).toBe("Fuel");
        expect(calledBy(new Map(), candidates)("tokens")?.name).toBe("Tokens");
        const live = namedOf(cardOf({ account: "tokens", name: "Latest" })!, "alice")!;
        expect(calledBy(new Map([["tokens", live]]), candidates)("tokens")).toBe(live);
    });
    it("omits undeployed reserved names and keeps the active billing provider", () => {
        const all = appsOf(names);
        expect(startingApps("fuel")).toEqual(["tokens", "ipfs", "profiles", "invite", "fuel", "accounts", "auth-sig"]);
        expect(startingApps(null)).toEqual(["tokens", "ipfs", "profiles", "invite", "accounts", "auth-sig"]);
        expect(startingApps("credits")).toContain("credits");
        expect(all.map(({ app }) => app)).toContain("relay");
    });
    it("does not cache an incomplete grid when billing times out, and retries on reconnect", async () => {
        const saved: string[][] = [];
        const list = gridList({ chosen: () => undefined, kept: () => ["tokens", "fuel"], keep: (value) => saved.push([...value]), changed: () => {} });
        let reads = 0;
        const billed = billing(async () => ++reads > STORE_ASKS + 1 ? "fuel" : undefined);
        const ask = async () => {
            list.asking();
            let tries = 0;
            const result = await askTillAnswered(async () => {
                tries++;
                return startingApps(await billed.read());
            }, () => tries < STORE_ASKS, async () => {});
            if (result) list.started(result.answer);
            else list.unasked();
        };
        await ask();
        expect(reads).toBe(STORE_ASKS);
        expect(list.wantsStart()).toBe(true);
        expect(list.names()).toEqual(["tokens", "fuel"]);
        expect(saved).toEqual([]);
        await ask();
        expect(reads).toBe(STORE_ASKS + 2);
        expect(list.wantsStart()).toBe(false);
        expect(saved).toEqual([startingApps("fuel")]);
    });
    it("shows different built-in artwork before an app opens, without any page requests", () => {
        const images = ["profiles", "accounts", "auth-sig", "appstore"].map((app) => appPicture(undefined, {}, app));
        expect(images.every(isIcon)).toBe(true);
        expect(new Set(images).size).toBe(4);
        expect(appPicture(undefined, {}, "constructor")).toBeUndefined();
    });
    it("gives Sign-in & security its own labelled icon independent of the key algorithm", () => {
        const icon = decodeURIComponent(appPicture(undefined, {}, "auth-sig") ?? "");
        expect(icon).toContain('aria-label="Sign-in &amp; security"');
        expect(icon).toContain('stop-color="#9b72ef"');
        expect(icon).toContain('stop-color="#5c39bb"');
        expect(icon).not.toContain("P-384");
    });
    it("uses the latest same-host listing image ahead of bundled and page icons", () => {
        for (const app of ["chat", "appstore", "profiles"]) {
            const told = { [app]: "data:image/svg+xml,page" };
            for (const version of ["v1", "v2"]) {
                const path = "/listing/" + app + "/icon?v=" + version;
                const card = cardOf({ account: app, name: app, icon: path })!;
                expect(appPicture(namedOf(card, "alice"), told, app)).toBe("/proxy/appstore" + path);
                expect(appPicture(namedOf(card, null), told, app)).not.toContain("/proxy/");
            }
        }
    });
});

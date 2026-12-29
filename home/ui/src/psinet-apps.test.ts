import { describe, expect, it } from "vitest";
import names from "../../../../../rust/psibase_client_plugin/apps.txt?raw";
import { appsOf, isIcon } from "./desk";
import { appPicture, startingApps } from "./psinet-apps";
import { cardOf, namedOf } from "./store";

describe("psinet launchers", () => {
    it("omits undeployed reserved names and keeps the active billing provider", () => {
        const all = appsOf(names);
        expect(startingApps(all, "fuel")).toEqual(["tokens", "ipfs", "profiles", "invite", "fuel", "accounts", "auth-sig"]);
        expect(startingApps(all, null)).toEqual(["tokens", "ipfs", "profiles", "invite", "accounts", "auth-sig"]);
        expect(startingApps(all, "credits")).toContain("credits");
        expect(all.map(({ app }) => app)).toContain("relay");
    });
    it("shows different built-in artwork before an app opens, without any page requests", () => {
        const images = ["profiles", "accounts", "auth-sig", "appstore"].map((app) => appPicture(undefined, {}, app));
        expect(images.every(isIcon)).toBe(true);
        expect(new Set(images).size).toBe(4);
        expect(appPicture(undefined, {}, "constructor")).toBeUndefined();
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

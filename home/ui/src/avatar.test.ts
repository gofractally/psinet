import { describe, expect, it } from "vitest";
import { accountName, accountNumberFromString } from "../../../CommonApi/common/packages/common-lib/src/account-number";
import { pictureQueue, portraitPath } from "./avatar";

describe("Home account picture", () => {
    it("accepts only the active account's versioned Profiles route", () => {
        expect(portraitPath("alice", "/avatar/alice", 42)).toBe("/proxy/profiles/avatar/alice?v=42");
        for (const path of ["/avatar/bob", "/avatar/alice?x", "/avatar/alice/..", "https://example.org/avatar/alice", ""]) {
            expect(portraitPath("alice", path, 42)).toBe("");
        }
        expect(portraitPath("alice", "/avatar/alice", -1)).toBe("");
    });
    it("encodes a hashed name as a path segment", () => {
        const who = "a-very-long-account-name";
        const id = accountName(accountNumberFromString(who));
        expect(id.startsWith("#")).toBe(true);
        expect(portraitPath(who, "/avatar/" + id, 1)).toBe("/proxy/profiles/avatar/" + encodeURIComponent(id) + "?v=1");
    });
});

describe("account picture requests", () => {
    it("batches a render, including duplicate names, and reuses the results", async () => {
        const calls: string[][] = [];
        const get = pictureQueue(async (names) => {
            calls.push(names);
            return names.map((name) => "image for " + name);
        }, 24);
        expect(await Promise.all(["bob", "alice", "bob"].map(get))).toEqual(["image for bob", "image for alice", "image for bob"]);
        expect(await get("alice")).toBe("image for alice");
        expect(calls).toEqual([["bob", "alice"]]);
    });
    it("batches ring metrics independently of pictures", async () => {
        const calls: string[][] = [];
        const ring = pictureQueue(async (names) => {
            calls.push(names);
            return names.map((name, i) => ({ svg: name, inside: 5500 + i }));
        }, 48);
        const [a, b, again] = await Promise.all(["alice", "bob", "alice"].map(ring));
        expect(again).toBe(a);
        expect(b?.inside).toBe(5501);
        expect(await ring("alice")).toBe(a);
        expect(calls).toEqual([["alice", "bob"]]);
    });
    it("retries failed reads and never associates a partial answer with a different account", async () => {
        let n = 0;
        const get = pictureQueue(async (names) => {
            if (++n === 1) throw new Error("offline");
            return n === 2 ? ["partial"] : names;
        }, 48);
        expect(await get("alice")).toBeUndefined();
        expect(await Promise.all(["alice", "bob"].map(get))).toEqual([undefined, undefined]);
        expect(await get("bob")).toBe("bob");
    });
});

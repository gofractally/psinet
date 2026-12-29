import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { accountName, accountNumberFromString } from "../../../CommonApi/common/packages/common-lib/src/account-number";
import { portraitPath } from "./avatar";
import { draw } from "./portrait/art";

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
    // Reference SVGs from apps/contacts/site/account-robots.js, with its optional
    // <image> removed. Home loads only its own proxy's photo, in a separate img.
    it.each([
        [false, false, "78d85fce5dd06c67509c10107666f3457d48a8f02c079d7dcf4bda738d24f295"],
        [false, true, "903e5870d22d0e261de4f935c8e0adf2b80cba3d324192fa687116ee13e5a754"],
        [true, false, "0703894fa433a0be1a1d5990a4ab3d4a3ddaad1bcd6f4e1379634fbf2f3f69a1"],
        [true, true, "a91c9e9ab9e71ce91e056d5c86f9baeef6d924dfaf271fecfa8041dc504b2009"],
    ] as const)("matches Contacts with large=%s and portrait=%s", async (large, photo, hash) => {
        const { src } = await draw("alice", large, photo);
        const svg = decodeURIComponent(src.split(",")[1]);
        expect(svg).not.toContain("<image");
        expect(createHash("sha256").update(svg).digest("hex")).toBe(hash);
    });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prepare, consume } from "./prepare";

const destination = "https://vault.example.test/passkey.html?do=invite&account=newperson&app=home";
const secret = "Zq7mXw0aB3cD9eF1gH2iJw";
const stored = new Map<string, string>();
beforeEach(() => {
    stored.clear();
    vi.stubGlobal("sessionStorage", {
        getItem: (key: string) => stored.get(key),
        setItem: (key: string, value: string) => stored.set(key, value),
        removeItem: (key: string) => stored.delete(key),
    });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Invite's one-tab handoff", () => {
    it("keeps the invitation secret out of the Vault URL and tab storage and consumes the envelope once", async () => {
        const address = await prepare(destination, secret, 12345678901234567n);
        const ticket = address.split("#join=")[1];
        expect(address).not.toContain(secret);
        expect([...stored.values()][0]).not.toContain(secret);
        expect(await consume(ticket)).toMatchObject({ destination, secret, maximum: 12345678901234567n });
        expect(await consume(ticket)).toBeUndefined();
    });
    it("rejects a changed account", async () => {
        const ticket = (await prepare(destination, secret)).split("#join=")[1];
        for (const [key, value] of stored) stored.set(key, value.replace("newperson", "othername"));
        expect(await consume(ticket)).toBeUndefined();
    });
    it("does not revive a stale handoff", async () => {
        const ticket = (await prepare(destination, secret)).split("#join=")[1];
        vi.spyOn(Date, "now").mockReturnValue(Date.now() + 16 * 60000);
        expect(await consume(ticket)).toBeUndefined();
    });
});

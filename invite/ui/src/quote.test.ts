import { describe, it, expect } from "vitest";
import { offer } from "./quote";

describe("price paid out of the welcome gift", () => {
    const gift = { token: 7, precision: 4, label: "psi", giftUnits: "50000" };
    const cost = (priceUnits: bigint) => offer({ token: 7, priceUnits }, gift);
    it("preserves exact amounts and allows a zero remainder", () => {
        expect(cost(12345n)).toEqual({ ok: true, text: "Name 1.2345 psi · 3.7655 psi gift left" });
        expect(cost(50000n)).toEqual({ ok: true, text: "Name 5 psi · 0 psi gift left" });
        expect(cost(50001n)).toEqual({ ok: false, text: "Name 5.0001 psi · 0.0001 psi more needed" });
        expect(cost(9007199254740993n).text).toContain("900719925474.0993 psi");
    });
    it("needs a matching gift on a priced network", () => {
        expect(offer({ token: 8, priceUnits: 10n }, gift).ok).toBe(false);
        expect(offer({ token: 7, priceUnits: 10n }, null).ok).toBe(false);
        expect(offer({ token: 0, priceUnits: 0n }, null).ok).toBe(true);
    });
});

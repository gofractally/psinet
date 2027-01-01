export type Budget = { token: number; precision: number; label: string; giftUnits: string };
export type Price = { token: number; priceUnits: bigint };

export const offer = (quote: Price, budget: Budget | null) => {
    if (!quote.token && !quote.priceUnits) return { ok: true, text: "No charge" };
    if (!budget || !quote.token || quote.token !== budget.token) return { ok: false, text: "This invitation cannot pay for that name." };
    const units = BigInt(quote.priceUnits);
    const left = BigInt(budget.giftUnits) - units;
    const amount = (value: bigint) => {
        const factor = 10n ** BigInt(budget.precision);
        const fraction = (value % factor).toString().padStart(budget.precision, "0").replace(/0+$/, "");
        return `${value / factor}${fraction && "." + fraction} ${budget.label}`;
    };
    return {
        ok: left >= 0n,
        text: `Name ${amount(units)} · ${left < 0n ? amount(-left) + " more needed" : amount(left) + " gift left"}`,
    };
};

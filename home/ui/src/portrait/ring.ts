// CommonApi account rim from 6afecc2e62. See public/ROBOT-CREDITS.txt.
export const sha256 = async (bytes: number[]) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes))));
export const COIN_RECIPE = 1;

/** From this many pixels the coin is drawn in full; under it, as a list's row shows it. */
export const COIN_LARGE_FROM = 40;

/** A colour: hue in degrees, saturation and lightness in percent (CSS `hsl()`). */
export type CoinColour = readonly [number, number, number];

/** THE RING'S METAL. The first four are gold, silver, copper and iron; the rest are laid out to be far from them and from each other. */
export const COIN_METALS: readonly CoinColour[] = [
    [45, 75, 58],
    [210, 8, 76],
    [18, 65, 52],
    [214, 6, 44],
    [164, 76, 44],
    [310, 52, 64],
    [198, 80, 60],
    [110, 64, 70],
    [268, 42, 54],
    [334, 44, 50],
    [340, 10, 60],
    [182, 74, 36],
    [134, 58, 36],
    [12, 80, 72],
    [180, 80, 58],
    [300, 78, 80],
    [46, 60, 36],
    [68, 74, 38],
    [208, 80, 44],
    [238, 80, 74],
];

/** THE RING'S WIDTH, in hundredths of the coin's width. */
export const COIN_BANDS = [
    { name: "narrow", width: 9, row: "narrow" },
    { name: "wide", width: 15, row: "wide" },
] as const;

/** THE BLANK'S OUTLINE. `fits`: the radius of the largest circle inside it. */
export const COIN_BLANKS = [
    { name: "round", fits: 49.75, row: "round" },
    { name: "square", fits: 49.75, row: "square" },
    { name: "eight", fits: 47.5, row: "eight" },
    { name: "lobed", fits: 46, row: "lobed" },
] as const;

/** THE PATTERN ON THE RING. A row has room for four: none, a line, long dashes, short ticks. */
export const COIN_EDGES = [
    { name: "plain", row: "plain" },
    { name: "rimmed", row: "plain" },
    { name: "double", row: "line" },
    { name: "wavy", row: "line" },
    { name: "dashed", row: "dashes" },
    { name: "notched", row: "dashes" },
    { name: "reeded", row: "ticks" },
    { name: "beaded", row: "ticks" },
] as const;
/** The choice that reads the digest's bytes `4 * place` to `4 * place + 3`, among `values`. */
export const choice = (digest: number[], place: number, values: number): number => {
    const at = 4 * place;
    return (digest[at] * 16777216 + digest[at + 1] * 65536 + digest[at + 2] * 256 + digest[at + 3]) % values;
};

export const SEPARATOR = 0xff;

export const ringOf = async (issuer: string) => {
    const digest = await sha256(Array.from(new TextEncoder().encode(issuer)));
    return {
        metal: choice(digest, 0, COIN_METALS.length),
        band: choice(digest, 1, COIN_BANDS.length),
        blank: choice(digest, 2, COIN_BLANKS.length),
        edge: choice(digest, 3, COIN_EDGES.length),
    };
};

// THE DRAWING: a square of 100 by 100, the coin's centre at 50, 50; angles in degrees, clockwise from the top.

export const num = (value: number): string => String(Math.round(value * 100) / 100);
const point = (radius: number, degrees: number): [number, number] => {
    const turn = ((degrees - 90) * Math.PI) / 180;
    return [50 + radius * Math.cos(turn), 50 + radius * Math.sin(turn)];
};
export const pt = (radius: number, degrees: number): string => point(radius, degrees).map(num).join(" ");
/** A colour as CSS; a metal's lighter or darker tone is kept off white and off black. */
export const hsl = (colour: CoinColour, lighter = 0): string => `hsl(${colour[0]},${colour[1]}%,${lighter ? Math.max(8, Math.min(94, colour[2] + lighter)) : colour[2]}%)`;
export const escaped = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const disc = (radius: number, paint: string, at: [number, number] = [50, 50]): string => `<circle cx="${num(at[0])}" cy="${num(at[1])}" r="${num(radius)}" ${paint}/>`;

/** The lightness the metal's parts are drawn at, against the metal's own. */
export const TONE = { light: 22, field: 12, shade: -12, mark: -26, line: -30, struck: -40 };

export const blankOf = (blank: string, line: number, paint: string): string => {
    if (blank === "round") return disc(49.75 - line / 2, paint);
    if (blank === "square") return `<rect x="${num(0.25 + line / 2)}" y="${num(0.25 + line / 2)}" width="${num(99.5 - line)}" height="${num(99.5 - line)}" rx="30" ${paint}/>`;
    let path = "";
    if (blank === "eight") for (let i = 0; i < 8; i++) path += `${i ? "L" : "M"}${pt(51.41, 22.5 + i * 45)}`;
    else for (let i = 0; i < 8; i++) path += `${i ? "" : `M${pt(46, 0)}`}Q${pt(58.7, 22.5 + i * 45)} ${pt(46, 45 + i * 45)}`;
    return `<path d="${path}Z" ${paint}/>`;
};

export const edgeOf = (edge: string, inner: number, rim: number, light: string, dark: string): string => {
    const mid = (rim + inner) / 2;
    const band = rim - inner;
    const ring = (radius: number, paint: string) => disc(radius, `fill="none" ${paint}`);
    let out = "";
    // A row's four.
    if (edge === "line") out = ring(mid, `stroke="${dark}" stroke-width="${num(band * 0.34)}"`);
    if (edge === "dashes") {
        const step = (2 * Math.PI * mid) / 6;
        out = ring(mid, `stroke="${dark}" stroke-width="${num(band * 0.5)}" stroke-dasharray="${num(step * 0.56)} ${num(step * 0.44)}"`);
    }
    if (edge === "ticks") for (let i = 0; i < 16; i++) out += `<path d="M${pt(inner + 1.5, i * 22.5)}L${pt(rim - 1, i * 22.5)}" stroke="${dark}" stroke-width="3.4"/>`;
    // The eight of a large coin.
    if (edge === "rimmed") out = ring(rim - 1.6, `stroke="${light}" stroke-width="1.6"`);
    if (edge === "double") out = ring(rim - 2, `stroke="${dark}" stroke-width="1.6"`) + ring(inner + 2.5, `stroke="${dark}" stroke-width="1.6"`);
    if (edge === "wavy") {
        for (let i = 0; i < 12; i++) out += `${i ? "" : `M${pt(rim - 1.5, 0)}`}Q${pt(inner + 1 - (rim - inner) * 0.35, i * 30 + 15)} ${pt(rim - 1.5, i * 30 + 30)}`;
        out = `<path d="${out}Z" fill="none" stroke="${dark}" stroke-width="2.2" stroke-linejoin="round"/>`;
    }
    if (edge === "dashed") {
        const step = (2 * Math.PI * mid) / 16;
        out = ring(mid, `stroke="${dark}" stroke-width="${num(band * 0.5)}" stroke-dasharray="${num(step * 0.6)} ${num(step * 0.4)}"`);
    }
    if (edge === "notched") {
        for (let i = 0; i < 12; i++) out += `M${pt(rim + 0.5, i * 30 - 5.5)}L${pt(inner + 2, i * 30)}L${pt(rim + 0.5, i * 30 + 5.5)}Z`;
        out = `<path d="${out}" fill="${dark}"/>`;
    }
    if (edge === "reeded") {
        for (let i = 0; i < 48; i++) out += `M${pt(inner + 1.5, i * 7.5)}L${pt(rim - 1, i * 7.5)}`;
        out = `<path d="${out}" stroke="${dark}" stroke-width="1.6"/>`;
    }
    if (edge === "beaded") for (let i = 0; i < 20; i++) out += disc(Math.min(2.8, band * 0.34), `fill="${light}" stroke="${dark}" stroke-width=".6"`, point(mid, i * 18));
    return out;
};

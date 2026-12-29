// Regenerate the boot profile and launcher icons from the same Psinet mark.
// PLAYWRIGHT=<directory with node_modules/playwright-core> CHROME=<Chromium> node make-icons.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT ?? here, "x.js"))("playwright-core");
const mark = fs.readFileSync(path.join(here, "artwork/psinet-logo.svg"), "utf8");
// Use the amber bars on a dark screen for launchers. The 64% square keeps the
// outer edges of the three bars inside the maskable icon's safe circle.
const tile = (radius, inset) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="${radius}" fill="#201911"/>
    ${mark.replace('<svg ', `<svg x="${inset}" y="${inset}" width="${100 - 2 * inset}" height="${100 - 2 * inset}" `).replace(/fill="#[0-9a-f]{6}"/i, 'fill="#ffb125"')}
</svg>`;
const icon = tile(22, 13);
const mask = tile(0, 18);
const wanted = [
    ["psinet.png", 128, mark],
    ["icons/icon-192.png", 192, icon],
    ["icons/icon-512.png", 512, icon],
    ["icons/maskable-192.png", 192, mask],
    ["icons/maskable-512.png", 512, mask],
    ["icons/apple-touch-icon.png", 180, tile(0, 13)],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
try {
    fs.mkdirSync(path.join(here, "public/icons"), { recursive: true });
    for (const [name, size, svg] of wanted) {
        const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
        await page.setContent(`<body style="margin:0;background:transparent"><img width="${size}" height="${size}" src="data:image/svg+xml,${encodeURIComponent(svg)}">`);
        await page.locator("img").evaluate((img) => img.decode());
        await page.screenshot({ path: path.join(here, "public", name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
        await page.close();
        console.log(name, size);
    }
} finally {
    await browser.close();
}

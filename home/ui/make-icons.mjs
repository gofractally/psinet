// Regenerate Psinet's installed Home icons from its checked-in vector artwork.
// This is a maintainer tool. Regular builds consume the committed PNGs.
// PLAYWRIGHT=<directory with node_modules/playwright-core> CHROME=<Chromium> node make-icons.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const here = path.dirname(new URL(import.meta.url).pathname);
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT ?? here, "x.js"))("playwright-core");
const art = (name) => fs.readFileSync(path.join(here, "artwork", "psinet-" + name + ".svg"), "utf8");
const mark = art("logo");
const mask = art("maskable");
const wanted = [
    ["icon-192.png", 192, mark],
    ["icon-512.png", 512, mark],
    ["maskable-192.png", 192, mask],
    ["maskable-512.png", 512, mask],
    ["apple-touch-icon.png", 180, mark],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
fs.mkdirSync(path.join(here, "public/icons"), { recursive: true });
for (const [name, size, svg] of wanted) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;background:transparent"><img width="${size}" height="${size}" src="data:image/svg+xml,${encodeURIComponent(svg)}">`);
    await page.locator("img").evaluate((img) => img.decode());
    await page.screenshot({ path: path.join(here, "public/icons", name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    await page.close();
    console.log(name, size);
}
await browser.close();

// Observe a separate operator's network-profile change. No sign-ins, writes or page reloads.
// PSINET_HOST=psinetdemo.localhost PLAYWRIGHT_CORE=/path/with/node_modules \
//   node tools/test-live-brand.mjs 8800 [new-icon.png]
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const { chromium, webkit } = createRequire(path.resolve(process.env.PLAYWRIGHT_CORE || ".", "package.json"))("playwright-core");
const host = process.env.PSINET_HOST;
const port = Number(process.argv[2]);
assert(/^[a-z0-9-]+\.localhost$/.test(host) && port > 0 && port <= 65535, "Use a disposable loopback Playground");
const next = fs.readFileSync(process.argv[3] || new URL("../home/ui/public/psinet.png", import.meta.url));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const target = "data:image/png;base64," + next.toString("base64");
const browsers = [];
const sessions = [];
const timeout = Number(process.env.WAIT_MS || 90000);
const photos = process.env.SHOTS;
if (photos) fs.mkdirSync(photos, { recursive: true });
const picture = async (state, phase) => {
    const { page, name } = state;
    if (photos) await page.screenshot({ path: path.join(photos, name + "-" + phase + ".png"), clip: { x: 0, y: 0, width: Math.min(480, page.viewportSize().width), height: 44 } });
};
const logo = async (page) => page.locator("#net-logo").evaluate(async img => {
    await img.decode();
    return img.src;
});
try {
    for (const engine of [chromium, webkit]) {
        const name = engine.name();
        const browser = await engine.launch();
        browsers.push(browser);
        const context = await browser.newContext({
            ignoreHTTPSErrors: true, deviceScaleFactor: 2,
            viewport: { width: engine === chromium ? 1080 : 390, height: 765 },
            colorScheme: engine === chromium ? "light" : "dark",
        });
        const page = await context.newPage();
        const run = { page, name, loads: 0, errors: [], profileReads: 0 };
        sessions.push(run);
        page.on("load", () => run.loads++);
        page.on("pageerror", e => run.errors.push(e.message.slice(0, 130)));
        page.on("response", r => {
            if (new URL(r.url()).pathname === "/proxy/branding/graphql") run.profileReads++;
        });
        await page.addInitScript((supervisor) => {
            if (window !== window.top) return;
            window.siteNotices = [];
            window.addEventListener("message", e => {
                if (e.origin !== supervisor || e.data?.channel !== "dock-sites") return;
                const { kind, app, block } = e.data.payload || {};
                if (kind === "sites-ready" || kind === "site-changed") window.siteNotices.push({ kind, app, block, at: Date.now() });
            });
        }, `https://supervisor.${host}:${port}`);
        await page.goto(`https://home.${host}:${port}/`, { waitUntil: "load", timeout: 20000 });
        await page.waitForFunction(() => window.siteNotices.some(e => e.kind === "sites-ready") &&
            document.querySelector("#net-logo")?.src.startsWith("data:image/"), null, { timeout: 15000 });
        run.origin = await page.evaluate(() => performance.timeOrigin);
        const before = await logo(page);
        assert.notEqual(before, target, "run the observer before publishing the replacement profile");
        run.before = sha(Buffer.from(before.split(",")[1], "base64"));
        assert.equal(run.before, sessions[0].before);
        await picture(run, "before");
        console.log(name, "ready", run.before);
    }
    console.log("READY for profile publication");
    const blocks = await Promise.all(sessions.map(async (run) => {
        const { name, page } = run;
        await page.waitForFunction((expected) => window.siteNotices.some(e => e.kind === "site-changed" && e.app === "branding") &&
            document.querySelector("#net-logo")?.src === expected && document.querySelector("#welcome-logo")?.src === expected,
            target, { timeout });
        assert.equal(await logo(page), target);
        const result = await page.evaluate(() => {
            const last = window.siteNotices.filter(e => e.kind === "site-changed" && e.app === "branding").at(-1);
            return { origin: performance.timeOrigin, block: last.block, observedMs: Date.now() - last.at, title: document.title,
                wordmark: document.querySelector("#net b").textContent, shell: navigator.serviceWorker?.controller?.scriptURL };
        });
        assert.equal(result.origin, run.origin);
        assert.equal(run.loads, 1);
        assert.equal(result.title, result.wordmark);
        assert.deepEqual(run.errors, []);
        await picture(run, "after");
        console.log(name, { ...result, loads: run.loads, profileReads: run.profileReads, after: sha(next) });
        return result.block;
    }));
    assert.equal(blocks[0], blocks[1]);
    console.log("PASS both browsers observed block", blocks[0], "without navigating");
} catch (err) {
    for (const { page, name, loads, errors, profileReads } of sessions)
        console.error(name, { loads, errors, profileReads, state: await page.evaluate(() => [window.siteNotices, document.title, document.querySelector("#net-logo")?.src.slice(0, 32)]).catch(() => null) });
    throw err;
} finally {
    for (const browser of browsers) await browser.close();
}

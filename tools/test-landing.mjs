// Exercise real loopback HTTP routing and pages in isolated browser contexts.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const { chromium, webkit } = createRequire(path.resolve(process.env.PLAYWRIGHT_CORE || ".", "package.json"))("playwright-core");
const host = process.env.PSINET_HOST;
const port = Number(process.argv[2]);
assert(/^[a-z0-9-]+\.localhost$/.test(host) && port > 0 && port <= 65535);
const root = host + ":" + port;
const www = "https://www." + root + "/";
const home = "https://home." + root + "/";
const title = JSON.parse(fs.readFileSync(new URL("../home/ui/src/network-brand.json", import.meta.url))).name;
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
        for (const remembered of [false, true]) {
            const context = await browser.newContext({
                ignoreHTTPSErrors: true, reducedMotion: "reduce",
                viewport: { width: engine === chromium ? 1180 : 390, height: 850 },
            });
            // A remembered name affects the links only. These checks never sign in.
            if (remembered) await context.addCookies([{url: www, name: "psibase-preferences",
                value: encodeURIComponent(JSON.stringify({now: "alice", of: {}})), secure: true}]);
            const page = await context.newPage();
            const issues = [];
            page.on("pageerror", e => issues.push(e.message));
            page.on("response", r => { if (r.status() >= 400) issues.push(r.url()); });
            page.on("console", m => { if (m.type() === "error") issues.push(m.text()); });
            const entry = process.env.DIRECT_WWW ? www : "https://" + root + "/";
            const landing = await page.goto(entry);
            assert.equal(landing.status(), 200);
            assert.equal(page.url(), www);
            if (entry !== www) {
                const first = await landing.request().redirectedFrom().response();
                assert.equal(first.status(), 307);
                assert.match(first.headers()["cache-control"], /no-store/);
            }
            assert.equal(await page.locator("html").getAttribute("data-account"), remembered ? "in" : "out");
            assert.equal(await page.locator("html").getAttribute("data-front"), remembered ? "alice" : null);
            assert.equal(await page.locator("[data-open-home]").first().evaluate(a => a.href), home);
            assert.equal(await page.locator("[data-sign-in]").first().evaluate(a => a.href),
                "https://supervisor." + root + "/sign-in.html?app=home&path=%2F&asked=1");
            assert.deepEqual(await page.locator("[data-app-link]").evaluateAll(links => links.map(a => a.href)),
                ["tokens", "ex", "chat"].map(account => home + "@" + account + "/"));
            for (const route of ["", "signing.html"]) {
                if (route) assert.equal((await page.goto(www + route)).status(), 200);
                assert.equal(page.frames().length, 1);
                assert.equal(await page.locator(".brand .network-title").first().textContent(), title);
                await page.locator(".brand .network-mark").first().evaluate(img => img.decode());
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
                if (!route && !remembered && shots) await page.screenshot({path: path.join(shots, engine.name() + "-www.png")});
            }
            assert.deepEqual(issues, []);
            if (!remembered) {
                await page.goto(www);
                await page.locator('[data-app-link="tokens"]').click({timeout: 10000});
                await page.waitForURL(home + "@tokens/**", {timeout: 10000});
                assert.equal(new URL(page.url()).origin, new URL(home).origin);
            }
            console.log(engine.name(), entry, remembered ? "remembered" : "visitor", "landing and signing passed");
            await context.close();
        }
    } finally { await browser.close(); }
}

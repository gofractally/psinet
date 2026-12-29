// On a fresh disposable Playground this creates one account with Chromium's
// virtual passkey and adds eleven apps to that test account's public Store list.
// PSIBASE_HOST=<test>.localhost PSIBASE_CA="$HOME/.psibase-dev-ca" \
//   node tools/test-catalog.mjs <port>
// PLAYWRIGHT_CORE may name the directory containing node_modules/playwright-core.
import { HOME, SHIM, T, carryOn, check, done, frameOf, needsNewAccounts, originOf, person, rand, step } from "../home/ui/e2e/lib.mjs";

check(process.env.PSIBASE_HOST?.endsWith(".localhost") && process.env.PSIBASE_CA, "Choose a disposable localhost node and its CA directory");
check(!SHIM, "The catalog test needs the real Home frame handshake");
await needsNewAccounts("psinet-catalog");
const p = await person();
const { page } = p;
const name = "ps" + rand();
const apps = ["activity", "relay", "btcrelay", "ethrelay", "git", "github", "chat", "ex", "forum", "teams", "pside"];
const icons = [
    "ai", "appstore", "auth-multi", "civility", "config", "contacts", "devstore",
    "fuel", "invite", "ipfs", "oply", "tokens", "verify-384", ...apps,
];
const failures = [];
let introduced = false;
// Record only the status. The session token and the returned ticket stay in Home.
page.context().on("response", (reply) => {
    if (reply.url() === originOf("x-intro") + "/ticket" && reply.request().method() === "POST" && reply.ok())
        introduced = true;
});
const bound = { timeout: T };

await step(p, "The sign-in page has Psinet's name and logo", async () => {
    await page.goto(HOME + "/");
    await page.waitForFunction(() => document.querySelector("#net b")?.textContent === "Psinet" &&
        document.querySelector("#net-logo")?.naturalWidth > 0 &&
        document.querySelector("#welcome-logo")?.naturalWidth > 0 &&
        document.querySelector("#welcome-title")?.textContent === "Welcome to Psinet" &&
        document.title === "Psinet" && !document.querySelector("#here").getClientRects().length &&
        !document.querySelector("#top .slash").getClientRects().length, undefined, bound);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/welcome.png" });
});

await step(p, "Sign up and load the verified network profile", async () => {
    await page.locator("#me").click(bound);
    await carryOn(p, name, async () => p.arrived && (await page.evaluate(() => window.__home?.account)) === name);
    // The bundled image covers the first paint. A new signed-in profile
    // uses the checked bytes from Files and never a previous browser cache.
    await page.waitForFunction(() => {
        const logo = document.querySelector("#net-logo");
        return document.querySelector("#net b")?.textContent === "Psinet" && logo?.naturalWidth > 0 && logo.src.startsWith("data:image/");
    }, undefined, bound);
    return "@" + name;
});

// Sign-up handed control to a different window. Observe that window and
// its app frames. Keep only resource paths, never credentials or payloads.
page.on("pageerror", (error) => failures.push(error.message.split("\n")[0].slice(0, 180)));
page.on("response", (response) => {
    const url = new URL(response.url());
    if (!["appstore", ...apps].some((app) => originOf(app) === url.origin)) return;
    const type = response.request().resourceType();
    if (response.status() >= 400 && ["document", "script", "stylesheet"].includes(type))
        failures.push(response.status() + " " + url.hostname + url.pathname);
});
const store = page.frameLocator('#stage iframe[data-app="appstore"]');
const card = (app) => store.locator(`[data-testid="app-card"][data-app="${app}"]`);
const inFront = (app) => page.waitForFunction((account) => window.__home?.active === account && window.__home.slots[account]?.greeted, app, bound);

async function icon(locator, app, home = false) {
    const image = locator.locator("img" + (home ? "" : ".store-icon"));
    await image.waitFor(bound);
    const expected = home ? HOME : originOf("appstore");
    const path = (home ? "/proxy/appstore" : "") + "/listing/" + app + "/icon";
    const src = new URL(await image.evaluate(async (img) => {
        await img.decode();
        if (!img.naturalWidth || !img.naturalHeight) throw Error("Empty icon");
        return img.src;
    }));
    check(src.origin === expected && src.pathname === path && src.searchParams.get("v"), "Wrong listing image for @" + app);
    return src.search;
}

await step(p, "The launcher has no reserved placeholders and every starter has artwork", async () => {
    await page.locator("#net").click(bound);
    await page.locator('#panel-net [data-do="desktop"]').click(bound);
    await page.waitForFunction(() => {
        const names = window.__home.store.apps;
        return window.__home.store.read && names.length && [...names, "appstore"].every((a) =>
            document.querySelector(`#track [data-key="${a}"] .launch img`)?.naturalWidth > 0);
    }, undefined, bound);
    const names = await page.evaluate(() => window.__home.store.apps);
    check(!names.includes("bridge") && !names.includes("relay") && names.includes("fuel"), "Wrong starting apps");
});

await step(p, "Get more apps opens the Store with all catalog icons and both features", async () => {
    await page.locator("#net").click(bound);
    await icon(page.locator("#net-store"), "appstore", true);
    await page.locator("#net-store").click(bound);
    await inFront("appstore");
    await icon(page.locator("#here"), "appstore", true);
    for (const app of icons) await icon(card(app), app);
    for (const app of ["chat", "pside"]) await icon(store.locator(`[data-testid="feature"][data-app="${app}"]`), app);
    check(!failures.length, failures.join("; "));
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/store.png" });
    return icons.length + " decoded icons";
});

await step(p, "Every Store preview decodes on its listing", async () => {
    const listings = { ai: 1, git: 3, github: 1, pside: 2, oply: 6 };
    let total = 0;
    for (const [app, count] of Object.entries(listings)) {
        await card(app).click(bound);
        const shots = store.getByTestId("shots").locator("img");
        await shots.first().waitFor(bound);
        check(await shots.count() === count, "Missing screenshots for @" + app);
        for (let i = 0; i < count; i++) {
            // App Store loads horizontally scrolling previews on demand.
            const image = shots.nth(i);
            await image.scrollIntoViewIfNeeded(bound);
            const expected = "/listing/" + app + "/shot/" + (i + 1);
            const decoded = await image.evaluate(async (img, path) => {
                await img.decode().catch(() => {});
                const src = new URL(img.src);
                return src.origin === location.origin && src.pathname === path && img.naturalWidth > 0 && img.naturalHeight > 0;
            }, expected);
            check(decoded, "Broken preview at " + expected);
            total++;
        }
        if (app === "ai" && process.env.SHOTS)
            await page.screenshot({ path: process.env.SHOTS + "/ai.png", animations: "disabled" });
        await store.getByTestId("back").click(bound);
        await card(app).waitFor(bound);
    }
    return total + " decoded previews";
});

// Wait for application-specific content. A delivered HTML shell and a
// handshake alone also happen when a client plugin cannot start.
async function ready(app) {
    const frame = frameOf(page, app);
    check(frame, "Missing Home frame for @" + app);
    await frame.waitForLoadState("load", bound);
    if (app === "activity") {
        // Verify both choices on a disposable account with real transactions.
        const decide = async (choice) => {
            const button = page.locator("#signed-ask-" + choice);
            await button.waitFor(bound);
            // Supervisor enforces a minimum display interval of 1200 ms.
            await page.waitForTimeout(1300);
            await button.click(bound);
        };
        await decide("not-now");
        const retry = frame.getByRole("button", { name: "Ask me again" });
        await retry.waitFor(bound);
        check(!await frame.locator(".list").count(), "Activity exposed history before permission");
        // An explicit retry cannot override Supervisor's one-minute quiet
        // interval (host/signed-ask.ts). Exercise both sides of that boundary.
        await retry.click(bound);
        await retry.waitFor(bound);
        check(!await page.locator("#signed-ask").isVisible(), "Activity re-prompted too soon");
        check(!await frame.locator(".list").count(), "Early retry exposed history");
        await page.waitForTimeout(61000);
        await retry.click(bound);
        await decide("allow");
    }
    try {
        await frame.waitForFunction((a) => {
            const has = (selector) => document.querySelector(selector);
            switch (a) {
                case "ex": return has("#firstmarket")?.textContent === "New market" || !!has("#app[data-ntab]");
                case "chat": return !!has('[data-testid="gate-setup"]');
                case "forum": return !!has("a[href='/new']") && (!!has('[data-testid="community-card"]') || document.body.innerText.includes("No communities yet."));
                case "teams": return !!has("#app:not([aria-busy])") && !!has("#have-invitation");
                case "git": return !!has("#status:not(.error)") && has("#status").textContent.includes("No repositories yet");
                case "github": return !!has("#content #connection #heading");
                case "activity": return !!has("#app .list") && has("h1")?.textContent === "Sent from this browser";
                case "relay": return !!has('[data-testid="networks"][data-loaded="true"]') &&
                    !!has('[data-testid="connect-first"]') && !has('[role="alert"]');
                case "ethrelay":
                case "btcrelay": return document.body.innerText.includes("This relay has not been configured on this network.");
                case "pside": return !!has("#project option") && !!has("#tree button[data-path]");
            }
        }, app, { timeout: 20000 });
    } catch {
        const message = (await frame.locator("body").innerText({ timeout: 1200 }).catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
        throw Error(`@${app} did not start. ${message || "Empty frame"} ${failures.join("; ")}`);
    }
}

for (const app of apps) {
    await step(p, "Open @" + app + " from its listing and match the toolbar and menu icons", async () => {
        failures.length = 0;
        if (app !== apps[0]) await page.goto(HOME + "/@appstore/");
        await inFront("appstore");
        const version = await icon(card(app), app);
        await card(app).click(bound);
        await store.getByTestId("add-app").click(bound);
        await page.locator("#store-add-once").click(bound);
        await page.waitForFunction((a) => window.__home.store.apps.includes(a) && !window.__home.settings.unwritten, app, bound);
        await store.getByTestId("open-app").click(bound);
        await inFront(app);
        check((await icon(page.locator("#here"), app, true)) === version, "Toolbar uses the wrong version");
        await ready(app);
        if (app === "pside") {
            const editor = frameOf(page, app);
            await editor.waitForFunction(() => document.querySelector("#log")?.textContent.includes("Built  ")
                || document.querySelector("#frame")?.textContent.includes("Build failed"), undefined, { timeout: 60000 });
            const log = await editor.locator("#log").innerText();
            check(log.includes("Built  "), "Default PsiDE project did not build. " + log.slice(-220));
            await editor.frameLocator("#frame iframe").getByText("Late show", { exact: true }).first().waitFor({ timeout: 15000 });
            // The fresh account installed GitHub above but has no repository grant.
            // Opening the picker must stop before any credential or consent flow.
            await editor.locator("#open").click(bound);
            const picker = editor.locator("#op-dialog[open]");
            await picker.locator("#op-access").waitFor(bound);
            check((await picker.locator("#op-access").innerText()).trim() === "Request read access",
                "PsiDE did not detect the GitHub app. " + (await picker.locator("#op-status").innerText()).slice(0, 160));
            check(!await picker.locator('input[type=password],a[href*="settings/tokens"]').count(),
                "The project picker requested a GitHub token");
            await picker.locator("#op-close").click(bound);
        }
        if (app === "ex" && process.env.SHOTS)
            await page.screenshot({ path: process.env.SHOTS + "/exchange.png" });
        await page.locator("#net").click(bound);
        check((await icon(page.locator(`#panel-net [data-open="${app}"]`), app, true)) === version, "Menu uses the wrong version");
        if (app === "pside" && process.env.SHOTS)
            await page.screenshot({ path: process.env.SHOTS + "/pside.png", animations: "disabled" });
        check(!failures.length, failures.join("; "));
    }, false);
}
await step(p, "A signed-in Home can obtain a local peer introduction ticket", async () => {
    check(introduced, "No authenticated XIntro ticket response");
});
await done();

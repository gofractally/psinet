// A disposable Playground with the development sign-up provider and the
// psinet Home. Creates one account with Chromium's virtual passkey device.
// PSIBASE_HOST=<test>.localhost PSIBASE_CA="$HOME/.psibase-dev-ca" \
//   node home/ui/e2e/psinet-account.mjs <port>
// PLAYWRIGHT_CORE may name the folder containing node_modules/playwright-core.
import { HOME, SHIM, T, carryOn, check, done, needsNewAccounts, person, rand, step } from "./lib.mjs";

check(process.env.PSIBASE_HOST?.endsWith(".localhost") && process.env.PSIBASE_CA, "Choose a disposable localhost node and its CA directory");
check(!SHIM, "This check requires the real frame handshake");
await needsNewAccounts("psinet-account");
const p = await person();
const { page } = p;
const name = "ps" + rand(); // An invitation requires at least eight characters.
await step(p, "Sign up in a fresh browser profile", async () => {
    await page.goto(`${HOME}/`);
    await page.locator("#me").click({ timeout: T });
    await carryOn(p, name, async () => p.arrived && (await page.evaluate(() => window.__home?.account)) === name);
    return `@${name}`;
});

const menu = async () => {
    if (!(await page.locator("#panel-me.open").isVisible())) await page.locator("#me").click();
    await page.locator("#me-who").waitFor({ timeout: T });
};
// The account's own badge, with no photo in it: a letter on the base's Accounts, which draws no picture of an account.
const showBadge = () => page.waitForFunction(() => {
    const badge = document.querySelector("#me-who .avatar");
    return !!badge && !badge.querySelector(".portrait") && (badge.textContent.trim().length === 1 || badge.querySelector("img")?.naturalWidth > 0);
}, undefined, { timeout: T });

await step(p, "Account menu shows the account's badge, live fuel and a PSI balance", async () => {
    await menu();
    await showBadge();
    await page.waitForFunction(() => window.__home.billing === "fuel" && typeof window.__home.fuel === "number" && !!window.__home.money, undefined, { timeout: T });
    const status = await page.evaluate(() => ({ fuel: window.__home.fuel, money: window.__home.money, apps: window.__home.store.apps }));
    check(status.apps.includes("fuel") && !status.apps.includes("vserver"), "Wrong default resource app");
    check(/psi/i.test(status.money), "PSI was not shown");
    check((await page.locator("#me-fuel").getAttribute("data-open")) === "fuel", "Fuel link is missing");
    check((await page.locator("#me-fuel").innerText()).includes("Get fuel"), "Account menu should offer Get fuel");
    await page.locator("#me-fuel").click();
    await page.waitForFunction(() => window.__home.active === "fuel" && window.__home.slots.fuel?.greeted && location.hash === "#get", undefined, { timeout: T });
    const fuel = page.frameLocator('#stage iframe[data-app="fuel"]');
    await fuel.locator("h1").waitFor({ state: "attached", timeout: T });
    check((await fuel.locator("h1").textContent()) === "Fuel", "Wrong in-app name");
    await page.waitForFunction(() => document.querySelector("#here")?.textContent.includes("Fuel")
        && document.querySelector("#here img")?.naturalWidth > 0, undefined, { timeout: T });
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/fuel.png" });
    return JSON.stringify(status);
});

await step(p, "Profile picture takes the badge's place and removal restores the badge", async () => {
    await page.goto(HOME + "/@profiles/");
    const profile = page.frameLocator('#stage iframe[data-app="profiles"]');
    const file = await page.evaluate(async () => {
        const paint = document.createElement("canvas");
        paint.width = paint.height = 32;
        const ctx = paint.getContext("2d");
        ctx.fillStyle = "seagreen";
        ctx.fillRect(0, 0, 32, 32);
        const blob = await new Promise((ok) => paint.toBlob(ok));
        return [...new Uint8Array(await blob.arrayBuffer())];
    });
    const picker = page.waitForEvent("filechooser", { timeout: T });
    await profile.locator("#choose-picture").click({ timeout: T });
    await (await picker).setFiles({ name: "sample.png", mimeType: "image/png", buffer: Buffer.from(file) });
    await page.waitForFunction(() => document.querySelector("#me .avatar .portrait")?.naturalWidth === 256, undefined, { timeout: T });
    await menu();
    const photo = page.locator("#me-who .portrait");
    await photo.waitFor({ timeout: T });
    const path = new URL(await photo.evaluate((img) => img.src));
    check(path.origin === new URL(HOME).origin && path.pathname.startsWith("/proxy/profiles/avatar/"), "Profile picture came from another host");
    await page.locator("#me").click();
    await profile.locator("#remove-picture").click({ timeout: T });
    await menu();
    await showBadge();
});

await step(p, "In a window too short for the whole menu, Sign out stays in sight at its foot", async () => {
    if (await page.locator("#panel-me.open").isVisible()) await page.locator("#me").click();
    await page.setViewportSize({ width: 1280, height: 640 });
    await menu();
    const seen = await page.evaluate(() => {
        const panel = document.querySelector("#panel-me");
        const row = panel.querySelector('[data-do="sign-out"]');
        const box = row.getBoundingClientRect();
        return {
            scrolls: panel.scrollHeight > panel.clientHeight,
            bottom: Math.round(box.bottom),
            window: innerHeight,
            hit: document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === row,
        };
    });
    check(seen.scrolls, `The menu fits this window, so the step shows nothing: ${JSON.stringify(seen)}`);
    check(seen.hit && seen.bottom <= seen.window, `Sign out is out of sight or covered: ${JSON.stringify(seen)}`);
    await page.locator("#me").click();
    await page.setViewportSize({ width: 1280, height: 900 });
    return JSON.stringify(seen);
});
await done();

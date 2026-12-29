// A disposable Playground with the development sign-up provider and the
// psinet Home. Creates one account with Chromium's virtual passkey device.
// PSIBASE_HOST=<test>.localhost PSIBASE_CA="$HOME/.psibase-dev-ca" \
//   node home/ui/e2e/psinet-store.mjs <port>
// PLAYWRIGHT_CORE may name the folder containing node_modules/playwright-core.
import { HOME, SHIM, T, carryOn, check, done, frameOf, needsNewAccounts, person, rand, step } from "./lib.mjs";

check(process.env.PSIBASE_HOST?.endsWith(".localhost") && process.env.PSIBASE_CA, "Choose a disposable localhost node and its CA directory");
check(!SHIM, "This check requires the real frame handshake");
await needsNewAccounts("psinet-store");
const p = await person();
const { page } = p;
const name = "ps" + rand(); // An invitation requires at least eight characters.
await step(p, "Sign up in a fresh browser profile", async () => {
    await page.goto(`${HOME}/`);
    await page.locator("#me").click({ timeout: T });
    await carryOn(p, name, async () => p.arrived && (await page.evaluate(() => window.__home?.account)) === name);
    return `@${name}`;
});

// Sign-up moves the visitor to a new window. Bind locators there.
const once = page.locator("#store-add-once");
const always = page.locator("#store-add-always");
const cancel = page.locator("#store-add-cancel");
const trust = '#settings [data-do="store-add-trust"]';
const store = page.frameLocator('#stage iframe[data-app="appstore"]');
const added = [];

// A new navigation for every listing exercises recovery of the permission
// and the grid from settings. The Store's own "Open" is not evidence of a
// Home installation. Check the account's list and the actual frame as well.
async function listing(app) {
    await page.goto(`${HOME}/@appstore/app/${app}`);
    await page.waitForFunction((as) => window.__home?.account === as && window.__home.active === "appstore" && window.__home.store.read, name, { timeout: T });
    const add = store.getByTestId("add-app");
    await add.waitFor({ timeout: T });
    const grid = await page.evaluate(() => window.__home.store.apps);
    check(!grid.includes(app), `@${app} was already on Home`);
    check(added.every((a) => grid.includes(a)), "Earlier additions were lost on reload");
    check(!(await once.isVisible()), "Just viewing a listing asked for permission");
    await add.click();
    await store.getByTestId("open-app").waitFor({ timeout: T });
}

async function answer(app, choice) {
    for (const button of [once, always, cancel]) await button.waitFor({ timeout: T });
    check((await page.locator("#store-add-title").innerText()).includes(`@${app}`), "The prompt named the wrong app");
    check(!(await page.evaluate((a) => window.__home.store.apps.includes(a), app)), `Home added @${app} before permission`);
    check(!frameOf(page, app), `Home loaded @${app} before permission`);
    await choice.click();
    await once.waitFor({ state: "hidden", timeout: T });
}

async function open(app) {
    await page.waitForFunction((a) => window.__home.store.apps.includes(a) && window.__home.settings.values?.apps?.includes(a), app, { timeout: T });
    check((await page.evaluate(() => window.__home.active)) === "appstore" && !frameOf(page, app), "Adding an app opened it");
    check(!(await once.isVisible()), "An authorized addition still asks for permission");
    await store.getByTestId("open-app").click();
    await opened(app);
    added.push(app);
}

async function opened(app) {
    await page.waitForFunction((a) => window.__home.active === a && window.__home.slots[a]?.greeted, app, { timeout: T });
    check(frameOf(page, app) && !(await page.locator("#carried").isVisible()), `Opening @${app} needs another decision`);
    await page.waitForFunction(() => !window.__home.settings.unwritten, undefined, { timeout: T });
}

await step(p, "Allow only Contacts, then open it directly from App Store", async () => {
    await listing("contacts");
    await answer("contacts", once);
    await open("contacts");
});

await step(p, "Chat asks again. Always authorizes future App Store additions", async () => {
    await listing("chat");
    await answer("chat", always);
    await open("chat");
});

await step(p, "After reload, Coinopoly joins Home without a second prompt", async () => {
    await listing("oply");
    await open("oply");
});

await step(p, "Revoke App Store permission in Settings → Apps", async () => {
    await page.locator("#me").click({ timeout: T });
    await page.locator('#panel-me [data-do="me-settings"]').click({ timeout: T });
    await page.locator('#settings [data-settings-go="apps"]').click({ timeout: T });
    await page.locator(`${trust}[aria-checked="true"]`).click({ timeout: T });
    await page.locator(`${trust}[aria-checked="false"]`).waitFor({ timeout: T });
    await page.waitForFunction(() => !window.__home.settings.unwritten, undefined, { timeout: T });
});

await step(p, "AI asks again. Cancel keeps the listing open and the app off Home", async () => {
    await listing("ai");
    await answer("ai", cancel);
    await page.reload();
    await store.getByTestId("open-app").waitFor({ timeout: T });
    await page.waitForFunction(() => window.__home?.store.read, undefined, { timeout: T });
    const grid = await page.evaluate(() => window.__home.store.apps);
    check(!grid.includes("ai") && !frameOf(page, "ai"), "The canceled addition was applied");
    check(added.every((a) => grid.includes(a)), "Revocation removed apps");
    check(!(await once.isVisible()), "A previously added Store item triggered another prompt on reload");
});

await step(p, "Open can recover an earlier Store addition after one explicit approval", async () => {
    await store.getByTestId("open-app").click();
    await answer("ai", once);
    await opened("ai");
    check(await page.evaluate(() => window.__home.settings.values.apps.includes("ai") && !window.__home.settings.values.storeAdds), "Approval did not add only AI");
});

await done();

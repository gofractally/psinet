// Disposable Playground only. No request interception, grants to use Files,
// private Chat setup, or message posting. Use Home's Chromium virtual passkey.
// PSIBASE_HOST=playground18.localhost PSIBASE_CA="$HOME/.psibase-dev-ca" \
// SHOTS="$PWD/out/room-probe" node tools/test-lobby.mjs 8793
import { HOME, SHIM, browser, person, carryOn, rand, needsNewAccounts, frameOf, check, originOf } from "../home/ui/e2e/lib.mjs";
let stage = "checking the disposable node", passed = 0;
const steps = async (label, run) => {
    stage = label;
    const result = await run();
    passed++;
    console.log("ok", label, result ?? "");
};
const bound = { timeout: 22000 };
const target = "/rooms/oply/lobby";
try {
    check(process.env.PSIBASE_HOST?.endsWith(".localhost") && process.env.PSIBASE_CA && !SHIM, "Disposable node with the unmodified dock only");
    await needsNewAccounts("local-lobby");
    const p = await person(), {page} = p, name = "ps" + rand();
    const get = a => page.frameLocator('#stage iframe[data-app="' + a + '"]');
    const front = a => page.waitForFunction(a => window.__home?.active === a && window.__home.slots[a]?.greeted && window.__home.account, a, bound);
    await steps("Sign up and install Chat and Coinopoly without opening either one", async () => {
        await page.goto(HOME + "/");
        await page.locator("#me").click(bound);
        await carryOn(p, name, async () => p.arrived && await page.evaluate(() => window.__home?.account) === name);
        page.setDefaultTimeout(bound.timeout);
        for (const app of ["chat", "oply"]) {
            await page.goto(HOME + "/@appstore/app/" + app);
            await front("appstore");
            await get("appstore").getByTestId("add-app").click(bound);
            await page.locator("#store-add-once").click(bound);
            await page.waitForFunction(a => window.__home.store.apps.includes(a) && !window.__home.settings.unwritten, app, bound);
        }
    });

    const broken = [], bundles = new Set();
    let approvals = 0, opened = 0;
    page.on("framenavigated", frame => {
        const url = new URL(frame.url());
        if (url.origin === originOf("ipfs") && url.pathname.includes("approve")) approvals++;
        if (url.origin === originOf("chat") && url.pathname === target) opened++;
    });
    page.on("response", r => {
        const url = new URL(r.url());
        if (url.origin !== originOf("chat")) return;
        const path = url.pathname;
        if (/\/app\.(js|css)$/.test(path) && r.ok()) bundles.add(path);
        if (["document", "script", "stylesheet"].includes(r.request().resourceType()) && r.status() >= 400) broken.push(path);
    });
    const noFiles = async () => {
        await page.goto(HOME + "/@ipfs/");
        await front("ipfs");
        const files = get("ipfs");
        await files.locator('[data-testid="apps-empty"], [data-testid^="app-usage-"]').first().waitFor(bound);
        check(await page.evaluate(() => window.__home.account) === name, "The test changed users");
        check(!await files.getByTestId("app-usage-chat").count(), "Chat has a grant or files");
        check(!await files.getByTestId("app-row-chat").count(), "Chat appeared in Files");
        // Cross-check the actual directory when other apps (e.g. Home)
        // have stored preferences. Open directories only, never any file.
        const apps = files.locator('[data-testid="file-row"][data-kind="folder"][data-name="apps"]');
        await apps.waitFor({timeout: 4500}).catch(() => {});
        if (await apps.count()) {
            await apps.dblclick(bound);
            await files.locator('[data-testid="file-row"][data-name="home"]').waitFor(bound);
            check(!await files.locator('[data-testid="file-row"][data-name="chat"]').count(), "Unexpected apps/chat folder");
        }
        check(approvals === 0, "An app requested a Files grant");
        return "no apps/chat, no Chat quota, no Files approval";
    };
    await steps("Files before visiting the public room", noFiles);
    const game = get("oply");
    await steps("Open the public lobby in Coinopoly", async () => {
        await page.goto(HOME + "/@oply/");
        await front("oply");
        await game.locator("#hall-open").click(bound);
        await game.locator("[data-hall=open-chat]").waitFor(bound);
        await game.locator("#hall-message:not(:disabled)").waitFor(bound);
    });
    const c = get("chat");
    const room = async () => {
        await front("chat");
        const frame = frameOf(page, "chat");
        check(frame && new URL(frame.url()).pathname === target, "Wrong room path");
        await c.getByTestId("public-room").waitFor(bound);
        await c.locator('[data-testid="room-empty"],[data-testid="room-post"]').first().waitFor(bound);
        check(!await c.getByTestId("gate-setup").count(), "Private setup appeared in a public room");
        check(!await c.locator(".room-offline").count(), "Chat could not load the room");
        check(await c.locator("h1.conv-title").textContent() === "Lobby", "Wrong room title");
        check(await c.locator('.room-app[title="Open @oply"]').count() === 1, "Room owner is not Coinopoly");
        check(!broken.length, "A Chat script or stylesheet failed to load");
        check(approvals === 0, "Chat asked to use Files");
        if (await c.getByTestId("room-empty").getByRole("button").count()) {
            check(!await c.getByTestId("room-input").count(), "Unexpected composer before the first post");
            return "unstarted room with a return button to Coinopoly";
        }
        await c.getByTestId("room-input").waitFor(bound);
        return await c.getByTestId("room-post").count() ? "room with posts and a composer" : "empty room with a composer";
    };
    await steps("Use Open in Chat from the game, with actual root-level bundles", async () => {
        await game.locator("[data-hall=open-chat]").click(bound);
        const state = await room();
        if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + "/room.png"});
        check(opened > 0, "No navigation to the public room");
        check(bundles.has("/app.js") && bundles.has("/app.css") && bundles.size === 2, "Chat's bundles did not load from the app root");
        return state;
    });
    await steps("Reload the same lobby directly under Home", async () => {
        await page.goto(HOME + "/@chat" + target);
        return room();
    });
    await steps("Files after opening and reloading the public room", noFiles);
    await steps("Private chat still offers setup without creating the identity", async () => {
        await page.goto(HOME + "/@chat/");
        await front("chat");
        await c.getByTestId("gate-setup").waitFor(bound);
        check(approvals === 0, "Opening private chat asked for a grant without a setup click");
    });
    await steps("Files after viewing the private setup screen without accepting", noFiles);
    console.log(passed, "passed");
} catch (e) {
    console.error("FAIL", stage, e.name, e.message.split("\n")[0].slice(0,140).replace(/\?.*/, ""));
    process.exitCode = 1;
} finally {
    await browser.close();
}

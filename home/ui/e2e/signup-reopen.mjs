// Run against a disposable local chain with the test provider enabled.
// PSIBASE_HOST=<local host> ENGINE=webkit|chromium node signup-reopen.mjs <port>
// With a fresh gift link on stdin, append "friend". The test never prints
// addresses, request bodies, credentials or link fragments. See SIGNUP.md.
import { createServer } from "node:http";
import { connect } from "node:net";
import { once } from "node:events";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { softPasskeys } from "../../../psibase/packages/user/Vault/e2e/soft-passkey.mjs";

const pw = createRequire(join(process.env.PLAYWRIGHT_CORE || process.cwd(), "package.json"))("playwright-core");
const engine = process.env.ENGINE ?? "webkit";
const [port, kind = "www", mode, ...extra] = process.argv.slice(2);
const afterExpiry = mode === "--after-expiry";
check((!mode || afterExpiry) && !extra.length, "Usage: signup-reopen.mjs PORT [www|friend] [--after-expiry]");
const host = process.env.PSIBASE_HOST;
function check(ok, message) {
    if (!ok) throw new Error(message);
}
check(["webkit", "chromium"].includes(engine) && ["friend", "www"].includes(kind), "Choose webkit or chromium and friend or www");
check((host === "journey.test" || /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:localhost|lvh\.me)$/.test(host)) && /^\d{1,5}$/.test(port) && Number(port) <= 65535, "Expected a loopback test chain");
const origin = (app) => `https://${app}.${host}:${port}`;
const friend = kind === "friend";
const link = friend ? new URL(readFileSync(0, "utf8").trim()) : new URL(origin("www"));
check(!friend || (link.origin === origin("invite") && /^\/i\/[0-9a-z]{1,7}$/.test(link.pathname) && !!link.hash && !link.username && !link.password), "A fresh invitation on this chain is required");
const user = "t" + Array.from(randomBytes(friend || engine === "webkit" ? 6 : 12), (b) => String.fromCharCode(97 + (b % 26))).join("");
// Keep DNS out of the walk. Only an exact, single-label service on this
// chain and this port can be reached. Every TLS byte goes to the node.
const tunnel = createServer((_, res) => res.writeHead(403).end());
const sockets = new Set();
tunnel.on("connect", (req, client, head) => {
    const suffix = "." + host + ":" + port;
    if (!req.url.endsWith(suffix) || !/^[a-z0-9-]+$/.test(req.url.slice(0, -suffix.length))) return client.destroy();
    const upstream = connect(Number(port), "127.0.0.1", () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        if (head.length) upstream.write(head);
        upstream.pipe(client).pipe(upstream);
    });
    for (const [socket, peer] of [[client, upstream], [upstream, client]]) {
        sockets.add(socket);
        socket.on("error", () => socket.destroy());
        socket.once("close", () => { sockets.delete(socket); peer.destroy(); });
    }
});
let proxyPort = process.env.TEST_CONNECT_PORT;
if (host === "journey.test" || host.endsWith(".lvh.me") || (!proxyPort && engine === "webkit")) {
    tunnel.listen(0, "127.0.0.1");
    await once(tunnel, "listening");
    tunnel.unref();
    proxyPort = String(tunnel.address().port);
}
if (proxyPort) check(/^\d{1,5}$/.test(proxyPort), "Expected a loopback CONNECT port");
const browser = await pw[engine].launch({
    executablePath: process.env.TEST_BROWSER,
    ...(proxyPort ? { proxy: { server: `http://127.0.0.1:${proxyPort}` } } : {}),
});
let stage = "start";
try {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 752 }, isMobile: true, hasTouch: true });
    ctx.setDefaultTimeout(25000);
    const approvals = [];
    let declinedBeforePress = 0;
    let unexpectedRefusal = false;
    const docs = [];
    const postings = new Set();
    const graph = new Map();
    let prepared = 0;
    let leaked = false;
    let submittedByInvite = false;
    ctx.on("request", (r) => {
        const u = new URL(r.url());
        if (r.method() === "POST") {
            if (u.pathname.endsWith("/graphql")) {
                const service = u.pathname.match(/^\/proxy\/([^/]+)\//)?.[1] || u.hostname.split(".")[0];
                graph.set(service, (graph.get(service) ?? 0) + 1);
            }
            if (u.origin === origin("invite") && u.pathname === "/pql" && r.headers()["content-type"] === "application/x-pql") ++prepared;
        }
        if (u.pathname === "/proxy/transact/push_transaction" && u.origin === origin("invite") && r.method() === "POST") {
            const frame = r.frame();
            const outer = frame.parentFrame();
            submittedByInvite = !!outer && outer === frame.page().mainFrame() && frame.url() === origin("invite") + "/join.html" &&
                outer.url().startsWith(origin("home") + "/@invite/i/");
        }
        if (friend && u.href.split("#")[0].includes(link.hash.slice(1))) leaked = true;
        if (r.resourceType() === "document") docs.push(u.origin + u.pathname);
    });
    ctx.on("response", (res) => {
        const u = new URL(res.url());
        if (res.request().method() === "POST" && res.status() < 400) postings.add(u.origin + u.pathname);
    });
    // WebKit has no virtual device. Limit the existing test authenticator to the
    // top-level Vault and require a touch there. The browser still runs the real
    // Vault, node, cookie transfers, Supervisor and Home plugin host.
    if (engine === "webkit") {
        const allowed = origin("vault");
        await softPasskeys({
            exposeBinding: (name, answer) => ctx.exposeBinding(name, (source, raw) => {
                const q = JSON.parse(raw);
                if (source.frame !== source.page.mainFrame() || new URL(source.frame.url()).origin !== allowed || q.origin !== allowed || q.rpId !== "vault." + host) {
                    return JSON.stringify({ error: "NotAllowedError", message: "Outside the test Vault" });
                }
                // WebKit can try once before the tap. The test authenticator
                // refuses that call without creating a credential. Count only
                // successful results, just like Chromium's credentialAdded.
                const result = answer(source, raw);
                const { error, id } = JSON.parse(result);
                if (!error && id && q.pressed) approvals.push(q.op);
                else if (!q.pressed && q.op === "create" && error === "NotAllowedError" && !approvals.length) ++declinedBeforePress;
                else unexpectedRefusal = true;
                return result;
            }),
            addInitScript: (script) => ctx.addInitScript({ content: `if (window === top && location.origin === ${JSON.stringify(allowed)}) (${script})();` }),
        }, { prf: true, needsPress: true });
    }
    let tabs = 0;
    ctx.on("page", () => tabs++);
    const first = await ctx.newPage();
    const tab = first;
    stage = "entry";
    await first.goto(link.href);
    if (!friend) {
        await first.getByText("Sign up", { exact: true }).first().tap();
        await first.locator("#providers button").filter({ hasText: "Development sign-in" }).tap();
    }
    stage = "name";
    const invite = first.frameLocator('iframe[title="Accept invitation"]');
    const handle = invite.locator("#handle");
    const status = invite.locator("#handle-says");
    const face = invite.locator(".handle-picture");
    const primary = invite.locator("button.primary");
    await handle.fill("q");
    await status.filter({ hasText: "more needed" }).waitFor();
    check(await primary.isDisabled(), "An unaffordable one-letter name was offered");
    const preview = async () => {
        await face.waitFor({ state: "visible" });
        return face.evaluate(async img => {
            await img.decode();
            return img.naturalWidth && img.src.startsWith("data:image/svg+xml,") ? img.src : "";
        });
    };
    const firstFace = await preview();
    check(firstFace, "Missing one-letter account picture");
    await handle.fill("accounts");
    await status.filter({ hasText: "taken" }).waitFor();
    check(await primary.isDisabled(), "An existing name was offered");
    await handle.fill(user);
    const address = new URL(first.url());
    check(address.origin === origin("home") && /^\/@invite\/i\/[a-z0-9]{1,7}$/.test(address.pathname) && !address.hash && !address.search, "Home did not consume the invitation");
    await status.filter({ hasText: "gift left" }).waitFor();
    const chosen = await preview();
    check(chosen && firstFace !== chosen, "Stale picture after changing names");
    check(await primary.isEnabled(), "An affordable name could not be selected");
    const offer = await status.innerText();
    console.log("Offer", offer);
    stage = "passkey";
    if (engine === "chromium") {
        const cdp = await ctx.newCDPSession(tab);
        await cdp.send("WebAuthn.enable");
        await cdp.send("WebAuthn.addVirtualAuthenticator", {
            options: { protocol: "ctap2", ctap2Version: "ctap2_1", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, hasLargeBlob: true, automaticPresenceSimulation: true },
        });
        cdp.on("WebAuthn.credentialAdded", () => approvals.push("create"));
    }
    await invite.locator('form button[type="submit"]').tap();
    const signedIn = async (p) => {
        await p.waitForFunction((name) => window.__home?.account === name && window.__home.device === name && !window.__home.apart, user);
        await p.locator("#launcher-root .launch").first().waitFor();
        check(await p.evaluate(async (name) => (await (await fetch("/common/whoami", { cache: "no-store" })).json()).account === name, user), "Home host has a different session");
        check(!(await p.locator("#note:not([hidden]) [data-continue]").isVisible()), "Account needs an extra confirmation");
    };
    const expires = Date.now() + 35000;
    while (Date.now() < expires) {
        const at = new URL(tab.url());
        if (at.origin === origin("home") && at.pathname === "/") break;
        if (at.origin === origin("vault") && at.pathname === "/passkey.html" && await tab.locator("#act:not([hidden])").isVisible().catch(() => false)) {
            await tab.locator("#act").tap({ timeout: 2500 }).catch(() => {});
        }
        if (at.origin === origin("supervisor") && await tab.locator("#view-welcome:not([hidden]) #start-name").isVisible().catch(() => false)) throw new Error("Second login");
        await delay(90);
    }
    stage = "signed-in Home";
    await signedIn(tab);
    await tab.locator('[data-do="setup-skip"]').waitFor();
    check(!tab.frames().some((f) => f.url().startsWith(origin("profiles") + "/")), "Opened Profile before user opted in");
    const key = docs.indexOf(origin("vault") + "/passkey.html");
    check(key > 0 && docs.slice(0, key).includes(origin("vault") + "/enter.html"), "No preparation before the passkey");
    check(!docs.slice(0, key).includes(origin("supervisor") + "/sign-in.html") && !docs.includes(origin("x-signup") + "/ready"), "Unnecessary login or provider document");
    check(!leaked, "The invitation fragment reached a request");
    check(!unexpectedRefusal && declinedBeforePress <= 1, "Unexpected authenticator refusal");
    check(approvals.length === 1 && approvals[0] === "create", "Expected a single passkey creation");
    for (const request of [origin("transact") + "/login", origin("transact") + "/guest-login", origin("home") + "/common/set-host-cookie", origin("home") + "/common/accept-session"]) {
        check(postings.has(request), "Missing session handoff");
    }
    check(submittedByInvite, "Creation did not originate in Invite embedded under Home");
    check(tabs === 1 && ctx.pages().length === 1, "Account creation opened a second tab");
    check(docs.includes(origin("invite") + "/join.html"), "Missing Invite handoff");
    await tab.locator('[data-do="setup-skip"]').tap();
    const count = approvals.length;
    await Promise.all(ctx.pages().map((p) => p.close()));
    check(!ctx.pages().length, "Another tab stayed open");
    const from = docs.length;
    console.log(`${engine} ${kind} signed in, all tabs closed`);
    stage = "reopened Home";
    // Only the slow case crosses the real node's two-minute guest proof lifetime.
    // The browser clock cannot expire that proof. Allow ten seconds for clock granularity.
    if (afterExpiry) {
        console.log("Slow test: waiting for the node's guest proof to expire");
        await delay(130_000);
    }
    const reopened = await ctx.newPage();
    await reopened.goto(origin("home") + "/");
    await signedIn(reopened);
    check(!unexpectedRefusal && approvals.length === count && !docs.slice(from).some((p) => p.endsWith("/passkey.html") || p.endsWith("/sign-in.html")), "Unexpected login on reopen");
    console.log(`Invite PQL requests: ${prepared}. GraphQL counts by service: ${JSON.stringify(Object.fromEntries(graph))}`);
    check(prepared >= 3 && !graph.has("invite"), "Expected prepared PQL for Invite");
    if (process.env.SIGNUP_EVIDENCE) {
        // Synthetic test account and public invite number only. Never write a link,
        // a request body, a credential or the fragment to the test report.
        writeFileSync(process.env.SIGNUP_EVIDENCE, JSON.stringify({
            engine, kind, host, user, offer, inviteId: parseInt(address.pathname.split("/").at(-1), 36),
            approvals: count, declinedBeforePress, prepared, graph: Object.fromEntries(graph), submittedByInvite, reopened: true,
        }) + "\n", { mode: 0o600, flag: "wx" });
    }
    console.log(`PASS ${engine} ${kind} ${afterExpiry ? "after guest expiry" : "immediate reopen"}`);
} catch (error) {
    console.error(`FAIL ${engine} ${kind} at ${stage} (${error.name})`);
    process.exitCode = 1;
} finally {
    await browser.close();
    if (tunnel.listening) tunnel.close();
    for (const socket of sockets) socket.destroy();
}

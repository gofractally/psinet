// EVERY APP OF A NETWORK, OPENED UNDER HOME BY ONE PERSON IN ONE TAB, AND COUNTED. On a chain that runs already: the
// walk starts no node and stops none. One result line an app, decided by what is on the screen, and the apps that do
// not open grouped by what the screen said.
//
//   node every-app-opens.mjs <the network's host> <its https port>
//     APPS=<file>       the apps, one a line: "account" or "account path" (path "/" where none is given). DATA: the
//                       walk names no app of its own.
//     NAMES=<file>      (may be left out) one app a line, "account name name ...": fixed account names that app asks
//                       for. Every result line of such an app tells where each name was seen.
//     BUILT=<dir>       (needed for the listing between the passes) the folder that holds each built app's folder by
//                       its account, as it was deployed. An app with a folder there that the store does not list
//                       yet is listed by the command line's own `files list <its folder> --sender <account>`, which
//                       takes the words from the folder's profile.json and holds the folder to what the account
//                       has deployed.
//     BY=home|own       which address is typed for an app: home, Home's own address of it,
//                       https://home.<network>/@<account><path>, the address a person is handed; own, the app's own,
//                       https://<account>.<network><path>. Said by whoever runs this: there is no default.
//     PASSES=1|2|both   (default both) PASS ONE, the apps as the chain stands. BETWEEN THE PASSES, a step of this
//                       program's and no person's: each app with a built folder that the store does not list yet is
//                       listed in the store by ITS OWN ACCOUNT (`appstore.list`, sent over the chain's socket); one
//                       the store lists already is left alone. PASS TWO, the same apps again: one the store lists
//                       and the person has not added brings up the store's page of it in Home, and the person
//                       presses the one press of Home's line there. Nothing is added for her.
//     CHAIN_DIR=<dir>   the chain's directory (its `socket`), and TOOL=<file>, the chain's command line: the person's
//                       account is made with them, and the listing between the passes is sent with them.
//     CHAIN_TRUST       machine (default): the browser takes the chain's certificate as the machine's own trust does.
//                       unchecked: certificate errors are ignored; taken only for a host under .localhost, and said.
//     PLANTS=1          the wrong-expectation lines (below)
//     SHOTS=<dir>       a folder for pictures; without it none is taken
//     PLAYWRIGHT_CORE   a directory that holds node_modules/playwright-core
//     CHROME            the browser's program, where it is not the one Playwright keeps
// One headless Chromium. No terminal part.
//
// THE PERSON <A> is one account held by a key that is made in this run: the chain's command line makes the key into a
// file of the run folder, which only this program reads, and creates the account with its public half over the
// chain's socket. She signs in as a person with a key file does: Home's "Sign in", the account's name, "Sign in with a
// key file", a passkey of her own made first (the tab has a passkey device, in the form the tree's walks give it), and
// the key handed in on the sign-in page's own form. The key is said to the output guard before it is used and is
// printed nowhere; no picture is taken while a page can hold it.
//
// THE WALK TYPES AN ADDRESS ONLY WHERE A PERSON WOULD FOLLOW A LINK: Home's first page, and for each app the one
// address BY names. Everything else is a press of what the page shows. (The program's own step between the passes
// reads the store's page of an app, at Home's address of that page, to learn whether the store lists the app.)
//
// ONE RESULT LINE AN APP, exactly one of:
//   OPENS            Home's frame holds the app's own page: the tab is Home's, the frame of the app is drawn and takes
//                    presses, its document is the app's host's, was answered 200 as a page, and text is drawn in it
//                    within 60 s.
//   OPENS AFTER ADD  the store's page of the app stood in between with Home's line over it; the line's one press that
//                    adds was pressed once, and its words are told; then as OPENS.
//   ASKS SOMETHING   a question stands in front that is not that press: a window or a sheet of Home's over the app,
//                    Home's own note with a press that leaves for a passkey, the network's sign-in page, the vault's
//                    page. NOTHING IS PRESSED THERE; the question is told whole and whose page it is.
//   DOES NOT OPEN    anything else: what the screen says is told whole.
// An app's page that draws and whose requests fail is OPENS: the failed answers are told beside it. Told with every
// line: the seconds until it was decided, the answers of 400 and above by count and the first of them, the console's
// errors by count and the first line of the first, where the app's document is and its path, and for an app with
// fixed names where each was seen: as the host of a request with its status, in a failed answer's line, in a console
// error's first line, in the words on the screen. "BECAUSE OF A NAME" is said of an app that did not open only where
// the screen's own words or the first failed answer carry the name. No body of any reply is read.
//
// THE GATE, for each pass: G1 Home is <A>'s before the first app and still hers after the last (its dock, its account
// control and its session name her). Where it is not, the pass is no result. PLANTS=1: (p1) one more row, for an
// account no chain has ("zz9-not-an-app"; a line of APPS that names it is this row and is counted as no app), which
// must read DOES NOT OPEN; where it reads as open the pass's count is void. (p2) G1's own check over the same reading
// with the expectation "nobody", which must fail.
//
// WHAT A LINE PRINTS: app accounts as they are; the person <A>, the network <network>, no local path; a picture by its
// file's name alone.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { newPersonSteps } from "../../../Supervisor/ui/e2e/new-person-steps.mjs";
import { secretLines } from "../../../Supervisor/ui/e2e/secret-on-page.mjs";
import { chainTool } from "./chain-tool.mjs";
import { appIn } from "./in-home.mjs";

// ------------------------------------------------------------ what the run was told
const stop = (why) => {
    console.error(`every-app-opens.mjs: ${why} Nothing was walked.`);
    process.exit(2);
};
const [hostGiven, portGiven, ...more] = process.argv.slice(2);
if (!hostGiven || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(hostGiven) || !/^\d+$/.test(portGiven ?? "") || more.length) stop("usage: node every-app-opens.mjs <the network's host> <its https port> (there is no default: a default would be somebody's chain).");
const fileGiven = (name, must) => {
    const at = process.env[name];
    if (!at) return must ? stop(`${name} names a file, and is not set.`) : undefined;
    if (!fs.statSync(at, { throwIfNoEntry: false })?.isFile()) stop(`${name} names a file that is not there.`);
    return fs.readFileSync(at, "utf8");
};
const ACCOUNT = /^[a-z0-9][a-z0-9-]{0,23}$/;
const dataLines = (text) =>
    text
        .split("\n")
        .map((one) => one.trim())
        .filter((one) => one !== "" && !one.startsWith("#"));
/** An account no chain has: the plant's row. A line of APPS that names it is the plant's own and no app's: it is never counted. */
const PLANT_APP = "zz9-not-an-app";
const APPS = dataLines(fileGiven("APPS", true))
    .map((one) => {
        const [app, at = "/", ...rest] = one.split(/\s+/);
        if (!ACCOUNT.test(app) || !at.startsWith("/") || at.startsWith("//") || rest.length) stop(`APPS has a line that is not "account" or "account path": "${one.slice(0, 60)}".`);
        return { app, path: at };
    })
    .filter((one) => one.app !== PLANT_APP);
if (!APPS.length) stop("APPS names no app.");
const NAMES = new Map();
for (const one of dataLines(fileGiven("NAMES", false) ?? "")) {
    const [app, ...fixed] = one.split(/\s+/);
    if (!ACCOUNT.test(app) || !fixed.length || fixed.some((name) => !ACCOUNT.test(name))) stop(`NAMES has a line that is not "account name name ...": "${one.slice(0, 60)}".`);
    NAMES.set(app, fixed);
}
const BY = process.env.BY;
if (!["home", "own"].includes(BY ?? "")) stop("BY says which address is typed for an app: home (Home's own address of it) or own (the app's own).");
const PASSES = process.env.PASSES ?? "both";
if (!["1", "2", "both"].includes(PASSES)) stop(`PASSES is ${JSON.stringify(PASSES)}: it is 1, 2 or both.`);
const BUILT = process.env.BUILT;
if (BUILT !== undefined && !fs.statSync(BUILT, { throwIfNoEntry: false })?.isDirectory()) stop("BUILT names the folder that holds each built app's folder by its account, and is no folder.");
if (BUILT === undefined && PASSES !== "1") stop("BUILT names the folder that holds each built app's folder by its account: the listing between the passes is sent from it, and it is not set.");
const chainDir = process.env.CHAIN_DIR;
const TOOL = process.env.TOOL;
if (!chainDir || !fs.existsSync(path.join(chainDir, "socket"))) stop("CHAIN_DIR names the chain's directory, which holds its socket.");
if (!TOOL || !fs.statSync(TOOL, { throwIfNoEntry: false })?.isFile()) stop("TOOL names the chain's command line.");
if (!["0", "1", undefined].includes(process.env.PLANTS)) stop(`PLANTS is ${JSON.stringify(process.env.PLANTS)}: it is 1 for the wrong-expectation lines, or left out.`);
const PLANTS = process.env.PLANTS === "1";
const TRUST = process.env.CHAIN_TRUST ?? "machine";
if (!["machine", "unchecked"].includes(TRUST)) stop(`CHAIN_TRUST is ${JSON.stringify(TRUST)}: it is machine or unchecked.`);
const UNCHECKED = TRUST === "unchecked";
if (UNCHECKED && hostGiven !== "localhost" && !hostGiven.endsWith(".localhost")) stop("CHAIN_TRUST=unchecked is taken only for a host under .localhost.");
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const S = "https";
const T = 30000;
/** How long an app is given to draw, from the address typed and again from the store's press. */
const OPEN_MS = 60000;
/** How long a screen that is not the app's page must stand unchanged before it is taken for what the app gets. */
const REST_MS = 3000;
const LOOK_MS = 200;
const DOCK_MS = 30000;
const NETWORK = hostGiven;
const root = `${hostGiven}:${portGiven}`;
const DOCK = "home";
/** The store's own account (Home ui src/store.ts `STORE_APP`): Home frames its page for anybody. */
const STORE = "appstore";
/** How long the store's page of an app is given to say whether the store lists it. */
const STORE_MS = 30000;
const HOME = `${DOCK}.${root}`;
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const ENTER = "/common/enter";
/** The sign-in page's own words for the road of an account held by a key file (Supervisor ui src/sign-in/main.ts). */
const KEY_FILE_WAY = "Sign in with a key file";

// ------------------------------------------------------------ the run folder, the guard, the person's name
const lines = secretLines();
lines.guard(process);
const RUN_PREFIX = path.join(os.tmpdir(), "every-app-opens-");
const runDir = fs.mkdtempSync(RUN_PREFIX);
process.on("exit", () => {
    if (runDir.startsWith(RUN_PREFIX)) fs.rmSync(runDir, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(130));
// (The kinds of an account's name: the tree's own file, which asks the tree's account coder. Where it does not load
// there is no result: no line can say whom a page names.)
const { isHashed, numberText } = await import("../../../Tokens/ui/e2e/names.mjs").catch(() => stop("NO RESULT: the file that tells the kind of an account's name (Tokens ui e2e/names.mjs) did not load."));
const some = (from, n) => Array.from({ length: n }, () => from[Math.floor(Math.random() * from.length)]).join("");
/**
 * A name for the run: ten characters, a letter, seven letters and two digits (a name that long, with a digit, meets no
 * rule for short names), of the kind whose number reads back as the name where one is found. The letters are common
 * ones: which kind a name is depends on its letters.
 */
const drawName = (first) => {
    let name = "";
    for (let i = 0; i < 2000; i++) {
        name = `${first}${some("aeilnorst", 7)}${some("0123456789", 2)}`;
        try {
            if (!isHashed(name)) return name;
        } catch {
            // (A name the coder does not take: another is drawn.)
        }
    }
    return name;
};
const numberOf = (name) => {
    try {
        return numberText(name);
    } catch {
        return name;
    }
};
const A = drawName("c");

// ------------------------------------------------------------ words for a line
/** Whether `text` carries `name` as a whole account name: not as a part of a longer one. */
const carries = (text, name) => new RegExp(`(^|[^a-z0-9-])${name}(?![a-z0-9-])`).test(String(text ?? ""));
const wholly = (text, name, as) => String(text ?? "").replace(new RegExp(`(^|[^a-z0-9-])${name}(?![a-z0-9-])`, "g"), `$1${as}`);
/** What a line never writes as it is, each with what stands in its place. */
const HIDDEN = [
    [runDir, "<the run folder>"],
    [path.resolve(chainDir), "<the chain's folder>"],
    [chainDir, "<the chain's folder>"],
    [TOOL, "<the tool>"],
    ...(BUILT ? [[path.resolve(BUILT), "<the built apps>"], [BUILT, "<the built apps>"]] : []),
    [os.homedir(), "<home>"],
    [root, "<network>"],
    [NETWORK, "<network>"],
];
const plain = (text, most = 200) => {
    let out = String(text ?? "")
        .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
    for (const [what, as] of HIDDEN) out = out.split(what).join(as);
    out = wholly(out, A, "<A>");
    if (numberOf(A) !== A) out = out.split(numberOf(A)).join("<A>");
    return out.replace(/[0-9A-Za-z+/=_-]{40,}/g, "<a long value>").slice(0, most);
};
const reason = (e) => plain(String(e?.message ?? e).split("\n")[0], 300);
/** Whom a page names, against the person: "the account", "nobody", or "another name". (The node writes an account as the text of its number.) */
const names = (said) => (typeof said === "string" && said !== "" && (said === A || said === numberOf(A)) ? "the account" : said === undefined || said === null || said === "" ? "nobody" : "another name");
const ours = (host) => host === root || host.endsWith(`.${root}`);
/** The first name of a host of the network: the account whose host it is. */
const labelOf = (host) => (host === root ? "" : host.slice(0, -(root.length + 1)));
// THE STEPS A PERSON'S ROAD SHARES WITH OTHER WALKS are one copy (Supervisor ui e2e/new-person-steps.mjs): how a page
// is named and read, the waits, the passkey device, Home's own record, the session's name.
const { VAULT_PRESSES, check, hostOf, fileOf, place, atHome, shows, until, wordsOf, rawOf, giveDevice, sessionAt, homeShows } = newPersonSteps({ root, plain, say: lines.say });

// ------------------------------------------------------------ the chain's command line: the person's account
const tool = chainTool({ cli: TOOL, chainDir, host: NETWORK });
/** The chain's command line by itself, with no chain: its standard output. Of a failure its status alone is said. */
const toolAlone = (what, args) => {
    try {
        return execFileSync(TOOL, args, { stdio: ["ignore", "pipe", "ignore"] }).toString();
    } catch (e) {
        throw new Error(`${what} failed (${e.signal ? `ended by ${e.signal}` : `status ${e.status}`})`);
    }
};
/** A question to a service of the chain over its socket, as the tree's own walks ask one (e2e/arrive.mjs): the status and the text. */
const askSocket = (first, file, body) =>
    new Promise((resolve, reject) => {
        const request = http.request({ socketPath: path.join(chainDir, "socket"), path: file, method: "POST", headers: { Host: `${first}.${NETWORK}`, "Content-Type": "application/graphql" } }, (reply) => {
            let text = "";
            reply.setEncoding("utf8");
            reply.on("data", (part) => void (text += part));
            reply.on("end", () => resolve({ status: reply.statusCode, text }));
        });
        request.setTimeout(10000, () => request.destroy(new Error("no answer in 10 s")));
        request.on("error", reject);
        request.end(body);
    });
/**
 * THE ONE ACCOUNT, held by a key made here. The key is made by the chain's command line into a file only its owner
 * reads; its public half, which that program prints from the file, is what the account is created with. The account
 * is there for a walk once auth-sig's own query names it: that is awaited, 60 s at most.
 */
const makePerson = async () => {
    const keyFile = path.join(runDir, "person.key");
    toolAlone("making the person's key", ["key", "generate", "-o", keyFile]);
    fs.chmodSync(keyFile, 0o600);
    const half = toolAlone("the public half of the person's key", ["key", "show", keyFile]);
    if (!/PUBLIC KEY/.test(half) || /PRIVATE/.test(half)) throw new Error("what the command line shows of the person's key is not a public key alone");
    const publicFile = path.join(runDir, "person.pub");
    fs.writeFileSync(publicFile, half, { flag: "wx" });
    const key = fs.readFileSync(keyFile, "utf8").trim();
    // (Said to the guard whole, by its lines and as one run of characters: no form of it reaches the output.)
    lines.say(key);
    const body = key.split("\n").filter((one) => !one.startsWith("-----"));
    for (const one of body) if (one.length >= 16) lines.say(one);
    if (body.join("").length >= 16) lines.say(body.join(""));
    tool.P(["create", "-k", publicFile, A]);
    for (const end = Date.now() + 60000; ; ) {
        const reply = await askSocket("auth-sig", "/graphql", `{ account(name: ${JSON.stringify(A)}) { state } }`).catch(() => undefined);
        let there = false;
        try {
            there = reply?.status === 200 && !!JSON.parse(reply.text).data?.account;
        } catch {
            there = false;
        }
        if (there) return key;
        if (Date.now() > end) throw new Error(`the account was created, and auth-sig's own query did not name it in 60 s (its last answer: ${reply ? reply.status : "none"})`);
        await new Promise((go) => setTimeout(go, 500));
    }
};

// ------------------------------------------------------------ the browser, and the one visitor
const { chromium } = createRequire(process.env.PLAYWRIGHT_CORE ? path.join(process.env.PLAYWRIGHT_CORE, "/") : import.meta.url)("playwright-core");
const exe = process.env.CHROME ?? path.join(os.homedir(), "Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64", "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
/** An ear: what it throws ends nothing. */
const ear = (hear) => (heard) =>
    void Promise.resolve()
        .then(() => hear(heard))
        .catch(() => undefined);
let browser;
/**
 * THE VISITOR: one browser profile and one tab, with a passkey device. Listened to, of the network's hosts only: every
 * answer by its host's first name and its status, every answer of 400 or more (method, host, file, status and the
 * words of its status line), every request that failed outright, the answer of every document a tab or a frame asked
 * for, and the console's errors by their first line. No body is read.
 */
const visitor = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, ignoreHTTPSErrors: UNCHECKED });
    const p = { context, page: undefined, road: [], passkeys: [], marked: false, hosts: [], refused: [], failed: [], docs: [], errors: [] };
    context.on("page", (page) => {
        page.on("console", (m) => void (m.type() === "error" && p.errors.push(String(m.text()).split("\n")[0].slice(0, 300))));
        page.on("pageerror", (e) => void p.errors.push(String(e.message).split("\n")[0].slice(0, 300)));
    });
    context.on("response", ear((answer) => {
        const to = new URL(answer.url());
        if (!ours(to.host)) return;
        const request = answer.request();
        const label = labelOf(to.host);
        p.hosts.push({ label, status: answer.status() });
        if (answer.status() >= 400) p.refused.push({ method: request.method(), label, file: to.pathname, status: answer.status(), words: answer.statusText() });
        if (!request.isNavigationRequest()) return;
        // (A window's first navigation is asked before its frame is made: that one is a window's own, and no frame's.)
        let top = true;
        try {
            top = request.frame().parentFrame() === null;
        } catch {
            top = true;
        }
        p.docs.push({ label, file: to.pathname, status: answer.status(), top });
        if (top) p.road.push({ host: to.host, file: to.pathname, status: answer.status() });
    }));
    context.on("requestfailed", ear((r) => {
        const to = new URL(r.url());
        if (!ours(to.host)) return;
        p.hosts.push({ label: labelOf(to.host), status: "failed" });
        p.failed.push({ label: labelOf(to.host), why: r.failure()?.errorText ?? "no reason given" });
    }));
    p.page = await context.newPage();
    await giveDevice(p, p.page);
    return p;
};
const INTERRUPTED = /interrupted by another navigation|net::ERR_ABORTED|NS_BINDING_ABORTED|Navigation.*superseded|frame was detached/i;
/** An address typed into the tab. A load that another navigation takes over is no error (Home ui e2e/in-home.mjs `send`). What else went wrong, in words; "" where nothing did. */
const typeAddress = (page, address) =>
    page.goto(address, { waitUntil: "commit", timeout: T }).then(
        () => "",
        (e) => (INTERRUPTED.test(String(e?.message)) ? "" : reason(e)),
    );
let shot = 0;
/** A picture, by its file's name alone; none while a key can be on the tab's page (a page of the sign-in's or of the vault's is never pictured), and none where no folder was named. */
const picture = async (p, name) => {
    if (!SHOTS) return "none (SHOTS names no folder)";
    if (p.marked || [SUPERVISOR, VAULT].includes(hostOf(p.page))) return "none (a key can be on this tab's page)";
    const file = `${String(++shot).padStart(3, "0")}-${name}.png`;
    return p.page.screenshot({ path: path.join(SHOTS, file) }).then(
        () => file,
        () => "none (the picture could not be taken)",
    );
};
/** Where the tab stands and what its page says in the elements a sign-in's pages say a thing with: none is a field. */
const stood = async (p) => {
    const said = [];
    if (ours(hostOf(p.page)))
        for (const selector of ["#title", "#lede", "#notice", "#acct-title", "#acct-notice", "#act", "#welcome h1"]) {
            const words = await wordsOf(p.page, selector);
            if (words) said.push(`${selector}: "${words}"`);
        }
    return `the tab stands at ${plain(place(p.page), 80)}; the page says ${said.join("; ") || "nothing in the elements read"}`;
};

// ------------------------------------------------------------ the person signs in, by her key file
/**
 * AS A PERSON WITH A KEY FILE SIGNS IN (Supervisor ui src/sign-in/main.ts, account.ts): Home's "Sign in"; the account's
 * name and the page's button; the vault's page finds no passkey of hers for it and shows its way back; "Sign in with a
 * key file" under the name; a passkey is made for her (the vault's own press is pressed where it asks from one); the
 * sign-in page's form takes whose key it is and the key; and the tab is followed until Home's dock names her, with
 * "Continue as" pressed where the sign-in page asks it. What was pressed, in order.
 */
const signIn = async (p, key) => {
    const page = p.page;
    const did = [];
    const gone = await typeAddress(page, `${S}://${HOME}/`);
    check(gone === "", `Home's address did not answer the browser: ${gone}`);
    const press = page.locator('#welcome:not([hidden]) [data-do="sign-in"]').first();
    const firstScreen = async () => hostOf(page) === SUPERVISOR && (await shows(page, "#view-welcome:not([hidden]) #start-name"));
    await until(page, async () => (await press.isVisible().catch(() => false)) || (await firstScreen()), T);
    if (atHome(page)) {
        check(await press.isVisible().catch(() => false), `Home shows no "Sign in" to a visitor nobody knows: ${await stood(p)}`);
        await press.click({ timeout: T });
        did.push('Home\'s "Sign in"');
    }
    check(await until(page, firstScreen, T), `the sign-in page's first screen did not come: ${await stood(p)}`);
    await page.fill("#start-name", A);
    check(await until(page, () => shows(page, "#btn-create:not([disabled])"), T), `the name was typed, and the sign-in page's button stays off: ${await stood(p)}`);
    did.push(`the name and "${await rawOf(page, "#btn-create")}"`);
    await page.click("#btn-create", { timeout: T });
    // (No passkey of this device is the account's: the vault's page says so, with a button and its way back. The way
    // back is hers: the button there is pressed by nobody.)
    const back = await until(
        page,
        async () => {
            if (hostOf(page) === SUPERVISOR && (await shows(page, "#below button"))) return "offered";
            if (hostOf(page) === VAULT && (await shows(page, "#cancel:not([hidden])"))) return "back";
            return undefined;
        },
        60000,
    );
    check(back, `after the name, neither the vault's way back nor the sign-in page's other ways came in 60 s: ${await stood(p)}`);
    if (back === "back") {
        did.push(`the vault's way back, "${await rawOf(page, "#cancel")}"`);
        await page.click("#cancel", { timeout: T });
        check(await until(page, async () => hostOf(page) === SUPERVISOR && (await shows(page, "#below button")), T), `after the vault's way back the sign-in page offers no other way: ${await stood(p)}`);
    }
    const offered = (await page.locator("#below button").allInnerTexts().catch(() => [])).map((one) => one.replace(/\s+/g, " ").trim());
    check(offered.includes(KEY_FILE_WAY), `under the name the sign-in page offers ${offered.map((one) => `"${plain(one, 60)}"`).join(", ") || "nothing"}; expected among them: "${KEY_FILE_WAY}"`);
    await page.locator("#below button", { hasText: KEY_FILE_WAY }).first().click({ timeout: T });
    did.push(`"${KEY_FILE_WAY}"`);
    // (A passkey of her own is made first, on the vault's page, which asks from a button where the browser wants a
    // press first: that press is hers. Then the form for the key is up.)
    const pressVault = async () => {
        if (hostOf(page) !== VAULT || !(await shows(page, "#act:not([hidden])"))) return false;
        const label = await rawOf(page, "#act");
        if (!VAULT_PRESSES.includes(label)) return false;
        await page.click("#act", { timeout: T }).catch(() => {});
        did.push(`the vault's own press "${label}"`);
        return true;
    };
    let pressed = 0;
    const form = await until(
        page,
        async () => {
            if (hostOf(page) === SUPERVISOR && (await shows(page, "#import-key"))) return true;
            if (hostOf(page) === VAULT && (await shows(page, "#fb-keep:not([hidden])"))) throw new Error("the vault's page showed a password to keep, as for a passkey that gives no secret");
            if (pressed < 2 && (await pressVault())) pressed += 1;
            return undefined;
        },
        90000,
    );
    check(form, `the form for the key did not come in 90 s: ${await stood(p)}`);
    await page.fill("#import-for", A);
    const go = await rawOf(page, "#import-go");
    p.marked = true;
    await page.fill("#import-key", key);
    await page.click("#import-go", { timeout: T });
    did.push(`whose key it is, the key, and "${go}"`);
    let continued = 0;
    pressed = 0;
    const home = await until(
        page,
        async () => {
            // (The sign-in page's document, where the key was handed in, is gone once the tab is on another host.)
            if (hostOf(page) !== SUPERVISOR) p.marked = false;
            if (atHome(page) && names((await homeShows(page))?.account) === "the account") return true;
            const row = page.locator("button.si-btn", { hasText: `Continue as ${A}` }).first();
            if (hostOf(page) === SUPERVISOR && continued < 2 && (await row.isVisible().catch(() => false))) {
                await row.click({ timeout: T }).catch(() => {});
                continued += 1;
                did.push('"Continue as <A>"');
            } else if (pressed < 2 && (await pressVault())) pressed += 1;
            return undefined;
        },
        120000,
    );
    check(home, `the key was handed in, and Home's dock did not name her in 120 s: ${p.marked ? `the tab stands at ${plain(place(page), 80)} (a key can be on this page: nothing of it is read)` : await stood(p)}`);
    return did;
};

// ------------------------------------------------------------ the gate's reading
const sessionSaid = (session) => (session.unread ? "a session that could not be read" : names(session.sub));
/** Home's first page, typed, once its dock names her or as it stands when the time is up: the dock's record, the account control's own label, the session. */
const homeRead = async (p) => {
    const gone = await typeAddress(p.page, `${S}://${HOME}/`);
    await until(p.page, async () => atHome(p.page) && names((await homeShows(p.page))?.account) === "the account", DOCK_MS);
    const h = await homeShows(p.page);
    return { gone, atHome: atHome(p.page), place: place(p.page), dock: h?.account ?? "", control: (await p.page.locator("#me").first().getAttribute("aria-label").catch(() => "")) ?? "", session: await sessionAt(p, DOCK) };
};
const homeHolds = (seen, want) => {
    check(seen.atHome, `the tab stands at ${plain(seen.place, 80)}${seen.gone ? ` (${seen.gone})` : ""}; expected: Home`);
    check(names(seen.dock) === want, `Home's dock names ${names(seen.dock)}; expected: ${want}`);
    // (The control's label begins with the account, and what a dock adds of its own follows a comma or a full stop.)
    const said = /^Your account: ([a-z0-9-]+)/.exec(seen.control)?.[1];
    const control = said === undefined ? "nobody" : said === A ? "the account" : "another name";
    check(control === want, `Home's account control reads "${plain(seen.control, 80)}", which names ${control}; expected: ${want}`);
    check(sessionSaid(seen.session) === want, `Home's session names ${sessionSaid(seen.session)}; expected: ${want}`);
};

// ------------------------------------------------------------ what stands on the screen
/** Home's own page as it is drawn: each of its parts that can stand over or in place of an app, by what a person reads there. */
const homeLook = (page, account) =>
    page
        .evaluate((app) => {
            const $ = (id) => document.getElementById(id);
            const shown = (el) => !!el && !el.hidden && el.getClientRects().length > 0;
            const text = (el) => (el?.innerText ?? "").replace(/\s+/g, " ").trim();
            const frame = document.querySelector(`#stage > iframe[data-app="${app}"]`);
            const box = frame?.getBoundingClientRect();
            const style = frame ? getComputedStyle(frame) : undefined;
            const sheet = (id) => {
                const el = $(id);
                return el && [...el.children].some(shown) ? text(el) : "";
            };
            const presses = (el) => [...el.querySelectorAll("button, a.press")].filter(shown).map((b) => ({ label: text(b), does: b.dataset.do ?? (b.dataset.continue !== undefined ? "continue" : b.tagName === "A" ? "link" : ""), off: b.disabled === true }));
            const add = $("carried-add");
            return {
                here: text(document.querySelector("#here b")),
                frame: frame ? { on: frame.classList.contains("on"), waiting: frame.hasAttribute("data-waiting"), inert: frame.hasAttribute("inert"), drawn: !!box && box.width > 0 && box.height > 0 && style.display !== "none" && style.visibility !== "hidden" } : null,
                ask: shown($("ask")) ? { who: text($("ask-app")), why: text($("ask-why")) } : null,
                background: sheet("bg-root"),
                signed: sheet("signed-root"),
                note: shown($("note")) ? { words: [...$("note").querySelectorAll("p")].filter(shown).map(text).join(" "), presses: presses($("note")) } : null,
                carried: shown($("carried")) ? { said: text($("carried").querySelector("b")), add: add && shown(add) ? { label: text(add), off: add.disabled === true } : null, why: text($("carried-add-why")) } : null,
                lead: shown($("stray")) ? { line: text($("stray")), presses: presses($("lead")) } : null,
                opening: shown($("opening")) ? text($("opening")) : "",
                unreached: shown($("unreached")) ? text($("unreached")) : "",
                bar: shown($("bar")) ? text($("bar")) : "",
                welcome: shown($("welcome")) ? text($("welcome")) : "",
                desktop: shown($("desktop")),
            };
        }, account)
        .catch(() => undefined);
/** A document as a person reads it: whether it is a page, whether text is drawn in it, its first heading, whether it has a main region, and how its text begins. */
const docLook = (view) =>
    view
        .evaluate(() => {
            const seen = (el) => {
                const box = el.getBoundingClientRect();
                return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== "hidden";
            };
            const text = (el) => (el?.innerText ?? "").replace(/\s+/g, " ").trim();
            const body = text(document.body);
            const heading = [...document.querySelectorAll("h1, h2, h3, [role=heading]")].find((el) => seen(el) && text(el) !== "");
            const main = [...document.querySelectorAll("main, [role=main]")].find((el) => seen(el) && text(el) !== "");
            const parts = document.body ? [...document.body.children].filter((el) => !["SCRIPT", "STYLE", "LINK", "TEMPLATE", "NOSCRIPT"].includes(el.tagName)) : [];
            return { complete: document.readyState === "complete", page: document.contentType === "text/html", raw: parts.length === 1 && parts[0].tagName === "PRE", chars: body.length, heading: heading ? text(heading).slice(0, 120) : "", main: !!main, begins: body.slice(0, 160) };
        })
        .catch(() => undefined);
const pressesSaid = (list) => (list.length ? `, with the press${list.length > 1 ? "es" : ""} ${list.map((one) => `"${one.label}"${one.off ? " (off)" : ""}`).join(", ")}` : ", with no press");
/**
 * THE SCREEN NOW, for one app: `is` what it amounts to ("open", "add": the store's press can be pressed, "asks", "not",
 * "wait": nothing to conclude yet), `rests` whether it is a screen that stays as it is, `words` what a person reads,
 * `whose` whose page a question is, and what is told beside.
 */
const lookAt = async (p, app, entry, mark, added) => {
    const page = p.page;
    const host = hostOf(page);
    const where = app.where();
    const here = { where, bar: "", name: "" };
    if (page.url().startsWith("chrome-error://")) return { ...here, is: "not", rests: true, words: "[an error page of the browser's own: the address did not answer it]" };
    if (fileOf(page).startsWith(ENTER) && ours(host)) return { ...here, is: "wait", rests: false, words: "[the node's entering page]" };
    if (host === SUPERVISOR) {
        const said = [];
        for (const selector of ["#view-welcome:not([hidden]) h1", "#acct-title", "#leave-title", "#notice", "#acct-notice"]) {
            const words = await rawOf(page, selector);
            if (words) said.push(words);
        }
        return { ...here, is: "asks", rests: true, whose: "the network's sign-in page", words: said.join(" / ") || "[the sign-in page, with no words in the elements read]" };
    }
    if (host === VAULT) return { ...here, is: "asks", rests: true, whose: "the vault's own page", words: [await rawOf(page, "#title"), await rawOf(page, "#lede"), await rawOf(page, "#act")].filter(Boolean).join(" / ") || "[the vault's page, with no words in the elements read]" };
    if (host !== HOME) {
        const doc = ours(host) ? await docLook(page) : undefined;
        if (where === "tab") {
            if (!doc?.complete || doc.chars === 0) return { ...here, is: "wait", rests: false, words: "[the app's own address, nothing drawn]" };
            // (What the app's host answered the tab with: a page of the app's, or its refusal as text.)
            const answer = p.docs.slice(mark.docs).filter((one) => one.label === entry.app && one.top).at(-1);
            const page200 = (answer?.status === 200 || answer?.status === 304) && doc.page && !doc.raw;
            return { ...here, is: "not", rests: true, words: page200 ? "[the app's page is drawn at its own address, and not under Home]" : `[the app's own address was ${answer ? `answered ${answer.status}` : "asked with no answer heard"}] ${doc.begins}`, doc };
        }
        return { ...here, is: "not", rests: true, words: `[the tab stands at ${ours(host) ? `${labelOf(host)}${fileOf(page)}` : "a page outside the network"}]${doc?.begins ? ` ${doc.begins}` : ""}`, doc };
    }
    const h = await homeLook(page, entry.app);
    if (!h) return { ...here, is: "wait", rests: false, words: "[Home's page could not be asked]" };
    here.bar = h.bar;
    here.name = h.here;
    if (h.ask) return { ...here, is: "asks", rests: true, whose: "a window of Home's over the app, with the asked app's own page in it", words: `${h.ask.who} / ${h.ask.why}` };
    if (h.background || h.signed) return { ...here, is: "asks", rests: true, whose: "a sheet of Home's own over the stage", words: h.background || h.signed };
    if (h.note) {
        const leaves = h.note.presses.some((one) => ["key-round", "continue"].includes(one.does));
        return { ...here, is: leaves ? "asks" : "not", rests: true, whose: "Home's own note over the app's place", words: `${h.note.words}${pressesSaid(h.note.presses)}` };
    }
    if (h.carried) {
        const words = `${h.carried.said}${h.carried.why ? ` ${h.carried.why}` : ""}`;
        // (Pressed already: Home writes the account's list and goes on by itself. Until it has, nothing is concluded.)
        if (added) return { ...here, is: "wait", rests: false, words: `${words} [after "${added}" was pressed]`, listed: true };
        if (!h.carried.add) return { ...here, is: "not", rests: true, words: `${words} [Home's line offers no press that adds it]`, listed: true };
        if (!h.carried.add.off) return { ...here, is: "add", rests: false, words, press: h.carried.add.label, listed: true };
        // (Off: the line came up a moment ago and takes no press yet, or Home says beside it why not now, which can be
        // that her apps are still loading. No last word: waited out to the limit, and told as it stood then.)
        return { ...here, is: "wait", rests: false, words: `${words} ["${h.carried.add.label}" is off]`, listed: true };
    }
    if (h.lead) {
        // (A press of the line that is off: Home is asking again by itself, and the line is not its last word.)
        if (h.lead.presses.some((one) => one.off)) return { ...here, is: "wait", rests: false, words: `${h.lead.line}${pressesSaid(h.lead.presses)}` };
        return { ...here, is: "not", rests: true, words: `${h.lead.line}${pressesSaid(h.lead.presses)}`, lead: h.lead.presses.some((one) => one.does === "link") ? "page" : h.lead.presses.length ? "unasked" : "none" };
    }
    if (h.frame && !h.frame.waiting && h.frame.on && h.frame.drawn && !h.frame.inert && where === "home") {
        const doc = await docLook(app.view() ?? page);
        if (!doc || !doc.complete || doc.chars === 0) return { ...here, is: "wait", rests: false, words: "[Home's frame of the app is shown, and nothing is drawn in it]", doc };
        // (The answer of the frame's own document: the last one a frame asked of the app's host for this app's row.)
        const answer = p.docs.slice(mark.docs).filter((one) => one.label === entry.app && !one.top).at(-1);
        // (304: the app's host said the browser's kept copy of its 200 stands. Told beside the line.)
        if ((answer?.status === 200 || answer?.status === 304) && doc.page && !doc.raw) return { ...here, is: "open", rests: false, words: doc.heading || doc.begins, doc, answer };
        return { ...here, is: "not", rests: true, words: `[the frame's document was ${answer ? `answered ${answer.status}` : "asked with no answer heard"}${doc.page && !doc.raw ? "" : ", and is no page"}] ${doc.begins}`, doc, answer };
    }
    if (h.frame) return { ...here, is: "wait", rests: false, words: `[Home's frame of the app is made and ${h.frame.waiting ? "not shown: its page has not announced itself" : h.frame.inert ? "takes no press" : "not in front"}]` };
    if (h.opening) return { ...here, is: "wait", rests: false, words: h.opening };
    if (h.welcome) return { ...here, is: "not", rests: true, words: h.welcome };
    if (h.unreached) return { ...here, is: "not", rests: true, words: h.unreached };
    // (Home's first page with no word about the app is how Home stands while it asks the store and the chain about
    // it: no last word, and waited out to the limit.)
    if (h.desktop) return { ...here, is: "wait", rests: false, words: "[Home's own first page, with no word about the app]" };
    return { ...here, is: "wait", rests: false, words: "[Home's bar over an empty stage]" };
};

// ------------------------------------------------------------ one app, one row
const marksOf = (p) => ({ hosts: p.hosts.length, refused: p.refused.length, failed: p.failed.length, docs: p.docs.length, errors: p.errors.length });
const refusedSaid = (one) => `${one.method} ${one.label || "<network>"}${plain(one.file, 80)} ${one.status}${one.words ? ` ${plain(one.words, 40)}` : ""}`;
/** Where each fixed name of an app was seen in its row, and whether the row is not open BECAUSE OF A NAME: said only where the screen's own words or the first failed answer carry it. */
const namesOf = (p, entry, mark, words, open) => {
    const fixed = NAMES.get(entry.app) ?? [];
    if (!fixed.length) return { said: "", because: "", by: "" };
    const hosts = p.hosts.slice(mark.hosts);
    const refused = p.refused.slice(mark.refused);
    const errors = p.errors.slice(mark.errors);
    const seen = [];
    for (const name of fixed) {
        const at = [];
        const statuses = [...new Set(hosts.filter((one) => one.label === name).map((one) => one.status))];
        if (statuses.length) at.push(`request, ${statuses.join("/")}`);
        if (refused.some((one) => one.label !== name && (carries(one.file, name) || carries(one.words, name)))) at.push("a failed answer's line");
        if (errors.some((one) => carries(one, name))) at.push("a console error's first line");
        if (carries(words, name)) at.push("the words on the screen");
        if (at.length) seen.push(`${name} (${at.join("; ")})`);
    }
    let because = "";
    let by = "";
    if (!open) {
        const first = refused[0];
        because = fixed.find((name) => carries(words, name)) ?? "";
        by = because ? "the screen's words" : "";
        if (!because && first) {
            because = fixed.find((name) => first.label === name || carries(first.file, name) || carries(first.words, name)) ?? "";
            by = because ? "the first failed answer" : "";
        }
    }
    return { said: `seen: ${seen.join(", ") || "none"} (of ${fixed.join(", ")})`, because, by };
};
/** The same words for every app that was told the same: the app's own account, and Home's name for it, written <app>. */
const groupWords = (words, entry, name) => {
    let out = wholly(String(words), entry.app, "<app>");
    if (name && name.length >= 3 && name !== entry.app) out = out.split(name).join("<app>");
    return plain(out, 300);
};
/**
 * ONE APP: its address typed, and the screen looked at until it amounts to something: the app's page (at two looks
 * running), a screen that stays as it is for 3 s, or 60 s. The store's page of it, with Home's line and a press that
 * can be pressed, is answered once, by that press, and the app is given 60 s again.
 */
const walkOne = async (p, entry) => {
    const page = p.page;
    const app = appIn(page, entry.app, root);
    const typed = BY === "home" ? `${S}://${HOME}/@${entry.app}${entry.path}` : `${S}://${entry.app}.${root}${entry.path}`;
    const mark = marksOf(p);
    const began = Date.now();
    const gone = await typeAddress(page, typed);
    let end = began + OPEN_MS;
    let added = "";
    let listed = false;
    let open = 0;
    let rest = { key: "", since: 0 };
    let now;
    let limit = false;
    for (;;) {
        now = await lookAt(p, app, entry, mark, added);
        listed ||= now.listed === true;
        if (now.is === "open") {
            open += 1;
            if (open >= 2) break;
        } else open = 0;
        if (now.is === "add" && !added) {
            // (The one press of Home's line, whatever it reads: its words are told.)
            const press = page.locator("#carried-add").first();
            if (await press.click({ timeout: 5000 }).then(() => true, () => false)) {
                added = now.press || "[a press with no words]";
                end = Date.now() + OPEN_MS;
                rest = { key: "", since: 0 };
                continue;
            }
        }
        if (now.rests) {
            const key = `${now.is}|${now.words}`;
            if (key !== rest.key) rest = { key, since: Date.now() };
            else if (Date.now() - rest.since >= REST_MS) break;
        } else rest = { key: "", since: 0 };
        if (Date.now() > end) {
            limit = true;
            break;
        }
        await page.waitForTimeout(LOOK_MS);
    }
    const seconds = ((Date.now() - began) / 1000).toFixed(1);
    const isOpen = now.is === "open";
    const result = isOpen ? (added ? "OPENS AFTER ADD" : "OPENS") : now.is === "asks" ? "ASKS SOMETHING" : "DOES NOT OPEN";
    const words = isOpen ? now.words : `${now.words || "[nothing a person reads]"}${limit ? ` [so it stood when the ${OPEN_MS / 1000} s were over]` : ""}`;
    const refused = p.refused.slice(mark.refused);
    const errors = p.errors.slice(mark.errors);
    const failed = p.failed.slice(mark.failed);
    const fixed = namesOf(p, entry, mark, words, isOpen);
    const at = app.at();
    const told = [
        `decided after ${seconds} s${limit ? ` (the limit of ${OPEN_MS / 1000} s ended the wait)` : ""}`,
        ...(gone ? [`the browser said of the address: ${gone}`] : []),
        ...(added ? [`the store's page stood in between and "${added}" was pressed`] : []),
        ...(isOpen ? [`its document was answered ${now.answer?.status}${now.answer?.status === 304 ? " (the browser's kept copy of its 200 stands)" : ""}; its first heading: ${now.doc?.heading ? `"${plain(now.doc.heading, 100)}"` : "none"}; a main region with text: ${now.doc?.main ? "yes" : "no"}`] : []),
        ...(now.is === "asks" ? [`whose page: ${now.whose}`] : []),
        `answers of 400 and above: ${refused.length}${refused.length ? `, the first ${refusedSaid(refused[0])}` : ""}`,
        ...(failed.length ? [`requests that failed outright: ${failed.length}, the first to ${failed[0].label || "<network>"} (${plain(failed[0].why, 60)})`] : []),
        `console errors: ${errors.length}${errors.length ? `, the first "${plain(errors[0], 200)}"` : ""}`,
        `the app's document: ${now.where === "home" ? "in Home's frame" : now.where === "tab" ? "the tab itself" : "not in this tab"}${at ? `, at ${plain(`${at.pathname}${at.search ? "?<a query>" : ""}`, 100)}` : ""}`,
        ...(now.bar ? [`Home's bar says: "${plain(now.bar, 200)}"`] : []),
        ...(fixed.said ? [fixed.said] : []),
        ...(fixed.because ? [`BECAUSE OF A NAME: ${fixed.because}, by ${fixed.by}`] : []),
        // (A question's page can be the vault's own, in a window of Home's: it is told in words and never pictured.)
        ...(isOpen ? [] : [`a picture: ${now.is === "asks" ? "none (a question is told in words, and not pictured)" : await picture(p, entry.app)}`]),
    ];
    console.log(`${entry.app.padEnd(14)} ${result}${isOpen ? "" : `: ${plain(words, 400)}`}\n${" ".repeat(15)}told: ${told.join("; ")}`);
    return { app: entry.app, result, open: isOpen, added: !!added, listed, lead: now.lead ?? "", key: isOpen ? "" : groupWords(words, entry, now.name), because: fixed.because, by: fixed.by, first: refused[0] ? refusedSaid(refused[0]) : "" };
};

// ------------------------------------------------------------ a pass, and its end
/** A pass: the gate before, every app in the list's order, the gate after, and the plants. */
const walkPass = async (p, title) => {
    console.log(`\n${title}`);
    const seen = { rows: [], gate: true, void: false, plants: { due: 0, red: 0 } };
    const gate = async (when) => {
        const read = await homeRead(p);
        try {
            homeHolds(read, "the account");
            console.log(`G1 ok    ${when}: Home is <A>'s (its dock, its account control and its session name her)`);
        } catch (e) {
            seen.gate = false;
            console.log(`G1 FAIL  ${when}: ${reason(e)}`);
        }
        return read;
    };
    const before = await gate("before the first app");
    if (!seen.gate) return seen;
    for (const entry of APPS) seen.rows.push(await walkOne(p, entry));
    if (PLANTS) {
        seen.plants.due = 2;
        const row = await walkOne(p, { app: PLANT_APP, path: "/" });
        if (row.open) {
            seen.void = true;
            console.log(`plant p1 HELD: the row of an account no chain has reads ${row.result}: THIS PASS'S COUNT IS VOID`);
        } else {
            seen.plants.red += 1;
            console.log(`plant p1 red as planted: the row of an account no chain has reads ${row.result}, and the screen said: ${row.key}`);
        }
        try {
            homeHolds(before, "nobody");
            console.log("plant p2 HELD: G1's check took Home for nobody's over the reading it held as hers");
        } catch (e) {
            seen.plants.red += 1;
            console.log(`plant p2 red as planted: ${reason(e)}`);
        }
    }
    await gate("after the last app");
    return seen;
};
/** The end of a pass: its three counts, and the apps that are not open by what the screen said: first those because of a fixed name, then Home's own line for an address it frames nothing for, then every other. */
const endOf = (title, seen) => {
    const rows = seen.rows;
    const open = rows.filter((row) => row.open);
    const asks = rows.filter((row) => row.result === "ASKS SOMETHING");
    const not = rows.filter((row) => row.result === "DOES NOT OPEN");
    const closed = rows.filter((row) => !row.open);
    console.log(`\n${title}: ${open.length} of ${rows.length} OPEN UNDER HOME (of those, ${open.filter((row) => row.added).length} after Add)`);
    console.log(`${asks.length} ASK SOMETHING`);
    console.log(`${not.length} DO NOT OPEN`);
    console.log(`${closed.filter((row) => row.because).length} of the not-open are because of a fixed name`);
    const groups = new Map();
    for (const row of closed) {
        const kind = row.because ? 0 : row.lead ? 1 : 2;
        const key = `${kind}|${row.because ? `BECAUSE OF A NAME: ${row.because} | ` : ""}${row.key}`;
        groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    for (const [key, group] of [...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        console.log(`  ${group.length} app${group.length > 1 ? "s" : ""}: ${key.slice(2)}`);
        for (const row of group) console.log(`      ${row.app} (${row.result})${row.because ? `, by ${row.by}` : ""}; its first failed answer: ${row.first || "none"}`);
    }
    return open.length;
};

// ------------------------------------------------------------ between the passes: the store lists them
/**
 * THE STORE'S OWN WORD ABOUT AN ACCOUNT, read as a person reads it: the store's page of the app, in Home, shows the
 * app (AppStore ui src/components/app-view.tsx: `[data-testid="app-page"]` with the account in `data-app`), or says
 * "<account> is not in the store." (src/app.tsx, `[data-testid="not-in-store"]`: said only once the store has
 * ANSWERED that it lists no such app; a read that failed is not that answer). "listed", "not listed", or "" where
 * the page said neither within its time.
 */
const storeSays = async (p, account) => {
    const store = appIn(p.page, STORE, root);
    await typeAddress(p.page, `${S}://${HOME}/@${STORE}/app/${account}`);
    const said = await until(
        p.page,
        () => {
            const view = store.where() === "home" ? store.view() : undefined;
            return view?.evaluate((name) => {
                const seen = (el) => !!el && el.getClientRects().length > 0;
                const page = document.querySelector('[data-testid="app-page"]');
                if (seen(page) && page.getAttribute("data-app") === name) return "listed";
                const none = document.querySelector('[data-testid="not-in-store"]');
                return seen(none) && (none.innerText ?? "").replace(/\s+/g, " ").trim() === `${name} is not in the store.` ? "not listed" : "";
            }, account);
        },
        STORE_MS,
    );
    return said || "";
};
/**
 * EACH APP LISTS ITSELF IN THE STORE: `appstore.list(folder, name, line, category)`, sent AS THE APP'S OWN ACCOUNT
 * over the chain's socket (AppStore service src/lib.rs `list`: the sender is who gets listed; refused, with its
 * reason, for an account with no site, a folder that is not there, or words the store does not take). It is sent by
 * the command line's own `files list <the app's built folder> --sender <account>`, which reads the folder's
 * profile.json for the name, the line and the category, and holds the folder to what the account has deployed. SENT:
 * every app with a built folder that the store does not list yet. An app the store lists already is left alone; one
 * with no built folder is not sent; one of which neither the store's page nor pass one tells is not sent. One app's
 * refusal is that app's line, and the rest go on.
 */
const listInStore = async (p, rows) => {
    console.log("\nBETWEEN THE PASSES, a step of this program's and no person's: each app with a built folder that the store does not list yet is listed by its own account (the command line's `files list <its built folder> --sender <account>`, which sends `appstore.list` over the chain's socket). Nothing is added to anybody's list.");
    console.log(`  LISTED ALREADY is the store's own word, read as a person reads it: its page of the app in Home (home.<network>/@${STORE}/app/<account>) shows the app, or says "<account> is not in the store."; where that page says neither within ${STORE_MS / 1000} s, pass one's row decides (Home puts the store's page up only for an app the store lists, and gives its line with "Open it" only once the store said it lists no such app); where neither tells, the app is not sent.`);
    const took = [];
    const refused = [];
    const already = [];
    for (const entry of APPS) {
        const say = (what) => console.log(`  ${entry.app.padEnd(14)} ${what}`);
        const built = path.join(BUILT, entry.app);
        if (!fs.statSync(built, { throwIfNoEntry: false })?.isDirectory()) {
            say("not sent: it has no built folder");
            continue;
        }
        const row = rows.find((one) => one.app === entry.app);
        const word = await storeSays(p, entry.app);
        const listed = word ? word === "listed" : row?.listed ? true : row?.lead === "page" ? false : undefined;
        const by = word ? "the store's page" : "pass one's row";
        if (listed === undefined) {
            say(`not sent: neither the store's page (in ${STORE_MS / 1000} s) nor pass one's row told whether the store lists it`);
            continue;
        }
        if (listed) {
            already.push(entry.app);
            say(`left alone: the store lists it already (by ${by})`);
            continue;
        }
        try {
            tool.P(["files", "list", built, "--sender", entry.app]);
            took.push(entry.app);
            say(`taken (not listed before, by ${by}), with the words of its built folder's profile.json`);
        } catch (e) {
            refused.push(entry.app);
            say(`REFUSED (not listed before, by ${by}): ${plain(String(e?.message ?? e).replace(/\s+/g, " "), 400)}`);
        }
    }
    return { took, sent: took.length + refused.length, already };
};

// ------------------------------------------------------------ the walk
const began = Date.now();
console.log(`every-app-opens.mjs: ${APPS.length} apps of <network>, by ${BY === "home" ? "Home's own address of each (home.<network>/@<account><path>)" : "each app's own address (<account>.<network><path>)"}; the walk types an address only where a person would follow a link: Home's first page, and that one address an app (its own step between the passes reads the store's page of an app at Home's address of it); passes: ${PASSES}; fixed names told for ${NAMES.size} apps${UNCHECKED ? "; CERTIFICATE ERRORS ARE IGNORED (CHAIN_TRUST=unchecked)" : ""}${PLANTS ? "; with the plants" : ""}`);
const noResult = async (why) => {
    console.log(`NO RESULT: ${why}`);
    await browser?.close().catch(() => {});
    process.exit(2);
};
let key;
try {
    key = await makePerson();
    console.log("THE PERSON: one account, written <A>, was made over the chain's socket with a key made in this run");
} catch (e) {
    await noResult(`the person's account was not made: ${reason(e)}`);
}
browser = await chromium.launch({ executablePath: exe, headless: true });
const a = await visitor();
try {
    const did = await signIn(a, key);
    console.log(`SIGNED IN, by: ${did.map((one) => plain(one, 120)).join("; ")}`);
} catch (e) {
    await noResult(`she did not sign in: ${reason(e)}`);
}
const ends = [];
let one;
let two;
let store;
if (PASSES !== "2") {
    one = await walkPass(a, "PASS ONE, AS IT STANDS");
    if (one.gate) ends.push(["AS IT STANDS", one]);
}
if (PASSES !== "1" && (!one || one.gate)) {
    store = await listInStore(a, one ? one.rows : []);
    two = await walkPass(a, "PASS TWO, WITH THE STORE LISTING THEM");
    if (two.gate) ends.push(["WITH THE STORE LISTING THEM", two]);
}
const counts = new Map();
for (const [title, seen] of ends) counts.set(title, endOf(title, seen));
const passes = [one, two].filter(Boolean);
const gates = passes.every((seen) => seen.gate);
const voided = passes.some((seen) => seen.void);
const due = passes.reduce((sum, seen) => sum + seen.plants.due, 0);
const red = passes.reduce((sum, seen) => sum + seen.plants.red, 0);
console.log("");
if (one?.gate) console.log(`as it stands: ${counts.get("AS IT STANDS")} of ${APPS.length} open under Home`);
if (store) console.log(`listed in the store: ${store.took.length} of the ${store.sent} sent were taken; ${store.already.length} were listed already and left alone`);
if (two?.gate) console.log(`with the store listing them: ${counts.get("WITH THE STORE LISTING THEM")} of ${APPS.length} open under Home (of those, ${two.rows.filter((row) => row.open && row.added).length} after the person's Add)`);
if (PLANTS) console.log(`plants: ${red} of ${due} red as planted`);
console.log(`the walk's own clock: ${((Date.now() - began) / 1000).toFixed(1)} s from its first act to this line`);
await browser.close().catch(() => {});
if (!gates) {
    console.log("NO RESULT: Home was not <A>'s at a gate; a row of that pass can be a signed-out screen.");
    process.exit(2);
}
if (voided) {
    console.log("THE COUNT IS VOID: the row of an account no chain has read as open.");
    process.exit(1);
}
console.log(`the count stands${UNCHECKED ? " (certificate errors were ignored)" : ""}${PLANTS && red !== due ? "; NOT EVERY PLANT WAS RED" : ""}`);
process.exit(PLANTS && red !== due ? 1 : 0);

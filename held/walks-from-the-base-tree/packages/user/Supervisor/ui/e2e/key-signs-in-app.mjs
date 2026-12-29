// A TRANSACTION SIGNED IN THE BROWSER WITH A KEY-FILE ACCOUNT'S KEY, AND TAKEN BY THE NODE. A claim names the code that
// checks it by the hash of that code, all 32 bytes (gofractally/psibase#3275; doc/consensus/claims.md): the account's
// auth plugin forms the claim inside the signing, the Supervisor's host holds what leaves to the hashes it reads from
// the network and from the account's record (Supervisor ui src/host/key-ids.ts, consent.ts `whyNotSigned`), and the
// node checks the claim before any action runs. This walk is one sign-in and one press of "Save", and holds what the
// browser sent and what the node answered.
//
//   PSIBASE_HOST=<host> PSIBASE_CA=<the directory of the CA the node's certificate is under> \
//   KEY_ACCOUNT=<an account held by a key file> KEY_FILE=<the file of its private key> node key-signs-in-app.mjs <port>
//   (key-account-chain.mjs beside this file makes such a chain and such an account, and gives the walk all four;
//   its WALK names this file.)
//
// THE BROWSER is Chromium as it is: the vault's frame under any page sees the vault's own storage, so the key the
// sign-in page hands the vault is the key the vault's frame under an app's page signs with, and the sign-in does not
// go by the vault's own page.
//
// THE ACCOUNT is held by a key file, which the sign-in page takes ("Sign in with a key file"): the visitor has no
// passkey for it, makes one of their own on the way, and pastes the key. No key that a passkey makes signs here.
//
// THE ACTION is the Profile page's "Save" with a display name typed: ONE transaction of the profiles service's own
// actions, sent as the account from the app's own page, which the host signs unasked (consent.ts, OWN). An account
// that has named no provider is offered the node the page is served from, and its first save publishes that in the
// same transaction (Profiles ui src/page.ts `whatChanged`): so the transaction may hold more actions than one.
//
// THE PROFILE PAGE IS OPENED AS A PERSON OPENS IT: Home's account menu, "Profile". Where that menu has no such entry
// the walk says what the menu has and asks for the page at its own address, where the sign-in page asks which account
// the app is to see ("Continue as ..."), which is pressed once. NOTHING IS PRESSED ON A PAGE OF THE VAULT'S on either
// way: a screen of its that waits for a press is read, said, and ends the walk there.
//
// WHAT IT HOLDS, from what the browser itself said of its requests and from what its pages show:
//   THE WAY IN       the sign-in by key file, up to the key handed in; where the tab comes to rest is said
//   HOME             the tab rests at Home, whose session and whose dock name the account
//   THE ACTION       between the press of "Save" and the page's answer the browser makes exactly one POST to the
//                    transact service's /push_transaction, from a frame of the supervisor's host, answered 200
//   THE NODE'S WORD  that answer says the transaction is applied in a block: its outcome, its level, the block's number
//   THE SAME BYTES   the id the node answers is the SHA-256 of the transaction as it left the browser
//   THE PAGE         "Saved", and the card shows the name that was typed, no longer marked as being saved
//   THE CLAIM'S FORM the body reads with the tree's own reader of a transaction (CommonApi common-lib src/
//                    transaction-bytes.ts, which takes a claim of the 32-byte form and no other): one claim, one proof
//   THE CLAIM'S CODE the hash that claim names is, byte for byte, the hash of one entry of the list of key checkers
//                    the browser itself asked the node for (GET /common/checkers; common-lib src/checkers.ts), and is
//                    not 32 zero bytes
//   LOADED AGAIN     the Profile page loaded again shows the name that was typed
// SAID, NOT HELD: the body of the sign-in's own POST to /login, by the same reader (a login is a signed transaction
// with the same claim, which the node exchanges for a session); and a read of the profile from a page of the app's host
// that runs no script.
//
// WHAT IT KEEPS OF A REQUEST: its place among the window's doings, its host, the page that asked, a status. Of a
// transaction's bytes: COUNTS AND LENGTHS (actions, claims, proofs, the length of the key and of the signature), the
// hash of code its claim names and its id, both to be compared and neither printed. The bytes themselves are written
// to no file and are in no picture; a key's and a signature's bytes are read into nothing. Of the node's answer to a
// push: its outcome, its level, its block's number, its id (compared), the words of a refusal. OF THE ANSWER TO A
// LOGIN ITS STATUS AND NOTHING ELSE: its body is the session's token. Of an address the tab goes to: its host, its
// file and the NAMES of what its query carries. Never a form's token, a header, a cookie's value or a value of an
// address's query. THE KEY FILE'S TEXT is said to the library as it is read (signin-lib.mjs `secretRead`), so no line
// this process writes holds it; while it is on the page no picture is taken and a failure reads none of the page's
// text but the words of the elements named below, which never hold it.
import fs from "node:fs";
import { accountNumber } from "../../../../shared-ui/lib/account-codec.ts";
import { readCheckers } from "../../../CommonApi/common/packages/common-lib/src/checkers.ts";
import { readSignedTransaction, readTransaction, transactionId } from "../../../CommonApi/common/packages/common-lib/src/transaction-bytes.ts";

// BEFORE signin-lib.mjs IS LOADED (loading it starts the browser): a run that was not told its account ends here.
const K = process.env.KEY_ACCOUNT;
const keyFile = process.env.KEY_FILE;
if (!K || !keyFile || !fs.existsSync(keyFile)) {
    console.error("key-signs-in-app.mjs: KEY_ACCOUNT names an account held by a key file and KEY_FILE the file of its private key (key-account-chain.mjs gives both). Nothing was walked.");
    process.exit(2);
}
const { S, T, accounts, check, done, noSecretOn, person, prompts, root, secretOn, secretRead, sessionSub, step, welcome } = await import("./signin-lib.mjs");
const key = fs.readFileSync(keyFile, "utf8").trim();
secretRead(key);

const ROUTE = "/common/accept-session";
const ENTER = "/common/enter";
const PUSH = "/push_transaction";
const LOGIN = "/login";
const CHECKERS = "/common/checkers";
const APP = "profiles";
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const HOME = `home.${root}`;
const TRANSACT = `transact.${root}`;
const PROFILES = `${APP}.${root}`;
/** The display name the walk types. */
const SHOWN = "Alice";
/** What an app's entering page says where the visitor is signed in and the key did not come (CommonApi, the entering page's script). */
const SENTENCE = "You are signed in, but this browser did not get your key for this app, so nothing can be sent from it yet.";
/** How long the tab is given to come to rest once the key is handed in. */
const REST_MS = 90000;
/** How long Home's account menu is given to show its "Profile" (the menu lists it once the chain has said which apps are the network's). */
const MENU_MS = 20000;
/** How long the Profile page is given to be drawn for the account. */
const VIEW_MS = 60000;
/** How long the page is given to answer a press of "Save". */
const ANSWER_MS = 60000;
/** A page as the walk names it: the app's name and the file, with nothing of the address's query. */
const pageName = (host, file) => `${host.split(".")[0]}${file}`;
/**
 * Words of a page or of the node, for a line: the account written <account> and the network's host <host>, a long run
 * of letters and digits (an id, a hash, a key) written as that, and cut.
 */
const plain = (text, most = 200) =>
    String(text ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .split(K)
        .join("<account>")
        .split(root)
        .join("<host>")
        .split(root.split(":")[0])
        .join("<host>")
        .replace(/[0-9A-Za-z+/=_-]{40,}/g, "<a long value>")
        .slice(0, most);
const reason = (e) => plain(String(e?.message ?? e).split("\n")[0], 160);
/** A name a page gives for who is signed in, for a line. */
const who = (name) => (name === K ? "the account" : name === undefined || name === null ? "nobody" : `another name ("${plain(String(name), 40)}")`);

accounts({ K });
const a = await person("A", true);

// ------------------------------------------------------------ what the window did, in the order it did it
/** The place of each thing heard: one count for the tab's pages, the requests kept and their answers. */
let place = 0;
/** The tab's pages: { at, host, file, names }. `names`: what the address's query carries, by name; never a value. */
const road = [];
/** Every POST to the route that takes a session, to any host: { at, host, how, from, status, failed }. */
const posts = [];
/** Every POST to /login: { at, host, from, read, status, failed }. Of its answer the status alone. */
const logins = [];
/** Every POST to /push_transaction: { at, host, from, wait, read, status, reply, failed }. */
const pushes = [];
/** Every GET for the list of key checkers: { at, host, status, hashes, unread, failed }. */
const lists = [];
/** The window's requests by count: asked, ended whole, failed, and the failed by their reason. */
const count = { asked: 0, ended: 0, failed: 0, why: new Map() };
const asked = new Map();
const ours = (host) => host === root || host.endsWith(`.${root}`);
const numberOf = { account: accountNumber(K), app: accountNumber(APP), roots: accountNumber("key-roots") };
/**
 * What the tree's reader says of a packed signed transaction: counts and lengths, the hash of code its first claim
 * names and the transaction's id (both kept to be compared, neither printed). Nothing of a key or a signature but
 * its length.
 */
const readBody = async (body) => {
    const said = { length: body?.length ?? 0, outer: false, inner: false, why: "" };
    if (!body) return { ...said, why: "the browser gave the walk no body" };
    let signed;
    try {
        signed = readSignedTransaction(new Uint8Array(body));
        said.outer = true;
        said.proofs = signed.proofs.length;
        said.proofLength = signed.proofs[0]?.length;
        said.id = Buffer.from(await transactionId(signed.transaction)).toString("hex");
    } catch (e) {
        return { ...said, why: reason(e) };
    }
    try {
        const transaction = readTransaction(signed.transaction);
        said.inner = true;
        said.actions = transaction.actions.length;
        said.byAccount = transaction.actions.filter((action) => action.sender === numberOf.account).length;
        said.ofApp = transaction.actions.filter((action) => action.service === numberOf.app).length;
        said.ofRoots = transaction.actions.filter((action) => action.service === numberOf.roots).length;
        said.claims = transaction.claims.length;
        said.verifier = transaction.claims[0]?.verifier;
        said.keyLength = transaction.claims[0]?.rawData.length;
    } catch (e) {
        said.why = reason(e);
    }
    return said;
};
/** The page that asked for a request, by its host and file; where no frame did, said so. */
const sender = (r) => {
    try {
        const at = new URL(r.frame().url());
        return { host: at.host, file: at.pathname, top: r.frame().parentFrame() === null };
    } catch {
        return { host: "(no frame)", file: "", top: false };
    }
};
/** An ear: what it throws ends nothing, and is said. */
const ear = (hear) => (heard) => void Promise.resolve().then(() => hear(heard)).catch((e) => console.log(`     (not heard: ${reason(e)})`));
a.page.on("framenavigated", ear((frame) => {
    if (frame !== a.page.mainFrame() || !frame.url().startsWith("https://")) return;
    const at = new URL(frame.url());
    road.push({ at: ++place, host: at.host, file: at.pathname, names: [...new Set([...at.searchParams].filter(([, value]) => value !== "").map(([name]) => name))].sort() });
}));
a.context.on("request", ear(async (r) => {
    count.asked++;
    const to = new URL(r.url());
    if (!ours(to.host)) return;
    if (r.method() === "GET" && to.pathname === CHECKERS) {
        const list = { kind: "list", at: ++place, host: to.host };
        lists.push(list);
        return void asked.set(r, list);
    }
    if (r.method() !== "POST") return;
    if (to.pathname === ROUTE) {
        const post = { kind: "post", at: ++place, host: to.host, how: r.resourceType(), from: sender(r) };
        posts.push(post);
        return void asked.set(r, post);
    }
    if (to.pathname !== LOGIN && !to.pathname.endsWith(PUSH)) return;
    const login = to.pathname === LOGIN;
    const entry = { kind: login ? "login" : "push", at: ++place, host: to.host, from: sender(r), ...(login ? {} : { wait: to.searchParams.get("wait_for") }) };
    (login ? logins : pushes).push(entry);
    asked.set(r, entry);
    entry.read = await readBody(r.postDataBuffer());
}));
a.context.on("response", ear(async (answer) => {
    const entry = asked.get(answer.request());
    if (!entry) return;
    entry.status = answer.status();
    entry.answeredAt = ++place;
    if (entry.kind === "push") {
        // The node's reply to a push (Transact/PUSH-LEVELS.md): what it says of the transaction, and nothing else of it.
        try {
            const reply = await answer.json();
            entry.reply = { outcome: reply?.outcome, level: reply?.level, block: reply?.block?.number, id: typeof reply?.id === "string" ? reply.id.toLowerCase() : undefined, error: reply?.error === undefined || reply?.error === null ? "" : typeof reply.error === "string" ? reply.error : JSON.stringify(reply.error), cause: reply?.refusal?.cause };
        } catch (e) {
            entry.reply = { unread: reason(e) };
        }
    } else if (entry.kind === "list") {
        try {
            const bytes = new Uint8Array(await answer.body());
            entry.length = bytes.length;
            if (entry.status === 200) entry.hashes = readCheckers(bytes).map((checker) => checker.codeHash);
        } catch (e) {
            entry.unread = reason(e);
        }
    }
    // (A login's answer is the session's token: its status is all that is taken of it.)
}));
a.context.on("requestfinished", ear(() => void count.ended++));
a.context.on("requestfailed", ear((r) => {
    const why = r.failure()?.errorText ?? "no reason given";
    count.failed++;
    count.why.set(why, (count.why.get(why) ?? 0) + 1);
    const entry = asked.get(r);
    if (entry) entry.failed = why;
}));

const answer = (entry) => entry.status ?? `none (${entry.failed ?? "not answered yet"})`;
const from = (entry) => `${pageName(entry.from.host, entry.from.file)}${entry.from.top ? "" : " in a frame"}`;
const isGrant = (p) => p.host === VAULT && p.file === "/grant.html";
/** Requests by count and by their answers: "3 (200: 2, 401: 1)". */
const tally = (entries) => {
    const by = new Map();
    for (const entry of entries) by.set(String(answer(entry)), (by.get(String(answer(entry))) ?? 0) + 1);
    return `${entries.length}${entries.length ? ` (${[...by].map(([status, n]) => `${status}: ${n}`).join(", ")})` : ""}`;
};
/** The tab's pages in order, each named once where it comes twice in a row; a long road by its two ends and a count. */
const roadSaid = () => {
    const names = road.map((p) => pageName(p.host, p.file)).filter((name, i, all) => name !== all[i - 1]);
    return names.length > 20 ? `${names.slice(0, 12).join(" > ")} > (${names.length - 17} more) > ${names.slice(-5).join(" > ")}` : names.join(" > ");
};
/** How often the tab came to the vault's page on the way in from another page. */
const grantVisits = () => road.filter((p, i) => isGrant(p) && !(i > 0 && isGrant(road[i - 1]))).length;
const countSaid = () => `requests asked ${count.asked}, ended whole ${count.ended}, failed ${count.failed}${count.failed ? ` (${[...count.why].map(([why, n]) => `${why} ${n}`).join(", ")})` : ""}`;
/** Every push and every list heard has its bytes and its answer read, or failed: waited for as a state, with an end. */
const settled = async (ms = 15000) => {
    const end = Date.now() + ms;
    const open = () => pushes.some((push) => !push.read || !(push.reply || push.failed)) || lists.some((list) => !(list.hashes || list.unread || list.failed || (list.status !== undefined && list.status !== 200)));
    while (open() && Date.now() < end) await a.page.waitForTimeout(100);
};
/** The hashes of code the node listed as key checkers, in every answer the browser got. */
const listed = () => lists.flatMap((list) => list.hashes ?? []);
const sameBytes = (x, y) => x.length === y.length && x.every((byte, i) => byte === y[i]);
const among = (hash) => !!hash && listed().some((one) => sameBytes(one, hash));
const yes = (is) => (is ? "yes" : "no");
/** The lists heard, by count; of the last one read, how many entries it has. */
const listsSaid = () => {
    const read = lists.filter((list) => list.hashes);
    return `answers to GET ${CHECKERS} heard: ${tally(lists)}${read.length ? `, the last read one with ${read[read.length - 1].hashes.length} entries of ${read[read.length - 1].length} bytes in all` : ", none read"}`;
};
/** What a body read as, in counts and lengths. */
const bodySaid = (read) =>
    !read
        ? "its body not read"
        : !read.outer
          ? `its body of ${read.length} bytes does not read as a packed signed transaction (${read.why})`
          : `its body of ${read.length} bytes: proofs ${read.proofs}${read.inner ? `, claims ${read.claims}, actions ${read.actions}` : `, and its transaction does not read in the reader's form (${read.why})`}`;
/** One push, for a line: where it went, who asked, what the node answered, what its body read as. */
const pushSaid = (push) => {
    const reply = push.reply;
    const answered = push.failed
        ? `failed (${plain(push.failed, 60)})`
        : push.status === undefined
          ? "not answered"
          : `status ${push.status}${!reply ? "" : reply.unread ? `, its answer not read (${reply.unread})` : `, outcome "${plain(reply.outcome, 24)}", level "${plain(reply.level, 24)}", block ${Number.isInteger(reply.block) ? reply.block : "none"}${reply.error ? `, the node's words: "${plain(reply.error)}"` : ""}${reply.cause ? ` (refused by the ${plain(reply.cause, 24)})` : ""}`}`;
    return `POST ${pageName(push.host, PUSH)}${push.wait ? `?wait_for=${plain(push.wait, 12)}` : ""} from ${from(push)}: ${answered}; ${bodySaid(push.read)}`;
};

/** The press of "Save" and what came of it, once made: { how, view, pressedAt, answer }. */
let action;
/** What the Profile page says beside its button, as last read; for a failure's words. */
let pageSaid = "";
/** What was heard, by count: for a failure's words. */
const heardSaid = () =>
    `pushes heard: ${pushes.length}${pushes.length ? ` [${pushes.slice(0, 3).map(pushSaid).join(" | ")}${pushes.length > 3 ? " | and more" : ""}]` : ""}; ${listsSaid()}; POSTs to ${LOGIN}: ${tally(logins)}; posts to ${ROUTE}: ${tally(posts)}; the tab's visits to the vault's page on the way in: ${grantVisits()}; the Profile page says beside its button: "${plain(pageSaid)}"; ${countSaid()}; the tab's road: ${roadSaid()}`;
/** A step of the walk: where it fails, its words go on with what was heard. */
const hold = (label, body) =>
    step(a, label, async (page) => {
        try {
            return await body(page);
        } catch (e) {
            await settled(3000).catch(() => {});
            throw new Error(`${plain(String(e?.message ?? e).split("\n")[0], 900)}. WHAT WAS HEARD: ${heardSaid()}`);
        }
    });

/** The words of one element a page says a thing with, where it shows; else nothing. */
const wordsOf = async (page, id) => {
    const el = page.locator(`#${id}`).first();
    if (!(await el.isVisible().catch(() => false))) return "";
    return plain((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "", 300);
};
const hostOf = (page) => {
    try {
        return new URL(page.url()).host;
    } catch {
        return "";
    }
};
const fileOf = (page) => {
    try {
        return new URL(page.url()).pathname;
    } catch {
        return "";
    }
};
const atHome = (page) => hostOf(page) === HOME && !fileOf(page).startsWith(ENTER);
const atEntering = (page) => ours(hostOf(page)) && fileOf(page).startsWith(ENTER);
/**
 * Where the tab stands and what its page says, for a failure's words: the words of the elements a page of the vault
 * and the sign-in page say a thing with, and on an entering page its line and its two links; of no field. (Read
 * whether or not a key is on the page: none of these holds one.)
 */
const stood = async (page) => {
    const words = [];
    for (const id of atEntering(page) ? ["status", "again", "on"] : ["title", "lede", "refused-title", "notice", "acct-notice"]) {
        const said = await wordsOf(page, id);
        if (said) words.push(`#${id}: "${said}"`);
    }
    return `the tab stands at ${pageName(hostOf(page), fileOf(page))}; the page says ${words.join("; ") || "nothing in the elements read"}`;
};
/** One look at a page of the vault's: its file, its screen's words, and whether that screen waits for a press. */
const vaultScreen = async (page) => {
    const screen = { file: fileOf(page), title: await wordsOf(page, "title"), lede: await wordsOf(page, "lede"), act: await wordsOf(page, "act"), cancel: await wordsOf(page, "cancel") };
    // (A page that could not be asked is taken as at work.)
    const busy = (await page.locator("#busy:not([hidden])").count().catch(() => 1)) > 0;
    return { ...screen, waits: screen.title !== "" && !busy && (screen.act !== "" || screen.cancel !== "") };
};
const vaultSaid = (screen) =>
    `a screen of ${pageName(VAULT, screen.file)} waits for a press: #title: "${screen.title}"; #lede: "${screen.lede}"; ${screen.act ? `its button (#act): "${screen.act}"` : "no button (#act)"}; ${screen.cancel ? `its way back (#cancel): "${screen.cancel}"` : "no way back (#cancel)"}. The walk pressed neither`;
/** One look at an app's entering page: its line, and its two links where it shows them (it then waits for a press). */
const enteringScreen = async (page) => ({ status: await wordsOf(page, "status"), again: await wordsOf(page, "again"), on: await wordsOf(page, "on") });
const enteringSaid = (screen) => `the entering page of ${pageName(screen.host ?? "", "")} stopped: #status: "${screen.status}"; #again: "${screen.again || "(not shown)"}"; #on: "${screen.on || "(not shown)"}". The walk pressed neither`;
/**
 * Where the tab comes to rest once the key is handed in, with nothing pressed:
 *   `home`      at Home, and still there a moment later;
 *   `entering`  on an entering page while its line says SENTENCE (its line and its two links as read);
 *   `vault`     on a page of the vault's whose screen waits for a press: a title, no spinner, a button; the same at
 *               two looks a second apart;
 *   `nowhere`   none of these within the time.
 */
const comesToRest = async (page) => {
    const end = Date.now() + REST_MS;
    let last;
    let since = 0;
    for (;;) {
        if (atHome(page)) {
            await page.waitForTimeout(400);
            if (atHome(page)) return { home: true };
        } else if (atEntering(page)) {
            last = undefined;
            const screen = await enteringScreen(page);
            if (screen.status === SENTENCE && atEntering(page)) return { entering: { ...screen, host: hostOf(page) } };
        } else if (hostOf(page) === VAULT) {
            const screen = await vaultScreen(page);
            const said = screen.waits ? JSON.stringify(screen) : undefined;
            if (said === undefined || said !== last) {
                last = said;
                since = Date.now();
            } else if (Date.now() - since >= 1000) return { vault: screen };
        } else last = undefined;
        if (Date.now() > end) return { nowhere: true };
        await page.waitForTimeout(300);
    }
};
/** Where the tab came to rest (`comesToRest`). */
let rest;
const restSaid = () => (rest.home ? "at Home" : rest.entering ? `on an entering page, which says that the key did not come` : rest.vault ? `at ${pageName(VAULT, rest.vault.file)}, on a screen that waits for a press` : `nowhere within ${REST_MS / 1000} s`);
/** Who Home says is signed in: its session, and what its dock has (Home ui src/main.ts, `window.__home`). */
const homeSays = async (page) => ({
    session: await sessionSub(a, "home"),
    dock: await page
        .waitForFunction((name) => window.__home?.account === name, K, { timeout: T })
        .then(() => K)
        .catch(() => page.evaluate(() => window.__home?.account ?? null).catch(() => "not read")),
});

// ------------------------------------------------------------ the Profile page
/** The Profile page's own document ("/") in a tab: the tab itself, or a frame of it. */
const profileIn = (tab) =>
    tab.frames().find((frame) => {
        try {
            const at = new URL(frame.url());
            return at.host === PROFILES && at.pathname === "/";
        } catch {
            return false;
        }
    });
/** The Profile page's document in any tab of the window's browser (a press may open it in a tab of its own). */
const profileView = () => a.context.pages().map(profileIn).find(Boolean);
/** What a Profile page shows now (run in the page). */
const snapshot = () => {
    const text = (node) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
    const seen = (node) => !!node && node.getClientRects().length > 0;
    const one = (id) => document.querySelector(`[data-testid="${id}"]`);
    return {
        who: text(document.getElementById("who")),
        banner: seen(document.getElementById("banner")) ? text(document.getElementById("banner")) : "",
        name: text(one("shown-name")),
        saving: seen(one("pending")),
        field: one("display-name")?.value ?? "",
        fieldOff: !!one("display-name")?.disabled,
        saveOff: !!one("save")?.disabled,
        status: text(one("save-status")),
        retry: seen(one("retry")),
    };
};
const drawn = (view) => view.evaluate(snapshot);
const drawnSaid = (d) => (d ? `it says who is signed in: "${plain(d.who, 60)}"; beside its button: "${plain(d.status)}"; its notice: "${plain(d.banner)}"; its field ${d.fieldOff ? "closed" : "open"}, its "Save" ${d.saveOff ? "off" : "on"}${d.retry ? '; it offers "Try again"' : ""}` : "it could not be read");
/**
 * Waits until the Profile page is drawn for the account (its corner names the account and its field is open), with
 * nothing pressed on a page of the vault's or on an entering page. `pressContinue`: on the sign-in page, where it asks
 * which account the app is to see, "Continue as <the account>" is pressed, once. Gives the page's document, or where
 * the tab stopped: a screen of the vault's that waits, an entering page that stopped, or nothing within the time.
 */
const viewUp = async (tab, ms, { pressContinue = false } = {}) => {
    const end = Date.now() + ms;
    let last;
    let since = 0;
    let pressed = false;
    let seen;
    for (;;) {
        const view = profileView();
        if (view) {
            seen = await drawn(view).catch(() => undefined);
            if (seen && seen.who === `@${K}` && !seen.fieldOff) return { view, drawn: seen, pressed };
        }
        if (hostOf(tab) === VAULT) {
            const screen = await vaultScreen(tab);
            const said = screen.waits ? JSON.stringify(screen) : undefined;
            if (said === undefined || said !== last) {
                last = said;
                since = Date.now();
            } else if (Date.now() - since >= 1000) return { vault: screen, pressed };
        } else if (atEntering(tab)) {
            const screen = await enteringScreen(tab);
            const said = screen.again !== "" || screen.on !== "" ? JSON.stringify(screen) : undefined;
            if (said === undefined || said !== last) {
                last = said;
                since = Date.now();
            } else if (Date.now() - since >= 1000) return { entering: { ...screen, host: hostOf(tab) }, pressed };
        } else {
            last = undefined;
            if (pressContinue && !pressed && hostOf(tab) === SUPERVISOR) {
                const row = tab.locator(`#acct-list button:has-text("Continue as ${K}")`).first();
                if (await row.isVisible().catch(() => false)) {
                    await row.click();
                    pressed = true;
                }
            }
        }
        if (Date.now() > end) return { nowhere: true, seen, pressed };
        await tab.waitForTimeout(200);
    }
};
/** Why the Profile page did not come up, for a failure's words. */
const notUpSaid = async (tab, up, ms) =>
    up.vault ? vaultSaid(up.vault) : up.entering ? enteringSaid(up.entering) : `no Profile page was drawn for the account within ${ms / 1000} s; ${await stood(tab)}${up.seen ? `; a Profile page is there, and ${drawnSaid(up.seen)}` : ""}`;
/** Home's account menu, opened, and its "Profile" pressed where it has one. Gives the menu's entries by their labels, and the label pressed. */
const byMenu = async (page) => {
    const me = page.locator("#me").first();
    await me.waitFor({ state: "visible", timeout: T });
    if (!(await page.locator("#panel-me.open").isVisible().catch(() => false))) {
        // (The bar's account button, pressed near its right end, where the menu opens.)
        const box = await me.boundingBox();
        await me.click({ position: { x: Math.max(1, (box?.width ?? 24) - 12), y: (box?.height ?? 24) / 2 } });
    }
    await page.locator("#panel-me.open").waitFor({ state: "visible", timeout: T });
    const entry = page.locator(`#panel-me [data-open="${APP}"]`).first();
    const there = await entry.waitFor({ state: "visible", timeout: MENU_MS }).then(
        () => true,
        () => false,
    );
    const labels = (await page.locator("#panel-me button.item").allInnerTexts().catch(() => [])).map((label) => plain(label, 40));
    if (!there) return { labels };
    const label = plain(await entry.innerText().catch(() => ""), 40);
    await entry.click();
    return { labels, label };
};
/** What the page answers a press of "Save" with: "Saved", other words beside the button, the tab gone elsewhere, or nothing within the time. */
const pageAnswers = async (first) => {
    const end = Date.now() + ANSWER_MS;
    let view = first;
    let saving = false;
    let last;
    for (;;) {
        if (view.isDetached()) view = profileView() ?? view;
        const d = view.isDetached() ? undefined : await drawn(view).catch(() => undefined);
        if (d) {
            last = d;
            saving ||= d.saving;
            pageSaid = d.status;
            if (d.status === "Saved") return { saved: true, view, drawn: d, saving };
            if (d.status !== "") return { said: d.status, view, drawn: d, saving };
        } else if ([SUPERVISOR, VAULT].includes(hostOf(a.page)) || atEntering(a.page)) {
            await a.page.waitForTimeout(600);
            if ([SUPERVISOR, VAULT].includes(hostOf(a.page)) || atEntering(a.page)) return { left: pageName(hostOf(a.page), fileOf(a.page)), view, saving };
        }
        if (Date.now() > end) return { none: true, view, drawn: last, saving };
        await a.page.waitForTimeout(150);
    }
};
/** A read of the profile from a page of the app's host that runs no script, with whatever the browser sends by itself: its status, and whether the name is the one typed. Said, not held. */
const ownRead = async () => {
    const tab = await a.context.newPage();
    try {
        await tab.goto(`${S}://${PROFILES}/common/whoami`, { timeout: 10000 }).catch(() => {});
        const got = await tab.evaluate(
            async (query) => {
                const end = new AbortController();
                const timer = setTimeout(() => end.abort(), 10000);
                try {
                    const reply = await fetch("/graphql", { method: "POST", headers: { "Content-Type": "application/graphql" }, body: query, cache: "no-store", signal: end.signal });
                    return { status: reply.status, text: reply.ok ? await reply.text() : "" };
                } finally {
                    clearTimeout(timer);
                }
            },
            `{ profile(account: "${K}") { displayName } }`,
        );
        if (got.status !== 200) return `answered ${got.status}`;
        let name;
        try {
            name = JSON.parse(got.text)?.data?.profile?.displayName;
        } catch {
            return "answered 200 with what is no answer to the question";
        }
        return `answered 200; its display name is the one typed: ${yes(name === SHOWN)}`;
    } catch (e) {
        return `not read (${reason(e)})`;
    } finally {
        await tab.close().catch(() => {});
    }
};

// ------------------------------------------------------------ the walk
await hold(`THE WAY IN: a signed-out visit to Home ends on Home's welcome, whose "Sign in" leads to the sign-in page; the account is named and this device has no passkey for it; the visitor chooses "Sign in with a key file", a passkey is made for the visitor, and the account's key is pasted and handed in. Nothing is pressed after that until the tab comes to rest, and where it does is said`, async (page) => {
    await page.goto(`${S}://${HOME}/`);
    // (Home's own page is served to a visitor nobody knows: its welcome has the one press that begins a sign-in.)
    await page.waitForSelector('#welcome:not([hidden]) [data-do="sign-in"]', { timeout: T });
    await page.click('#welcome [data-do="sign-in"]');
    await welcome(page);
    check(hostOf(page) === SUPERVISOR, `a signed-out visit to Home ended at ${pageName(hostOf(page), fileOf(page))}`);
    await page.fill("#start-name", K);
    await page.waitForSelector("#btn-create:not([disabled])", { timeout: T });
    await page.click("#btn-create");
    // No passkey on this device: the vault's page says so with a button and a way back.
    await page.waitForSelector("#cancel:not([hidden])", { timeout: T });
    check(hostOf(page) === VAULT, `the passkey is asked for at ${pageName(hostOf(page), fileOf(page))}`);
    await page.click("#cancel");
    await page.waitForSelector("#below button", { timeout: T });
    const offered = (await page.locator("#below button").allTextContents()).join(" / ");
    check(offered.includes("Sign in with a key file"), `offered: ${plain(offered)}`);
    await page.click('#below button:has-text("Sign in with a key file")');
    // A passkey is made for the visitor on the vault's page; then the key is asked for.
    await page.waitForSelector("#import-key", { timeout: 60000 });
    check(prompts(a).create === 1, `passkeys made: ${prompts(a).create}`);
    await page.fill("#import-for", K);
    const button = plain(await page.locator("#import-go").innerText().catch(() => ""), 40);
    secretOn(a);
    await page.fill("#import-key", key);
    await page.click("#import-go");
    rest = await comesToRest(a.page);
    // (The sign-in page's document, where the key was pasted, is gone once the tab is on a page of another host.)
    if (hostOf(a.page) !== SUPERVISOR) noSecretOn(a);
    const asks = prompts(a);
    return `the key was handed in ("${button}"), and the tab came to rest ${restSaid()}; passkeys made ${asks.create}, the passkey asked for ${asks.get} time(s); posts to ${ROUTE}: ${tally(posts)}; the tab's visits to the vault's page on the way in: ${grantVisits()}; POSTs to ${LOGIN}: ${tally(logins)}; ${countSaid()}; the tab's road: ${roadSaid()}`;
});

await hold("HOME, AS THE ACCOUNT: the tab rests at Home, whose session and whose dock name the account", async (page) => {
    if (rest.vault) check(false, `the tab came to rest ${restSaid()}: ${vaultSaid(rest.vault)}`);
    if (rest.entering) check(false, `the tab came to rest ${restSaid()}: ${enteringSaid(rest.entering)}`);
    if (rest.nowhere) check(false, `the tab came to rest ${restSaid()}; ${await stood(page)}`);
    const says = await homeSays(page);
    check(says.session === K, `Home's session names ${who(says.session)}`);
    check(says.dock === K, `Home's dock names ${who(says.dock)}`);
    // (Still there once its dock has said who is signed in: Home sent the tab nowhere else.)
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}`);
    const control = plain((await page.locator("#me").first().innerText({ timeout: 2000 }).catch(() => "")) ?? "", 80);
    return `Home's session and Home's dock name the account; Home's own account control shows "${control}"; POSTs to ${LOGIN} by now: ${tally(logins)}`;
});

await hold(`THE ACTION IS SENT: the Profile page is opened, the display name "${SHOWN}" typed and "Save" pressed; between that press and the page's answer the browser makes exactly one POST to ${pageName(TRANSACT, PUSH)}, from a frame of the supervisor's host, answered 200`, async (page) => {
    // THE PAGE, as a person opens it: Home's account menu. Where the menu has no entry for it, its own address.
    const menu = await byMenu(page);
    let how;
    let up;
    if (menu.label) {
        how = `by Home's account menu, "${menu.label}"`;
        up = await viewUp(page, VIEW_MS);
    } else {
        console.log(`told HOME'S ACCOUNT MENU HAS NO "Profile": its entries are ${menu.labels.map((label) => `"${label}"`).join(", ") || "none"}; the Profile page is asked for at its own address`);
        await page.goto(`${S}://${PROFILES}/`).catch(() => {});
        up = await viewUp(page, VIEW_MS, { pressContinue: true });
        how = `at its own address (Home's account menu has no "Profile")${up.pressed ? ', with "Continue as <account>" pressed on the sign-in page' : ", with nothing pressed on the sign-in page"}`;
    }
    check(up.view, `the Profile page was asked for ${how}, and ${await notUpSaid(page, up, VIEW_MS)}`);
    const view = up.view;
    const tab = view.page();
    const onTheWay = prompts(a);
    const where = view === tab.mainFrame() ? (tab === page ? "the tab's own page" : "a tab of its own") : "a frame of Home's";
    // THE NAME, typed as a person types it; "Save" waits for the page's first read of the profile.
    await view.locator('[data-testid="display-name"]').first().click();
    await tab.keyboard.type(SHOWN, { delay: 10 });
    const ready = await view
        .waitForFunction(() => document.querySelector('[data-testid="save"]')?.disabled === false, undefined, { timeout: T })
        .then(
            () => true,
            () => false,
        );
    const before = await drawn(view).catch(() => undefined);
    pageSaid = before?.status ?? "";
    check(ready, `"Save" stays off with the name typed: of the Profile page, ${drawnSaid(before)}`);
    check(before?.field === SHOWN, `the field holds "${plain(before?.field, 60)}" after "${SHOWN}" was typed`);
    const save = view.locator('[data-testid="save"]').first();
    const label = plain(await save.innerText().catch(() => ""), 40);
    const earlier = pushes.length;
    const pressedAt = ++place;
    await save.click();
    const answered = await pageAnswers(view);
    await settled();
    action = { how, view: answered.view, pressedAt, answer: answered };
    const mine = pushes.filter((push) => push.at > pressedAt);
    const pageNow = answered.saved ? 'the page says "Saved"' : answered.said ? `the page says "${plain(answered.said, 300)}"` : answered.left ? `the tab left for ${answered.left}` : `the page gave no answer within ${ANSWER_MS / 1000} s (${drawnSaid(answered.drawn)})`;
    check(mine.length === 1, `${mine.length} POSTs to ${PUSH} were heard after the press of "${label}"; ${pageNow}`);
    const [push] = mine;
    action.push = push;
    check(push.host === TRANSACT, `the POST went to ${pageName(push.host, PUSH)}`);
    check(push.from.host === SUPERVISOR, `the POST was asked from ${from(push)}`);
    check(push.status === 200, `the POST was answered ${answer(push)}; ${pageNow}`);
    const read = push.read;
    const actions = read?.inner ? `actions ${read.actions} (of the profiles service ${read.ofApp}, of key-roots ${read.ofRoots}, of others ${read.actions - read.ofApp - read.ofRoots}), each sent by the account: ${yes(read.byAccount === read.actions)}` : "its actions not counted (the transaction does not read)";
    return `the Profile page opened ${how}, in ${where}; on the way the passkey was asked for ${onTheWay.get} time(s) and ${onTheWay.create} made; "${label}" pressed; one POST to ${pageName(push.host, PUSH)}${push.wait ? `?wait_for=${plain(push.wait, 12)}` : ""} from ${from(push)}, answered 200; its body ${read?.length ?? 0} bytes; ${actions}; pushes heard before the press: ${earlier}; ${pageNow}${answered.saving ? ', after "Saving…" on the card' : ""}`;
});

await hold('THE NODE\'S WORD: the answer to that POST says the transaction is applied in a block: its outcome is "ok", its level "block" (or "final"), and it names the block by a number above 0', async () => {
    const reply = action.push.reply;
    check(reply && !reply.unread, `the node's answer was not read${reply?.unread ? ` (${reply.unread})` : ""}`);
    check(reply.outcome === "ok", `the node's answer says outcome "${plain(reply.outcome, 24)}", level "${plain(reply.level, 24)}"${reply.error ? `, and its words are: "${plain(reply.error)}"` : ""}${reply.cause ? ` (refused by the ${plain(reply.cause, 24)})` : ""}`);
    check(reply.level === "block" || reply.level === "final", `the node's answer says outcome "ok" at level "${plain(reply.level, 24)}"`);
    check(Number.isInteger(reply.block) && reply.block > 0, `the node's answer names no block (it says ${plain(String(reply.block), 24)})`);
    return `outcome "ok", level "${reply.level}", block ${reply.block}`;
});

await hold("THE SAME BYTES: the id the node answers is the SHA-256 of the transaction as it left the browser", async () => {
    const { read, reply } = action.push;
    check(read?.outer, `the body that left the browser does not read as a packed signed transaction (${read?.why ?? "not read"})`);
    check(typeof reply.id === "string" && /^[0-9a-f]{64}$/.test(reply.id), "the node's answer names no id of 64 hex digits");
    check(reply.id === read.id, "the id the node answers is not the SHA-256 of the transaction's bytes as the walk heard them leave");
    return "the two are the same 32 bytes (compared; not printed)";
});

await hold(`THE PAGE: it says "Saved", and its card shows "${SHOWN}", no longer marked as being saved`, async () => {
    const answered = action.answer;
    check(answered.saved, answered.said ? `the page says "${plain(answered.said, 300)}"` : answered.left ? `the tab left for ${answered.left}` : `the page gave no answer within ${ANSWER_MS / 1000} s`);
    const end = Date.now() + T;
    let d;
    for (;;) {
        d = await drawn(action.view).catch(() => undefined);
        if (d && d.name === SHOWN && !d.saving) break;
        check(Date.now() < end, `the card shows "${plain(d?.name, 60)}"${d?.saving ? ', marked "Saving…"' : ""}; ${drawnSaid(d)}`);
        await a.page.waitForTimeout(150);
    }
    console.log(`told A READ OF THE PROFILE from a page of the app's host that runs no script (the browser's own request; said, not held): ${await ownRead()}`);
    return `"Saved"; the card shows "${SHOWN}"; "Saving…" was seen on the way: ${yes(answered.saving)}`;
});

await hold("THE CLAIM'S FORM: the body that left the browser reads with the tree's reader of a transaction, which takes a claim of the 32-byte form and no other, and holds one claim and one proof", async () => {
    const { read } = action.push;
    check(read?.outer, `the body does not read as a packed signed transaction (${read?.why ?? "not read"})`);
    check(read.inner, `the transaction in the body does not read in the reader's form (${read.why}); proofs ${read.proofs}`);
    check(read.claims === 1 && read.proofs === 1, `the transaction holds ${read.claims} claim(s) and the body ${read.proofs} proof(s)`);
    return `it reads; claims 1, proofs 1; the hash the claim names is ${read.verifier.length} bytes long, the key it carries ${read.keyLength} bytes, the proof ${read.proofLength} bytes; actions ${read.actions}`;
});

await hold(`THE CLAIM'S CODE: the hash the claim names is, byte for byte, the hash of one entry of a list of key checkers the browser itself asked the node for (GET ${CHECKERS}), and is not 32 zero bytes`, async () => {
    const { read } = action.push;
    const hash = read?.verifier;
    check(hash, "the claim's hash was not read");
    check(hash.some((byte) => byte !== 0), "the hash the claim names is 32 zero bytes, which name no code");
    check(listed().length !== 0, `no list of key checkers was read: ${listsSaid()}`);
    check(among(hash), `the hash the claim names is the hash of no entry the browser was given: ${listsSaid()}`);
    const read200 = lists.filter((list) => list.hashes);
    return `it is one of the ${read200[read200.length - 1].hashes.length} entries: yes; ${listsSaid()}, asked from ${[...new Set(lists.map((list) => list.host.split(".")[0]))].join(", ")}'s host`;
});
// THE SIGN-IN'S OWN CLAIM, said and not held: a login is a signed transaction the node exchanges for a session. Of
// its answer nothing was read but the status.
console.log(
    `told THE LOGIN: POSTs to ${LOGIN}: ${tally(logins)}${logins
        .slice(0, 3)
        .map((login, i) => `; the ${["first", "second", "third"][i]}, to ${pageName(login.host, LOGIN)} from ${from(login)}: ${bodySaid(login.read)}${login.read?.inner ? `, the hash its claim names ${login.read.verifier ? `${login.read.verifier.length} bytes long and among the entries heard: ${yes(among(login.read.verifier))}` : "not there"}` : ""}`)
        .join("")}${logins.length > 3 ? "; the rest not said" : ""} (said, not held; of each answer the status alone was taken)`,
);

await hold(`LOADED AGAIN: the Profile page, loaded again, shows "${SHOWN}" on its card`, async () => {
    const tab = action.view.page();
    await tab.reload().catch(() => {});
    // (Where the page stands in Home's frame, Home is what is loaded again, at the app's address in it, and shows the app again by itself.)
    const up = await viewUp(tab, VIEW_MS);
    check(up.view, `after the reload ${await notUpSaid(tab, up, VIEW_MS)}`);
    const end = Date.now() + T;
    let d;
    for (;;) {
        d = await drawn(up.view).catch(() => undefined);
        pageSaid = d?.status ?? pageSaid;
        if (d && d.name === SHOWN) break;
        check(Date.now() < end, `after the reload the card shows "${plain(d?.name, 60)}"; ${drawnSaid(d)}`);
        await tab.waitForTimeout(200);
    }
    const asks = prompts(a);
    return `the card shows "${SHOWN}"${d.saving ? ', marked "Saving…"' : ""}; the field holds it: ${yes(d.field === SHOWN)}; the passkey was asked for ${asks.get} time(s) after the reload; pushes heard after the reload: ${pushes.filter((push) => push.at > action.pressedAt).length - 1}`;
});

await done("(a key-file account in a browser whose vault frames see the vault's own storage: the key the key file brought signs in the app; no key a passkey makes signs in this walk)");

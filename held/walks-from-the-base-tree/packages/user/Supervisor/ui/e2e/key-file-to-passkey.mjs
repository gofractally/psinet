// THE TRANSACTION THE SIGN-IN PAGE PACKS ITSELF, SIGNED WITH AN ACCOUNT'S OWNER KEY AND TAKEN BY THE NODE; and, after it,
// A TRANSACTION SIGNED WITH A KEY THE PASSKEY MAKES. A claim names the code that checks it by the hash of that code,
// all 32 bytes (gofractally/psibase#3275; doc/consensus/claims.md). Two packers in the browser write such a claim: the
// plugins', whose transaction the vault signs (key-signs-in-app.mjs beside this file walks that one with a key file's
// key), and the sign-in page's own (Supervisor ui src/sign-in/owner-tx.ts), which writes the header, the action, the
// claim and the outer record with the shared library's packer and takes the claim's verifier from THE ACCOUNT'S
// RECORD: the checker the record holds beside the owner key (src/stored-checker.ts). This walk takes the one road to
// that packer an account held by a key file has: the accounts' page's "Change it to your passkey", where the key file
// signs once more, as owner, an auth-sig `setActive` that gives the visitor's passkey the account's signing key.
//
//   PSIBASE_HOST=<host> PSIBASE_CA=<the directory of the CA the node's certificate is under> \
//   KEY_ACCOUNT=<an account held by a key file> KEY_FILE=<the file of its private key> node key-file-to-passkey.mjs <port>
//   (key-account-chain.mjs beside this file makes such a chain and such an account, and gives the walk all four;
//   its WALK names this file. The account's one key is its owner key and its signing key, as the command-line
//   client's `create -k` makes it.)
//
// THE BROWSER is Chromium as it is: the vault's frame under any page sees the vault's own storage.
//
// THE ROAD. The sign-in by key file, to Home. Then the accounts' page AT ITS OWN ADDRESS (the sign-in page's manage
// step, in the tab), which says of the account "Imported from a key file" and offers "Change it to your passkey".
// HOME'S "Account & keys" SHOWS THE SAME STEP INSIDE THE DOCK'S FRAME, AND THAT ROAD IS NOT WALKED HERE. The press
// asks for the passkey FIRST, on the vault's page (the passkey this browser last used: the one made on the way in),
// and then draws the form: the owner key is pasted, "Change to my passkey" pressed. The page reads the record, has
// the vault derive the passkey's next signing key, packs and signs the transaction and posts it; then it signs the
// account in with the passkey's key and goes into Home. Last, the Profile page's "Save" from Home: a transaction the
// plugins pack and the vault signs with the key the passkey makes.
//
// ON THE VAULT'S PAGE THE WALK PRESSES ONE THING AT MOST: the button "Use your passkey", once, and only where the
// page waits on it for that passkey (a browser that wants the person's touch first: the page then offers the press).
// Its words are printed before the press. Every other screen of the vault's that waits is read, said, and ends the
// walk there. A screen whose button is a form's own (a password's or a secret key's: off, with the reason beside it,
// while its field holds none) is such a screen: the button's words, whether it is off and the line beside it are
// read, and the walk types nothing into that form and presses nothing of it.
//
// WHAT IT HOLDS, from what the browser itself said of its requests, from the Supervisor's own record of what it
// sent, and from what its pages show:
//   THE WAY IN          the sign-in by key file, up to the key handed in; where the tab comes to rest is said
//   HOME                the tab rests at Home, whose session and whose dock name the account
//   THE FORM            the accounts' page says "Imported from a key file" and offers the change; the passkey is
//                       confirmed on the vault's page; the form "Change it to your passkey" stands
//   THE PAGE'S PUSH     between the press of "Change to my passkey" and the tab's rest the browser makes exactly one
//                       POST to the transact service's /push_transaction, from the sign-in page itself (the tab's
//                       own page, no frame), answered 200
//   THE NODE'S WORD     that answer says the transaction is applied in a block
//   THE SAME BYTES      the id the node answers is the SHA-256 of the transaction in the bytes read
//   THE CLAIM'S FORM    the bytes read with the tree's own reader of a transaction: one claim, one proof
//   THE CLAIM'S CODE    the hash that claim names is, byte for byte, the hash of one entry of the list of key
//                       checkers (GET /common/checkers), and is not 32 zero bytes. The page took it from the
//                       account's record: that the record's hash is one the chain lists is what this line says
//   HOME, AFTER         the tab rests at Home as the account: the sign-in after the change is the passkey's key's
//   THE ACCOUNTS' PAGE  opened again, it draws the account and no longer says "Imported from a key file"
//   THE PASSKEY'S KEY SIGNS IN THE APP, three times held: the Profile page's "Save" makes exactly one POST to
//                       /push_transaction from a frame of the supervisor's host, answered 200 and applied in a
//                       block, and the page says "Saved"; its body reads with one claim and one proof, the claim's
//                       hash among the listed checkers; and THE PUBLIC KEY THAT CLAIM CARRIES IS NOT THE KEY FILE'S:
//                       not the one the owner transaction's claim carries, nor the first sign-in's. A save that went
//                       through under the key file's key fails there
//   HOME'S DESK, BY THE CHAIN'S ID, three lines. A network's host name can come to stand for another chain, so Home
//                       files what it keeps on a device by the chain's id (Home ui src/by-network.ts): an item's own
//                       name, `@`, the id's 64 hex letters; a load that does not have the id reads nothing kept and
//                       keeps nothing.
//     THE NAME          with the Profile page opened (an app opened is an app the desk holds open), Home's origin
//                       keeps an item named home.desk.v1@<the id the node answers GET /common/chainid with at Home's
//                       host>, and no item of a name Home files by network under the plain name or another id
//     READ BACK         Home's page loaded anew at its own first address, which names no app: the item is still
//                       there, and Home's own record for a test (`window.__home`) names the Profile app among those
//                       its desk holds open, with no app in front. THE PAGE'S OWN ACCOUNT OF ITS DESK, NOT A CONTROL
//                       IN VIEW: nothing Home draws shows which apps its desk holds open (its panel of open apps
//                       lists the frames of this load, and an address that names an app shows it, desk or none).
//                       Where the page as built has no such record, the item alone is held and the line says so
//     ASKED OF THE NODE among the requests of Home's own page at least one GET /common/chainid at Home's host is
//                       answered 200, one of them after that new load began; and the browser says of none of them
//                       that it served it from a cache of its own (where its protocol reports them for the tab)
// SAID, NOT HELD: the account's record before and after, by a read of the walk's own; every sign-in's own POST to
// /login by the same reader, and whether the later one's claim carries another key than the first's; the row of the
// Supervisor's own record for the page's push; whether the last transaction's claim carries the key of the last
// sign-in, and the owner transaction's the key of the first; and, of the chain's head a signer reads before it signs,
// what the browser asked for in the whole walk: the
// file of the head's reader (the page library's entry as a host serves it, /common/tapos.js, or a file of a page's own
// build named after that entry: a page built with the library inside it asks for no served one) and the head itself
// (GET /common/tapos/head), by the page that asked and the answer's status, and where they stand before each push;
// and every POST of a path ending /login in the order heard, by the page that asked and the answer's status, with the
// two pushes' statuses beside them: the two doors at which the node asks an account's auth service for a browser;
// and every GET of /common/chainid in the whole walk, by the host asked and the page that asked, with what the
// browser's protocol says began each of the tab's (a script, or a document itself as a preload link does).
//
// THE BYTES OF THE PAGE'S PUSH. The page posts them as a Blob, and a browser may hand a listener no bytes of such a
// body. They are read FROM THE REQUEST where the browser gives them, ELSE FROM THE SUPERVISOR'S OWN ROW of what it
// sent (`signedLog.rows` in the supervisor's frame, which that frame hands a test: src/host-entry.ts; the page notes
// the bytes before the request, src/host/signed-log.ts). THE LINE SAYS WHICH. What ties a row to what the node took
// is the id: the node answers the SHA-256 of the transaction it was sent. ONE question is put in the supervisor's
// frame, for that row, and nothing else is read there.
//
// THE LIST OF CHECKERS is the browser's own GET where one was heard (when, the line says); with none heard, the walk
// asks for the list once itself, from a page of the supervisor's host that runs no script, and says that it did.
//
// WHAT IT KEEPS OF A REQUEST: its place among the window's doings, its host, the page that asked, a status. Of a
// transaction's bytes: COUNTS AND LENGTHS (actions, claims, proofs, the length of the key and of the signature), and
// three things to be compared and never printed: the hash of code its claim names, its id, and a SHA-256 of its
// claim's key and of the whole body (two transactions carry the same key where those are the same). The bytes are
// written to no file and are in no picture. Of the node's answer to a push: its outcome, its level, its block's
// number, its id (compared), the words of a refusal. OF THE ANSWER TO A LOGIN ITS STATUS AND NOTHING ELSE: its body is
// the session's token. Of an address the tab goes to: its host, its file and the NAMES of what its query carries.
// Of an answer to GET /common/chainid: its status, and the id it carries, compared and never printed. Of what Home's
// origin keeps on the device: THE NAMES of its items, never a value; a name is printed only where it is the dock's
// own (it begins "home."), with the id written as that. Of what the browser's protocol reports of a request for the
// id: its host, what began it, its status and whether a cache served it; no header and no body.
// Never a form's token, a header, a cookie's value or a value of an address's query. THE KEY FILE'S TEXT is said to
// the library as it is read (signin-lib.mjs `secretRead`), so no line this process writes holds it. WHILE THE TAB IS
// ON THE SIGN-IN PAGE'S FORMS OR ON THE ACCOUNTS' PAGE (which draws the account's keys) no picture is taken and a
// failure reads none of the page's text but the words of the elements named below, which hold no key.
import { createHash } from "node:crypto";
import fs from "node:fs";
import { accountNumber } from "../../../../shared-ui/lib/account-codec.ts";
import { readCheckers } from "../../../CommonApi/common/packages/common-lib/src/checkers.ts";
import { readSignedTransaction, readTransaction, transactionId } from "../../../CommonApi/common/packages/common-lib/src/transaction-bytes.ts";

// BEFORE signin-lib.mjs IS LOADED (loading it starts the browser): a run that was not told its account ends here.
const K = process.env.KEY_ACCOUNT;
const keyFile = process.env.KEY_FILE;
if (!K || !keyFile || !fs.existsSync(keyFile)) {
    console.error("key-file-to-passkey.mjs: KEY_ACCOUNT names an account held by a key file and KEY_FILE the file of its private key (key-account-chain.mjs gives both). Nothing was walked.");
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
/** Where every node answers the head a signer reads. */
const HEAD = "/common/tapos/head";
/** The page library's entry that reads that head, as a host serves it. */
const READER = "/common/tapos.js";
/** A script named after that entry: the served one, and the file a page's own build makes of the entry where the library is built into the page. */
const READER_FILE = /\/tapos[^/]*\.js$/;
/** A page every host serves that runs no script: where the walk's own reads are asked from. */
const WHOAMI = "/common/whoami";
/** Where every host answers the chain's id: its 32 bytes as 64 hex letters, a JSON text. */
const CHAIN_ID = "/common/chainid";
/** The name Home keeps its desks under on a device, before the chain's id is put to it (Home ui src/desk.ts `STORE_KEY`; the id is put to it by src/by-network.ts `filedName`). */
const DESK = "home.desk.v1";
/**
 * The names Home files by network on a device, each as it is before the id is put to it: those it keeps one item of,
 * and the beginnings of those it keeps one of for an account (Home ui src/by-network.ts says which; the names are in
 * src/desk.ts, src/grid.ts and src/pwa-core.ts).
 */
const FILED = [DESK, "home.icons.v1", "home.grid.start.v1", "home.pwa.last"];
const FILED_FOR_ACCOUNT = ["home.settings.v1.", "home.allowed.gone.v1.", "home.asks.gone.v1."];
const APP = "profiles";
const AUTH = "auth-sig";
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const HOME = `home.${root}`;
const TRANSACT = `transact.${root}`;
const PROFILES = `${APP}.${root}`;
/** The accounts' page at its own address: the sign-in page's manage step for the account, on the way back to Home. */
const MANAGE = `${S}://${SUPERVISOR}/sign-in.html?${new URLSearchParams({ step: "manage", app: "home", path: "/", account: K })}`;
/** What the accounts' page says of an account whose key was brought in from a key file, and the action it offers (Supervisor ui src/sign-in/manage.ts). */
const IMPORTED = "Imported from a key file";
const CHANGE = "Change it to your passkey";
/** The form's button (src/sign-in/account.ts). */
const CHANGE_GO = "Change to my passkey";
/** The one button of the vault's page the walk may press, once: what that page offers where the browser wants a touch before a passkey is asked for (Vault ui src/passkey/page.ts). */
const PASSKEY_BUTTON = "Use your passkey";
/** The display name the walk types. */
const SHOWN = "Alice";
/** What an app's entering page says where the visitor is signed in and the key did not come (CommonApi, the entering page's script). */
const SENTENCE = "You are signed in, but this browser did not get your key for this app, so nothing can be sent from it yet.";
/** How long the tab is given to come to rest once a key is handed in. */
const REST_MS = 90000;
/** How long the passkey's confirming and the form's drawing are given. */
const FORM_MS = 60000;
/** How long Home's account menu is given to show its "Profile". */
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
const who = (name) => (name === K ? "the account" : name === undefined || name === null || name === "" ? "nobody" : `another name ("${plain(String(name), 40)}")`);
const yes = (is) => (is ? "yes" : "no");
/** A mark of bytes, to be compared and never printed: two are the same bytes where their marks are the same. */
const markOf = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** A chain's id as a name carries it: its 64 hex letters, small (Home ui src/by-network.ts `chainIdOf`). Anything else is no id. */
const idOf = (said) => (typeof said === "string" && /^[0-9a-fA-F]{64}$/.test(said) ? said.toLowerCase() : undefined);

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
/** Every GET for the list of key checkers: { at, host, own, status, hashes, unread, failed }. `own`: asked by the walk itself. */
const lists = [];
/** Every GET for a script named after the entry that reads the head: { at, host, file, served, from, status, failed }. `served`: the library's own file at its fixed address. */
const readers = [];
/** Every GET for the chain's head: { at, host, from, status, failed }. Of its answer the status alone. */
const heads = [];
/** Every GET for the chain's id: { at, host, from, own, status, worker, said, failed }. `own`: asked by the walk itself. `worker`: the page's service worker answered it. `said`: the id the answer carried, small; compared, never printed. */
const ids = [];
/** Every POST of a path that ends as the sign-in's does and is not the sign-in's own: { at, host, file, from, status, failed }. Nothing of it is read. */
const otherLogins = [];
/** The window's requests by count: asked, ended whole, failed, and the failed by their reason. */
const count = { asked: 0, ended: 0, failed: 0, why: new Map() };
const asked = new Map();
const ours = (host) => host === root || host.endsWith(`.${root}`);
const numberOf = { account: accountNumber(K), app: accountNumber(APP), roots: accountNumber("key-roots"), auth: accountNumber(AUTH) };
/**
 * What the tree's reader says of a packed signed transaction: counts and lengths, and what is kept to be compared and
 * never printed (the hash of code its first claim names, the transaction's id, a mark of its claim's key and of the
 * whole of it). Nothing of a key or a signature but its length.
 */
const readBody = async (body) => {
    const said = { length: body?.length ?? 0, outer: false, inner: false, why: "" };
    if (!body || body.length === 0) return { ...said, why: "the browser gave the walk no body" };
    said.mark = markOf(body);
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
        said.ofAuth = transaction.actions.filter((action) => action.service === numberOf.auth).length;
        said.claims = transaction.claims.length;
        said.verifier = transaction.claims[0]?.verifier;
        said.keyLength = transaction.claims[0]?.rawData.length;
        said.keyMark = transaction.claims[0] ? markOf(transaction.claims[0].rawData) : undefined;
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
        // (The walk's own asking is from a page that runs no script: the browser's pages never ask from there.)
        const list = { kind: "list", at: ++place, host: to.host, own: sender(r).file === WHOAMI };
        lists.push(list);
        return void asked.set(r, list);
    }
    if (r.method() === "GET" && to.pathname === CHAIN_ID) {
        // (The walk's own asking is from a page that runs no script: the browser's pages never ask from there.)
        const asker = sender(r);
        const id = { kind: "chain-id", at: ++place, host: to.host, from: asker, own: asker.file === WHOAMI };
        ids.push(id);
        return void asked.set(r, id);
    }
    if (r.method() === "GET" && (to.pathname === HEAD || READER_FILE.test(to.pathname))) {
        // (Who asked, and the answer's status: nothing of either answer is read, and no line holds on them.)
        const entry = to.pathname === HEAD ? { kind: "head", at: ++place, host: to.host, from: sender(r) } : { kind: "reader", at: ++place, host: to.host, file: to.pathname, served: to.pathname.endsWith(READER), from: sender(r) };
        (entry.kind === "head" ? heads : readers).push(entry);
        return void asked.set(r, entry);
    }
    if (r.method() !== "POST") return;
    if (to.pathname === ROUTE) {
        const post = { kind: "post", at: ++place, host: to.host, how: r.resourceType(), from: sender(r) };
        posts.push(post);
        return void asked.set(r, post);
    }
    if (to.pathname !== LOGIN && to.pathname.endsWith(LOGIN)) {
        // (Kept for the line that says every POST of a path ending as the sign-in's does: who asked, and the status.)
        const other = { kind: "other-login", at: ++place, host: to.host, file: to.pathname, from: sender(r) };
        otherLogins.push(other);
        return void asked.set(r, other);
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
    } else if (entry.kind === "chain-id") {
        // (The id is the chain's public name: kept to be compared, never printed. An answer whose body the browser no longer holds is left unread.)
        entry.worker = typeof answer.fromServiceWorker === "function" ? answer.fromServiceWorker() : undefined;
        try {
            entry.said = idOf(await answer.json());
        } catch {
            entry.said = undefined;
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

// ------------------------------------------------------------ what the browser's protocol says of the tab's askings for the chain's id
// The request events above do not say WHAT BEGAN a request, nor whether the browser served it from a cache of its
// own. Its debugging protocol does, for the tab: of each GET of /common/chainid a page of the tab makes, the host,
// what began it (`initiator`: "script" where a script asked; "parser" or "preload" where a document asked by itself,
// as a preload link does), the answer's status, and whether the disk's cache, the memory's or a prefetch's served it.
// ONLY THE TAB IS LISTENED TO: a page of the walk's own is not, and a frame the browser runs apart from the tab's
// page may not be; the lines say how many requests it reported. Nothing else of a request or an answer is kept.
/** By the protocol's id of the request: { at, host, initiator, status, disk, memory, prefetch, worker }. */
const wire = new Map();
/** Why the protocol's listener is not there, where it could not be set up. */
let wireWhy = "";
try {
    const net = await a.context.newCDPSession(a.page);
    net.on("Network.requestWillBeSent", ear((sent) => {
        let to;
        try {
            to = new URL(sent.request.url);
        } catch {
            return;
        }
        if (sent.request.method !== "GET" || !ours(to.host) || to.pathname !== CHAIN_ID) return;
        wire.set(sent.requestId, { at: ++place, host: to.host, initiator: String(sent.initiator?.type ?? "not said") });
    }));
    net.on("Network.responseReceived", ear((got) => {
        const entry = wire.get(got.requestId);
        if (!entry) return;
        entry.status = got.response?.status;
        entry.disk = got.response?.fromDiskCache === true;
        entry.prefetch = got.response?.fromPrefetchCache === true;
        entry.worker = got.response?.fromServiceWorker === true;
    }));
    net.on("Network.requestServedFromCache", ear((served) => {
        const entry = wire.get(served.requestId);
        if (entry) entry.memory = true;
    }));
    await net.send("Network.enable");
} catch (e) {
    wireWhy = reason(e);
}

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
    return names.length > 24 ? `${names.slice(0, 12).join(" > ")} > (${names.length - 21} more) > ${names.slice(-9).join(" > ")}` : names.join(" > ");
};
/** How often the tab came to the vault's page on the way into an app from another page. */
const grantVisits = () => road.filter((p, i) => isGrant(p) && !(i > 0 && isGrant(road[i - 1]))).length;
const countSaid = () => `requests asked ${count.asked}, ended whole ${count.ended}, failed ${count.failed}${count.failed ? ` (${[...count.why].map(([why, n]) => `${why} ${n}`).join(", ")})` : ""}`;
/** Every push and every list heard has its bytes and its answer read, or failed: waited for as a state, with an end. */
const settled = async (ms = 15000) => {
    const end = Date.now() + ms;
    const open = () => pushes.some((push) => !push.read || !(push.reply || push.failed)) || lists.some((list) => !(list.hashes || list.unread || list.failed || (list.status !== undefined && list.status !== 200)));
    while (open() && Date.now() < end) await a.page.waitForTimeout(100);
};
/** The browser's own askings for the list of checkers (not the walk's). */
const heardLists = () => lists.filter((list) => !list.own);
/** The walk's one asking for the list, once made (`ownCheckers`): { status, length, hashes, why }. */
let ownList;
/** The hashes of code the node listed as key checkers: in the browser's own answers, and with none of those read, in the answer to the walk's own asking. */
const listed = () => {
    const heard = heardLists().flatMap((list) => list.hashes ?? []);
    return heard.length ? heard : (ownList?.hashes ?? []);
};
const sameBytes = (x, y) => x.length === y.length && x.every((byte, i) => byte === y[i]);
const among = (hash) => !!hash && listed().some((one) => sameBytes(one, hash));
/** The walk's one asking, for a line: what was asked and from which page, its answer's status and byte count, and where no list was read of it, why. */
const ownSaid = () =>
    !ownList
        ? "not made"
        : `GET ${CHECKERS} from ${pageName(SUPERVISOR, WHOAMI)}: ${ownList.status === undefined ? `not answered (${ownList.why})` : `answered ${ownList.status}, ${ownList.length ?? "no"} bytes${ownList.hashes ? `, read as ${ownList.hashes.length} entries` : `, and no list was read of it (${ownList.why})`}`}`;
/** The lists, for a line: the browser's own askings by count and answer, of the last one read its entries; and the walk's own asking. */
const listsSaid = () => {
    const read = heardLists().filter((list) => list.hashes);
    return `answers to the browser's own GET ${CHECKERS}: ${tally(heardLists())}${read.length ? `, the last read one with ${read[read.length - 1].hashes.length} entries of ${read[read.length - 1].length} bytes in all` : ", none read"}; the walk's own asking for the list: ${ownSaid()}`;
};
/** What a body read as, in counts and lengths. */
const bodySaid = (read) =>
    !read
        ? "its body not read"
        : !read.outer
          ? read.length === 0
              ? "the browser gave the walk no body of it"
              : `its body of ${read.length} bytes does not read as a packed signed transaction (${read.why})`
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
const ORDER = ["first", "second", "third", "fourth"];
/** Every sign-in's own POST to /login, for a line: of each its request by the reader, of its answer the status. */
const loginsSaid = () =>
    `POSTs to ${LOGIN}: ${tally(logins)}${logins
        .slice(0, ORDER.length)
        .map((login, i) => {
            const read = login.read;
            const claim = read?.inner ? `, the hash its claim names ${read.verifier ? `${read.verifier.length} bytes long and among the listed checkers: ${yes(among(read.verifier))}` : "not there"}, the key it carries ${read.keyLength} bytes${i > 0 && logins[0].read?.keyMark ? `, the same bytes as the first's: ${yes(read.keyMark === logins[0].read.keyMark)}` : ""}` : "";
            return `; the ${ORDER[i]}, to ${pageName(login.host, LOGIN)} from ${from(login)}: ${bodySaid(read)}${claim}`;
        })
        .join("")}${logins.length > ORDER.length ? "; the rest not said" : ""}`;

/** The page's own push and what came of it, once made: { pressedAt, rest, push, sent, ear, row }. */
let change;
/** The last "Save" and what came of it, once made: { pressedAt, push, answer, view }. */
let saved;
/** What the Profile page says beside its button, as last read; for a failure's words. */
let pageSaid = "";
/** Requests by the page that asked, each page with its count and its answers: "supervisor/sign-in.html: 2 (200: 2)". */
const byPage = (entries) => {
    const pages = new Map();
    for (const entry of entries) pages.set(from(entry), [...(pages.get(from(entry)) ?? []), entry]);
    return [...pages].map(([page, its]) => `${page}: ${tally(its)}`).join("; ");
};
/**
 * THE HEAD'S READER AND THE HEAD, as the browser asked for them: the served file of the reader, a page's own file named
 * after the entry, and the head itself; each by the page that asked and the answer's status, and where they stand
 * before each of the two pushes (of the reader's files how many were asked for before it; of the head how many
 * between the person's press and the push, and whether the last of those was asked by the page that made the push).
 */
const readerSaid = () => {
    const served = readers.filter((reader) => reader.served);
    const own = readers.filter((reader) => !reader.served);
    const two = [
        [`"${CHANGE_GO}"`, "the sign-in page's push", change],
        ['"Save"', "the Profile page's push", saved],
    ];
    const before = (entries) => two.map(([, push, did]) => `before ${push}: ${did?.push ? entries.filter((entry) => entry.at < did.push.at).length : "that push was not heard"}`).join(", ");
    const samePage = (x, y) => x.host === y.host && x.file === y.file && x.top === y.top;
    const between = two
        .map(([press, push, did]) => {
            if (!did?.push) return `between ${press} and ${push}: that push was not heard`;
            const its = heads.filter((head) => head.at > did.pressedAt && head.at < did.push.at);
            const last = its[its.length - 1];
            return `between ${press} and ${push}: ${its.length}${last ? `, the last of them from ${from(last)}, answered ${answer(last)}, asked by the page that then made the push: ${yes(samePage(last.from, did.push.from))}` : ""}`;
        })
        .join("; ");
    const files = [...new Set(own.map((reader) => plain(pageName(reader.host, reader.file), 80)))];
    return `GETs of a path ending ${READER} (the page library's entry as a host serves it): ${served.length}${served.length ? ` [${byPage(served)}], ${before(served)}` : ", so none before either push"}. GETs of another script named tapos* (by its name alone: the file a page's own build makes of that entry): ${own.length}${own.length ? ` [${byPage(own)}], the files: ${files.join(", ")}; ${before(own)}` : ""}. GETs of ${HEAD}: ${heads.length}${heads.length ? ` [${byPage(heads)}]` : ""}; ${between}`;
};
/**
 * THE TWO DOORS AT WHICH THE NODE ASKS AN ACCOUNT'S AUTH SERVICE FOR A BROWSER, as the browser used them: every POST of
 * a path ending /login, in the order heard (where it went, the page that asked, the answer's status), and their count
 * by page; and beside them the two pushes, each with the status the walk holds and how many of those POSTs were heard
 * before it.
 */
const doorsSaid = () => {
    const all = [...logins.map((login) => ({ ...login, file: LOGIN })), ...otherLogins].sort((x, y) => x.at - y.at);
    const each = all.map((post, i) => `${i + 1}. to ${plain(pageName(post.host, post.file), 60)} from ${from(post)}, answered ${answer(post)}`).join("; ");
    const two = [
        ["the sign-in page's push", change?.push],
        ["the Profile page's push", saved?.push],
    ];
    const pushed = two.map(([name, push]) => `${name}: ${push ? `answered ${answer(push)}, with ${all.filter((post) => post.at < push.at).length} of those POSTs heard before it` : "not heard"}`).join("; ");
    return `POSTs of a path ending ${LOGIN}: ${all.length}${all.length ? ` [${byPage(all)}]; in the order heard: ${each}` : ""}. The two POSTs to a path ending ${PUSH} the walk holds, beside them: ${pushed}; POSTs to a path ending ${PUSH} in all: ${tally(pushes)}`;
};
/** These lines are said once, where the walk ends: after its last step, or with the step that failed. */
let readerTold = false;
const tellReader = () => {
    if (readerTold) return;
    readerTold = true;
    console.log(`told THE HEAD'S READER AND THE HEAD, as the browser asked for them in the whole walk (said, not held; who asked and the answer's status, nothing of an answer read): ${readerSaid()}`);
    console.log(`told THE SIGN-INS AND THE PUSHES, as the browser made them in the whole walk (said, not held; who asked and the answer's status, nothing of an answer read for this line): ${doorsSaid()}`);
};
/** What was heard, by count: for a failure's words. */
const heardSaid = () =>
    `pushes heard: ${pushes.length}${pushes.length ? ` [${pushes.slice(0, 4).map(pushSaid).join(" | ")}${pushes.length > 4 ? " | and more" : ""}]` : ""}; ${listsSaid()}; POSTs to ${LOGIN}: ${tally(logins)}; posts to ${ROUTE}: ${tally(posts)}; GETs of ${CHAIN_ID}: ${tally(ids)}; the tab's visits to the vault's page on the way into an app: ${grantVisits()}; the Profile page says beside its button: "${plain(pageSaid)}"; ${countSaid()}; the tab's road: ${roadSaid()}`;
/** A step of the walk: where it fails, its words go on with what was heard. */
const hold = (label, body) =>
    step(a, label, async (page) => {
        try {
            return await body(page);
        } catch (e) {
            await settled(3000).catch(() => {});
            // (A walk that ends here says the lines of the walk's end here: the head and the two doors are what a failed sign-in or push is first asked about.)
            tellReader();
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
 * and the sign-in page say a thing with (a title, a line under it, a notice, of each view; and of the vault's forms,
 * whose page has no notice of its own, the line beside the button that says why it is off), and on an entering page
 * its line and its two links; of no field, and nothing of the accounts' page's body, which draws the account's keys.
 */
const stood = async (page) => {
    const words = [];
    for (const id of atEntering(page) ? ["status", "again", "on"] : ["title", "lede", "notice", "fb-why", "pw-why", "sk-why", "acct-title", "acct-lede", "acct-notice", "mg-title", "mg-notice", "working-title", "working-detail", "done-detail", "refused-title"]) {
        const said = await wordsOf(page, id);
        if (said) words.push(`#${id}: "${said}"`);
    }
    return `the tab stands at ${pageName(hostOf(page), fileOf(page))}; the page says ${words.join("; ") || "nothing in the elements read"}`;
};
/**
 * The buttons of the vault's forms that take a password or a secret key, each with the line beside it (Vault ui
 * src/passkey/secret-key.ts `gatedForm`): such a button is off (`aria-disabled`) while its field holds none, and the
 * line says why. The walk types into none of these forms and presses none of these buttons.
 */
const GATED = [
    ["fb-go", "fb-why"],
    ["pw-go", "pw-why"],
    ["sk-go", "sk-why"],
];
/** One look at a page of the vault's: its file, its screen's words, and whether that screen waits for a press. */
const vaultScreen = async (page) => {
    const screen = { file: fileOf(page), title: await wordsOf(page, "title"), lede: await wordsOf(page, "lede"), act: await wordsOf(page, "act"), cancel: await wordsOf(page, "cancel"), form: "" };
    // (A form's own button, where one shows: its words, whether it is off, and the line beside it. It holds no key.)
    for (const [go, why] of GATED) {
        const words = await wordsOf(page, go);
        if (!words) continue;
        const off = (await page.locator(`#${go}`).first().getAttribute("aria-disabled", { timeout: 1000 }).catch(() => null)) === "true";
        screen.form = `#${go}: "${words}", ${off ? "off" : "on"}; beside it (#${why}): "${await wordsOf(page, why)}"`;
        break;
    }
    // (A page that could not be asked is taken as at work.)
    const busy = (await page.locator("#busy:not([hidden])").count().catch(() => 1)) > 0;
    return { ...screen, waits: screen.title !== "" && !busy && (screen.act !== "" || screen.cancel !== "" || screen.form !== "") };
};
const screenSaid = (screen) =>
    `#title: "${screen.title}"; #lede: "${screen.lede}"; ${screen.act ? `its button (#act): "${screen.act}"` : "no button (#act)"}; ${screen.cancel ? `its way back (#cancel): "${screen.cancel}"` : "no way back (#cancel)"}${screen.form ? `; a form's button, ${screen.form}` : ""}`;
const vaultSaid = (screen, pressed = 0) => `a screen of ${pageName(VAULT, screen.file)} waits for a press: ${screenSaid(screen)}. ${pressed ? `The walk had pressed "${PASSKEY_BUTTON}" once before it, and pressed nothing here` : "The walk pressed nothing"}`;
/** One look at an app's entering page: its line, and its two links where it shows them (it then waits for a press). */
const enteringScreen = async (page) => ({ status: await wordsOf(page, "status"), again: await wordsOf(page, "again"), on: await wordsOf(page, "on") });
const enteringSaid = (screen) => `the entering page of ${pageName(screen.host ?? "", "")} stopped: #status: "${screen.status}"; #again: "${screen.again || "(not shown)"}"; #on: "${screen.on || "(not shown)"}". The walk pressed neither`;
/**
 * Where the tab comes to rest once a key is handed in, with nothing pressed:
 *   `home`      at Home, and still there a moment later;
 *   `entering`  on an entering page while its line says SENTENCE (its line and its two links as read);
 *   `vault`     on a page of the vault's whose screen waits for a press, the same at two looks a second apart;
 *   `notice`    on the sign-in page, whose account step stands with a notice, the same at two looks a second apart;
 *   `nowhere`   none of these within the time.
 */
const comesToRest = async (page) => {
    const end = Date.now() + REST_MS;
    let last;
    let since = 0;
    /** One look that waits: the same words at two looks a second apart are a rest. */
    const same = (said) => {
        if (said === undefined || said !== last) {
            last = said;
            since = Date.now();
            return false;
        }
        return Date.now() - since >= 1000;
    };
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
            if (same(screen.waits ? `vault ${JSON.stringify(screen)}` : undefined)) return { vault: screen };
        } else if (hostOf(page) === SUPERVISOR) {
            const words = await wordsOf(page, "acct-notice");
            if (same(words ? `notice ${words}` : undefined)) return { notice: words };
        } else last = undefined;
        if (Date.now() > end) return { nowhere: true };
        await page.waitForTimeout(300);
    }
};
const restSaid = (rest) =>
    rest.home ? "at Home" : rest.entering ? "on an entering page, which says that the key did not come" : rest.vault ? `at ${pageName(VAULT, rest.vault.file)}, on a screen that waits for a press` : rest.notice ? `on the sign-in page, whose form stands with the notice "${rest.notice}"` : `nowhere within ${REST_MS / 1000} s`;
/** Why the tab is not at Home, for a failure's words. */
const notHomeSaid = async (page, rest) => (rest.vault ? vaultSaid(rest.vault) : rest.entering ? enteringSaid(rest.entering) : await stood(page));
/** Where the tab came to rest on the way in (`comesToRest`). */
let rest;
/** Who Home says is signed in: its session, and what its dock has (Home ui src/main.ts, `window.__home`). */
const homeSays = async (page) => ({
    session: await sessionSub(a, "home"),
    dock: await page
        .waitForFunction((name) => window.__home?.account === name, K, { timeout: T })
        .then(() => K)
        .catch(() => page.evaluate(() => window.__home?.account ?? null).catch(() => "not read")),
});

// ------------------------------------------------------------ the walk's own reads
/** A question of the walk's own, asked from a page of `host` that runs no script, with whatever the browser sends by itself. */
const fromOwnTab = async (host, ask, given) => {
    const tab = await a.context.newPage();
    try {
        await tab.goto(`${S}://${host}${WHOAMI}`, { timeout: 10000 }).catch(() => {});
        return await tab.evaluate(ask, given);
    } finally {
        await tab.close().catch(() => {});
    }
};
/** The account's record as the auth service answers a read of the walk's own: the two numbers of its keys. Said, not held. */
const ownRecord = async () => {
    try {
        const got = await fromOwnTab(
            `${AUTH}.${root}`,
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
            `{ account(name: "${K}") { owner { seq } active { seq } } }`,
        );
        if (got.status !== 200) return `answered ${got.status}`;
        const account = JSON.parse(got.text)?.data?.account;
        const number = (seq) => (/^[0-9]{1,9}$/.test(String(seq)) ? String(seq) : "not a number");
        return account ? `owner key number ${number(account.owner?.seq)}, signing key number ${number(account.active?.seq)}` : "answered 200 with no such account";
    } catch (e) {
        return `not read (${reason(e)})`;
    }
};
/**
 * The list of key checkers, asked by the walk itself, once, from a page of the supervisor's host that runs no script.
 * THE ANSWER'S STATUS AND ITS BODY ARE TAKEN FROM THE ANSWER ITSELF, AND THE TAB STAYS OPEN UNTIL THEY ARE: a tab that
 * closes as the answer's first bytes come leaves its body unread. What came of it is kept (`ownList`).
 */
const ownCheckers = async () => {
    ownList = { why: "the request was not made" };
    const tab = await a.context.newPage();
    try {
        await tab.goto(`${S}://${SUPERVISOR}${WHOAMI}`, { timeout: 10000 }).catch(() => {});
        const isIt = (answer) => {
            try {
                const to = new URL(answer.url());
                return to.host === SUPERVISOR && to.pathname === CHECKERS && answer.request().method() === "GET";
            } catch {
                return false;
            }
        };
        // (Listened for before it is asked; an answer that never comes is said, and ends nothing by itself.)
        const heard = tab.waitForResponse(isIt, { timeout: 15000 }).catch(() => undefined);
        await tab.evaluate(async (path) => void (await (await fetch(path, { cache: "no-store", headers: { Accept: "application/octet-stream" } })).arrayBuffer()), CHECKERS);
        const answer = await heard;
        if (!answer) throw new Error("the page asked, and the walk heard no answer to it");
        ownList = { status: answer.status() };
        const bytes = new Uint8Array(await answer.body());
        ownList.length = bytes.length;
        if (ownList.status !== 200) ownList.why = "its status is not 200";
        else {
            try {
                ownList.hashes = readCheckers(bytes).map((checker) => checker.codeHash);
            } catch (e) {
                ownList.why = `the tree's reader of the list refuses it: ${reason(e)}`;
            }
        }
    } catch (e) {
        ownList.why = reason(e);
    } finally {
        await tab.close().catch(() => {});
    }
};
/** The supervisor's own frame under the tab's page. */
const hostFrame = (page) =>
    page.frames().find((frame) => {
        if (frame === page.mainFrame()) return false;
        try {
            const at = new URL(frame.url());
            return at.host === SUPERVISOR && at.pathname === "/host.html";
        } catch {
            return false;
        }
    });
/**
 * THE SUPERVISOR'S OWN ROW OF THE PAGE'S PUSH: the newest row of the account's that the sign-in page sent with the
 * account's own key (`path` "owner"), as the supervisor's frame hands its rows to a test. One question in that frame.
 * Of the row: its own counts and its node's word; its bytes are read by the tree's reader and kept nowhere.
 */
const ownRow = async (page) => {
    const end = Date.now() + 20000;
    let frame;
    while (!(frame = hostFrame(page)) && Date.now() < end) await page.waitForTimeout(200);
    if (!frame) return { why: "the tab's page has no frame of the supervisor's host" };
    let got;
    try {
        got = await frame.evaluate(async (who) => {
            const until = Date.now() + 15000;
            while (!globalThis.signedLog && Date.now() < until) await new Promise((soon) => setTimeout(soon, 200));
            if (!globalThis.signedLog) return { why: "the supervisor's frame hands out no log of what was sent" };
            const rows = (await globalThis.signedLog.rows(who)).filter((row) => row.path === "owner");
            const row = rows[0];
            return {
                rows: rows.length,
                row: row && { claims: row.claims, proofs: row.proofs, size: row.size, state: row.state, differs: row.differs === true, actions: row.actionCount, status: row.answer?.status, outcome: row.answer?.outcome, level: row.answer?.level, bytes: row.bytes ? Array.from(row.bytes) : undefined },
            };
        }, K);
    } catch (e) {
        return { why: `the supervisor's frame did not answer (${reason(e)})` };
    }
    if (got.why) return { why: got.why };
    if (!got.row) return { why: `the Supervisor's record has no row of a push the sign-in page signed for the account (rows of that kind: ${got.rows})`, rows: got.rows };
    const { bytes, ...row } = got.row;
    if (!bytes) return { rows: got.rows, row, why: "the Supervisor's row keeps no bytes" };
    return { rows: got.rows, row, read: await readBody(Buffer.from(bytes)) };
};
const rowSaid = (kept) =>
    kept.row
        ? `rows of that kind for the account: ${kept.rows}; the newest: its state "${plain(kept.row.state, 16)}", the node's word in it status ${kept.row.status ?? "none"}, outcome "${plain(kept.row.outcome, 16)}", level "${plain(kept.row.level, 16)}"; its own counts: actions ${kept.row.actions}, claims ${kept.row.claims}, proofs ${kept.row.proofs}, ${kept.row.size} bytes; the node named another transaction than the one sent: ${yes(kept.row.differs)}${kept.why ? `; ${kept.why}` : ""}`
        : `not read: ${kept.why}`;

// ------------------------------------------------------------ the accounts' page
/** What the accounts' page shows of the account (run in the page): whether its panel is drawn, the row, the action. Never the text of its keys. */
const manageShown = (page) =>
    page.evaluate(
        ([name, imported, change]) => {
            const body = document.getElementById("mg-body");
            const text = (body?.textContent ?? "").replace(/\s+/g, " ");
            const buttons = [...(body?.querySelectorAll("button") ?? [])].filter((button) => button.getClientRects().length > 0).map((button) => (button.textContent ?? "").trim());
            return {
                panel: [...(body?.querySelectorAll(".si-panel-title") ?? [])].some((title) => (title.textContent ?? "").trim() === name),
                imported: text.includes(imported),
                change: buttons.includes(change),
            };
        },
        [K, IMPORTED, CHANGE],
    );
/** The accounts' page, opened at its own address in the tab. What it shows of the account, or nothing where it did not open. */
const openManage = async (page) => {
    // (That page draws the account's keys: from here no picture is taken and a failure reads none of the page's text.)
    secretOn(a);
    await page.goto(MANAGE).catch(() => {});
    const up = await page.waitForSelector("#view-manage:not([hidden])", { timeout: T }).then(
        () => true,
        () => false,
    );
    return up ? await manageShown(page).catch(() => undefined) : undefined;
};
/**
 * From the press of "Change it to your passkey" to the form: the passkey is asked for on the vault's page, which the
 * tab leaves for and comes back from. Where that page waits on its button "Use your passkey", the walk prints the
 * screen's words and presses the button, once. Gives `form` where the form stands, `vault` where a screen of the
 * vault's waits that the walk does not press, `nowhere` where neither came within the time; and how often it pressed.
 */
const toTheForm = async (page) => {
    const end = Date.now() + FORM_MS;
    let last;
    let since = 0;
    let pressed = 0;
    for (;;) {
        if (hostOf(page) === VAULT) {
            const screen = await vaultScreen(page);
            const said = screen.waits ? JSON.stringify(screen) : undefined;
            if (said === undefined || said !== last) {
                last = said;
                since = Date.now();
            } else if (Date.now() - since >= 1000) {
                if (pressed || screen.act !== PASSKEY_BUTTON) return { vault: screen, pressed };
                console.log(`told THE VAULT'S PAGE WAITS ON ITS BUTTON FOR THE PASSKEY: ${screenSaid(screen)}; the walk presses "${screen.act}" once, as a person would`);
                await page.click("#act");
                pressed = 1;
                last = undefined;
            }
        } else {
            last = undefined;
            if (hostOf(page) === SUPERVISOR && (await page.locator("#view-account:not([hidden]) #import-key").isVisible().catch(() => false))) return { form: true, pressed };
        }
        if (Date.now() > end) return { nowhere: true, pressed };
        await page.waitForTimeout(250);
    }
};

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
 * nothing pressed. Gives the page's document, or where the tab stopped: a screen of the vault's that waits, an
 * entering page that stopped, or nothing within the time.
 */
const viewUp = async (tab, ms) => {
    const end = Date.now() + ms;
    let last;
    let since = 0;
    let seen;
    for (;;) {
        const view = profileView();
        if (view) {
            seen = await drawn(view).catch(() => undefined);
            if (seen && seen.who === `@${K}` && !seen.fieldOff) return { view, drawn: seen };
        }
        if (hostOf(tab) === VAULT) {
            const screen = await vaultScreen(tab);
            const said = screen.waits ? JSON.stringify(screen) : undefined;
            if (said === undefined || said !== last) {
                last = said;
                since = Date.now();
            } else if (Date.now() - since >= 1000) return { vault: screen };
        } else if (atEntering(tab)) {
            const screen = await enteringScreen(tab);
            const said = screen.again !== "" || screen.on !== "" ? JSON.stringify(screen) : undefined;
            if (said === undefined || said !== last) {
                last = said;
                since = Date.now();
            } else if (Date.now() - since >= 1000) return { entering: { ...screen, host: hostOf(tab) } };
        } else last = undefined;
        if (Date.now() > end) return { nowhere: true, seen };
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

// ------------------------------------------------------------ what Home keeps on the device, by the chain's id
/**
 * The chain's id as the node answers it at Home's host, asked by the walk itself from a page of that host that runs
 * no script: it is none of Home's own askings, and the lines that count those leave it out. { status, host, id, why }.
 */
const ownChainId = async () => {
    try {
        const got = await fromOwnTab(
            HOME,
            async (path) => {
                const end = new AbortController();
                const timer = setTimeout(() => end.abort(), 10000);
                try {
                    const reply = await fetch(path, { cache: "no-store", signal: end.signal });
                    return { status: reply.status, host: location.host, said: reply.ok ? await reply.json() : null };
                } finally {
                    clearTimeout(timer);
                }
            },
            CHAIN_ID,
        );
        const id = got.host === HOME ? idOf(got.said) : undefined;
        return { status: got.status, host: got.host, id, why: id ? "" : got.host !== HOME ? "the walk's page was not at Home's host" : got.status === 200 ? "its answer is not 64 hex letters" : "its status is not 200" };
    } catch (e) {
        return { why: reason(e) };
    }
};
/** The ids the answers to Home's own askings carried, as the browser gave them to the walk: each once. */
const heardIds = () => [...new Set(ids.filter((id) => id.host === HOME && !id.own && id.said).map((id) => id.said))];
/**
 * THE ID THE NAMES ARE HELD AGAINST: the walk's own asking at Home's host; where that gave none, the one id the
 * answers to Home's own askings carried. { id, from }; with neither, { why }.
 */
const idAtHome = async () => {
    const own = await ownChainId();
    const mine = `the walk's own GET ${CHAIN_ID} from ${pageName(HOME, WHOAMI)} was ${own.status === undefined ? `not answered (${own.why})` : `answered ${own.status}${own.why ? `, and ${own.why}` : ""}`}`;
    if (own.id) return { id: own.id, from: `${mine} with 64 hex letters` };
    const heard = heardIds();
    if (heard.length === 1) return { id: heard[0], from: `the answers to Home's own GETs of ${CHAIN_ID}, as the browser gave them to the walk, which carried one id (${mine})` };
    return { why: `${mine}; and the answers to Home's own askings carried ${heard.length} different ids as the walk read them` };
};
/** The names of the items Home's origin keeps on this device, read in Home's own page: names, never a value. */
const keptNames = (page) => page.evaluate(() => Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i) ?? ""));
/** Whether a name is one Home files by network, whatever follows an `@` in it. */
const filedKind = (name) => {
    const own = name.split("@")[0];
    return FILED.includes(own) || FILED_FOR_ACCOUNT.some((start) => own.startsWith(start));
};
/** The items of a name Home files by network that are NOT under this chain's id: under the plain name, or under another id. */
const strays = (names, id) => names.filter((name) => filedKind(name) && !name.endsWith(`@${id}`));
/** Names for a line: the dock's own, the id written as that and the account as <account>; the others by count. */
const namesSaid = (names, id) => {
    const docks = names.filter((name) => name.startsWith("home.")).sort();
    return `${names.length} item(s) in all; the dock's own (a name beginning "home."): ${docks.map((name) => plain(name.split(id).join("<the id>"), 80)).join(", ") || "none"}; others, not named here: ${names.length - docks.length}`;
};
/**
 * Home's own record for a test, and for anybody looking (Home ui src/main.ts, `window.__home`), as far as these lines
 * read it: whether the page has one, the apps its desk holds open, the app in front, the frames of this load. THE
 * PAGE'S OWN ACCOUNT OF ITS DESK, not a control in view. Undefined: the page could not be asked.
 */
const homeRecord = (page) =>
    page
        .evaluate(() => {
            const h = window.__home;
            const list = (value) => (Array.isArray(value) ? value.map(String) : null);
            return { there: typeof h === "object" && h !== null, open: list(h?.open), front: h?.active ?? null, frames: list(h?.frames) };
        })
        .catch(() => undefined);
const appsSaid = (apps) => (apps.length ? apps.map((app) => plain(app, 40)).join(", ") : "none");
const recordSaid = (record) =>
    !record
        ? "not read (the tab is not at Home, or its page could not be asked)"
        : !record.there
          ? "the page has none"
          : `it is there; the apps its desk holds open: ${record.open ? appsSaid(record.open) : "not a list"}; the app in front: ${record.front === null ? "none" : plain(String(record.front), 40)}; frames of this load: ${record.frames ? record.frames.length : "not a list"}`;
/** Every answer to a GET for the chain's id is in, or its request failed: waited for as a state, with an end. */
const idsSettled = async (ms = 5000) => {
    const end = Date.now() + ms;
    while (ids.some((id) => id.status === undefined && !id.failed) && Date.now() < end) await a.page.waitForTimeout(100);
};
/** The GETs for the chain's id the browser's own pages made at `host` (not the walk's own asking). */
const idsAt = (host) => ids.filter((id) => id.host === host && !id.own);
const cachedOne = (one) => one.disk === true || one.memory === true || one.prefetch === true;
/** THE ASKINGS FOR THE CHAIN'S ID in the whole walk, for a line: by the host asked and the page that asked, as the request events heard them; then what the browser's protocol reported for the tab. */
const idsSaid = () => {
    const at = (name, host) => `${name}: ${idsAt(host).length}${idsAt(host).length ? ` [${byPage(idsAt(host))}]` : ""}`;
    const three = [HOME, SUPERVISOR, VAULT];
    const others = ids.filter((id) => !id.own && !three.includes(id.host));
    const read = ids.filter((id) => !id.own && id.said);
    const tabs = ids.filter((id) => !id.own);
    const all = [...wire.values()];
    const began = new Map();
    for (const one of all) {
        const what = `at ${pageName(one.host, "")}, begun by "${plain(one.initiator, 24)}"`;
        began.set(what, (began.get(what) ?? 0) + 1);
    }
    const byItself = all.filter((one) => one.initiator === "parser" || one.initiator === "preload").length;
    const protocol = wireWhy
        ? `its listener could not be set up (${wireWhy}), so what began each request, and whether a cache served one, is not known`
        : `${all.length} of them reported for the tab${all.length ? ` [${[...began].map(([what, n]) => `${what}: ${n}`).join("; ")}]; begun by a document itself, as a preload link's request is (initiator "parser" or "preload"): ${byItself}; served from a cache of the browser's own, by its word: ${all.filter(cachedOne).length}; answered by a service worker, by its word: ${all.filter((one) => one.worker === true).length}` : ", so what began each request, and whether a cache served one, is not known"}`;
    return `GETs of ${CHAIN_ID} by the browser's own pages, as the request events heard them: ${tabs.length}; ${at("at Home's host", HOME)}; ${at("at the sign-in page's host", SUPERVISOR)}; ${at("at the vault's host", VAULT)}; at other hosts of the network: ${others.length}${others.length ? ` [${byPage(others)}]` : ""}; answered by a page's service worker: ${tabs.filter((id) => id.worker === true).length}; of the ${read.length} answers the walk read, those that carried the id the names are held against: ${filed.id ? read.filter((id) => id.said === filed.id).length : "not known (no id was had)"}; the walk's own askings, from a page of its own: ${ids.length - tabs.length}. THE BROWSER'S PROTOCOL, for the tab alone: ${protocol}`;
};
/** What the three lines on Home's desk share, as each has it: { id, from, names, loadedAt }. */
const filed = {};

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
    return `the key was handed in ("${button}"), and the tab came to rest ${restSaid(rest)}; passkeys made ${asks.create}, the passkey asked for ${asks.get} time(s); posts to ${ROUTE}: ${tally(posts)}; the tab's visits to the vault's page on the way into an app: ${grantVisits()}; POSTs to ${LOGIN}: ${tally(logins)}; ${countSaid()}; the tab's road: ${roadSaid()}`;
});

await hold("HOME, AS THE ACCOUNT: the tab rests at Home, whose session and whose dock name the account", async (page) => {
    check(rest.home, `the tab came to rest ${restSaid(rest)}: ${await notHomeSaid(page, rest)}`);
    const says = await homeSays(page);
    check(says.session === K, `Home's session names ${who(says.session)}`);
    check(says.dock === K, `Home's dock names ${who(says.dock)}`);
    // (Still there once its dock has said who is signed in: Home sent the tab nowhere else.)
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}`);
    return `Home's session and Home's dock name the account; POSTs to ${LOGIN} by now: ${tally(logins)}; ${listsSaid()}`;
});

await hold(`THE FORM: the accounts' page, opened by its own address, draws the account, says "${IMPORTED}" and offers "${CHANGE}"; that pressed, the passkey is confirmed on the vault's page, and the form "${CHANGE}" stands for the account with its button "${CHANGE_GO}" and no notice`, async (page) => {
    console.log(`told THE ACCOUNT'S RECORD BEFORE THE CHANGE, by a read of the walk's own from a page of the auth service's host that runs no script (said, not held): ${await ownRecord()}`);
    const shown = await openManage(page);
    check(shown, `the accounts' page did not open: ${await stood(page)}`);
    check(shown.panel, `the accounts' page draws no panel for the account: ${await stood(page)}`);
    check(shown.imported, `the accounts' page does not say "${IMPORTED}" of the account: ${await stood(page)}`);
    check(shown.change, `the accounts' page offers no "${CHANGE}": ${await stood(page)}`);
    await page.locator(`#mg-body button:has-text("${CHANGE}")`).first().click();
    const to = await toTheForm(page);
    check(!to.vault, `on the way to the form ${to.vault ? vaultSaid(to.vault, to.pressed) : ""}`);
    check(to.form, `no form came within ${FORM_MS / 1000} s of the press: ${await stood(page)}`);
    const title = await wordsOf(page, "acct-title");
    const lede = await wordsOf(page, "acct-lede");
    const button = await wordsOf(page, "import-go");
    const notice = await wordsOf(page, "acct-notice");
    check(title === CHANGE, `the form's title is "${title}"; ${await stood(page)}`);
    check(button === CHANGE_GO, `the form's button reads "${button}"`);
    check(notice === "", `the form stands with the notice "${notice}"`);
    const named = await page.locator("#import-for").inputValue().catch(() => "");
    check(named === K, `the form is for ${who(named)}`);
    const asks = prompts(a);
    return `by its own address (Home's "Account & keys" inside the dock's frame is not walked); the accounts' page says "${IMPORTED}" and offers "${CHANGE}", pressed; the passkey: asked for ${asks.get} time(s), ${asks.narrowed} of them naming the passkey wanted, ${asks.create} made; the walk's presses on the vault's page: ${to.pressed}${to.pressed ? ` ("${PASSKEY_BUTTON}", its words said above)` : " (the page asked at once and the device answered)"}; the form stands: "${title}", "${plain(lede, 160)}", its button "${button}"; the tab's road: ${roadSaid()}`;
});

await hold(`THE PAGE'S OWN PUSH: the owner key pasted and "${CHANGE_GO}" pressed; between that press and the tab's rest the browser makes exactly one POST to ${pageName(TRANSACT, PUSH)}, from the sign-in page itself (the tab's own page, no frame), answered 200`, async (page) => {
    const earlier = pushes.length;
    await page.fill("#import-key", key);
    const pressedAt = ++place;
    await page.click("#import-go");
    const rested = await comesToRest(page);
    // (At Home the sign-in page's documents are gone: the form with the key, and the accounts' page with the account's keys.)
    if (atHome(page)) noSecretOn(a);
    await settled();
    change = { pressedAt, rest: rested };
    const mine = pushes.filter((push) => push.at > pressedAt);
    const now = `the tab came to rest ${restSaid(rested)}`;
    check(mine.length === 1, `${mine.length} POSTs to ${PUSH} were heard after the press of "${CHANGE_GO}"; ${now}${rested.home || rested.notice ? "" : `; ${await notHomeSaid(page, rested)}`}`);
    const [push] = mine;
    change.push = push;
    check(push.host === TRANSACT, `the POST went to ${pageName(push.host, PUSH)}`);
    check(push.from.host === SUPERVISOR && push.from.file === "/sign-in.html" && push.from.top, `the POST was asked from ${from(push)}`);
    check(push.status === 200, `the POST was answered ${answer(push)}${push.reply?.error ? `, the node's words: "${plain(push.reply.error)}"` : ""}; ${now}`);
    return `"${CHANGE_GO}" pressed; one POST to ${pageName(push.host, PUSH)}${push.wait ? `?wait_for=${plain(push.wait, 12)}` : ""} from ${from(push)}, answered 200; of its body the browser gave the walk ${push.read?.length ? `${push.read.length} bytes` : "nothing (the page posts a Blob)"}; pushes heard before the press: ${earlier}; ${now}`;
});

await hold('THE NODE\'S WORD: the answer to that POST says the transaction is applied in a block: its outcome is "ok", its level "block" (or "final"), and it names the block by a number above 0', async () => {
    const reply = change.push.reply;
    check(reply && !reply.unread, `the node's answer was not read${reply?.unread ? ` (${reply.unread})` : ""}`);
    check(reply.outcome === "ok", `the node's answer says outcome "${plain(reply.outcome, 24)}", level "${plain(reply.level, 24)}"${reply.error ? `, and its words are: "${plain(reply.error)}"` : ""}${reply.cause ? ` (refused by the ${plain(reply.cause, 24)})` : ""}`);
    check(reply.level === "block" || reply.level === "final", `the node's answer says outcome "ok" at level "${plain(reply.level, 24)}"`);
    check(Number.isInteger(reply.block) && reply.block > 0, `the node's answer names no block (it says ${plain(String(reply.block), 24)})`);
    return `outcome "ok", level "${reply.level}", block ${reply.block}`;
});

await hold("THE SAME BYTES: the id the node answers is the SHA-256 of the transaction in the bytes read: the request's where the browser gives them, else the Supervisor's own row of what it sent", async (page) => {
    const { push, rest: rested } = change;
    const given = push.read?.outer ? push.read : undefined;
    // (The supervisor's frame is under Home's page: its dock has said who is signed in before the frame is asked.)
    if (rested.home) await page.waitForFunction((name) => window.__home?.account === name, K, { timeout: T }).catch(() => {});
    const kept = rested.home && atHome(page) ? await ownRow(page) : { why: `the tab is not at Home, where the supervisor's frame is (it came to rest ${restSaid(rested)})` };
    change.row = kept;
    const both = given && kept.read?.outer;
    console.log(`told THE SUPERVISOR'S OWN ROW of a push the sign-in page signed for the account (said, not held): ${rowSaid(kept)}${both ? `; the request's bytes and the row's are the same bytes: ${yes(given.mark === kept.read.mark)}` : ""}`);
    const sent = given ?? (kept.read?.outer ? kept.read : undefined);
    change.sent = sent;
    change.ear = given ? "the request, as the browser gave them" : "the Supervisor's own row of what it sent (the browser gave the walk no body of the request)";
    check(sent, `no bytes of the push could be read: of the request, ${bodySaid(push.read)}; of the Supervisor's own row: ${kept.why ?? bodySaid(kept.read)}`);
    const reply = push.reply;
    check(typeof reply.id === "string" && /^[0-9a-f]{64}$/.test(reply.id), "the node's answer names no id of 64 hex digits");
    check(reply.id === sent.id, `the id the node answers is not the SHA-256 of the transaction in the bytes read (from ${change.ear})`);
    return `the bytes: from ${change.ear}, ${sent.length} of them; the two are the same 32 bytes (compared; not printed)`;
});

await hold("THE CLAIM'S FORM: the bytes read with the tree's reader of a transaction, which takes a claim of the 32-byte form and no other, and hold one claim and one proof", async () => {
    const { sent } = change;
    check(sent.inner, `the transaction in the bytes does not read in the reader's form (${sent.why}); proofs ${sent.proofs}`);
    check(sent.claims === 1 && sent.proofs === 1, `the transaction holds ${sent.claims} claim(s) and the bytes ${sent.proofs} proof(s)`);
    return `it reads (the bytes: from ${change.ear}); claims 1, proofs 1; the hash the claim names is ${sent.verifier.length} bytes long, the key it carries ${sent.keyLength} bytes, the proof ${sent.proofLength} bytes; actions ${sent.actions} (of the auth-sig service ${sent.ofAuth}, of others ${sent.actions - sent.ofAuth}), each sent by the account: ${yes(sent.byAccount === sent.actions)}`;
});

await hold(`THE CLAIM'S CODE: the hash the claim names, which the page took from the account's record, is, byte for byte, the hash of one entry of the list of key checkers (GET ${CHECKERS}), and is not 32 zero bytes`, async () => {
    const hash = change.sent.verifier;
    check(hash, "the claim's hash was not read");
    check(hash.some((byte) => byte !== 0), "the hash the claim names is 32 zero bytes, which name no code");
    const heard = heardLists();
    const before = heard.filter((list) => list.at < change.pressedAt);
    const after = heard.filter((list) => list.at > change.pressedAt);
    const when = `the browser's own GETs heard before the push: ${before.length} (read: ${before.filter((list) => list.hashes).length}), after it: ${after.length} (read: ${after.filter((list) => list.hashes).length})`;
    const last = heard.filter((list) => list.hashes).pop();
    // (With none of the browser's own read, the walk asks once itself.)
    if (!last) await ownCheckers();
    const held = last
        ? `the browser's own GET ${CHECKERS}, the last one read: answered ${last.status}, ${last.length} bytes, read as ${last.hashes.length} entries`
        : `THE WALK'S ONE ASKING, from a page of the supervisor's host that runs no script, because none of the browser's own was read: ${ownSaid()}`;
    check(listed().length !== 0, `no list of key checkers was read: ${listsSaid()}; ${when}`);
    check(among(hash), `the hash the claim names is the hash of no entry of the list it is held against (${held}); ${when}`);
    return `it is one of the ${(last ?? ownList).hashes.length} entries: yes; the list it is held against: ${held}; ${when}`;
});

await hold("HOME, AFTER THE CHANGE: the tab rests at Home, whose session and whose dock name the account", async (page) => {
    const { rest: rested } = change;
    check(rested.home, `after the push the tab came to rest ${restSaid(rested)}: ${await notHomeSaid(page, rested)}`);
    const says = await homeSays(page);
    check(says.session === K, `Home's session names ${who(says.session)}`);
    check(says.dock === K, `Home's dock names ${who(says.dock)}`);
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}`);
    console.log(`told THE ACCOUNT'S RECORD AFTER THE CHANGE, by the same read of the walk's own (said, not held): ${await ownRecord()}`);
    // A login is a signed transaction the node exchanges for a session. Of each answer nothing was read but the status.
    console.log(`told THE LOGINS (said, not held; of each answer the status alone was taken): ${loginsSaid()}`);
    return `Home's session and Home's dock name the account; POSTs to ${LOGIN} by now: ${tally(logins)}; the tab's visits to the vault's page on the way into an app: ${grantVisits()}; the tab's road: ${roadSaid()}`;
});

// HOME'S OWN RECORD, LOOKED AT ONCE BEFORE ANY APP IS OPENED: whether the page as built has it, with no flag of a
// test set, and which apps its desk holds open now. The line that holds the desk read back (below) leans on it.
const recordFirst = atHome(a.page) ? await homeRecord(a.page) : undefined;
console.log(`told HOME'S OWN RECORD FOR A TEST (window.__home), looked at once before any app is opened (said, not held): ${recordSaid(recordFirst)}`);

await hold(`THE ACCOUNTS' PAGE, AFTER: opened again by its own address, it draws the account and no longer says "${IMPORTED}"`, async (page) => {
    const shown = await openManage(page);
    check(shown, `the accounts' page did not open: ${await stood(page)}`);
    check(shown.panel, `the accounts' page draws no panel for the account: ${await stood(page)}`);
    check(!shown.imported, `the accounts' page still says "${IMPORTED}" of the account`);
    return `the account's panel is drawn, without "${IMPORTED}"; it offers "${CHANGE}": ${yes(shown.change)}`;
});

await hold(`THE PASSKEY'S KEY SIGNS IN THE APP, THE ACTION: Home again, the Profile page opened from the account menu, the display name "${SHOWN}" typed and "Save" pressed; between that press and the page's answer the browser makes exactly one POST to ${pageName(TRANSACT, PUSH)}, from a frame of the supervisor's host, answered 200 with the transaction applied in a block, and the page says "Saved" and shows the name`, async (page) => {
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    const says = await homeSays(page);
    check(atHome(page), `Home's address led the tab to ${pageName(hostOf(page), fileOf(page))}: ${await stood(page)}`);
    // (At Home the accounts' page's document is gone.)
    noSecretOn(a);
    check(says.dock === K, `Home's dock names ${who(says.dock)}`);
    const menu = await byMenu(page);
    check(menu.label, `Home's account menu has no "Profile": its entries are ${menu.labels.map((label) => `"${label}"`).join(", ") || "none"}`);
    const up = await viewUp(page, VIEW_MS);
    check(up.view, `the Profile page was asked for by Home's account menu, "${menu.label}", and ${await notUpSaid(page, up, VIEW_MS)}`);
    const view = up.view;
    const tab = view.page();
    const onTheWay = prompts(a);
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
    const earlier = pushes.length;
    const pressedAt = ++place;
    await save.click();
    const answered = await pageAnswers(view);
    await settled();
    saved = { pressedAt, answer: answered, view: answered.view };
    const mine = pushes.filter((push) => push.at > pressedAt);
    const pageNow = answered.saved ? 'the page says "Saved"' : answered.said ? `the page says "${plain(answered.said, 300)}"` : answered.left ? `the tab left for ${answered.left}` : `the page gave no answer within ${ANSWER_MS / 1000} s (${drawnSaid(answered.drawn)})`;
    check(mine.length === 1, `${mine.length} POSTs to ${PUSH} were heard after the press of "Save"; ${pageNow}`);
    const [push] = mine;
    saved.push = push;
    check(push.host === TRANSACT, `the POST went to ${pageName(push.host, PUSH)}`);
    check(push.from.host === SUPERVISOR && !push.from.top, `the POST was asked from ${from(push)}`);
    check(push.status === 200, `the POST was answered ${answer(push)}; ${pageNow}`);
    const reply = push.reply;
    check(reply && !reply.unread, `the node's answer was not read${reply?.unread ? ` (${reply.unread})` : ""}`);
    check(reply.outcome === "ok", `the node's answer says outcome "${plain(reply.outcome, 24)}", level "${plain(reply.level, 24)}"${reply.error ? `, and its words are: "${plain(reply.error)}"` : ""}${reply.cause ? ` (refused by the ${plain(reply.cause, 24)})` : ""}; ${pageNow}`);
    check((reply.level === "block" || reply.level === "final") && Number.isInteger(reply.block) && reply.block > 0, `the node's answer says outcome "ok" at level "${plain(reply.level, 24)}", block ${plain(String(reply.block), 24)}`);
    check(answered.saved, pageNow);
    const end = Date.now() + T;
    let d;
    for (;;) {
        d = await drawn(saved.view).catch(() => undefined);
        if (d && d.name === SHOWN && !d.saving) break;
        check(Date.now() < end, `the card shows "${plain(d?.name, 60)}"${d?.saving ? ', marked "Saving…"' : ""}; ${drawnSaid(d)}`);
        await a.page.waitForTimeout(150);
    }
    return `the Profile page opened by Home's account menu, "${menu.label}", in ${view === tab.mainFrame() ? "the tab's own page" : "a frame of Home's"}; on the way the passkey was asked for ${onTheWay.get} time(s) and ${onTheWay.create} made; one POST to ${pageName(push.host, PUSH)}${push.wait ? `?wait_for=${plain(push.wait, 12)}` : ""} from ${from(push)}, answered 200; outcome "ok", level "${reply.level}", block ${reply.block}; "Saved", and the card shows "${SHOWN}"; pushes heard before the press: ${earlier}; the passkey asked for by the end of the step: ${prompts(a).get} time(s)`;
});

await hold("THE PASSKEY'S KEY SIGNS IN THE APP, THE CLAIM: the body of that POST reads with the tree's reader and holds one claim and one proof; the id the node answers is the SHA-256 of its transaction; the hash its claim names is the hash of one entry of the list of key checkers and is not 32 zero bytes", async () => {
    const { read, reply } = saved.push;
    check(read?.outer, `of the request, ${bodySaid(read)}`);
    check(read.inner, `the transaction in the body does not read in the reader's form (${read.why}); proofs ${read.proofs}`);
    check(read.claims === 1 && read.proofs === 1, `the transaction holds ${read.claims} claim(s) and the body ${read.proofs} proof(s)`);
    check(reply.id === read.id, "the id the node answers is not the SHA-256 of the transaction's bytes as the walk heard them leave");
    check(read.verifier.some((byte) => byte !== 0), "the hash the claim names is 32 zero bytes, which name no code");
    check(among(read.verifier), `the hash the claim names is the hash of no entry of the list: ${listsSaid()}`);
    const owner = change.sent;
    return `it reads; ${read.length} bytes; claims 1, proofs 1; the hash the claim names is ${read.verifier.length} bytes long and among the listed checkers: yes; the same hash as the owner transaction's claim names: ${yes(sameBytes(read.verifier, owner.verifier))}; the key it carries ${read.keyLength} bytes, the proof ${read.proofLength} bytes; actions ${read.actions} (of the profiles service ${read.ofApp}, of key-roots ${read.ofRoots}, of others ${read.actions - read.ofApp - read.ofRoots}), each sent by the account: ${yes(read.byAccount === read.actions)}; ${listsSaid()}`;
});

// WHOSE KEY SIGNED THE SAVE. The account has had two keys: the key file's, which is its owner key and was its signing
// key, and the one the passkey makes, its signing key since the change. A save that went through under the key
// file's key says nothing of a key the passkey makes, so it fails here. The key file's public key is known to the
// walk from two claims the node took: the owner transaction's, which the key file signed, and the first sign-in's,
// the one by key file. A claim's public key is compared by the SHA-256 the reader made of it as it read the bytes
// (`readBody`), in memory; no key is printed or kept, and of each only its length is said.
await hold("THE PASSKEY'S KEY SIGNS IN THE APP, THE KEY: the public key the claim of that POST carries is not the key file's: not the one the owner transaction's claim carries, nor the one the first sign-in's claim carries where that body was read", async () => {
    const mine = saved.push.read;
    const owner = change.sent;
    const first = logins[0]?.read;
    const last = logins[logins.length - 1]?.read;
    check(mine?.keyMark && mine.keyLength > 0, "the save's claim carries no public key that was read");
    check(owner?.keyMark && owner.keyLength > 0, "the owner transaction's claim carries no public key that was read, so there is no key of the key file's to hold the save's against");
    check(mine.keyMark !== owner.keyMark, `THE SAVE WENT THROUGH UNDER THE KEY FILE'S KEY: the public key its claim carries is, byte for byte, the one the owner transaction's claim carries (${mine.keyLength} bytes)`);
    check(!first?.keyMark || mine.keyMark !== first.keyMark, `THE SAVE WENT THROUGH UNDER THE KEY FILE'S KEY: the public key its claim carries is, byte for byte, the one the first sign-in's claim carries, the sign-in by key file (${mine.keyLength} bytes)`);
    const same = (x, y) => (x?.keyMark && y?.keyMark ? yes(x.keyMark === y.keyMark) : "not known (a body was not read)");
    return `the save's public key (${mine.keyLength} bytes) is not the owner transaction's (${owner.keyLength} bytes)${first?.keyMark ? ` and not the first sign-in's (${first.keyLength} bytes)` : "; the first sign-in's body was not read, so it is held against the owner transaction's alone"}; each compared in memory by its SHA-256, none printed. Said beside it, not held: the owner transaction's key and the first sign-in's are the same bytes: ${same(owner, first)}; the save's key and the last sign-in's are the same bytes: ${same(mine, last)} (sign-ins heard: ${logins.length})`;
});

// WHAT HOME KEEPS ON THE DEVICE, AND UNDER WHICH NAME. The act that makes Home keep a desk is made by now: the Profile
// page opened from the account menu (an app opened is an app the desk holds open, with its place: Home ui src/main.ts
// `show`). Three lines: the item's name carries the chain's id; a new load of Home's page reads the desk back; and
// Home's own asking for the id was answered by the node.
await hold(`HOME KEEPS ITS DESK UNDER THE CHAIN'S ID: with the Profile page opened from Home's account menu, Home's origin keeps on this device an item named ${DESK}@<the 64 hex letters the node answers GET ${CHAIN_ID} with at Home's host>, and no item of a name Home files by network under the plain name or under another id`, async (page) => {
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}, and not at Home, where its items are read`);
    const had = await idAtHome();
    check(had.id, `THE NODE GAVE THE WALK NO ID TO HOLD THE NAMES AGAINST: ${had.why}`);
    filed.id = had.id;
    filed.from = had.from;
    const want = `${DESK}@${had.id}`;
    // (The desk was written when the Profile page was opened: looked for as a state all the same, with an end.)
    const end = Date.now() + T;
    let names = [];
    for (;;) {
        names = await keptNames(page).catch(() => []);
        if (names.includes(want) || Date.now() > end) break;
        await page.waitForTimeout(200);
    }
    filed.names = names;
    check(names.includes(want), `HOME KEEPS NO DESK UNDER THE CHAIN'S ID: with the Profile page opened, its origin has no item named ${DESK}@<the id the node answers>; it has ${namesSaid(names, had.id)}`);
    check(!names.includes(DESK), `HOME KEEPS A DESK UNDER THE PLAIN NAME: an item named ${DESK}, with no id, is there; its origin has ${namesSaid(names, had.id)}`);
    const astray = strays(names, had.id);
    check(astray.length === 0, `HOME KEEPS ${astray.length} ITEM(S) OF A NAME IT FILES BY NETWORK WITHOUT THIS CHAIN'S ID: ${astray.map((name) => plain(name, 80)).join(", ")}`);
    return `the id: ${had.from} (compared, not printed); the item ${DESK}@<the id> is there; items of a name Home files by network under the plain name or under another id: 0; Home's origin has ${namesSaid(names, had.id)}. Names and presence alone: no value was read`;
});

// A RELOAD AT THE APP'S OWN ADDRESS SHOWS THE APP FROM THE ADDRESS, DESK OR NONE, and nothing Home draws shows which
// apps its desk holds open (its panel of open apps lists the frames of this load). So the page is loaded anew at its
// FIRST address, which names no app, and what its desk holds open is read from the page's own record for a test: a
// load that had no id reads nothing kept, and that list is then empty.
await hold(`THE DESK IS READ BACK AFTER A NEW LOAD: Home's page loaded anew at its own first address, which names no app; the item of the line above is still there, with no item of a name Home files by network under the plain name or under another id; and Home's own record for a test (window.__home: the page's own account of its desk, not a control in view) names the Profile app among the apps its desk holds open, with no app in front`, async (page) => {
    check(filed.id, "the line above had no id");
    const before = atHome(page) ? await homeRecord(page) : undefined;
    filed.loadedAt = ++place;
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    const says = await homeSays(page);
    check(atHome(page) && fileOf(page) === "/", `Home's first address led the tab to ${pageName(hostOf(page), fileOf(page))}: ${await stood(page)}`);
    check(says.dock === K, `after the new load Home's dock names ${who(says.dock)}`);
    // (Read as a state, with an end: the dock has started as the account by now, and its desk is the one that load read.)
    const end = Date.now() + T;
    let record;
    for (;;) {
        record = await homeRecord(page);
        if ((record && (!record.open || record.open.includes(APP))) || Date.now() > end) break;
        await page.waitForTimeout(200);
    }
    const names = await keptNames(page).catch(() => []);
    check(names.includes(`${DESK}@${filed.id}`), `THE DESK IS GONE AFTER A NEW LOAD: Home's origin no longer has an item named ${DESK}@<the id>; it has ${namesSaid(names, filed.id)}`);
    check(!names.includes(DESK), `THAT LOAD KEPT A DESK UNDER THE PLAIN NAME: an item named ${DESK}, with no id, is there after it; Home's origin has ${namesSaid(names, filed.id)}`);
    const astray = strays(names, filed.id);
    check(astray.length === 0, `AFTER THAT LOAD HOME KEEPS ${astray.length} ITEM(S) OF A NAME IT FILES BY NETWORK WITHOUT THIS CHAIN'S ID: ${astray.map((name) => plain(name, 80)).join(", ")}`);
    const item = `Home's page loaded anew at ${pageName(HOME, "/")}; the item ${DESK}@<the id> is still there; items of a name Home files by network under the plain name or under another id: 0; Home's origin has ${namesSaid(names, filed.id)}`;
    const records = `Home's own record before the load: ${recordSaid(before)}. After it: ${recordSaid(record)}`;
    // THE PAGE AS BUILT HAS NO LIST A WALK CAN READ (or could not be asked): what the desk read back is not seen, and the item alone is held.
    if (!record?.open) return `THE FORM THAT RAN: THE ITEM ALONE IS HELD; WHAT THE DESK READ BACK WAS NOT SEEN. ${item}. ${records}`;
    check(!before?.open || before.open.includes(APP), `BEFORE THE NEW LOAD Home's own record did not name ${APP} among the apps its desk holds open (it named: ${appsSaid(before?.open ?? [])}), with the Profile page opened: the act this line leans on put no app on the desk, so there is nothing to see read back. THE WALK'S READING OF THE ACT FAILS HERE, not the desk`);
    check(record.front === null, `after the new load an app is in front at Home's first address (${plain(String(record.front), 40)}), so the apps the desk holds open say nothing of what was read back`);
    check(record.open.includes(APP), `THE DESK WAS NOT READ BACK: after the new load Home's own record names as the apps its desk holds open: ${appsSaid(record.open)}; ${APP}, which it held open before the load, is not among them. The item ${DESK}@<the id> is there all the same`);
    return `THE FORM THAT RAN: THE DESK READ BACK, SEEN IN HOME'S OWN RECORD (the page's own account of its desk, not a control in view). ${item}. ${records}`;
});

await hold(`HOME'S QUESTION WAS ASKED OF THE NODE: among the requests of Home's own page there is at least one GET ${CHAIN_ID} at Home's host answered 200, and one of them after that new load began; and the browser says of none of Home's that it served it from a cache of its own`, async () => {
    await idsSettled();
    console.log(`told THE ASKINGS FOR THE CHAIN'S ID in the whole walk (said, not held; of an answer its status, and its id compared): ${idsSaid()}`);
    const homes = idsAt(HOME);
    check(homes.length > 0, `HOME'S PAGE NEVER ASKED THE NODE FOR THE CHAIN'S ID: the browser's own pages made no GET of ${CHAIN_ID} at Home's host`);
    check(homes.some((id) => id.status === 200), `NONE OF THE ${homes.length} GET(S) OF ${CHAIN_ID} AT HOME'S HOST WAS ANSWERED 200: ${tally(homes)}`);
    check(filed.loadedAt !== undefined, "the line above made no new load of Home's page");
    const anew = homes.filter((id) => id.at > filed.loadedAt);
    check(anew.some((id) => id.status === 200), `AFTER THE NEW LOAD OF HOME'S PAGE BEGAN, NO GET OF ${CHAIN_ID} AT HOME'S HOST WAS ANSWERED 200: heard after it began: ${tally(anew)}`);
    const wired = [...wire.values()].filter((one) => one.host === HOME);
    const cached = wired.filter(cachedOne);
    check(cached.length === 0, `THE BROWSER SERVED HOME'S QUESTION FROM A CACHE OF ITS OWN: of the ${wired.length} GET(s) of ${CHAIN_ID} at Home's host its protocol reports for the tab, ${cached.length}: ${cached.map((one) => [one.disk && "the disk's cache", one.memory && "the memory's cache", one.prefetch && "a prefetch's"].filter(Boolean).join(" and ")).join("; ")}`);
    const cacheSaid = wired.length
        ? `of the ${wired.length} its protocol reports for the tab, served from a cache of the browser's own: 0 (held)`
        : `THE BROWSER DID NOT SAY: its protocol reported none of them for the tab${wireWhy ? ` (its listener could not be set up: ${wireWhy})` : ""}, so the cache is told as not known, and not held`;
    return `GETs of ${CHAIN_ID} at Home's host by the browser's own pages: ${tally(homes)} [${byPage(homes)}]; after the new load began: ${tally(anew)}; ${cacheSaid}`;
});

tellReader();
await done("(an account held by a key file, changed over to the visitor's passkey by a transaction the sign-in page packs and the owner key signs; then a transaction of an app signed by the key the passkey makes; then Home's desk on the device, under the chain's id, read back by a new load of Home's page. The accounts' page was opened by its own address: Home's \"Account & keys\" inside the dock's frame is not walked.)");

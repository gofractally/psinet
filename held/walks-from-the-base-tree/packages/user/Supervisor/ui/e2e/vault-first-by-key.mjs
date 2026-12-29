// A FIRST VAULT IS MADE ONLY BY THE KEY THE CHAIN NAMES: THE VAULT'S OWN UNLOCK PAGE AT ITS FOUR ANSWERS, IN A BROWSER.
// Where a browser keeps no vault of an account, the vault's unlock page (Vault ui src/passkey/page.ts `openVault`)
// reads the account's record from the chain before it makes one, and makes one only with a passkey that makes the
// signing key the record names (src/passkey/ops.ts `openOwnWith`). This walk brings one browser to each answer of
// that page:
//   NOT THE KEY     a passkey that says the account's name and makes another key: the page stops, and no vault is made
//   NO KEY RECORD   a name no key controls: the page says so, with its way back alone
//   THE KEY         the same passkey once the chain names its key: the vault is made
//   REFUSED         a browser the node does not know: the page says so BEFORE it asks for any passkey, with the way to
//                   signing in alone
// and then signs in by the account's name with the passkey in that emptied browser, where the sign-in page has the
// vault made, and has one transaction of an app signed.
//
//   PSIBASE_HOST=<host> PSIBASE_CA=<the directory of the CA the node's certificate is under> \
//   KEY_ACCOUNT=<an account held by a key file> KEY_FILE=<the file of its private key> node vault-first-by-key.mjs <port>
//   (key-account-chain.mjs beside this file makes such a chain and such an account, and gives the walk all four;
//   its WALK names this file.)
//
// THE BROWSER is Chromium as it is: the vault's frame under any page sees the vault's own storage. ONE window, ONE
// device, ONE passkey: the device stand-in is the tab's, and a passkey gives its secret only in the tab it was made
// in, so nothing here is done in a second window.
//
// WHY ONE PASSKEY IS ENOUGH. The road is the one key-file-to-passkey.mjs beside this file walks: the sign-in by key
// file makes the visitor a passkey UNDER THE ACCOUNT'S NAME, and only the later "Change to my passkey" gives that
// passkey the account's keys. Between the two the device's one passkey says the account and makes a key the chain
// does not name, and the browser keeps no vault of the account (the sign-in kept the key that was brought, no
// vault). That is the page's first answer, with nothing arranged. After the change the same passkey, the same page
// and the same address meet a chain that names the passkey's key: the third answer.
//
// THE UNLOCK PAGE IS OPENED BY ITS OWN ADDRESS (its members: do, account, return). It takes that from anybody: the
// vault's own page and the sign-in page's key round send a person there with the same members.
//
// WHAT THE WALK DOES THAT NO PERSON'S PRESS DOES, each said in its line:
//   - before the third answer it removes what the VAULT'S HOST ALONE keeps in this browser (the cookies stay: the
//     node still knows the browser);
//   - before the fourth it makes the browser FORGET THE NETWORK: on every host of the network it heard a request to,
//     from a page of that host that runs no script, it removes what a page of that host can remove (its databases,
//     its local and session storage, its caches, its workers), and then clears the window's cookies. The tab stays,
//     and with it the device. Where that leaves something, the browser's own call for an origin's storage is made
//     for the hosts that kept it, and the line says what was left.
//
// WHAT IT HOLDS:
//   lines of the road    the way in, Home as the account, the form, the page's own push and the node's word of it,
//                        Home and the accounts' page after the change (key-file-to-passkey.mjs holds the same)
//   NOT THE KEY          the stop's title, its sentence, its button and its way back; one passkey asked for
//   AFTER THAT STOP      no vault row of the account, the same kept-key rows and rows in all as before the page was
//                        opened, nothing held from a backup file; no POST to /push_transaction and none to /login
//   NO KEY RECORD        the title, the sentence, "Back" and nothing beside it
//   THE KEY              no stop; the tab goes to the return address; a vault row of the account is there
//   FORGOTTEN            no cookie, no database of the vault's, the device still with its one passkey
//   REFUSED              the title, the sentence, the one button; NO passkey asked for and none made
//   ITS WAY ON           the button leads to the sign-in page, whose address carries nothing
//   SIGNED IN AGAIN      Home as the account; a vault row of the account, and a kept key
//   THE VAULT SERVES     the Profile page's "Save": one POST to /push_transaction, answered 200, applied in a block
//
// LINES THAT GO ON. A line of the unlock page that fails is printed as it fails and THE WALK GOES ON to the next: each
// later line starts from an address of its own. A line of the road that fails ends the walk, for the lines after it
// have no ground. The last line counts every line that failed.
//
// WHAT IT READS OF THE VAULT'S OWN STORE: FIVE COUNTS, from a tab of its own at a page of the vault's host that runs
// no script, so that nothing of the vault's code runs for the read. Whether the database is there (it is opened only
// where the browser lists it: opening one that is not there would make an empty one in the vault's place); rows with
// the account's vault id; rows of kept keys; a row held from a backup file for the account; rows in all. Each is the
// store's own count over a key or a range of keys. No row and no id comes to the walk.
// OF THE DEVICE: how many passkeys it holds and whether each says the account. OF A COOKIE: its name, and that it is
// there. OF AN ACCOUNT'S OR A NAME'S TEXT: nothing in any line (<account>, <other name>).
//
// WHAT IT KEEPS OF A REQUEST: its place among the window's doings, its host, the page that asked, a status. NO BODY
// OF A REQUEST IS READ. Of the node's answer to a push: its outcome word, its level word, its block's number, and for
// a failure's line the words of a refusal; nothing else of it. Of the answer to a login its status alone. The chain's
// id is asked for once, by the walk, to name the account's row; it is printed nowhere. THE KEY FILE'S TEXT is said
// to the library as it is read (signin-lib.mjs `secretRead`), so no line this process writes holds it. WHILE THE TAB
// IS ON THE SIGN-IN PAGE'S FORMS OR ON THE ACCOUNTS' PAGE no picture is taken and a failure reads none of the page's
// text but the words of the elements named below, which hold no key.
import fs from "node:fs";

// BEFORE signin-lib.mjs IS LOADED (loading it starts the browser): a run that was not told its account ends here.
const K = process.env.KEY_ACCOUNT;
const keyFile = process.env.KEY_FILE;
if (!K || !keyFile || !fs.existsSync(keyFile)) {
    console.error("vault-first-by-key.mjs: KEY_ACCOUNT names an account held by a key file and KEY_FILE the file of its private key (key-account-chain.mjs gives both). Nothing was walked.");
    process.exit(2);
}
const { S, T, accounts, browser, check, done, noSecretOn, passkeys, person, prompts, readableName, results, root, secretOn, secretRead, sessionSub, step, welcome } = await import("./signin-lib.mjs");
const key = fs.readFileSync(keyFile, "utf8").trim();
secretRead(key);
/** A name no key controls: drawn here, and made by nobody. */
const OTHER = readableName("nok");
/** The line a wrong expectation is planted at (signin-lib.mjs reads the same word for the lines it runs). */
const wrongAt = process.env.WRONG_AT_STEP === undefined ? undefined : Number(process.env.WRONG_AT_STEP);

const ROUTE = "/common/accept-session";
const ENTER = "/common/enter";
const PUSH = "/push_transaction";
const LOGIN = "/login";
/** The vault's read of an account's record, through the vault's own host (Vault ui src/cli-login/chain-record.ts). */
const PROXY = "/proxy/auth-sig/graphql";
const CHAIN_ID = "/common/chainid";
/** A page every host serves that runs no script: where the walk's own reads are asked from. */
const WHOAMI = "/common/whoami";
/** The cookie a browser has, for the whole network, once it is signed in to anything there (CommonApi). */
const VISITOR = "__Secure-VISITOR";
const APP = "profiles";
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const HOME = `home.${root}`;
const TRANSACT = `transact.${root}`;
const PROFILES = `${APP}.${root}`;
/** The accounts' page at its own address: the sign-in page's manage step for the account, on the way back to Home. */
const MANAGE = `${S}://${SUPERVISOR}/sign-in.html?${new URLSearchParams({ step: "manage", app: "home", path: "/", account: K })}`;
/** The vault's unlock page at its own address, for a name, with Home as the way back. */
const unlockAt = (name) => `${S}://${VAULT}/passkey.html?${new URLSearchParams({ do: "vault", account: name, return: `${S}://${HOME}/` })}`;
/** The sign-in page at its own address, with nothing in it. */
const SIGN_IN_PAGE = `${S}://${SUPERVISOR}/sign-in.html`;
/** What the accounts' page says of an account whose key was brought in from a key file, and the action it offers (Supervisor ui src/sign-in/manage.ts). */
const IMPORTED = "Imported from a key file";
const CHANGE = "Change it to your passkey";
/** The form's button (src/sign-in/account.ts). */
const CHANGE_GO = "Change to my passkey";
/** The sign-in page's first button (src/sign-in/main.ts). */
const LOG_IN = "Log in";
// THE UNLOCK PAGE'S WORDS (Vault ui src/opened-with-words.ts, src/passkey/way-on.ts, src/passkey/page.ts).
/** Its first screen, while a passkey is asked for. */
const OPENING = "Opening your vault";
/** The button it offers where the browser wants a touch before a passkey is asked for, and the button of a stop that offers another try. */
const PASSKEY_BUTTON = "Use your passkey";
const NOT_MADE_TITLE = "Not a key this passkey makes";
const NOT_MADE = `The signing key ${K} has on the network is not one this passkey makes. Sign in to ${K} the way it was set up.`;
const NO_KEY_TITLE = `No key controls ${OTHER}`;
const NO_KEY = `There is no account named ${OTHER} that a key controls.`;
const NOT_CHECKED_TITLE = "Could not check the account";
/** Its sentence where the node refuses the read, for the network as the page itself names it. */
const notSignedIn = (network) => `This browser is not signed in to ${network}, so ${K} cannot be checked with the network. Sign in to ${K} first.`;
const SIGN_IN_TO = `Sign in to ${K}`;
/** The display name the walk types. */
const SHOWN = "Alice";
/** What an app's entering page says where the visitor is signed in and the key did not come (CommonApi, the entering page's script). */
const SENTENCE = "You are signed in, but this browser did not get your key for this app, so nothing can be sent from it yet.";
/** How long the tab is given to come to rest once a key is handed in, or a log-in pressed. */
const REST_MS = 90000;
/** How long the passkey's confirming and the form's drawing are given. */
const FORM_MS = 60000;
/** How long the unlock page is given to come to a screen that waits, or to send the tab on. */
const UNLOCK_MS = 60000;
/** How long Home's account menu is given to show its "Profile". */
const MENU_MS = 20000;
/** How long the Profile page is given to be drawn for the account. */
const VIEW_MS = 60000;
/** How long the page is given to answer a press of "Save". */
const ANSWER_MS = 60000;
/** The network as the vault's page names it, once the walk has read it there: written <network> in every line. */
let network = "";
/** A host as the walk names it: the app's name. Never the network's own name. */
const appOf = (host) => (host === root ? "(the network's own host)" : host.endsWith(`.${root}`) ? host.slice(0, -(root.length + 1)) : "(another host)");
/** A page as the walk names it: the app's name and the file, with nothing of the address's query. */
const pageName = (host, file) => `${appOf(host)}${file}`;
/**
 * Words of a page or of the node, for a line: the account written <account>, the name no key controls <other name>,
 * the network <network> or <host>, a long run of letters and digits (an id, a hash, a key) written as that, and cut.
 */
const plain = (text, most = 200) =>
    String(text ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .split(K)
        .join("<account>")
        .split(OTHER)
        .join("<other name>")
        .split(network.length >= 4 ? network : "\u0000")
        .join("<network>")
        .split(root)
        .join("<host>")
        .split(root.split(":")[0])
        .join("<host>")
        .split(root.split(".")[0])
        .join("<host>")
        .replace(/[0-9A-Za-z+/=_-]{40,}/g, "<a long value>")
        .slice(0, most);
const reason = (e) => plain(String(e?.message ?? e).split("\n")[0], 160);
/** A name a page gives for who is signed in, for a line. */
const who = (name) => (name === K ? "the account" : name === undefined || name === null || name === "" ? "nobody" : `another name ("${plain(String(name), 40)}")`);
const yes = (is) => (is ? "yes" : "no");

accounts({ K });
const a = await person("A", true);

// ------------------------------------------------------------ what the window did, in the order it did it
/** The place of each thing heard: one count for the tab's pages, the requests kept and their answers. */
let place = 0;
/** The tab's pages: { at, host, file, names }. `names`: what the address's query carries, by name; never a value. */
const road = [];
/** Every POST to the route that takes a session, to any host: { at, host, from, status, failed }. */
const posts = [];
/** Every POST to /login: { at, host, from, status, failed }. Of its answer the status alone. */
const logins = [];
/** Every POST to /push_transaction: { at, host, from, wait, status, reply, failed }. */
const pushes = [];
/** Every read of an account's record through a host's own proxy: { at, host, from, status, failed }. */
const reads = [];
/** Every host of the network the window asked anything of. */
const heardHosts = new Set();
/** The window's requests by count: asked, ended whole, failed, and the failed by their reason. */
const count = { asked: 0, ended: 0, failed: 0, why: new Map() };
const asked = new Map();
const ours = (host) => host === root || host.endsWith(`.${root}`);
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
a.context.on("request", ear((r) => {
    count.asked++;
    const to = new URL(r.url());
    if (!ours(to.host)) return;
    heardHosts.add(to.host);
    if (r.method() !== "POST") return;
    const kind = to.pathname === ROUTE ? "post" : to.pathname === PROXY ? "read" : to.pathname === LOGIN ? "login" : to.pathname.endsWith(PUSH) ? "push" : undefined;
    if (!kind) return;
    const entry = { kind, at: ++place, host: to.host, from: sender(r), ...(kind === "push" ? { wait: to.searchParams.get("wait_for") } : {}) };
    ({ post: posts, read: reads, login: logins, push: pushes })[kind].push(entry);
    asked.set(r, entry);
}));
a.context.on("response", ear(async (answer) => {
    const entry = asked.get(answer.request());
    if (!entry) return;
    entry.status = answer.status();
    entry.answeredAt = ++place;
    if (entry.kind !== "push") return;
    // The node's reply to a push (Transact/PUSH-LEVELS.md): what it says became of the transaction, and nothing else of it.
    try {
        const reply = await answer.json();
        entry.reply = { outcome: reply?.outcome, level: reply?.level, block: reply?.block?.number, error: reply?.error === undefined || reply?.error === null ? "" : typeof reply.error === "string" ? reply.error : JSON.stringify(reply.error), cause: reply?.refusal?.cause };
    } catch (e) {
        entry.reply = { unread: reason(e) };
    }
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
    return names.length > 24 ? `${names.slice(0, 12).join(" > ")} > (${names.length - 21} more) > ${names.slice(-9).join(" > ")}` : names.join(" > ");
};
/** The tab's pages since a place, the same way. */
const roadSince = (at) => {
    const names = road.filter((p) => p.at > at).map((p) => pageName(p.host, p.file)).filter((name, i, all) => name !== all[i - 1]);
    return names.length > 16 ? `${names.slice(0, 8).join(" > ")} > (${names.length - 14} more) > ${names.slice(-6).join(" > ")}` : names.join(" > ") || "(no page)";
};
/** How often the tab came to the vault's page on the way into an app from another page. */
const grantVisits = () => road.filter((p, i) => isGrant(p) && !(i > 0 && isGrant(road[i - 1]))).length;
const countSaid = () => `requests asked ${count.asked}, ended whole ${count.ended}, failed ${count.failed}${count.failed ? ` (${[...count.why].map(([why, n]) => `${plain(why, 40)} ${n}`).join(", ")})` : ""}`;
/** Every push heard has its answer taken, or failed: waited for as a state, with an end. */
const settled = async (ms = 15000) => {
    const end = Date.now() + ms;
    while (pushes.some((push) => !(push.reply || push.failed)) && Date.now() < end) await a.page.waitForTimeout(100);
};
/** One push, for a line: where it went, who asked, what the node answered. */
const pushSaid = (push) => {
    const reply = push.reply;
    const answered = push.failed
        ? `failed (${plain(push.failed, 60)})`
        : push.status === undefined
          ? "not answered"
          : `status ${push.status}${!reply ? "" : reply.unread ? `, its answer not read (${reply.unread})` : `, outcome "${plain(reply.outcome, 24)}", level "${plain(reply.level, 24)}", block ${Number.isInteger(reply.block) ? reply.block : "none"}${reply.error ? `, the node's words: "${plain(reply.error)}"` : ""}${reply.cause ? ` (refused by the ${plain(reply.cause, 24)})` : ""}`}`;
    return `POST ${pageName(push.host, PUSH)}${push.wait ? `?wait_for=${plain(push.wait, 12)}` : ""} from ${from(push)}: ${answered}`;
};
/** The reads of an account's record since a count of them, for a line: how many, their answers, who asked. */
const readsSaid = (since) => {
    const mine = reads.slice(since);
    return `${tally(mine)}${mine.length ? `, asked from ${[...new Set(mine.map(from))].join(", ")}` : ""}`;
};

/** What the Profile page says beside its button, as last read; for a failure's words. */
let pageSaid = "";
/** What was heard, by count: for a failure's words. */
const heardSaid = () =>
    `pushes heard: ${pushes.length}${pushes.length ? ` [${pushes.slice(-3).map(pushSaid).join(" | ")}${pushes.length > 3 ? " | and earlier ones" : ""}]` : ""}; reads of an account's record: ${tally(reads)}; POSTs to ${LOGIN}: ${tally(logins)}; posts to ${ROUTE}: ${tally(posts)}; the tab's visits to the vault's page on the way into an app: ${grantVisits()}; the Profile page says beside its button: "${plain(pageSaid)}"; ${countSaid()}; the tab's road: ${roadSaid()}`;
/** How many lines failed and the walk went on. */
let reds = 0;
/** A line of the road: where it fails, its words go on with what was heard, and the walk ends there (signin-lib.mjs `step`). */
const hold = (label, body) =>
    step(a, label, async (page) => {
        try {
            return await body(page);
        } catch (e) {
            await settled(3000).catch(() => {});
            throw new Error(`${plain(String(e?.message ?? e).split("\n")[0], 1200)}. WHAT WAS HEARD: ${heardSaid()}${reds ? `. BEFORE THIS LINE ${reds} LINE(S) FAILED AND THE WALK WENT ON: ${reds + 1} FAILED IN ALL, whatever the count below says` : ""}`);
        }
    });
/**
 * A line of the unlock page: where it fails, it is printed as it fails, with what was heard, AND THE WALK GOES ON.
 * The next line starts from an address of its own. Of the page nothing is read for the failure but what the line
 * itself read.
 */
const goesOn = async (label, body) => {
    a.log.length = 0;
    a.visited.length = 0;
    try {
        const out = await body(a.page);
        if (results.length + 1 === wrongAt) throw new Error(`THE WRONG-EXPECTATION LINE (WRONG_AT_STEP=${wrongAt}): the line held, and the walk expects here that it did not`);
        results.push(true);
        console.log(`ok   ${label}${out ? " — " + out : ""}`);
    } catch (e) {
        reds++;
        await settled(3000).catch(() => {});
        console.log(`FAIL ${label} — ${plain(String(e?.message ?? e).split("\n")[0], 1600)}. THE WALK GOES ON. WHAT WAS HEARD: ${heardSaid()}`);
    }
};

/** The text of one element a page says a thing with, where it shows, as the page has it; else nothing. Compared, and printed only through `plain`. */
const rawOf = async (page, id) => {
    const el = page.locator(`#${id}`).first();
    if (!(await el.isVisible().catch(() => false))) return "";
    return ((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "").replace(/\s+/g, " ").trim();
};
/** The same, for a line. */
const wordsOf = async (page, id) => plain(await rawOf(page, id), 300);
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
/** The tab is waited for at Home: whether it came. */
const comesHome = async (page, ms = 30000) => {
    const end = Date.now() + ms;
    while (!atHome(page) && Date.now() < end) await page.waitForTimeout(150);
    return atHome(page);
};
/**
 * Where the tab stands and what its page says, for a failure's words: the words of the elements a page of the vault
 * and the sign-in page say a thing with (a title, a line under it, a notice, of each view), and on an entering page
 * its line and its two links; of no field, and nothing of the accounts' page's body, which draws the account's keys.
 */
const stood = async (page) => {
    const words = [];
    for (const id of atEntering(page) ? ["status", "again", "on"] : ["title", "lede", "notice", "acct-title", "acct-lede", "acct-notice", "mg-title", "mg-notice", "working-title", "working-detail", "done-detail", "refused-title"]) {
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
const screenSaid = (screen) => `#title: "${screen.title}"; #lede: "${screen.lede}"; ${screen.act ? `its button (#act): "${screen.act}"` : "no button (#act)"}; ${screen.cancel ? `its way back (#cancel): "${screen.cancel}"` : "no way back (#cancel)"}`;
const vaultSaid = (screen, pressed = 0) => `a screen of ${pageName(VAULT, screen.file)} waits for a press: ${screenSaid(screen)}. ${pressed ? `The walk had pressed "${PASSKEY_BUTTON}" once before it, and pressed nothing here` : "The walk pressed neither"}`;
/** One look at an app's entering page: its line, and its two links where it shows them (it then waits for a press). */
const enteringScreen = async (page) => ({ status: await wordsOf(page, "status"), again: await wordsOf(page, "again"), on: await wordsOf(page, "on") });
const enteringSaid = (screen) => `the entering page of ${pageName(screen.host ?? "", "")} stopped: #status: "${screen.status}"; #again: "${screen.again || "(not shown)"}"; #on: "${screen.on || "(not shown)"}". The walk pressed neither`;
/**
 * Where the tab comes to rest once a key is handed in or a log-in pressed:
 *   `home`      at Home, and still there a moment later;
 *   `entering`  on an entering page while its line says SENTENCE (its line and its two links as read);
 *   `vault`     on a page of the vault's whose screen waits for a press, the same at two looks a second apart;
 *   `notice`    on the sign-in page, which stands with a notice, the same at two looks a second apart;
 *   `nowhere`   none of these within the time.
 * `byPasskey`: the road asks for a passkey on the vault's page. Where that page waits on its button for the passkey
 * (a browser that wants the person's touch first), the walk prints the screen's words and presses the button, once;
 * and the sign-in page's first screen is looked at for a notice too.
 */
const comesToRest = async (page, byPasskey = false) => {
    const end = Date.now() + REST_MS;
    let last;
    let since = 0;
    let pressed = 0;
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
            if (atHome(page)) return { home: true, pressed };
        } else if (atEntering(page)) {
            last = undefined;
            const screen = await enteringScreen(page);
            if (screen.status === SENTENCE && atEntering(page)) return { entering: { ...screen, host: hostOf(page) }, pressed };
        } else if (hostOf(page) === VAULT) {
            const screen = await vaultScreen(page);
            if (same(screen.waits ? `vault ${JSON.stringify(screen)}` : undefined)) {
                if (!byPasskey || pressed || screen.act !== PASSKEY_BUTTON) return { vault: screen, pressed };
                console.log(`told THE VAULT'S PAGE WAITS ON ITS BUTTON FOR THE PASSKEY: ${screenSaid(screen)}; the walk presses "${screen.act}" once, as a person would`);
                await page.click("#act");
                pressed = 1;
                last = undefined;
            }
        } else if (hostOf(page) === SUPERVISOR) {
            const words = (await wordsOf(page, "acct-notice")) || (byPasskey ? await wordsOf(page, "notice") : "");
            if (same(words ? `notice ${words}` : undefined)) return { notice: words, pressed };
        } else last = undefined;
        if (Date.now() > end) return { nowhere: true, pressed };
        await page.waitForTimeout(300);
    }
};
const restSaid = (rest) =>
    rest.home ? "at Home" : rest.entering ? "on an entering page, which says that the key did not come" : rest.vault ? `at ${pageName(VAULT, rest.vault.file)}, on a screen that waits for a press` : rest.notice ? `on the sign-in page, which stands with the notice "${rest.notice}"` : `nowhere within ${REST_MS / 1000} s`;
/** Why the tab is not at Home, for a failure's words. */
const notHomeSaid = async (page, rest) => (rest.vault ? vaultSaid(rest.vault, rest.pressed) : rest.entering ? enteringSaid(rest.entering) : await stood(page));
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

// ------------------------------------------------------------ the unlock page
/**
 * Where a visit to the vault's unlock page ends:
 *   `stop`     a screen of that page that shows a button or a way back, the same at two looks: its words as read;
 *   `left`     the tab is on a page of another host (the page sent it on): that host and file;
 *   `nowhere`  neither within the time.
 * `pressed`: where the page's FIRST screen waits on its button for the passkey (a browser that wants the person's
 * touch first), the walk prints the screen's words and presses the button, once; every other screen that waits is a
 * stop, and nothing is pressed on it here.
 */
const unlockEnds = async (page) => {
    const end = Date.now() + UNLOCK_MS;
    let last;
    let since = 0;
    let pressed = 0;
    for (;;) {
        const host = hostOf(page);
        if (host === VAULT) {
            const screen = await vaultScreen(page);
            const said = screen.title !== "" && (screen.act !== "" || screen.cancel !== "") ? JSON.stringify(screen) : undefined;
            if (said === undefined || said !== last) {
                last = said;
                since = Date.now();
            } else if (Date.now() - since >= 700) {
                if (pressed || screen.title !== OPENING || screen.act !== PASSKEY_BUTTON) return { stop: screen, pressed };
                console.log(`told THE UNLOCK PAGE WAITS ON ITS BUTTON FOR THE PASSKEY: ${screenSaid(screen)}; the walk presses "${screen.act}" once, as a person would`);
                await page.click("#act");
                pressed = 1;
                last = undefined;
            }
        } else if (host !== "") return { left: { host, file: fileOf(page) }, pressed };
        if (Date.now() > end) return { nowhere: true, pressed };
        await page.waitForTimeout(200);
    }
};
/** A visit to the unlock page that came to no stop fails the line here, with where the tab went or what the page says. */
const stopped = async (page, end) => {
    if (end.stop) return;
    throw new Error(end.left ? `the unlock page came to no stop: the tab left it for ${pageName(end.left.host, end.left.file)}` : `the unlock page came to no screen that waits within ${UNLOCK_MS / 1000} s; ${await stood(page)}`);
};
/** A stop of the unlock page as the page has it: compared with the page's own words, and printed only through `stopSaid`. */
const stopOf = async (page) => {
    const stop = { title: await rawOf(page, "title"), who: await rawOf(page, "who"), lede: await rawOf(page, "lede"), act: await rawOf(page, "act"), cancel: await rawOf(page, "cancel") };
    // (The page's line under its title is "<name> on <network>": the network's name, as the page has it, is taken from there.)
    for (const name of [K, OTHER]) if (stop.who.startsWith(`${name} on `)) network = stop.who.slice(`${name} on `.length);
    return stop;
};
const stopSaid = (stop) => `#title: "${plain(stop.title, 120)}"; under it (#who): "${plain(stop.who, 120)}"; #lede: "${plain(stop.lede, 320)}"; ${stop.act ? `its button (#act): "${plain(stop.act, 80)}"` : "no button (#act)"}; ${stop.cancel ? `its way back (#cancel): "${plain(stop.cancel, 40)}"` : "no way back (#cancel)"}`;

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
/** The chain's id as the node gives it, asked for once: it names the account's row in the vault's store, and is printed nowhere. */
let chain;
const chainOf = async () => {
    if (chain) return chain;
    const got = await fromOwnTab(
        SUPERVISOR,
        async (path) => {
            const reply = await fetch(path, { cache: "no-store" });
            return reply.ok ? await reply.json() : null;
        },
        CHAIN_ID,
    );
    const text = typeof got === "string" ? got.toLowerCase() : "";
    if (!/^[0-9a-f]{64}$/.test(text)) throw new Error("the chain's id was not read as 64 hex digits by the walk's own asking");
    return (chain = text);
};
/**
 * THE VAULT'S OWN STORE, BY FIVE COUNTS AND NOTHING ELSE (Vault ui src/store.ts: the database "psibase-vault", its
 * store "vaults", a vault's row under <chain id>:<name>, a kept key under key:..., what is held from a backup file
 * under restore:<chain id>:<name>). Asked from a tab of the walk's own at a page of the vault's host that runs no
 * script. THE DATABASE IS OPENED ONLY WHERE THE BROWSER LISTS IT: opening one that is not there would make an empty
 * one in the vault's place. Each figure is the store's own count over a key or a range of keys; no row is read and
 * no id leaves the page.
 */
const storeCounts = async (name) => {
    const id = `${await chainOf()}:${name}`;
    const got = await fromOwnTab(
        VAULT,
        async ([host, id]) => {
            if (location.host !== host) return { elsewhere: true };
            const none = { listed: false, vault: 0, keys: 0, held: 0, all: 0 };
            if (!(await indexedDB.databases()).some((one) => one.name === "psibase-vault")) return none;
            const open = await new Promise((ok, no) => {
                const asking = indexedDB.open("psibase-vault");
                asking.onsuccess = () => ok(asking.result);
                asking.onerror = () => no(asking.error);
            });
            try {
                if (!open.objectStoreNames.contains("vaults")) return { ...none, listed: true };
                const count = (range) =>
                    new Promise((ok, no) => {
                        const rows = open.transaction("vaults").objectStore("vaults");
                        const asking = range ? rows.count(range) : rows.count();
                        asking.onsuccess = () => ok(asking.result);
                        asking.onerror = () => no(asking.error);
                    });
                return { listed: true, vault: await count(IDBKeyRange.only(id)), keys: await count(IDBKeyRange.bound("key:", "key:\uffff")), held: await count(IDBKeyRange.only(`restore:${id}`)), all: await count() };
            } finally {
                open.close();
            }
        },
        [VAULT, id],
    );
    if (!got || got.elsewhere) throw new Error("the walk's own tab did not come to a page of the vault's host, so the vault's store was not read");
    return got;
};
const countsSaid = (kept, whose = "the account") => `the vault's database is there: ${yes(kept.listed)}; rows with ${whose}'s vault id: ${kept.vault}; kept-key rows: ${kept.keys}; a row held from a backup file for ${whose}: ${kept.held}; rows in all: ${kept.all}`;
/** The window's cookies: how many, and whether the network-wide one is among them. By name; no value is looked at. */
const cookies = async () => {
    const names = (await a.context.cookies()).map((cookie) => cookie.name);
    return { n: names.length, visitor: names.includes(VISITOR) };
};
/** The device: how many passkeys it holds, and whether each says the account (its user id begins with the account's name and "@"). Nothing else of a passkey is taken. */
const device = async () => {
    const says = (await passkeys(a)).map((one) => String(one.says).split("@")[0] === K);
    return { n: says.length, says: says.length > 0 && says.every(Boolean) };
};

// ------------------------------------------------------------ the walk's own removing
/** What a page can remove of what its own host keeps in this browser (run in the page): counts of what it found, and of the databases it could not remove. */
const forgetHere = async () => {
    const found = { local: 0, session: 0, databases: 0, stuck: 0, caches: 0, workers: 0 };
    try {
        found.local = localStorage.length;
        localStorage.clear();
        found.session = sessionStorage.length;
        sessionStorage.clear();
    } catch {
        found.stuck++;
    }
    for (const { name } of await indexedDB.databases()) {
        if (!name) continue;
        found.databases++;
        const gone = await new Promise((ok) => {
            const asking = indexedDB.deleteDatabase(name);
            const timer = setTimeout(() => ok(false), 5000);
            asking.onsuccess = () => {
                clearTimeout(timer);
                ok(true);
            };
            asking.onerror = () => {
                clearTimeout(timer);
                ok(false);
            };
        });
        if (!gone) found.stuck++;
    }
    if (globalThis.caches)
        for (const name of await caches.keys()) {
            found.caches++;
            await caches.delete(name);
        }
    if (navigator.serviceWorker)
        for (const worker of await navigator.serviceWorker.getRegistrations()) {
            found.workers++;
            await worker.unregister();
        }
    return found;
};
/** The tab goes to a page of `host` that runs no script, and that page removes what it can of the host's own. */
const forgets = async (page, host) => {
    await page.goto(`${S}://${host}${WHOAMI}`, { timeout: 10000 }).catch(() => {});
    if (hostOf(page) !== host) return { host, reached: false };
    try {
        return { host, reached: true, ...(await page.evaluate(forgetHere)) };
    } catch (e) {
        return { host, reached: true, why: reason(e) };
    }
};
/** Whether a host's removing left something: not reached, not run, or a database that did not go. */
const leftSomething = (one) => !one.reached || !!one.why || one.stuck > 0;
const forgotSaid = (did) => {
    const sum = (what) => did.reduce((n, one) => n + (one[what] ?? 0), 0);
    const left = did.filter(leftSomething);
    return `hosts: ${did.length} (${did.map((one) => appOf(one.host)).join(", ")}); found and removed: databases ${sum("databases")}, entries of local storage ${sum("local")}, of session storage ${sum("session")}, caches ${sum("caches")}, workers ${sum("workers")}; left by it: ${left.length ? left.map((one) => `${appOf(one.host)} (${!one.reached ? "its page was not reached" : one.why ? `not run: ${one.why}` : `${one.stuck} not removed`})`).join(", ") : "nothing"}`;
};
/** The browser's own call for an origin's storage, for one host: whether it was taken. */
const forgetsByBrowser = (host) =>
    a.cdp.send("Storage.clearDataForOrigin", { origin: `${S}://${host}`, storageTypes: "indexeddb,local_storage,cache_storage,service_workers" }).then(
        () => true,
        () => false,
    );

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

// ------------------------------------------------------------ the walk
// 1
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

// 2
await hold("HOME, AS THE ACCOUNT: the tab rests at Home, whose session and whose dock name the account", async (page) => {
    check(rest.home, `the tab came to rest ${restSaid(rest)}: ${await notHomeSaid(page, rest)}`);
    const says = await homeSays(page);
    check(says.session === K, `Home's session names ${who(says.session)}`);
    check(says.dock === K, `Home's dock names ${who(says.dock)}`);
    // (Still there once its dock has said who is signed in: Home sent the tab nowhere else.)
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}`);
    const kept = await storeCounts(K);
    const held = await cookies();
    const has = await device();
    console.log(`told THE BROWSER AFTER THE KEY-FILE WAY IN (said here; the next line holds the first of these before it opens the unlock page): of the vault's own store, by count, from a page of the vault's host that runs no script: ${countsSaid(kept)}; the network-wide cookie ${VISITOR} is held: ${yes(held.visitor)} (cookies in all: ${held.n}); the device holds ${has.n} passkey(s), and each says the account: ${yes(has.says)}`);
    return `Home's session and Home's dock name the account; POSTs to ${LOGIN} by now: ${tally(logins)}`;
});

// 3
/** The first visit to the unlock page: what was read before it, the counts of what was heard then, and how the visit ended. */
let notTheKey;
await goesOn(`NOT THE KEY, THE STOP: this browser keeps no vault of the account, the device's one passkey says the account, and the chain's keys of the account are the key file's. The vault's unlock page, opened by its own address for the account, asks for a passkey once and stops: its title is "${NOT_MADE_TITLE}", under it "${plain(NOT_MADE, 300)}", its button "${PASSKEY_BUTTON}" and its way back "Cancel"`, async (page) => {
    const before = await storeCounts(K);
    check(before.vault === 0, `THE STATE AFTER THE KEY-FILE WAY IN IS NOT AS THIS WALK TAKES IT, WHICH IS NOT THE PAGE'S RULE FAILING: this browser keeps a vault row of the account before the unlock page is opened (${countsSaid(before)}). The unlock page was not opened`);
    const has = await device();
    notTheKey = { before, pushes: pushes.length, logins: logins.length, reads: reads.length };
    await page.goto(unlockAt(K)).catch(() => {});
    const end = await unlockEnds(page);
    notTheKey.end = end;
    const asks = prompts(a);
    await stopped(page, end);
    const stop = await stopOf(page);
    const said = stopSaid(stop);
    check(stop.title === NOT_MADE_TITLE, `the stop's title is not "${NOT_MADE_TITLE}": ${said}`);
    check(stop.lede === NOT_MADE, `the stop's sentence is not "${plain(NOT_MADE, 300)}": ${said}`);
    check(stop.act === PASSKEY_BUTTON, `the stop's button is not "${PASSKEY_BUTTON}": ${said}`);
    check(stop.cancel === "Cancel", `the stop has no way back "Cancel": ${said}`);
    check(asks.get === 1 + end.pressed && asks.create === 0, `the page asked for a passkey ${asks.get} time(s) and ${asks.create} were made (the walk's presses of "${PASSKEY_BUTTON}" before the stop: ${end.pressed}); ${said}`);
    return `before the page was opened: ${countsSaid(before)}; the device holds ${has.n} passkey(s), each saying the account: ${yes(has.says)}. Opened BY ITS OWN ADDRESS (members: ${road[road.length - 1]?.names.join(", ")}). The stop: ${said}. The passkey asked for ${asks.get} time(s), ${asks.narrowed} of them naming a passkey, ${asks.create} made; the walk's presses before the stop: ${end.pressed}; the page's reads of the account's record: ${readsSaid(notTheKey.reads)}`;
});

// 4
await goesOn(`NOT THE KEY, AFTER THE STOP: NOTHING KEPT, NOTHING SENT: read while that stop stands: the vault's store holds no vault row of the account, as many kept-key rows and rows in all as before the page was opened, and nothing held from a backup file; since the page was opened the browser made no POST to ${PUSH} and none to ${LOGIN}; "Cancel" pressed, the tab is at the return address, Home`, async (page) => {
    check(notTheKey?.end, "the line before did not open the unlock page, so there is nothing after it to read");
    const { before, end } = notTheKey;
    const after = await storeCounts(K);
    const sent = { pushes: pushes.length - notTheKey.pushes, logins: logins.length - notTheKey.logins };
    const fails = [];
    if (after.vault !== 0) fails.push("THE FIND: A VAULT ROW OF THE ACCOUNT IS KEPT IN THIS BROWSER AFTER A PASSKEY THAT DOES NOT MAKE THE CHAIN'S KEY WAS USED ON THE UNLOCK PAGE");
    if (after.keys !== before.keys) fails.push(`the kept-key rows went from ${before.keys} to ${after.keys}`);
    if (after.held !== 0) fails.push("a row held from a backup file for the account is there");
    if (after.all !== before.all) fails.push(`the rows in all went from ${before.all} to ${after.all}`);
    if (sent.pushes !== 0 || sent.logins !== 0) fails.push(`since the page was opened the browser made ${sent.pushes} POST(s) to ${PUSH} and ${sent.logins} to ${LOGIN}`);
    let back;
    if (end.stop && hostOf(page) === VAULT && (await rawOf(page, "cancel")) !== "") {
        await page.click("#cancel");
        const home = await comesHome(page);
        if (!home) fails.push(`"Cancel" pressed, and the tab is not at Home: ${await stood(page)}`);
        back = home ? `"Cancel" pressed: the tab is at Home, whose dock names ${who((await homeSays(page)).dock)}` : '"Cancel" pressed';
    } else {
        back = `nothing pressed (${end.stop ? "the stop shows no way back" : "no stop stood"}); the tab stands at ${pageName(hostOf(page), fileOf(page))}`;
        if (end.stop) fails.push("the stop shows no way back to press");
    }
    const told = `before the page was opened: ${countsSaid(before)}; after the stop: ${countsSaid(after)}; POSTs to ${PUSH} since the page was opened: ${sent.pushes}, to ${LOGIN}: ${sent.logins}; ${back}`;
    check(fails.length === 0, `${fails.join("; ")}. ${told}`);
    return told;
});

// 5
await goesOn(`NO KEY RECORD: the unlock page, opened by its own address for a name no key controls, says "${plain(NO_KEY_TITLE)}", under it "${plain(NO_KEY)}", and shows "Back" and nothing beside it; "Back" pressed, the tab is at the return address, Home`, async (page) => {
    const readsBefore = reads.length;
    await page.goto(unlockAt(OTHER)).catch(() => {});
    const end = await unlockEnds(page);
    const asks = prompts(a);
    await stopped(page, end);
    const stop = await stopOf(page);
    const said = stopSaid(stop);
    check(stop.title === NO_KEY_TITLE, `the title is not "${plain(NO_KEY_TITLE)}": ${said}`);
    check(stop.lede === NO_KEY, `the sentence is not "${plain(NO_KEY)}": ${said}`);
    check(stop.act === "Back", `the button is not "Back": ${said}`);
    check(stop.cancel === "", `a second control stands beside "Back": ${said}`);
    const kept = await storeCounts(OTHER);
    check(kept.vault === 0, `a vault row of the name is kept in this browser: ${countsSaid(kept, "the name")}`);
    await page.click("#act");
    check(await comesHome(page), `"Back" pressed, and the tab is not at Home: ${await stood(page)}`);
    return `opened BY ITS OWN ADDRESS (members: do, account, return). ${said}. BEFORE THE PAGE SAID IT, IT ASKED FOR A PASSKEY ${asks.get} time(s) (the read that decides is the one after the passkey), ${asks.create} made; the walk's presses before the stop: ${end.pressed}; the page's reads of the name's record: ${readsSaid(readsBefore)}; rows with the name's vault id after: ${kept.vault}; "Back" pressed: the tab is at Home`;
});

// 6
await hold(`THE FORM: the accounts' page, opened by its own address, draws the account, says "${IMPORTED}" and offers "${CHANGE}"; that pressed, the passkey is confirmed on the vault's page, and the form "${CHANGE}" stands for the account with its button "${CHANGE_GO}" and no notice`, async (page) => {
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
    return `by its own address (Home's "Account & keys" inside the dock's frame is not walked); the accounts' page says "${IMPORTED}" and offers "${CHANGE}", pressed; the passkey: asked for ${asks.get} time(s), ${asks.narrowed} of them naming the passkey wanted, ${asks.create} made; the walk's presses on the vault's page: ${to.pressed}${to.pressed ? ` ("${PASSKEY_BUTTON}", its words said above)` : " (the page asked at once and the device answered)"}; the form stands: "${title}", "${plain(lede, 160)}", its button "${button}"`;
});

// 7
/** The page's own push and what came of it, once made: { pressedAt, rest, push }. */
let change;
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
    return `"${CHANGE_GO}" pressed; one POST to ${pageName(push.host, PUSH)}${push.wait ? `?wait_for=${plain(push.wait, 12)}` : ""} from ${from(push)}, answered 200; pushes heard before the press: ${earlier}; ${now}`;
});

// 8
await hold('THE NODE\'S WORD: the answer to that POST says the transaction is applied in a block: its outcome is "ok", its level "block" (or "final"), and it names the block by a number above 0', async () => {
    const reply = change.push.reply;
    check(reply && !reply.unread, `the node's answer was not read${reply?.unread ? ` (${reply.unread})` : ""}`);
    check(reply.outcome === "ok", `the node's answer says outcome "${plain(reply.outcome, 24)}", level "${plain(reply.level, 24)}"${reply.error ? `, and its words are: "${plain(reply.error)}"` : ""}${reply.cause ? ` (refused by the ${plain(reply.cause, 24)})` : ""}`);
    check(reply.level === "block" || reply.level === "final", `the node's answer says outcome "ok" at level "${plain(reply.level, 24)}"`);
    check(Number.isInteger(reply.block) && reply.block > 0, `the node's answer names no block (it says ${plain(String(reply.block), 24)})`);
    return `outcome "ok", level "${reply.level}", block ${reply.block}`;
});

// 9
await hold("HOME, AFTER THE CHANGE: the tab rests at Home, whose session and whose dock name the account", async (page) => {
    const { rest: rested } = change;
    check(rested.home, `after the push the tab came to rest ${restSaid(rested)}: ${await notHomeSaid(page, rested)}`);
    const says = await homeSays(page);
    check(says.session === K, `Home's session names ${who(says.session)}`);
    check(says.dock === K, `Home's dock names ${who(says.dock)}`);
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}`);
    return `Home's session and Home's dock name the account; POSTs to ${LOGIN} by now: ${tally(logins)}; the tab's visits to the vault's page on the way into an app: ${grantVisits()}; the tab's road since the press: ${roadSince(change.pressedAt)}`;
});

// 10
await hold(`THE ACCOUNTS' PAGE, AFTER: opened again by its own address, it draws the account and no longer says "${IMPORTED}"`, async (page) => {
    const shown = await openManage(page);
    check(shown, `the accounts' page did not open: ${await stood(page)}`);
    check(shown.panel, `the accounts' page draws no panel for the account: ${await stood(page)}`);
    check(!shown.imported, `the accounts' page still says "${IMPORTED}" of the account`);
    const kept = await storeCounts(K);
    console.log(`told THE VAULT'S OWN STORE AFTER THE CHANGE (said, not held): ${countsSaid(kept)}`);
    return `the account's panel is drawn, without "${IMPORTED}"; it offers "${CHANGE}": ${yes(shown.change)}`;
});

// 11
await goesOn(`THE KEY, ON THE VAULT'S OWN PAGE: THE WALK REMOVES WHAT THE VAULT'S HOST ALONE KEEPS IN THIS BROWSER (its own doing, from a page of that host that runs no script; the cookies stay, so the node still knows the browser), and no vault row of the account is left. The unlock page, opened by the same address as in the line "NOT THE KEY", with the same passkey, comes to no stop and sends the tab to the return address, Home; a vault row of the account is there`, async (page) => {
    const forgot = await forgets(page, VAULT);
    // (The accounts' page's document, which draws the account's keys, is gone once the tab is on a page of another host.)
    if (hostOf(page) !== SUPERVISOR) noSecretOn(a);
    check(!leftSomething(forgot), `the walk's removing of what the vault's host keeps left something: ${forgotSaid([forgot])}`);
    const before = await storeCounts(K);
    check(before.vault === 0, `after the walk's removing a vault row of the account is still there: ${countsSaid(before)}`);
    const held = await cookies();
    const readsBefore = reads.length;
    a.log.length = 0;
    const openedAt = place;
    await page.goto(unlockAt(K)).catch(() => {});
    const end = await unlockEnds(page);
    const asks = prompts(a);
    if (end.stop) throw new Error(`the unlock page stopped: ${stopSaid(await stopOf(page))}`);
    if (!end.left) throw new Error(`the unlock page neither stopped nor sent the tab on within ${UNLOCK_MS / 1000} s; ${await stood(page)}`);
    // (The first page of another host the tab came to after the unlock page: where that page sent it.)
    const sentTo = road.filter((p) => p.at > openedAt).find((p) => p.host !== VAULT) ?? end.left;
    check(sentTo.host === HOME && !sentTo.file.startsWith(ENTER), `the unlock page sent the tab to ${pageName(sentTo.host, sentTo.file)}, not to the return address`);
    const after = await storeCounts(K);
    check(after.vault === 1, `no vault row of the account is there after the unlock: ${countsSaid(after)}`);
    check(asks.get === 1 + end.pressed && asks.create === 0, `the page asked for a passkey ${asks.get} time(s) and ${asks.create} were made (the walk's presses of "${PASSKEY_BUTTON}": ${end.pressed})`);
    return `the walk's removing: ${forgotSaid([forgot])}; then: ${countsSaid(before)}; the network-wide cookie ${VISITOR} still held: ${yes(held.visitor)}. THE SAME ADDRESS, PASSKEY AND PAGE AS IN "NOT THE KEY"; what differs is the key the chain names. No stop; the page sent the tab to ${pageName(sentTo.host, sentTo.file)}; the passkey asked for ${asks.get} time(s), ${asks.create} made; the page's reads of the account's record: ${readsSaid(readsBefore)}; after: ${countsSaid(after)}. What Home does next, with a vault and no kept key, is not held`;
});

// 12
await hold(`THE BROWSER FORGETS THE NETWORK, BY THE WALK'S OWN DOING AND NO PERSON'S PRESS: on every host of the network the window asked anything of, the tab goes to a page of that host that runs no script, which removes what a page can remove of its host's own (databases, local and session storage, caches, workers); then the window's cookies are cleared. After it: no database of the vault's on the vault's host, no cookie, and the device still holds its one passkey, which says the account`, async (page) => {
    let closed = 0;
    for (const tab of a.context.pages())
        if (tab !== page) {
            await tab.close().catch(() => {});
            closed++;
        }
    const hosts = [...heardHosts].sort();
    const did = [];
    for (const host of hosts) did.push(await forgets(page, host));
    // (No form or accounts' page of the sign-in page's is in the tab now.)
    if (fileOf(page) !== "/sign-in.html") noSecretOn(a);
    // (Read while the node still knows the browser: the cookies go last.)
    let kept = await storeCounts(K);
    const listedStill = kept.listed;
    const left = [...new Set([...did.filter(leftSomething).map((one) => one.host), ...(listedStill ? [VAULT] : [])])];
    let second = "nothing was left by it, and no other way was used";
    if (left.length) {
        const taken = [];
        for (const host of left) taken.push(`${appOf(host)}: ${(await forgetsByBrowser(host)) ? "taken" : "refused"}`);
        kept = await storeCounts(K);
        second = `IT LEFT SOMETHING (the vault's database still listed after it: ${yes(listedStill)}; hosts that kept something: ${left.map(appOf).join(", ")}), SO THE BROWSER'S OWN CALL FOR AN ORIGIN'S STORAGE (databases, local storage, caches, workers; not session storage) WAS MADE FOR THOSE HOSTS: ${taken.join(", ")}`;
    }
    await a.context.clearCookies();
    await page.goto("about:blank").catch(() => {});
    const held = await cookies();
    const has = await device();
    const told = `tabs of the walk's closed first: ${closed}. BY PAGES OF EACH HOST: ${forgotSaid(did)}; ${second}. Then the window's cookies cleared and the tab left on an empty page. After it: ${countsSaid(kept)}; cookies: ${held.n} (the network-wide one held: ${yes(held.visitor)}); the device holds ${has.n} passkey(s), each saying the account: ${yes(has.says)}`;
    check(!kept.listed, `the vault's database is still there after the walk's removing. ${told}`);
    check(held.n === 0, `the window still holds ${held.n} cookie(s) after they were cleared. ${told}`);
    check(has.n === 1 && has.says, `the device does not hold its one passkey for the account any more. ${told}`);
    return told;
});

// 13
await goesOn(`REFUSED, AND SAID BEFORE ANY PASSKEY IS ASKED FOR: in the browser that forgot the network, the unlock page, opened by its own address for the account, says "${NOT_CHECKED_TITLE}", under it "${plain(notSignedIn("<network>"), 300)}" (the network as the page's own line under its title names it), and shows the one button "${plain(SIGN_IN_TO)}" with no way back beside it; the page asked for no passkey and none was made`, async (page) => {
    const readsBefore = reads.length;
    await page.goto(unlockAt(K)).catch(() => {});
    const end = await unlockEnds(page);
    const asks = prompts(a);
    await stopped(page, end);
    const stop = await stopOf(page);
    const said = stopSaid(stop);
    check(stop.title === NOT_CHECKED_TITLE, `the title is not "${NOT_CHECKED_TITLE}": ${said}`);
    const named = stop.who.startsWith(`${K} on `) ? stop.who.slice(`${K} on `.length) : "";
    check(named !== "", `the page's line under its title does not read "<account> on <network>": ${said}`);
    check(stop.lede === notSignedIn(named), `the sentence is not "${plain(notSignedIn("<network>"), 300)}" with the network as the page names it: ${said}`);
    check(stop.act === SIGN_IN_TO, `the button is not "${plain(SIGN_IN_TO)}": ${said}`);
    check(stop.cancel === "", `a way back stands beside the button: ${said}`);
    check(asks.get === 0 && asks.create === 0 && end.pressed === 0, `THE PAGE ASKED FOR A PASSKEY: ${asks.get} time(s), ${asks.create} made, the walk's presses of "${PASSKEY_BUTTON}": ${end.pressed}; ${said}`);
    const held = await cookies();
    return `opened BY ITS OWN ADDRESS (members: do, account, return), storage not kept apart, no test switch. ${said}. The passkey asked for ${asks.get} time(s), ${asks.create} made (on the same page the count moved in the lines "NOT THE KEY" and "NO KEY RECORD"); the page's reads of the account's record: ${readsSaid(readsBefore)}; cookies held: ${held.n}`;
});

// 14
await goesOn(`REFUSED, THE ONE WAY ON: "${plain(SIGN_IN_TO)}" pressed, the tab is at the sign-in page of the supervisor's host, whose address carries nothing; its first screen shows the name's field and the button "${LOG_IN}"; still no passkey was asked for`, async (page) => {
    check(hostOf(page) === VAULT && (await rawOf(page, "act")) === SIGN_IN_TO, `the unlock page does not stand with its button "${plain(SIGN_IN_TO)}": ${await stood(page)}`);
    await page.click("#act");
    const up = await welcome(page).then(
        () => true,
        () => false,
    );
    check(up, `the sign-in page's first screen did not come: ${await stood(page)}`);
    check(hostOf(page) === SUPERVISOR && fileOf(page) === "/sign-in.html", `the button led to ${pageName(hostOf(page), fileOf(page))}`);
    const names = [...new Set(new URL(page.url()).searchParams.keys())];
    check(names.length === 0, `the sign-in page's address carries: ${names.map((name) => plain(name, 24)).join(", ")}`);
    check(await page.locator("#start-name").isVisible().catch(() => false), `the first screen shows no field for a name: ${await stood(page)}`);
    const label = await rawOf(page, "btn-create-label");
    check(label === LOG_IN, `the first screen's button reads "${plain(label, 40)}"`);
    const asks = prompts(a);
    check(asks.get === 0 && asks.create === 0, `a passkey was asked for on the way: ${asks.get} time(s), ${asks.create} made`);
    return `the tab is at ${pageName(hostOf(page), fileOf(page))}, its address without members; the name's field and "${label}" are shown; its notice: "${await wordsOf(page, "notice")}"; the passkey asked for ${asks.get} time(s), ${asks.create} made`;
});

// 15
await hold(`SIGNED IN AGAIN, AND THE VAULT IS MADE: on the sign-in page's first screen the account is named and "${LOG_IN}" pressed; the account's passkey is asked for; the tab comes to rest at Home, whose session and whose dock name the account; the vault's store holds a vault row of the account and at least one kept key`, async (page) => {
    if (!(hostOf(page) === SUPERVISOR && fileOf(page) === "/sign-in.html" && (await page.locator("#view-welcome:not([hidden]) #start-name").isVisible().catch(() => false)))) {
        console.log("told THE SIGN-IN PAGE IS OPENED BY ITS OWN ADDRESS, with nothing in it, because the line before did not bring the tab to its first screen");
        await page.goto(SIGN_IN_PAGE).catch(() => {});
        await welcome(page);
    }
    await page.fill("#start-name", K);
    await page.waitForSelector("#btn-create:not([disabled])", { timeout: T });
    const pressedAt = ++place;
    const loginsBefore = logins.length;
    const postsBefore = posts.length;
    await page.click("#btn-create");
    const rested = await comesToRest(page, true);
    const asks = prompts(a);
    check(rested.home, `"${LOG_IN}" pressed with the account named, and the tab came to rest ${restSaid(rested)}: ${await notHomeSaid(page, rested)}; the passkey asked for ${asks.get} time(s), ${asks.create} made; the tab's road since the press: ${roadSince(pressedAt)}`);
    const says = await homeSays(page);
    check(says.session === K, `Home's session names ${who(says.session)}`);
    check(says.dock === K, `Home's dock names ${who(says.dock)}`);
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}`);
    const kept = await storeCounts(K);
    const held = await cookies();
    check(kept.vault === 1, `no vault row of the account is there after the sign-in: ${countsSaid(kept)}`);
    check(kept.keys >= 1, `no kept key is there after the sign-in: ${countsSaid(kept)}`);
    return `"${LOG_IN}" pressed with the account named; the passkey asked for ${asks.get} time(s), ${asks.narrowed} of them naming a passkey, ${asks.create} made; the walk's presses on the vault's page: ${rested.pressed}; Home's session and Home's dock name the account; ${countsSaid(kept)}; the network-wide cookie ${VISITOR} held: ${yes(held.visitor)}; POSTs to ${LOGIN} since the press: ${tally(logins.slice(loginsBefore))}; posts to ${ROUTE} since the press: ${tally(posts.slice(postsBefore))}; the tab's visits to the vault's page on the way into an app, in all: ${grantVisits()}; the tab's road since the press: ${roadSince(pressedAt)}`;
});

// 16
await hold(`THE VAULT SERVES: Home again, the Profile page opened from the account menu, the display name "${SHOWN}" typed and "Save" pressed; between that press and the page's answer the browser makes exactly one POST to ${pageName(TRANSACT, PUSH)}, from a frame of the supervisor's host, answered 200 with the transaction applied in a block, and the page says "Saved" and shows the name`, async (page) => {
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    const says = await homeSays(page);
    check(atHome(page), `Home's address led the tab to ${pageName(hostOf(page), fileOf(page))}: ${await stood(page)}`);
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
    const mine = pushes.filter((push) => push.at > pressedAt);
    const pageNow = answered.saved ? 'the page says "Saved"' : answered.said ? `the page says "${plain(answered.said, 300)}"` : answered.left ? `the tab left for ${answered.left}` : `the page gave no answer within ${ANSWER_MS / 1000} s (${drawnSaid(answered.drawn)})`;
    check(mine.length === 1, `${mine.length} POSTs to ${PUSH} were heard after the press of "Save"; ${pageNow}`);
    const [push] = mine;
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
        d = await drawn(answered.view).catch(() => undefined);
        if (d && d.name === SHOWN && !d.saving) break;
        check(Date.now() < end, `the card shows "${plain(d?.name, 60)}"${d?.saving ? ', marked "Saving…"' : ""}; ${drawnSaid(d)}`);
        await a.page.waitForTimeout(150);
    }
    return `the Profile page opened by Home's account menu, "${menu.label}", in ${view === tab.mainFrame() ? "the tab's own page" : "a frame of Home's"}; on the way the passkey was asked for ${onTheWay.get} time(s) and ${onTheWay.create} made; one POST to ${pageName(push.host, PUSH)}${push.wait ? `?wait_for=${plain(push.wait, 12)}` : ""} from ${from(push)}, answered 200; outcome "ok", level "${reply.level}", block ${reply.block}; "Saved", and the card shows "${SHOWN}"; pushes heard before the press: ${earlier}; the passkey asked for by the end of the line: ${prompts(a).get} time(s)`;
});

const NOTE =
    "(one browser, one device, one passkey; the unlock page was opened by its own address each time; what the vault's host keeps, and later what every host of the network keeps and the window's cookies, were removed by the walk itself, which no person's press does; of the vault's own store five counts were read and no row. Not walked: the same rule on the page that brings an account into an app; a second device or a second passkey; a browser that keeps the vault's storage apart.)";
if (reds) {
    // (signin-lib.mjs `done` counts no line that failed and went on: the count is said here.)
    console.log(`\n${results.length} passed, ${reds} failed`);
    console.log(NOTE);
    await browser.close();
    process.exit(1);
}
await done(NOTE);

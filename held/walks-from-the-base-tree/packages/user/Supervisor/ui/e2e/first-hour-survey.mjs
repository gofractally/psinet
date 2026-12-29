// A PERSON'S FIRST HOUR ON A NETWORK, AS A SURVEY: what two people who hold accounts by key file meet when they sign
// in and use the pages a network starts with, on a chain that runs already and may bill what it is sent. IT ENDS AT
// NO FAILURE: every step is a line of its own, a step that does not reach its end says what stood on the page and what
// the node answered, and the walk goes on with the next step. Its count is the survey's result, not a verdict.
//
//   PSIBASE_HOST=<host> PSIBASE_CA=<the directory of the CA the node's certificate is under> \
//   KEY_ACCOUNT=<A> KEY_FILE=<the file of A's private key> KEY_ACCOUNT_B=<B> KEY_FILE_B=<the file of B's> \
//   node first-hour-survey.mjs <port>
//   (Without PSIBASE_CA the browser trusts what the machine trusts, as signin-lib.mjs says of itself.)
//   (key-account-chain.mjs beside this file gives a walk all of these: with SECOND=1 on a chain it makes itself, and
//   `on-chain` on a chain that is somebody else's.)
//
// THE TWO. A is an account that can pay for what it sends, and holds some of the network's token. B is an account
// that can pay for nothing. Each is held by one key, its owner key and its signing key, in a key file. Nothing here
// makes an account, gives one anything, or acts as any other account: THE WALK ACTS ONLY THROUGH THE BROWSER'S PAGES,
// as A in one browser and as B in another, and makes no request of its own to the chain.
//
// THE STEPS, each a line that begins "ok" where its end was reached and "FAIL" where it was not:
//   1.  A, THE WAY IN       the sign-in by key file with a passkey made on the way; the tab rests at Home as A
//   2.  A, THE PASSKEY      the accounts' page's "Change it to your passkey": the key file signs, as owner, the one
//                           transaction that gives the passkey the account's signing key; applied, and Home as A again
//   3.  A, THE DESK         what Home's desk draws: its icons by the names under them (told)
//   4.  A, THE APP STORE    opened as a person opens it (the desk's icon; else the network menu's way to it; else its
//                           address, and the line says which): what Home's own screen of the store lists, and what
//                           the store's own page lists, which that screen's "See all" leads to (told). Nothing else
//                           is pressed there
//   5.  A, A FILE           the Files page's "Upload files" with one small text file: the page's dialog, its "Upload",
//                           and the file listed
//   6a. A, WHAT WAITS       the wallet's list and the token's own screen, word for word; the transfer that waits there
//                           for the account, taken by the row's button and the button of the wallet's form for it
//                           (which accept the token's terms too, where the account has not): the row is gone
//   6b. A, A SEND           the wallet: what it shows A holds (told); Send, a small amount to B; the page's own
//                           confirmation
//   7.  A, THE PROFILE      the Profile page from Home's account menu: a display name typed, "Save", and "Saved"
//   8.  A, FUEL             every line that says "fuel" on Home's desk, in Home's two menus, on the wallet's first
//                           screen and on the screen of the network's token (told; that none does is an answer); and,
//                           a glance each, what Home draws at its own address of the accounts that bill and meter
//   9a. B, THE WAY IN       as step 1, in a browser of its own; B's key is NOT changed to the passkey (that is a
//                           transaction)
//   9b. B, THE PROFILE      as step 7. Its end is the press of "Save" and the page's answer: what the page says, or
//                           that it said nothing within the wait, and how long that was (told). A refusal is an
//                           answer here, and the line is "ok" with it
//   9c. B, THE WALLET       a glance: what it lists, and what waits for B on the token's own screen (told); nothing
//                           is pressed there
// AFTER EVERY STEP, reached or not, one more line: WHAT THE NODE ANSWERED IN THAT STEP, by the browser's own requests:
// every POST of a path ending /push_transaction (who asked, the status, the outcome, the level, the block, the node's
// words of a refusal and which part of the node refused), the POSTs to /login by their status, and every answer of
// 400 or more from a host of the network (the method, the host, the path, the status, and the words of the answer
// where it is JSON or plain text).
//
// A QUESTION THE DOCK PUTS. Where Home's window comes up over an app with another page's question under its bar, the
// line says the window's two lines, the question's words and what there is to press. THE WALK PRESSES THE ONE PRESS
// THAT ALLOWS, where the page has one of the two this tree's pages have (the box of an app's own page for its
// question, `approve-yes`; the Accounts app's "Allow", `request-allow`), as a person who wants the thing done does;
// it says that it did, and presses nothing else there. A bar of Home's own is read and said, and nothing of it is
// pressed. ON THE VAULT'S PAGE THE WALK PRESSES ONE THING AT MOST: "Use your passkey", once, where the page waits on
// it; any other screen of the vault's that waits is read and said.
//
// WHAT IT KEEPS AND PRINTS. Of a request: who asked, where it went, a status; of a push's answer what is named above;
// of a login's answer ITS STATUS, AND ITS WORDS ONLY WHERE THE STATUS IS 400 OR MORE (a login that is taken answers
// the session's token: nothing of such an answer is read). No request's body, no header, no cookie's value, no value
// of an address's query. Every line goes through one place that writes an account as <A> or <B>, the network's host
// as <host>, and any run of 40 letters and digits or more (an id, a hash, a key, a token) as that. THE KEY FILES'
// TEXTS are said to the library as they are read (signin-lib.mjs `secretRead`), so no line this process writes holds
// either. WHILE A TAB IS ON THE SIGN-IN PAGE'S FORMS OR ON THE ACCOUNTS' PAGE (which draws the account's keys) no
// picture is taken of it, and a failure reads none of the page's text but the words of the elements named below,
// which hold no key, and prints no line of the page's log.
//
// KEYS_SPENT, where it is set (key-account-chain.mjs `on-chain`): the path of a file. The walk writes `push` into it
// as the transaction of step 2 is sent (from there A's key file has made its one change and cannot make it again),
// and `end` as it has run to its end.
import fs from "node:fs";
import { appIn } from "../../../Home/ui/e2e/in-home.mjs";

// BEFORE signin-lib.mjs IS LOADED (loading it starts the browser): a run that was not told its two accounts ends here.
const A = process.env.KEY_ACCOUNT;
const B = process.env.KEY_ACCOUNT_B;
const files = { a: process.env.KEY_FILE, b: process.env.KEY_FILE_B };
if (!A || !B || A === B || !files.a || !files.b || !fs.existsSync(files.a) || !fs.existsSync(files.b)) {
    console.error("first-hour-survey.mjs: KEY_ACCOUNT and KEY_ACCOUNT_B name two accounts held by key files, KEY_FILE and KEY_FILE_B the files of their private keys (key-account-chain.mjs gives all four). Nothing was walked.");
    process.exit(2);
}
const { S, T, browser, named, noSecretOn, numberText, person, prompts, root, secretOn, secretRead, sessionSub, snap, welcome } = await import("./signin-lib.mjs");
const keys = { a: fs.readFileSync(files.a, "utf8").trim(), b: fs.readFileSync(files.b, "utf8").trim() };
secretRead(keys.a);
secretRead(keys.b);
named(A);
named(B);

const ENTER = "/common/enter";
const PUSH = "/push_transaction";
const LOGIN = "/login";
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const HOME = `home.${root}`;
/** The apps, by the accounts they are served at. */
const APPS = { store: "appstore", files: "ipfs", wallet: "tokens", profile: "profiles" };
/** The accounts that bill and meter, each looked at once by Home's own address of it. */
const GLANCED = ["fuel", "vserver"];
/** What the accounts' page says of an account whose key was brought in from a key file, and the action it offers (Supervisor ui src/sign-in/manage.ts). */
const IMPORTED = "Imported from a key file";
const CHANGE = "Change it to your passkey";
/** The form's button (src/sign-in/account.ts). */
const CHANGE_GO = "Change to my passkey";
/** The one button of the vault's page the walk may press, once (Vault ui src/passkey/page.ts). */
const PASSKEY_BUTTON = "Use your passkey";
/** What an app's entering page says where the visitor is signed in and the key did not come (CommonApi, the entering page's script). */
const SENTENCE = "You are signed in, but this browser did not get your key for this app, so nothing can be sent from it yet.";
/** The presses that allow, of the two questions this tree's pages put: an app's own page for its question, and the Accounts app's. */
const ALLOWS = ["approve-yes", "request-allow"];
/** The file stored, and the display names typed. */
const FILE = { name: "first-hour.txt", text: "A small text file, stored in a person's first hour on the network.\n" };
const SHOWN = { a: "Alice", b: "Bob" };
/** How long the tab is given to come to rest once a key is handed in. */
const REST_MS = 90000;
/** How long the passkey's confirming and the form's drawing are given. */
const FORM_MS = 60000;
/** How long an app's page is given to be drawn. */
const VIEW_MS = 60000;
/** How long a page is given to answer a press that sends. */
const ANSWER_MS = 60000;
/** How long Home is given to say who is signed in. */
const DOCK_MS = 30000;

const pageName = (host, file) => `${host.split(".")[0]}${file}`;
/**
 * Words of a page or of the node, for a line: an address without what follows its `?` or `#`, A written <A>, B <B>,
 * the network's host <host>, a long run of letters and digits (an id, a hash, a key, a token) written as that, and
 * cut.
 */
const plain = (text, most = 200) =>
    String(text ?? "")
        .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1")
        .replace(/\s+/g, " ")
        .trim()
        .split(A)
        .join("<A>")
        .split(B)
        .join("<B>")
        .split(root)
        .join("<host>")
        .split(root.split(":")[0])
        .join("<host>")
        .replace(/[0-9A-Za-z+/=_-]{40,}/g, "<a long value>")
        .slice(0, most);
const reason = (e) => plain(String(e?.message ?? e).split("\n")[0], 300);
const yes = (is) => (is ? "yes" : "no");
/** A name a page gives for who is signed in, for a line. */
const who = (said, name) => (said === name ? "the account" : said === undefined || said === null || said === "" ? "nobody" : `another name ("${plain(String(said), 40)}")`);
const check = (ok, what) => {
    if (!ok) throw new Error(what);
};
const ours = (host) => host === root || host.endsWith(`.${root}`);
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
/** Looks until `look` answers something, a fifth of a second after each "not yet", `ms` at most: what it answered, or false. */
const until = async (page, look, ms) => {
    for (const end = Date.now() + ms; ; ) {
        const got = await Promise.resolve()
            .then(look)
            .catch(() => undefined);
        if (got) return got;
        if (Date.now() > end) return false;
        await page.waitForTimeout(200);
    }
};
/**
 * A reading ONCE IT RESTS: `read` gives the same at two looks a second apart, and gives something (a list, an entry at
 * least). `ms` at most; the last reading either way.
 */
const atRest = async (page, read, ms) => {
    const end = Date.now() + ms;
    let last;
    let said;
    let since = 0;
    for (;;) {
        const now = await Promise.resolve()
            .then(read)
            .catch(() => undefined);
        const text = JSON.stringify(now ?? null);
        if (text !== said) {
            said = text;
            last = now;
            since = Date.now();
        } else if ((Array.isArray(now) ? now.length > 0 : !!now) && Date.now() - since >= 1000) return now;
        if (Date.now() > end) return last;
        await page.waitForTimeout(250);
    }
};
/** The file the keys' keeper reads (KEYS_SPENT), told a word. Where there is none, nothing. */
const spent = (word) => {
    if (!process.env.KEYS_SPENT) return;
    try {
        fs.appendFileSync(process.env.KEYS_SPENT, `${word}\n`);
    } catch (e) {
        console.log(`     (the word "${word}" could not be written for the keys' keeper: ${e.code ?? "it failed"})`);
    }
};

// ------------------------------------------------------------ what the node answered a browser
/** The page that asked for a request, by its host and file; where no frame did, said so. */
const sender = (r) => {
    try {
        const at = new URL(r.frame().url());
        return { host: at.host, file: at.pathname, top: r.frame().parentFrame() === null };
    } catch {
        return { host: "(no frame)", file: "", top: false };
    }
};
const from = (entry) => `${pageName(entry.from.host, entry.from.file)}${entry.from.top ? "" : " in a frame"}`;
/** An ear: what it throws ends nothing. */
const ear = (hear) => (heard) =>
    void Promise.resolve()
        .then(() => hear(heard))
        .catch(() => undefined);
/**
 * A visitor's browser is listened to from here: every POST of a path ending /push_transaction and every POST to
 * /login (`pushes`, `logins`), and every answer of 400 or more from a host of the network (`refused`). `onPush`: told
 * of a push as it is sent, while one is set.
 */
const listen = (p) => {
    const heard = { pushes: [], logins: [], refused: [], asked: new Map(), onPush: undefined };
    p.context.on("request", ear((r) => {
        if (r.method() !== "POST") return;
        const to = new URL(r.url());
        if (!ours(to.host) || (to.pathname !== LOGIN && !to.pathname.endsWith(PUSH))) return;
        const entry = { kind: to.pathname === LOGIN ? "login" : "push", host: to.host, from: sender(r) };
        (entry.kind === "login" ? heard.logins : heard.pushes).push(entry);
        heard.asked.set(r, entry);
        if (entry.kind === "push") heard.onPush?.(entry);
    }));
    p.context.on("response", ear(async (answer) => {
        const r = answer.request();
        const to = new URL(answer.url());
        if (!ours(to.host)) return;
        const entry = heard.asked.get(r);
        const status = answer.status();
        if (entry) entry.status = status;
        // (The words of an answer, where it is JSON or plain text; of a login that was taken, never: that is the session's token.)
        const kind = String(answer.headers()["content-type"] ?? "");
        const words = async () => (/json|text\/plain/i.test(kind) ? plain(await answer.text().catch(() => ""), 300) : `(${plain(kind, 40) || "no kind said"}: not read)`);
        if (entry?.kind === "push") {
            // The node's reply to a push (Transact/PUSH-LEVELS.md): what it says of the transaction, and nothing else of it.
            try {
                const reply = await answer.json();
                entry.reply = { outcome: reply?.outcome, level: reply?.level, block: reply?.block?.number, error: reply?.error === undefined || reply?.error === null ? "" : typeof reply.error === "string" ? reply.error : JSON.stringify(reply.error), cause: reply?.refusal?.cause };
            } catch {
                entry.reply = { words: await words() };
            }
        } else if (status >= 400) {
            const one = { method: r.method(), host: to.host, file: to.pathname, status, words: "" };
            heard.refused.push(one);
            one.words = await words();
        }
    }));
    p.context.on("requestfailed", ear((r) => {
        const entry = heard.asked.get(r);
        if (entry) entry.failed = r.failure()?.errorText ?? "no reason given";
    }));
    p.heard = heard;
    return p;
};
const answerOf = (entry) => entry.status ?? `none (${entry.failed ?? "not answered yet"})`;
/** Requests by count and by their answers: "3 (200: 2, 401: 1)". */
const tally = (entries) => {
    const by = new Map();
    for (const entry of entries) by.set(String(answerOf(entry)), (by.get(String(answerOf(entry))) ?? 0) + 1);
    return `${entries.length}${entries.length ? ` (${[...by].map(([status, n]) => `${status}: ${n}`).join(", ")})` : ""}`;
};
/** One push, for a line: where it went, who asked, what the node answered. */
const pushSaid = (push) => {
    const reply = push.reply;
    const answered = push.failed
        ? `failed (${plain(push.failed, 60)})`
        : push.status === undefined
          ? "not answered"
          : `status ${push.status}${!reply ? "" : reply.words !== undefined ? `, its answer in the node's words: "${reply.words}"` : `, outcome "${plain(reply.outcome, 24)}", level "${plain(reply.level, 24)}", block ${Number.isInteger(reply.block) ? reply.block : "none"}${reply.error ? `, the node's words: "${plain(reply.error, 400)}"` : ""}${reply.cause ? ` (refused by the ${plain(reply.cause, 24)})` : ""}`}`;
    return `POST ${pageName(push.host, PUSH)} from ${from(push)}: ${answered}`;
};
/** Whether the node took a push: answered 200 with the outcome "ok". */
const taken = (push) => push.status === 200 && push.reply?.outcome === "ok";
/** Every push heard has its answer read, or failed: waited for as a state, with an end. */
const settled = (p, ms = 15000) => until(p.page, () => p.heard.pushes.every((push) => push.reply || push.failed), ms);
/** Where a visitor's record stands: what follows it is a step's own. */
const markOf = (p) => ({ pushes: p.heard.pushes.length, logins: p.heard.logins.length, refused: p.heard.refused.length });
/** What the node answered a visitor's browser since `since`, for a line. */
const nodeSaid = (p, since) => {
    const pushes = p.heard.pushes.slice(since.pushes);
    const refused = p.heard.refused.slice(since.refused);
    const each = refused.slice(0, 8).map((one) => `${one.method} ${plain(pageName(one.host, one.file), 80)}: ${one.status}${one.words ? `, "${one.words}"` : ""}`);
    return `POSTs of a path ending ${PUSH}: ${pushes.length}${pushes.length ? ` [${pushes.map(pushSaid).join(" | ")}]` : ""}; POSTs to ${LOGIN}: ${tally(p.heard.logins.slice(since.logins))}; answers of 400 or more from the network's hosts: ${refused.length}${refused.length ? ` [${each.join(" | ")}${refused.length > 8 ? " | and more" : ""}]` : ""}`;
};

// ------------------------------------------------------------ what stands on a page
/** A window with a key on its page, or the account's keys: no picture of it, and a failure reads none of its text (signin-lib.mjs `secretOn`). */
const mark = (p) => {
    p.marked = true;
    secretOn(p);
};
const unmark = (p) => {
    p.marked = false;
    noSecretOn(p);
};
/** The words of one element a page says a thing with, where it shows; else nothing. */
const wordsOf = async (page, id) => {
    const el = page.locator(`#${id}`).first();
    if (!(await el.isVisible().catch(() => false))) return "";
    return plain((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "", 300);
};
/** What a document draws, as text: cut, and written as every line is. */
const textOf = async (where, most = 300) => plain((await where.locator("body").innerText({ timeout: 3000 }).catch(() => "")) ?? "", most);
/**
 * HOME'S WINDOW with another page's question (Home ui src/main.ts, "ASKING"), as it is at this look: the two lines of
 * its bar; whether it takes a press; Home's own words where the owning app's page is not there; and, where a page is
 * shown under the bar, that page's place, the words of the elements a question is said with, what there is to press,
 * and the amount it offers where it offers one. Nothing where no window is up.
 */
const questionOf = async (tab) => {
    const shown = await tab
        .evaluate(() => {
            const ask = document.getElementById("ask");
            if (!ask || ask.hidden) return null;
            const said = (node) => (node ? (node.textContent ?? "").replace(/\s+/g, " ").trim() : "");
            const none = ask.querySelector("#ask-body .waiting");
            const frame = ask.querySelector("#ask-body iframe");
            return {
                who: said(document.getElementById("ask-app")),
                why: said(document.getElementById("ask-why")),
                noPage: none ? { says: [...none.querySelectorAll("p")].map(said), presses: [...none.querySelectorAll("button")].map(said) } : null,
                ready: !ask.classList.contains("hold") && (!!none || (!!frame && !frame.hidden && frame.dataset.waiting === undefined && !frame.hasAttribute("inert"))),
            };
        })
        .catch(() => null);
    if (!shown) return undefined;
    const drawn = await tab.$("#ask:not([hidden]) #ask-body iframe:not([hidden])").catch(() => null);
    const frame = drawn ? await drawn.contentFrame().catch(() => null) : null;
    const under = frame
        ? await frame
              .evaluate(() => {
                  const said = (node) => (node ? (node.innerText ?? node.textContent ?? "").replace(/\s+/g, " ").trim() : "");
                  const seen = (node) => !!node && node.getClientRects().length > 0;
                  const one = (id) => document.querySelector(`[data-testid="${id}"]`);
                  const amount = one("approve-amount");
                  return {
                      at: `${location.host.split(".")[0]}${location.pathname}`,
                      words: ["approve-title", "approve-asker", "approve-asks", "approve-why", "request-question", "request-does", "request-note"].filter((id) => seen(one(id))).map((id) => said(one(id))),
                      presses: [...document.querySelectorAll("button")].filter(seen).map((press) => `${said(press)}${press.disabled ? " (cannot be pressed)" : ""}`),
                      amount: seen(amount) ? `${amount.value} ${said(one("approve-unit")?.selectedOptions?.[0])}`.trim() : "",
                      text: (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 300),
                  };
              })
              .catch(() => null)
        : null;
    return { ...shown, under, frame: under ? frame : null };
};
const quoted = (list) => list.map((one) => `"${plain(one, 120)}"`).join(", ") || "nothing";
const questionSaid = (q) =>
    `Home's window is up ("${plain(q.who, 80)}"; "${plain(q.why, 160)}"), and under its bar ${
        q.noPage
            ? `Home says in the question's place ${quoted(q.noPage.says)}, with ${quoted(q.noPage.presses)} to press`
            : q.under
              ? `the page ${plain(q.under.at, 60)} says ${q.under.words.length ? quoted(q.under.words) : `"${plain(q.under.text, 300)}"`}${q.under.amount ? `, offers the amount ${plain(q.under.amount, 40)}` : ""}, with ${quoted(q.under.presses)} to press`
              : "no page that could be read"
    }`;
/** HOME'S OWN SMALL BAR under its top bar (Home ui src/main.ts `drawBar`), as it is at this look: what it says and its presses. Nothing where none is up. */
const barOf = (tab) =>
    tab
        .evaluate(() => {
            const bar = document.getElementById("bar");
            if (!bar || bar.hidden) return null;
            const said = (node) => (node ? (node.textContent ?? "").replace(/\s+/g, " ").trim() : "");
            return { says: said(bar.querySelector("#refused") ?? bar.querySelector("span")), presses: [...bar.querySelectorAll("button")].map(said) };
        })
        .catch(() => null);
const barSaid = (bar) => `Home's own bar says "${plain(bar.says, 240)}", with ${quoted(bar.presses)} to press`;
/** Home as it stands, by its own record for a test (`window.__home`) and by what it draws. */
const homeShows = (page) =>
    page
        .evaluate(() => {
            const h = window.__home;
            const shown = (id) => {
                const el = document.getElementById(id);
                return !!el && !el.hidden && el.getClientRects().length > 0;
            };
            const words = (id) => (shown(id) ? (document.getElementById(id).innerText ?? "").replace(/\s+/g, " ").trim() : "");
            return { there: !!h, account: h?.account ?? null, active: h?.active ?? null, itinerary: !!h?.welcome, desktop: shown("desktop"), signedOut: shown("welcome"), lead: words("lead"), here: words("here"), note: words("note"), me: document.getElementById("me")?.getAttribute("aria-label") ?? "" };
        })
        .catch(() => undefined);
/**
 * The buttons of the vault's forms that take a password or a secret key, each with the line beside it (Vault ui
 * src/passkey/secret-key.ts `gatedForm`). The walk types into none of these forms and presses none of these buttons.
 */
const GATED = [
    ["fb-go", "fb-why"],
    ["pw-go", "pw-why"],
    ["sk-go", "sk-why"],
];
/** One look at a page of the vault's: its file, its screen's words, and whether that screen waits for a press. */
const vaultScreen = async (page) => {
    const screen = { file: fileOf(page), title: await wordsOf(page, "title"), lede: await wordsOf(page, "lede"), act: await wordsOf(page, "act"), cancel: await wordsOf(page, "cancel"), form: "" };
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
/** One look at an app's entering page: its line, and its two links where it shows them. */
const enteringScreen = async (page) => ({ status: await wordsOf(page, "status"), again: await wordsOf(page, "again"), on: await wordsOf(page, "on") });
/**
 * WHERE A VISITOR'S TAB STANDS AND WHAT ITS PAGE SAYS, for a failed step's line. On the sign-in page, the vault's
 * and an entering page: the words of the elements those pages say a thing with (a title, a line under it, a notice,
 * of each view), of no field and nothing of the accounts' page's body. At Home: who its dock names, what is in
 * front, its window and its bar where one is up, and what the app in front draws. Anywhere else: what the page draws.
 * OF A WINDOW WITH A KEY ON ITS PAGE (`mark`) only the named elements are read, wherever it stands.
 */
const stood = async (p) => {
    const page = p.page;
    const place = `the tab stands at ${pageName(hostOf(page), fileOf(page))}`;
    const elements = async () => {
        const words = [];
        for (const id of atEntering(page) ? ["status", "again", "on"] : ["title", "lede", "notice", "fb-why", "pw-why", "sk-why", "acct-title", "acct-lede", "acct-notice", "mg-title", "mg-notice", "working-title", "working-detail", "done-detail", "refused-title"]) {
            const said = await wordsOf(page, id);
            if (said) words.push(`#${id}: "${said}"`);
        }
        return `the page says ${words.join("; ") || "nothing in the elements read"}`;
    };
    if (p.marked || [SUPERVISOR, VAULT].includes(hostOf(page)) || atEntering(page)) return `${place}; ${await elements()}${p.marked ? " (a key is, or was, on this window's page: nothing else of it is read)" : ""}`;
    if (!atHome(page)) return `${place}; the page draws: "${await textOf(page, 400)}"`;
    const h = await homeShows(page);
    if (!h) return `${place}; Home's page could not be asked`;
    const q = await questionOf(page);
    const bar = await barOf(page);
    const front = h.active ? page.frames().find((frame) => frame.parentFrame() === page.mainFrame() && frame.url().startsWith(`${S}://${h.active}.${root}/`)) : undefined;
    return `${place}; Home's dock names ${who(h.account, p.name)}${h.signedOut ? ", and Home shows its welcome for a visitor nobody knows" : ""}; in front: ${h.active ? `the app ${plain(h.active, 24)}` : h.desktop ? "the desk" : "neither an app nor the desk"}${h.itinerary ? "; a welcome's itinerary is under way" : ""}${h.note ? `; Home's note says "${h.note}"` : ""}${q ? `; ${questionSaid(q)}` : ""}${bar ? `; ${barSaid(bar)}` : ""}${front ? `; the app in front draws: "${await textOf(front, 400)}"` : h.active ? "; the app in front has no page in the tab" : `; Home draws: "${await textOf(page, 300)}"`}`;
};
/** A line of a page's log, for a failed step: an address in it without what follows its `?` or `#`. */
const logLine = (line) => plain(String(line).replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1"), 240);

// ------------------------------------------------------------ a step, and what is said after it
const count = { reached: 0, failed: 0 };
/**
 * ONE STEP OF THE SURVEY, in `p`'s browser. Where `body` comes to its end the line is "ok" with what it says; where
 * it throws, the line is "FAIL" with its words, and what stood on the page follows (`stood`), a picture where one may
 * be taken, and the end of the page's log. THE WALK GOES ON EITHER WAY. After both: what the node answered in the
 * step.
 */
const reach = async (p, label, body) => {
    const since = markOf(p);
    const began = Date.now();
    p.log.length = 0;
    try {
        const said = await body(p.page);
        count.reached++;
        console.log(`ok   ${label} — ${said}`);
    } catch (e) {
        count.failed++;
        console.log(`FAIL ${label} — ${plain(String(e?.message ?? e).split("\n")[0], 3000)}`);
        console.log(`     where the step stood: ${await stood(p).catch((x) => `not read (${reason(x)})`)}`);
        console.log(`     a picture of it: ${await snap(p, "not-reached").catch(() => "none")}`);
        if (!p.marked) for (const line of p.log.slice(-12)) console.log(`     the page's log: ${logLine(line)}`);
    }
    await settled(p, 5000);
    console.log(`     the node, in this step (${Math.round((Date.now() - began) / 1000)} s): ${nodeSaid(p, since)}`);
};

// ------------------------------------------------------------ what a person presses
/**
 * AFTER A PRESS, until the page answers: `answered` is asked again and again, `ms` at most, and what it gives is the
 * answer (`got`). Meanwhile, AT HOME: a window of Home's with a question is read and said, and the one press that
 * allows is pressed where the page has it (`ALLOWS`), three such presses at most; a bar of Home's own is read and
 * said. ON THE VAULT'S PAGE: where it waits on "Use your passkey" that is pressed, once; a screen that waits for
 * anything else ends the waiting (`vault`). `met`: everything met on the way, in words.
 */
const attend = async (p, ms, answered) => {
    const page = p.page;
    const began = Date.now();
    const met = [];
    let asked;
    let barred = "";
    let allowed = 0;
    let lastScreen;
    let since = 0;
    let passkeyPressed = 0;
    const over = () => Math.round((Date.now() - began) / 1000);
    for (;;) {
        const got = await Promise.resolve()
            .then(answered)
            .catch(() => undefined);
        if (got) return { got, met, s: over() };
        if (atHome(page)) {
            const q = await questionOf(page);
            if (!q) asked = undefined;
            else if (q.ready) {
                const text = JSON.stringify([q.who, q.why, q.noPage, q.under?.at, q.under?.words, q.under?.presses]);
                if (text !== asked) {
                    asked = text;
                    let press;
                    if (q.frame && allowed < 3)
                        for (const id of ALLOWS) {
                            const one = q.frame.locator(`[data-testid="${id}"]`).first();
                            if ((await one.isVisible().catch(() => false)) && (await one.isEnabled().catch(() => false))) {
                                press = one;
                                break;
                            }
                        }
                    if (press) {
                        const words = plain(await press.innerText().catch(() => ""), 40);
                        met.push(`${questionSaid(q)}; the walk pressed "${words}", the press that allows`);
                        allowed++;
                        await press.click({ timeout: T }).catch((e) => met.push(`that press failed: ${reason(e)}`));
                    } else met.push(`${questionSaid(q)}; the walk pressed nothing there (${allowed >= 3 ? "it had allowed three questions in this step" : "it has no press the walk knows as the one that allows"})`);
                }
            }
            const bar = await barOf(page);
            const text = bar ? JSON.stringify(bar) : "";
            if (text && text !== barred) met.push(`${barSaid(bar)}; the walk pressed nothing of it`);
            barred = text;
        } else if (hostOf(page) === VAULT) {
            const screen = await vaultScreen(page);
            const text = screen.waits ? JSON.stringify(screen) : undefined;
            if (text === undefined || text !== lastScreen) {
                lastScreen = text;
                since = Date.now();
            } else if (Date.now() - since >= 1000) {
                if (passkeyPressed || screen.act !== PASSKEY_BUTTON) return { vault: screen, passkeyPressed, met, s: over() };
                met.push(`the vault's page waits on its button for the passkey (${screenSaid(screen)}); the walk pressed "${screen.act}" once`);
                await page.click("#act").catch(() => undefined);
                passkeyPressed = 1;
                lastScreen = undefined;
            }
        } else lastScreen = undefined;
        if (Date.now() - began > ms) return { none: true, met, s: over() };
        await page.waitForTimeout(200);
    }
};
const metSaid = (after) => (after.met.length ? `; on the way: ${after.met.join("; ")}` : "; no question was put on the way");
/** What ended a waiting that the page did not answer, in words. */
const unanswered = (after, ms) => (after.vault ? vaultSaid(after.vault, after.passkeyPressed) : `nothing within ${ms / 1000} s`);

/** Who Home says is signed in: its session, and what its dock has (Home ui src/main.ts, `window.__home`). */
const homeSays = async (p) => ({
    session: await sessionSub(p, "home"),
    dock: await p.page
        .waitForFunction((name) => window.__home?.account === name, p.name, { timeout: DOCK_MS })
        .then(() => p.name)
        .catch(() => p.page.evaluate(() => window.__home?.account ?? null).catch(() => "not read")),
});
/** Home's own first address typed into the tab, and its dock naming the account: else the step that needs Home ends here, saying what Home shows. */
const toHome = async (p) => {
    const page = p.page;
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    // (On a page of Home's host the sign-in page's documents are gone, and the accounts' page's with them.)
    if (hostOf(page) === HOME) unmark(p);
    check(atHome(page), `Home's address led the tab to ${pageName(hostOf(page), fileOf(page))}`);
    const says = await homeSays(p);
    check(says.dock === p.name, `Home's dock names ${who(says.dock, p.name)}, and its session ${who(says.session, p.name)}: nothing can be done as the account from here`);
};
/** Home's desk in front: at Home's own first address, else by the network menu's "Home". Gives how, in words. */
const toDesk = async (p) => {
    const page = p.page;
    await toHome(p);
    const up = () => page.locator("#desktop:not([hidden])").first().isVisible();
    if (await until(page, up, 15000)) return "at Home's own first address";
    const before = await homeShows(page);
    await page.click("#net", { timeout: T });
    await page.waitForSelector("#panel-net.open", { timeout: T });
    await page.locator('#panel-net.open [data-do="desktop"]:visible').first().click({ timeout: T });
    check(await until(page, up, 15000), `Home's desk did not come in front by the network menu's "Home" either`);
    return `by the network menu's "Home" (at Home's own first address ${before?.active ? `the app ${plain(before.active, 24)}` : "nothing the walk knows"} was in front)`;
};
/** The desk's icons, each by its app and the name under it. */
const deskIcons = (page) => page.evaluate(() => [...document.querySelectorAll("#track .slot")].map((slot) => ({ key: slot.dataset.key ?? "", name: (slot.querySelector(".name")?.textContent ?? "").trim() })));
/**
 * AN APP OPENED AS A PERSON OPENS IT: by its icon on the desk; where the desk has none for it, by Home's address of
 * the app. Waits until the app's page has drawn. Gives the app (in-home.mjs `appIn`) and how it was opened, in words.
 */
const openApp = async (p, key) => {
    const page = p.page;
    await toDesk(p);
    await atRest(page, () => deskIcons(page), 15000);
    const icon = page.locator(`#track .slot[data-key="${key}"] .launch`).first();
    const there = await icon.isVisible().catch(() => false);
    const name = there ? plain(await page.locator(`#track .slot[data-key="${key}"] .name`).first().innerText().catch(() => ""), 40) : "";
    // (An icon that is there and takes no press within ten seconds is said as that, and the app's address is typed.)
    const pressed =
        there &&
        (await icon.click({ timeout: 10000 }).then(
            () => true,
            () => false,
        ));
    const how = pressed ? `by its icon on the desk, "${name}"` : `by Home's address of it (${there ? `its icon on the desk, "${name}", took no press` : "the desk has no icon for it"})`;
    if (!pressed) await page.goto(`${S}://${HOME}/@${key}/`).catch(() => {});
    const app = appIn(page, key, root);
    await app.shown({ ms: VIEW_MS });
    return { app, how };
};

// ------------------------------------------------------------ the way in, by key file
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
    rest.home
        ? "at Home"
        : rest.entering
          ? `on the entering page of ${pageName(rest.entering.host, "")}, which says "${rest.entering.status}"`
          : rest.vault
            ? `at ${pageName(VAULT, rest.vault.file)}, on a screen that waits for a press (${screenSaid(rest.vault)})`
            : rest.notice
              ? `on the sign-in page, whose form stands with the notice "${rest.notice}"`
              : `nowhere within ${REST_MS / 1000} s`;
/**
 * THE WAY IN: a signed-out visit to Home ends on Home's welcome, whose "Sign in" leads to the sign-in page; the
 * account is named and this device has no passkey for it; the visitor chooses "Sign in with a key file", a passkey is
 * made for the visitor, and the account's key is pasted and handed in. Nothing is pressed after that until the tab
 * comes to rest; the step's end is Home, whose session and whose dock name the account.
 */
const wayIn = async (p, key) => {
    const page = p.page;
    await page.goto(`${S}://${HOME}/`);
    await page.waitForSelector('#welcome:not([hidden]) [data-do="sign-in"]', { timeout: T });
    await page.click('#welcome [data-do="sign-in"]');
    await welcome(page);
    check(hostOf(page) === SUPERVISOR, `a signed-out visit to Home ended at ${pageName(hostOf(page), fileOf(page))}`);
    await page.fill("#start-name", p.name);
    await page.waitForSelector("#btn-create:not([disabled])", { timeout: T });
    await page.click("#btn-create");
    // No passkey on this device: the vault's page says so with a button and a way back.
    await page.waitForSelector("#cancel:not([hidden])", { timeout: T });
    check(hostOf(page) === VAULT, `the passkey is asked for at ${pageName(hostOf(page), fileOf(page))}`);
    await page.click("#cancel");
    await page.waitForSelector("#below button", { timeout: T });
    const offered = (await page.locator("#below button").allTextContents()).join(" / ");
    check(offered.includes("Sign in with a key file"), `the sign-in page offers: ${plain(offered)}`);
    await page.click('#below button:has-text("Sign in with a key file")');
    // A passkey is made for the visitor on the vault's page; then the key is asked for.
    await page.waitForSelector("#import-key", { timeout: 60000 });
    await page.fill("#import-for", p.name);
    const button = plain(await page.locator("#import-go").innerText().catch(() => ""), 40);
    mark(p);
    await page.fill("#import-key", key);
    await page.click("#import-go");
    const rest = await comesToRest(page);
    // (The sign-in page's document, where the key was pasted, is gone once the tab is on a page of another host.)
    if (hostOf(page) !== SUPERVISOR) unmark(p);
    const asks = prompts(p);
    check(rest.home, `the key was handed in ("${button}"), and the tab came to rest ${restSaid(rest)}`);
    const says = await homeSays(p);
    check(says.session === p.name, `the tab rests at Home, whose session names ${who(says.session, p.name)}`);
    check(says.dock === p.name, `the tab rests at Home, whose dock names ${who(says.dock, p.name)}`);
    check(atHome(page), `the tab stands at ${pageName(hostOf(page), fileOf(page))}`);
    return `the key was handed in ("${button}"), and the tab came to rest at Home, whose session and whose dock name the account; passkeys made ${asks.create}, the passkey asked for ${asks.get} time(s)`;
};

// ------------------------------------------------------------ the accounts' page
/** What the accounts' page shows of the account (run in the page): whether its panel is drawn, the row, the action. Never the text of its keys. */
const manageShown = (page, name) =>
    page.evaluate(
        ([account, imported, change]) => {
            const body = document.getElementById("mg-body");
            const text = (body?.textContent ?? "").replace(/\s+/g, " ");
            const buttons = [...(body?.querySelectorAll("button") ?? [])].filter((button) => button.getClientRects().length > 0).map((button) => (button.textContent ?? "").trim());
            return { panel: [...(body?.querySelectorAll(".si-panel-title") ?? [])].some((title) => (title.textContent ?? "").trim() === account), imported: text.includes(imported), change: buttons.includes(change) };
        },
        [name, IMPORTED, CHANGE],
    );
/**
 * From the press of "Change it to your passkey" to the form: the passkey is asked for on the vault's page, which the
 * tab leaves for and comes back from. Where that page waits on its button "Use your passkey", the walk presses it,
 * once. Gives `form` where the form stands, `vault` where a screen of the vault's waits that the walk does not press,
 * `nowhere` where neither came within the time; and how often it pressed.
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
const drawnSaid = (d) => (d ? `it says who is signed in: "${plain(d.who, 60)}"; beside its button: "${plain(d.status, 400)}"; its notice: "${plain(d.banner, 400)}"; its card shows the name "${plain(d.name, 60)}"; its field ${d.fieldOff ? "closed" : "open"}, its "Save" ${d.saveOff ? "off" : "on"}${d.retry ? '; it offers "Try again"' : ""}` : "it could not be read");
/** Home's account menu, opened. Gives its entries by their labels. */
const accountMenu = async (page) => {
    const me = page.locator("#me").first();
    await me.waitFor({ state: "visible", timeout: T });
    if (!(await page.locator("#panel-me.open").isVisible().catch(() => false))) {
        // (The bar's account button, pressed near its right end, where the menu opens.)
        const box = await me.boundingBox();
        await me.click({ position: { x: Math.max(1, (box?.width ?? 24) - 12), y: (box?.height ?? 24) / 2 } });
    }
    await page.locator("#panel-me.open").waitFor({ state: "visible", timeout: T });
    // (The menu's rows come with the store's answer for the account: read once they rest.)
    return (await atRest(page, async () => (await page.locator("#panel-me button.item").allInnerTexts()).map((label) => plain(label, 40)), 10000)) ?? [];
};
/**
 * THE PROFILE PAGE, A NAME TYPED AND "Save" PRESSED: from Home's account menu where it has a "Profile" (else as any
 * app is opened); the page drawn for the account with its field open; the name typed as a person types it; "Save".
 * Gives how the page was opened, what the page answered the press with (`after`: `attend`'s), and its last reading.
 * What it throws is a step that could not come to the press.
 */
const saveProfile = async (p, typed) => {
    const page = p.page;
    await toHome(p);
    const labels = await accountMenu(page);
    const entry = page.locator(`#panel-me [data-open="${APPS.profile}"]`).first();
    // (The menu's row for the Profile comes with the store's answer for the account: it is given twenty seconds.)
    const listed = await entry.waitFor({ state: "visible", timeout: 20000 }).then(
        () => true,
        () => false,
    );
    let how;
    if (listed) {
        const label = plain(await entry.innerText().catch(() => ""), 40);
        await entry.click();
        how = `by Home's account menu, "${label}"`;
    } else {
        how = `${(await openApp(p, APPS.profile)).how}; Home's account menu has no row for it (its rows: ${quoted(labels)})`;
    }
    const profile = appIn(page, APPS.profile, root);
    let seen;
    const up = await attend(p, VIEW_MS, async () => {
        const view = profile.view();
        seen = view ? await view.evaluate(snapshot).catch(() => undefined) : undefined;
        return seen && seen.who === `@${p.name}` && !seen.fieldOff ? view : undefined;
    });
    check(up.got, `the Profile page was asked for ${how}, and was not drawn for the account with its field open: ${unanswered(up, VIEW_MS)}${seen ? `; a Profile page is there, and ${drawnSaid(seen)}` : ""}${metSaid(up)}`);
    const view = up.got;
    // THE NAME, typed as a person types it; "Save" waits for the page's first read of the profile.
    await view.locator('[data-testid="display-name"]').first().click();
    await page.keyboard.type(typed, { delay: 10 });
    const ready = await until(page, () => view.evaluate(() => document.querySelector('[data-testid="save"]')?.disabled === false), T);
    const before = await view.evaluate(snapshot).catch(() => undefined);
    check(ready, `"Save" stays off with the name typed: of the Profile page, ${drawnSaid(before)}`);
    await view.locator('[data-testid="save"]').first().click();
    let last = before;
    const after = await attend(p, ANSWER_MS, async () => {
        const now = profile.view();
        const d = now ? await now.evaluate(snapshot).catch(() => undefined) : undefined;
        if (d) last = d;
        return d && d.status !== "" ? d : undefined;
    });
    return { how, after, last };
};

// ============================================================================================================ the walk
const began = Date.now();
console.log(`the survey began ${new Date(began).toISOString()}; the two accounts are given by whoever runs this and written <A> and <B> in every line; the number of each reads back as its name: A ${yes(numberText(A) === A)}, B ${yes(numberText(B) === B)}`);
// (Each in a browser of its own, with its own device of passkeys: nothing of the one is in the other's.)
const a = listen(Object.assign(await person("A", true), { name: A, marked: false }));
const b = listen(Object.assign(await person("B", true), { name: B, marked: false }));

await reach(a, '1.  A, THE WAY IN: the sign-in by key file ("Sign in with a key file"), a passkey made on the way, and the tab at rest at Home, whose session and whose dock name the account', () => wayIn(a, keys.a));

await reach(a, `2.  A, THE PASSKEY: the accounts' page says "${IMPORTED}" and offers "${CHANGE}"; that pressed, the passkey is confirmed on the vault's page, the owner key pasted and "${CHANGE_GO}" pressed; the one transaction is taken by the node, and the tab rests at Home as the account`, async (page) => {
    await toHome(a);
    // (The accounts' page draws the account's keys: from here no picture is taken and a failure reads none of the page's text.)
    mark(a);
    await page.goto(`${S}://${SUPERVISOR}/sign-in.html?${new URLSearchParams({ step: "manage", app: "home", path: "/", account: A })}`).catch(() => {});
    const up = await page.waitForSelector("#view-manage:not([hidden])", { timeout: T }).then(
        () => true,
        () => false,
    );
    check(up, "the accounts' page did not open at its own address");
    const shown = await manageShown(page, A);
    check(shown.panel, "the accounts' page draws no panel for the account");
    check(shown.imported, `the accounts' page does not say "${IMPORTED}" of the account`);
    check(shown.change, `the accounts' page offers no "${CHANGE}"`);
    await page.locator(`#mg-body button:has-text("${CHANGE}")`).first().click();
    const to = await toTheForm(page);
    check(!to.vault, `on the way to the form ${to.vault ? vaultSaid(to.vault, to.pressed) : ""}`);
    check(to.form, `no form came within ${FORM_MS / 1000} s of the press of "${CHANGE}"`);
    const button = await wordsOf(page, "import-go");
    check(button === CHANGE_GO, `the form's button reads "${button}"`);
    const since = a.heard.pushes.length;
    await page.fill("#import-key", keys.a);
    // (From the first push sent after this press the key file has made its one change: the keys' keeper is told.)
    let told = false;
    a.heard.onPush = () => {
        if (!told) spent("push");
        told = true;
    };
    await page.click("#import-go");
    const rested = await comesToRest(page);
    a.heard.onPush = undefined;
    if (atHome(page)) unmark(a);
    await settled(a);
    const mine = a.heard.pushes.slice(since);
    const now = `the tab came to rest ${restSaid(rested)}`;
    check(mine.length > 0, `no POST of a path ending ${PUSH} was heard after the press of "${CHANGE_GO}"; ${now}`);
    check(mine.every(taken), `"${CHANGE_GO}" pressed, and the node did not take what was sent: ${mine.map(pushSaid).join(" | ")}; ${now}`);
    check(rested.home, `the node took the transaction (${mine.map(pushSaid).join(" | ")}), and ${now}`);
    const says = await homeSays(a);
    check(says.dock === A, `after the change Home's dock names ${who(says.dock, A)}`);
    return `by the accounts' page at its own address; the walk's presses on the vault's page: ${to.pressed}; "${CHANGE_GO}" pressed; ${mine.length} POST(s) of a path ending ${PUSH}: ${mine.map(pushSaid).join(" | ")}; the tab came to rest at Home, whose dock names the account`;
});

await reach(a, "3.  A, THE DESK: Home's desk in front, with the icons it draws, each by the name under it", async (page) => {
    const how = await toDesk(a);
    const icons = (await atRest(page, () => deskIcons(page), 20000)) ?? [];
    const h = await homeShows(page);
    check(icons.length > 0, `Home's desk came in front ${how} and draws no icon: "${await textOf(page, 300)}"`);
    return `the desk came in front ${how}; it draws ${icons.length} icon(s): ${icons.map((icon) => `"${plain(icon.name, 40)}" (${plain(icon.key, 24)})`).join(", ")}; the bar's account button is called "${plain(h?.me, 80)}"${h?.lead ? `; over the icons: "${h.lead}"` : ""}; a picture: ${await snap(a, "desk")}`;
});

/**
 * HOME'S OWN SCREEN OF THE STORE (Home ui index.html `#store-screen`), which Home draws in its own page: its heading,
 * its categories, its rows (each by its app, the name it shows and its one press, "Add" or "Open"), its own line where
 * it says one, and its link to the store's own page. Nothing where the screen is not up.
 */
const storeScreen = (page) =>
    page
        .evaluate(() => {
            const screen = document.getElementById("store-screen");
            if (!screen || screen.hidden || screen.getClientRects().length === 0) return null;
            const said = (node) => (node ? (node.textContent ?? "").replace(/\s+/g, " ").trim() : "");
            const rows = (id) => [...document.querySelectorAll(`#${id} [data-store-app]`)].map((row) => ({ app: row.dataset.storeApp ?? "", name: said(row.querySelector(".app-words b")), press: said(row.querySelector(".app-add, .app-open")) }));
            const line = document.getElementById("store-said");
            // (Its categories are pieces side by side with no space between them in the text: each piece is read by itself.)
            const pieces = [...(document.getElementById("store-cats")?.children ?? [])].map(said).filter(Boolean);
            return { head: said(document.getElementById("store-head")), categories: pieces.length ? pieces.join(" | ") : said(document.getElementById("store-cats")), featured: rows("store-featured"), list: rows("store-list"), said: line && !line.hidden ? said(line) : "", all: said(document.getElementById("store-all")) };
        })
        .catch(() => null);

await reach(a, '4.  A, THE APP STORE: opened as a person opens it, and what it lists: on Home\'s own screen of the store, and on the store\'s own page, which that screen\'s "See all" leads to; nothing else is pressed there', async (page) => {
    await toDesk(a);
    await atRest(page, () => deskIcons(page), 15000);
    const icon = page.locator(`#track .slot[data-key="${APPS.store}"] .launch`).first();
    let how;
    if (await icon.isVisible().catch(() => false)) {
        const name = plain(await page.locator(`#track .slot[data-key="${APPS.store}"] .name`).first().innerText().catch(() => ""), 40);
        await icon.click({ timeout: T });
        how = `by its icon on the desk, "${name}"`;
    } else {
        await page.click("#net", { timeout: T });
        await page.waitForSelector("#panel-net.open", { timeout: T });
        const more = page.locator("#panel-net.open #net-store:visible").first();
        if (await more.isVisible().catch(() => false)) {
            const label = plain(await more.innerText().catch(() => ""), 40);
            await more.click({ timeout: T });
            how = `by the network menu's "${label}" (the desk has no icon for it)`;
        } else {
            await page.goto(`${S}://${HOME}/@${APPS.store}/`).catch(() => {});
            how = "by Home's address of it (the desk has no icon for it, and the network menu no way to it)";
        }
    }
    // EITHER COMES: Home's own screen of the store, which Home draws in its own page, or the store's own page.
    const store = appIn(page, APPS.store, root);
    const came = await until(page, async () => ((await storeScreen(page)) ? "screen" : store.where() ? "page" : undefined), VIEW_MS);
    check(came, `the App Store was asked for ${how}, and neither Home's own screen of the store nor the store's own page came within ${VIEW_MS / 1000} s`);
    const rowsSaid = (rows) => rows.map((row) => `"${plain(row.name, 40)}" (${plain(row.app, 24)}${row.press ? `, with "${plain(row.press, 20)}"` : ""})`).join(", ");
    let onScreen = "Home's own screen of the store did not come: the store's own page came at once";
    let pictures = "";
    if (came === "screen") {
        // (Its rows come with the store's answer: read once they rest.)
        const screen = (await atRest(page, async () => ((await storeScreen(page))?.list.length ? await storeScreen(page) : undefined), 20000)) ?? (await storeScreen(page)) ?? { head: "", categories: "", featured: [], list: [], said: "", all: "" };
        onScreen = `HOME'S OWN SCREEN OF THE STORE came, headed "${plain(screen.head, 40)}", with the categories "${plain(screen.categories, 160)}"; it lists ${screen.list.length} app(s)${screen.list.length ? `: ${rowsSaid(screen.list)}` : ""}${screen.featured.length ? `; featured, ${screen.featured.length}: ${rowsSaid(screen.featured)}` : ""}${screen.said ? `; it says "${plain(screen.said, 200)}"` : ""}`;
        pictures = `${await snap(a, "store-screen")}, `;
        // ("See all" is the screen's link to the store's own page: it leads there and sends nothing.)
        const all = page.locator("#store-all").first();
        if (await all.isVisible().catch(() => false)) {
            await all.click({ timeout: 10000 }).catch(() => undefined);
            onScreen += `; its "${plain(screen.all, 20)}" was pressed, which leads to the store's own page`;
        } else onScreen += '; it shows no "See all"';
    }
    const own = await store.shown({ ms: 30000 }).then(
        () => true,
        () => false,
    );
    if (!own) return `opened ${how}. ${onScreen}. THE STORE'S OWN PAGE did not come within 30 s; a picture: ${pictures}${await snap(a, "store")}`;
    const cards =
        (await atRest(
            page,
            () =>
                store.view()?.evaluate(() =>
                    [...document.querySelectorAll('[data-testid="app-card"]')].map((card) => ({
                        app: card.dataset.app ?? "",
                        name:
                            (card.innerText ?? "")
                                .split("\n")
                                .map((line) => line.trim())
                                // (An app with no picture of its own shows one letter before its name: the name is the first line longer than that.)
                                .find((line) => line.length > 1) ?? "",
                    })),
                ),
            20000,
        )) ?? [];
    const view = store.view();
    const said = view ? await view.evaluate(() => ({ who: (document.querySelector('[data-testid="whoami"]')?.textContent ?? "").trim(), categories: (document.querySelector('[data-testid="categories"]')?.innerText ?? "").replace(/\s+/g, " ").trim() })).catch(() => undefined) : undefined;
    return `opened ${how}. ${onScreen}. THE STORE'S OWN PAGE came ${store.where() === "home" ? "in Home's frame" : "as the tab's own page"}; it says who is signed in: "${plain(said?.who, 40)}"; its categories: "${plain(said?.categories, 160)}"; it lists ${cards.length} app(s)${cards.length ? `: ${rowsSaid(cards)}` : `, and draws: "${view ? await textOf(view, 300) : ""}"`}; pictures: ${pictures}${await snap(a, "store")}`;
});

await reach(a, `5.  A, A FILE: the Files page's "Upload files" with one small text file, its dialog, its "Upload", and the file listed`, async (page) => {
    const { app, how } = await openApp(a, APPS.files);
    const upload = app.locator('[data-testid="upload-files"]').first();
    const offered = await attend(a, VIEW_MS, () => upload.isVisible());
    check(offered.got, `Files was opened ${how}, and offers no "Upload files": ${unanswered(offered, VIEW_MS)}${metSaid(offered)}`);
    const since = a.heard.pushes.length;
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: T }), upload.click()]);
    await chooser.setFiles({ name: FILE.name, mimeType: "text/plain", buffer: Buffer.from(FILE.text) });
    const dialog = await attend(a, ANSWER_MS, () => app.view()?.evaluate(() => !!document.querySelector('[data-testid="upload-dialog"]') && document.querySelector('[data-testid="confirm-upload"]')?.disabled === false));
    const dialogWords = async () => plain(await app.locator('[data-testid="upload-dialog"]').first().innerText({ timeout: 2000 }).catch(() => ""), 400);
    check(dialog.got, `the file was picked, and the page's dialog did not come to offer its "Upload": ${unanswered(dialog, ANSWER_MS)}; the dialog says "${await dialogWords()}"${metSaid(dialog)}`);
    const asked = await dialogWords();
    const press = plain(await app.locator('[data-testid="confirm-upload"]').first().innerText().catch(() => ""), 40);
    await app.locator('[data-testid="confirm-upload"]').first().click();
    let last;
    const after = await attend(a, ANSWER_MS, async () => {
        last = await app.view()?.evaluate((name) => {
            const said = (node) => (node ? (node.innerText ?? "").replace(/\s+/g, " ").trim() : "");
            return { row: said(document.querySelector(`[data-testid="file-row"][data-name="${name}"]`)), strip: said(document.querySelector('[data-testid="uploads-strip"]')), dialog: said(document.querySelector('[data-testid="upload-dialog"]')) };
        }, FILE.name);
        return last?.row ? last : undefined;
    });
    await settled(a);
    const pushes = a.heard.pushes.slice(since);
    const sent = `POSTs of a path ending ${PUSH} since the file was picked: ${pushes.length}${pushes.length ? ` [${pushes.map(pushSaid).join(" | ")}]` : ""}`;
    check(after.got, `the dialog said "${asked}" and "${press}" was pressed; the file is not listed: ${unanswered(after, ANSWER_MS)}; the page's strip of uploads says "${plain(last?.strip, 300)}"${last?.dialog ? `; its dialog still stands: "${plain(last.dialog, 300)}"` : ""}; ${sent}${metSaid({ met: [...dialog.met, ...after.met] })}`);
    return `Files opened ${how}; the dialog said "${asked}"; "${press}" pressed; the file is listed ${after.s} s later: "${plain(after.got.row, 160)}"; the page's strip of uploads says "${plain(after.got.strip, 160)}"; ${sent}${metSaid({ met: [...offered.met, ...dialog.met, ...after.met] })}; a picture: ${await snap(a, "file")}`;
});

/** The wallet's first screen: its tokens, each by what its row says (Tokens ui: the home screen's list). */
const tokenRows = (app) =>
    app.view()?.evaluate(() =>
        [...document.querySelectorAll('[data-testid="token-row"]')].map((row) => {
            const said = (id) => (row.querySelector(`[data-testid="${id}"]`)?.innerText ?? "").replace(/\s+/g, " ").trim();
            return { id: row.dataset.token ?? "", name: said("token-name"), amount: said("token-amount"), heldFor: said("token-held-for-you"), heldBy: said("token-held-by-you"), waiting: said("token-waiting") };
        }),
    );
const rowSaid = (row) => `"${plain(row.name, 40)}": ${plain(row.amount, 40) || "no figure"}${row.heldFor ? `, held for you ${plain(row.heldFor, 60)}` : ""}${row.heldBy ? `, held by you ${plain(row.heldBy, 60)}` : ""}${row.waiting ? `, "${plain(row.waiting, 80)}"` : ""}`;
/** The token a person new to the network sends: the one named after the network's, else the first listed. */
const tokenOf = (rows) => rows.find((row) => /psi/i.test(row.name)) ?? rows[0];

/** The wallet's notes in the corner, each by its kind ("loading" while it works; then "success" or "error") and its words. */
const notesOf = async (app) => (await app.view()?.evaluate(() => [...document.querySelectorAll("[data-sonner-toast]")].map((note) => ({ kind: note.getAttribute("data-type") ?? "", words: (note.innerText ?? "").replace(/\s+/g, " ").trim() })).filter((note) => note.words))) ?? [];
const noteSaid = (list) => quoted(list.map((note) => `${note.words}${note.kind ? ` [${note.kind}]` : ""}`));
/**
 * A TOKEN'S OWN SCREEN IN THE WALLET (Tokens ui src/pages/token.tsx, src/components/balance-groups.tsx): its balance
 * to spend, the line under it where something waits, the panel of the token's terms where the account has not
 * accepted the token, each group of balances by its words, THE ROWS THAT WAIT FOR THE ACCOUNT (under what is held for
 * it) each with the buttons it offers, and the wallet's question about taking the token in from now on. Nothing until
 * the screen's groups are drawn.
 */
const tokenScreen = (app) =>
    app.view()?.evaluate(() => {
        const said = (node) => (node ? (node.innerText ?? "").replace(/\s+/g, " ").trim() : "");
        const failed = document.querySelector('[data-testid="groups-failed"]');
        if (!document.querySelector('[data-testid="balance-groups"]') && !failed) return undefined;
        return {
            title: said(document.querySelector('[data-testid="token-title"]')),
            balance: said(document.querySelector('[data-testid="token-balance"]')),
            line: said(document.querySelector('[data-testid="waiting-to-claim"]')),
            terms: said(document.querySelector('[data-testid="accept-token"]')),
            failed: said(failed),
            groups: [...document.querySelectorAll('[data-testid="group"]')].map(said),
            waiting: [...document.querySelectorAll('[data-testid="group"][data-group="held-for-you"] [data-testid="address-row"][data-what="waiting"]')].map((row) => ({ words: said(row), presses: [...row.querySelectorAll("button")].map(said).filter(Boolean) })),
            offer: said(document.querySelector('[data-testid="always-accept-offer"]')),
        };
    });
/** A token's screen in a line: its balance, the line under it, and where its balances could not be read, that. */
const screenShows = (s) => (s ? `the balance "${plain(s.balance, 40)}"${s.line ? `, under it "${plain(s.line, 240)}"` : ""}${s.failed ? `, and "${plain(s.failed, 240)}"` : ""}` : "nothing the walk can read");
/** The wallet opened, its list read at rest, the row of the network's token pressed (else the first), and that token's screen read at rest. */
const toToken = async (p) => {
    const { app, how } = await openApp(p, APPS.wallet);
    const rows = (await atRest(p.page, () => tokenRows(app), 30000)) ?? [];
    const head = `the wallet, opened ${how}, ${rows.length ? `lists ${rows.length} token(s): ${rows.map(rowSaid).join("; ")}` : `LISTS NO TOKEN (it draws: "${app.view() ? await textOf(app.view(), 300) : ""}")`}`;
    if (!rows.length) return { app, head, rows };
    const token = tokenOf(rows);
    const pressed = await app
        .locator(`[data-testid="token-row"][data-token="${token.id}"]`)
        .first()
        .click({ timeout: 15000 })
        .then(
            () => true,
            () => false,
        );
    const screen = await atRest(p.page, () => tokenScreen(app), 30000);
    return { app, head, rows, token, pressed, screen };
};
/** The rows that wait, in words: each with what it offers to press. */
const waitingSaid = (screen) => `${screen.waiting.length} row(s) wait for the account${screen.waiting.length ? `: ${screen.waiting.map((row) => `"${plain(row.words, 240)}" with ${quoted(row.presses)} to press`).join("; ")}` : ""}`;

await reach(a, "6a. A, WHAT WAITS: the wallet's list, the token's own screen, the transfer that waits there for the account, and the two presses that take it (the row's, then the wallet's form's): the row is gone", async (page) => {
    const { app, head, rows, token, pressed, screen: before } = await toToken(a);
    check(rows.length, head);
    check(before, `${head}; the row of "${plain(token.name, 40)}" ${pressed ? "was pressed" : "took no press"}, and the token's own screen did not come: "${app.view() ? await textOf(app.view(), 400) : ""}"`);
    const seen = `${head}; the screen of "${plain(before.title || token.name, 40)}" shows ${screenShows(before)}${before.terms ? `; its panel of the token's terms says "${plain(before.terms, 700)}"` : "; it shows no panel of the token's terms"}; ${waitingSaid(before)}`;
    check(before.waiting.length, `NOTHING WAITS on the token's screen to be taken. ${seen}; the screen's groups: ${before.groups.map((group) => `"${plain(group, 300)}"`).join(", ") || "none"}`);
    // (As the wallet's own walk presses it: the row's button that takes the payment together with the token's terms; a plain "Claim" where the token is accepted already.)
    const press = before.waiting[0].presses.find((words) => /terms to claim$/.test(words)) ?? before.waiting[0].presses.find((words) => words === "Claim");
    check(press, `the row that waits offers no press that takes it. ${seen}`);
    const since = a.heard.pushes.length;
    await app.locator('[data-testid="group"][data-group="held-for-you"] [data-testid="address-row"][data-what="waiting"]').first().getByRole("button", { name: press, exact: true }).click({ timeout: T });
    // THE WALLET'S FORM FOR THE ACTION (src/components/row-action-dialog.tsx): its words, and its own button, which is on
    // once the wallet says the action can be done.
    const dialog = app.getByRole("dialog");
    const form = await attend(a, VIEW_MS, () => dialog.locator('[data-testid="row-form"]').isVisible());
    check(form.got, `"${press}" was pressed, and the wallet's form for it did not come: ${unanswered(form, VIEW_MS)}; the wallet's notes in the corner: ${noteSaid(await notesOf(app))}${metSaid(form)}. BEFORE THE PRESS: ${seen}`);
    const submit = dialog.locator('[data-testid="form-submit"]');
    const ready = await until(page, async () => !(await submit.isDisabled()), 30000);
    const asked = plain(await dialog.innerText({ timeout: 3000 }).catch(() => ""), 700);
    const go = plain(await submit.innerText({ timeout: 3000 }).catch(() => ""), 60);
    check(ready, `"${press}" was pressed; the wallet's form says "${asked}", and its button "${go}" stays off${metSaid(form)}. BEFORE THE PRESS: ${seen}`);
    await submit.click({ timeout: T });
    // THE ANSWER: the row that waited is gone from the screen (the wallet takes it away as the transaction's events reach
    // it), or a note in the corner says that it could not be done.
    let last;
    let notes = [];
    const after = await attend(a, ANSWER_MS, async () => {
        notes = await notesOf(app);
        last = await tokenScreen(app);
        if (notes.some((note) => note.kind === "error")) return { refused: true };
        return last && last.waiting.length === 0 ? { taken: true } : undefined;
    });
    await settled(a);
    const pushes = a.heard.pushes.slice(since);
    const sent = `POSTs of a path ending ${PUSH} since the press of "${press}": ${pushes.length}${pushes.length ? ` [${pushes.map(pushSaid).join(" | ")}]` : ""}`;
    const met = metSaid({ met: [...form.met, ...after.met] });
    const did = `"${press}" was pressed; the wallet's form said "${asked}"; its "${go}" was pressed`;
    check(after.got, `${did}, and the page answered ${unanswered(after, ANSWER_MS)}: the row still waits; the screen then shows ${screenShows(last)}; the wallet's notes in the corner: ${noteSaid(notes)}; ${sent}${met}. BEFORE THE PRESS: ${seen}`);
    check(after.got.taken, `${did}, and the page says ${noteSaid(notes)}; the screen then shows ${screenShows(last)}, ${last ? waitingSaid(last) : ""}; ${sent}${met}. BEFORE THE PRESS: ${seen}`);
    // (The wallet then asks whether to take the token in by itself from now on: its "Just this once" sends nothing.)
    const end = (await atRest(page, () => tokenScreen(app), 10000)) ?? last;
    let offer = "";
    if (end.offer) {
        const once = await app
            .locator('[data-testid="always-accept-offer"]')
            .getByRole("button", { name: "Just this once", exact: true })
            .click({ timeout: 10000 })
            .then(
                () => true,
                () => false,
            );
        offer = `; the wallet then asks "${plain(end.offer, 400)}", and ${once ? '"Just this once" was pressed' : "nothing was pressed there"}`;
    }
    return `${seen}. ${did}, and the row is gone ${after.s} s later; the wallet's notes in the corner: ${noteSaid(notes)}; the screen then shows ${screenShows(end)}${offer}; ${sent}${met}; a picture: ${await snap(a, "accepted")}`;
});

await reach(a, "6b. A, A SEND: the wallet's list of what the account holds; Send, a small amount to B; the page's own confirmation", async (page) => {
    const { app, how } = await openApp(a, APPS.wallet);
    const rows = (await atRest(page, () => tokenRows(app), 30000)) ?? [];
    // (A wallet that lists no token is said as that, and its Send is tried all the same: what it then says is the page's own word.)
    const listed = rows.length ? `lists ${rows.length} token(s): ${rows.map(rowSaid).join("; ")}` : `LISTS NO TOKEN (it draws: "${app.view() ? await textOf(app.view(), 200) : ""}")`;
    const token = tokenOf(rows) ?? { name: "", amount: "" };
    // (One whole unit where the row shows that much; else the smallest amount the row's figure can write.)
    const figure = token.amount.replace(/[^\d.]/g, "");
    const places = figure.includes(".") ? figure.split(".")[1].length : 0;
    const amount = Number(figure) >= 1 || places === 0 ? "1" : `0.${"0".repeat(places - 1)}1`;
    const way = await app
        .locator('[data-testid="actions"]')
        .getByRole("link", { name: "Send", exact: true })
        .first()
        .click({ timeout: 15000 })
        .then(
            () => true,
            () => false,
        );
    check(way, `the wallet, opened ${how}, ${listed}; its first screen has no "Send" to press`);
    const formUp = await app
        .locator("#send-to")
        .waitFor({ state: "visible", timeout: T })
        .then(
            () => true,
            () => false,
        );
    check(formUp, `the wallet, opened ${how}, ${listed}; "Send" pressed, and no form came`);
    let chosen = plain(await app.locator("#send-token").innerText().catch(() => ""), 60);
    if (token.name && !chosen.includes(plain(token.name, 60))) {
        await app.locator("#send-token").click({ timeout: T });
        await app.getByRole("option", { name: new RegExp(`${token.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`) }).click({ timeout: T });
        chosen = plain(await app.locator("#send-token").innerText().catch(() => ""), 60);
    }
    await app.locator("#send-to").fill(B);
    await app.locator("#send-amount").fill(amount);
    if (await app.locator("#send-memo").isVisible().catch(() => false)) await app.locator("#send-memo").fill("a first send");
    const held = `the wallet, opened ${how}, ${listed}; the form held the token "${chosen}", the amount ${amount} and <B>`;
    // (The form's "Send" is on once the form can be sent: where it stays off, the form's own words say why.)
    const go = app.locator("main").getByRole("button", { name: "Send", exact: true }).first();
    const ready = await until(page, () => go.isEnabled(), 15000);
    check(ready, `${held}, and its "Send" stays off; the form says: "${plain(await app.locator("main").innerText({ timeout: 3000 }).catch(() => ""), 600)}"`);
    const since = a.heard.pushes.length;
    await go.click({ timeout: T });
    // THE PAGE'S ANSWER IS ITS NOTE IN THE CORNER (Tokens ui src/pages/send.tsx): "Sending" while it works, which is no
    // answer yet; then "Sent", or "Could not send" with the reason under it.
    let notes = [];
    const after = await attend(a, ANSWER_MS, async () => {
        notes = await notesOf(app);
        const answers = notes.filter((note) => note.kind !== "loading");
        return answers.length ? answers : undefined;
    });
    await settled(a);
    const pushes = a.heard.pushes.slice(since);
    const sent = `POSTs of a path ending ${PUSH} since the press of "Send": ${pushes.length}${pushes.length ? ` [${pushes.map(pushSaid).join(" | ")}]` : ""}`;
    check(after.got,`${held}; "Send" pressed, and the page answered ${unanswered(after, ANSWER_MS)}; its notes in the corner then: ${noteSaid(notes)}; ${sent}${metSaid(after)}`);
    check(after.got.some((note) => note.words.includes("Sent")), `${held}; "Send" pressed, and the page says ${noteSaid(after.got)}; ${sent}${metSaid(after)}`);
    const balance = await until(page, async () => plain(await app.locator('[data-testid="token-balance"]').first().innerText({ timeout: 1000 }), 60), 15000);
    return `${held}; "Send" pressed, and the page says ${noteSaid(after.got)} ${after.s} s later; the token's screen then shows the balance "${balance || "(none shown)"}"; ${sent}${metSaid(after)}; a picture: ${await snap(a, "sent")}`;
});

await reach(a, `7.  A, THE PROFILE: the Profile page from Home's account menu, the display name "${SHOWN.a}" typed, "Save" pressed, and the page says "Saved"`, async () => {
    const since = a.heard.pushes.length;
    const { how, after, last } = await saveProfile(a, SHOWN.a);
    await settled(a);
    const pushes = a.heard.pushes.slice(since);
    const sent = `POSTs of a path ending ${PUSH} in the step: ${pushes.length}${pushes.length ? ` [${pushes.map(pushSaid).join(" | ")}]` : ""}`;
    check(after.got, `the Profile page was opened ${how}, the name typed and "Save" pressed; the page answered ${unanswered(after, ANSWER_MS)}: ${drawnSaid(last)}; ${sent}${metSaid(after)}`);
    check(after.got.status === "Saved", `the Profile page was opened ${how}, the name typed and "Save" pressed; ${drawnSaid(after.got)}; ${sent}${metSaid(after)}`);
    return `the Profile page was opened ${how}; "Save" pressed, and the page says "Saved" ${after.s} s later; ${sent}${metSaid(after)}; a picture: ${await snap(a, "profile")}`;
});

await reach(a, `8.  A, FUEL: every line that says "fuel" on Home's desk, in Home's two menus, on the wallet's first screen and on the screen of the network's token; and, a glance each, what Home draws at its own address of ${GLANCED.join(" and of ")} (told)`, async (page) => {
    /** Each place looked at, with the text it drew as lines. */
    const looks = [];
    const look = async (place, where) => looks.push([place, ((await where.innerText({ timeout: 3000 }).catch(() => "")) ?? "").split("\n")]);
    await toDesk(a);
    await atRest(page, () => deskIcons(page), 15000);
    await look("Home's desk", page.locator("body"));
    const menus = [];
    const mine = await accountMenu(page);
    await look("Home's account menu", page.locator("#panel-me"));
    menus.push(`the account menu's rows: ${quoted(mine)}`);
    // (A fresh load of Home's first address closes the menu, as nothing a person presses is known to the walk for it.)
    await toDesk(a);
    await page.click("#net", { timeout: T });
    await page.waitForSelector("#panel-net.open", { timeout: T });
    const net = (await atRest(page, async () => (await page.locator("#panel-net button.item").allInnerTexts()).map((label) => plain(label, 40)), 10000)) ?? [];
    await look("Home's network menu", page.locator("#panel-net"));
    menus.push(`the network menu's rows: ${quoted(net)}`);
    const { app, how } = await openApp(a, APPS.wallet);
    const rows = (await atRest(page, () => tokenRows(app), 30000)) ?? [];
    await look("the wallet's first screen", app.locator("main"));
    let token = "no token's screen (the wallet lists none)";
    if (rows.length) {
        const sentOne = tokenOf(rows);
        await app.locator(`[data-testid="token-row"][data-token="${sentOne.id}"]`).first().click({ timeout: T });
        const up = await until(page, () => app.locator('[data-testid="token-balance"]').first().isVisible(), T);
        token = `the screen of the token "${plain(sentOne.name, 40)}"${up ? "" : ", which did not show a balance"}`;
        await look(token, app.locator("main"));
    }
    const picture = await snap(a, "fuel");
    // A GLANCE EACH: what Home draws at its own address of an account that bills or meters. Nothing is pressed there.
    const glances = [];
    for (const key of GLANCED) {
        await page.goto(`${S}://${HOME}/@${key}/`).catch(() => {});
        const one = appIn(page, key, root);
        const up = await one.shown({ ms: 15000 }).then(
            () => true,
            () => false,
        );
        const view = up ? one.view() : undefined;
        const h = await homeShows(page);
        if (view) await look(`the page of ${key}`, view.locator("body"));
        glances.push(
            `at Home's address of "${key}": ${view ? `a page of it is drawn ${one.where() === "home" ? "in Home's frame" : "as the tab's own page"}, which says "${await textOf(view, 300)}"` : `no page of it is drawn within 15 s; the tab is at ${pageName(hostOf(page), fileOf(page))}, where Home has ${h?.active ? `the app ${plain(h.active, 24)}` : "no app"} in front and draws "${await textOf(page, 300)}"`} (a picture: ${await snap(a, `at-${key}`)})`,
        );
    }
    const found = looks.flatMap(([place, lines]) => lines.filter((line) => /fuel/i.test(line)).map((line) => `${place}: "${plain(line, 200)}"`));
    return `${found.length ? `"fuel" is said in ${found.length} line(s): ${found.slice(0, 12).join("; ")}${found.length > 12 ? "; and more" : ""}` : '"fuel" is NOWHERE SHOWN in what was looked at'}; looked at: ${looks.map(([place]) => place).join(", ")} (the wallet opened ${how}); ${menus.join("; ")}; the wallet's rows: ${rows.map(rowSaid).join("; ") || "none"}; a picture: ${picture}. GLANCES: ${glances.join("; ")}`;
});

// B, IN ITS OWN BROWSER: nothing of A's is in it (no session, no passkey, nothing kept).
await reach(b, '9a. B, THE WAY IN: the sign-in by key file ("Sign in with a key file"), a passkey made on the way, and the tab at rest at Home, whose session and whose dock name the account; the account\'s key is NOT changed to the passkey', () => wayIn(b, keys.b));

await reach(b, `9b. B, THE PROFILE: the Profile page from Home's account menu, the display name "${SHOWN.b}" typed and "Save" pressed; what the page answers, or that it answers nothing within ${ANSWER_MS / 1000} s, is the step's end (told; a refusal is an answer)`, async () => {
    const since = b.heard.pushes.length;
    const { how, after, last } = await saveProfile(b, SHOWN.b);
    await settled(b);
    const pushes = b.heard.pushes.slice(since);
    const sent = `POSTs of a path ending ${PUSH} in the step: ${pushes.length}${pushes.length ? ` [${pushes.map(pushSaid).join(" | ")}]` : ""}`;
    const answered = after.got
        ? `THE PAGE CAME TO REST AND SAID, ${after.s} s after the press: beside its button "${plain(after.got.status, 600)}"${after.got.banner ? `; its notice "${plain(after.got.banner, 400)}"` : ""}${after.got.retry ? '; it offers "Try again"' : ""}; its card shows the name "${plain(after.got.name, 60)}"`
        : after.vault
          ? `THE TAB LEFT FOR THE VAULT'S PAGE ${after.s} s after the press: ${vaultSaid(after.vault, after.passkeyPressed)}`
          : `THE PAGE SAID NOTHING WITHIN THE WALK'S WAIT of ${ANSWER_MS / 1000} s: ${drawnSaid(last)}`;
    return `the Profile page was opened ${how}; "Save" pressed. ${answered}; ${sent}${metSaid(after)}; a picture: ${await snap(b, "b-profile")}`;
});

await reach(b, "9c. B, THE WALLET, a glance: what it lists, and on the token's own screen what waits for the account and what it offers to press (told); nothing is pressed there", async () => {
    const { app, head, rows, token, pressed, screen } = await toToken(b);
    if (!rows.length) return `${head}; a picture: ${await snap(b, "b-wallet")}`;
    if (!screen) return `${head}; the row of "${plain(token.name, 40)}" ${pressed ? "was pressed" : "took no press"}, and the token's own screen did not come: "${app.view() ? await textOf(app.view(), 400) : ""}"`;
    return `${head}; the screen of "${plain(screen.title || token.name, 40)}" shows ${screenShows(screen)}${screen.terms ? `; its panel of the token's terms says "${plain(screen.terms, 500)}"` : "; it shows no panel of the token's terms"}; ${waitingSaid(screen)}; a picture: ${await snap(b, "b-wallet")}`;
});

// THE END: the count, each visitor's requests in all, and the keys' keeper told that the walk ran to its end.
for (const p of [a, b]) console.log(`told ${p === a ? "A" : "B"}'s browser, in the whole walk: ${nodeSaid(p, { pushes: 0, logins: 0, refused: 0 })}`);
spent("end");
const ended = Date.now();
console.log(`\nthe survey ended ${new Date(ended).toISOString()}, ${Math.round((ended - began) / 1000)} s after it began`);
console.log(`${count.reached} reached their end, ${count.failed} FAIL`);
await browser.close();
process.exit(count.failed ? 1 : 0);

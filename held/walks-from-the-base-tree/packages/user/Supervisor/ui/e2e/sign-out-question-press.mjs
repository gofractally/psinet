// THE SIGN-IN PAGE'S QUESTION ON THE WAY OUT OF AN APP, AND ITS PRESS, in one browser: a short smoke walk, on a chain
// that key-account-chain.mjs beside this file makes, as the one account that chain holds by a key file.
//
//   PSIBASE_HOST=<host> PSIBASE_CA=<the directory of the CA the node's certificate is under> \
//   KEY_ACCOUNT=<A> KEY_FILE=<the file of A's private key> node sign-out-question-press.mjs <port>
//   (key-account-chain.mjs gives a walk all of these: WALK=<this file>.)
//
// THE QUESTION IS REACHED BY ITS ADDRESS, as a link brings a person to it: the sign-in page's address with
// `step=account`, `intent=guest`, the app and the path, as the shared library's own link for it writes them (common-lib
// src/account.ts `links.signOut`). The page reads the app and the path from the address (src/sign-in/destination.ts
// `readDestination`) and takes the `intent=guest` road (src/sign-in/main.ts, in `begin`): nothing is done on the
// address alone, the visitor is asked, and only a press on that page does anything.
//
// WHAT THE WALK HOLDS. For the dock, where the page's own record names an account for it, the question is the person's
// sign-out: it reads "Sign out <account>?", its press reads "Sign out", and the press signs the person out of the
// browser (src/sign-in/leave-press.ts). For any other app the question and its press are an app's "Log out".
//
// THE LINES, each its own line, "ok" where it held and "FAIL" where it did not. A LINE THAT DOES NOT HOLD ENDS
// NOTHING: the walk goes on with every line it can still reach, and a line whose ground did not hold says so and is
// counted as not held. FIVE OF THEM ARE THE GATE, and are counted apart at the end:
//   L1a  [GATE 1]  A signs in by its key file: the tab rests at Home, whose session and whose dock name the account
//   L1b            A opens a second app, the wallet where the desk has it: its page is drawn in Home, in front, and
//                  Home's dock names the account. (An app is used in Home, never at its own address: its own host
//                  has no session to hold. Whether one stands there is told.)
//   L2   [GATE 2]  the question's address for the dock: its title, the last sentence of its detail, its two presses
//   L3             "Stay signed in" pressed: the tab rests at Home, which is A's still
//   L4a  [GATE 3]  the question again, "Sign out" pressed: the tab rests at Home
//   L4b  [GATE 4]  Home is nobody's: its dock names nobody, and its session does not name the account
//   L5   [GATE 5]  the sign-in page's list: the account's row begins "Log in as <A>", and none reads "Continue as"
//   L6             the second app's address typed after the sign-out: Home's dock names nobody, and no session at
//                  Home's or the app's host names the account (an app's address brings nobody back without a press).
//                  Where the tab rests and whether the app's page is drawn are told: a visitor's view may be right.
//   L7             the account's row pressed: the page asks for the account's key file again (its form, with the name
//                  filled in and no key), and Home's session still does not name the account
//   L8             A signs in again by that form and opens the second app; the question's address for THAT app reads
//                  as an app's "Log out"; pressed, Home is A's still (its dock and its session name the account) and
//                  the account's row begins "Continue as <A>": an app's "Log out" does not sign the browser out.
//                  Whose session the app's host has, before the press and after, is told.
//
// PLANTS=1: THE WRONG-EXPECTATION LINES. After each of L2, L4b, L5, L6 and L8 has held, the same check is made once
// more over the same reading with an expectation that is wrong, and must fail there: "red as planted". One that holds
// is said as that, and the walk is not green.
//
// TOLD AFTER A LINE, never held: every answer of 400 or more from a host of the network, by method, path and status;
// how many requests failed outright; and, where a line says so, the cookies of the hosts it names BY NAME. No
// request's or answer's body is read, no header, no cookie's value is printed, nothing of an address's query.
//
// WHAT A LINE PRINTS: the account is written <A>, the second app <app>, the network's name <network>, a long run of
// letters and digits as that; a picture by its file's name alone. THE KEY FILE'S TEXT is said to the library as it is
// read (signin-lib.mjs `secretRead`), so no line this process writes holds it. While the tab is on the sign-in page's
// form with the key in it no picture is taken of it, and a failure there reads only the words of the elements named
// in `stood`, none of which holds a key.
import fs from "node:fs";
import path from "node:path";
import { appIn } from "../../../Home/ui/e2e/in-home.mjs";

// BEFORE signin-lib.mjs IS LOADED (loading it starts the browser): a run that was not told its account ends here.
const A = process.env.KEY_ACCOUNT;
const keyFile = process.env.KEY_FILE;
if (!A || !keyFile || !fs.existsSync(keyFile)) {
    console.error("sign-out-question-press.mjs: KEY_ACCOUNT names an account held by a key file, KEY_FILE the file of its private key (key-account-chain.mjs gives both). Nothing was walked.");
    process.exit(2);
}
if (!["0", "1", undefined].includes(process.env.PLANTS)) {
    console.error(`sign-out-question-press.mjs: PLANTS is ${JSON.stringify(process.env.PLANTS)}: it is 1 for the wrong-expectation lines, or left out. Nothing was walked.`);
    process.exit(2);
}
const PLANTS = process.env.PLANTS === "1";
const { S, T, browser, named, noSecretOn, person, prompts, root, secretOn, secretRead, sessionSub, snap, welcome } = await import("./signin-lib.mjs");
const key = fs.readFileSync(keyFile, "utf8").trim();
secretRead(key);
named(A);

const ENTER = "/common/enter";
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const HOME = `home.${root}`;
/** The dock's app, as the sign-in page names it (Supervisor ui src/host/origin.ts `DOCK_APP`). */
const DOCK = "home";
/** The network's name as the question writes it: its host without the port (src/sign-in/main.ts `rootName`). */
const NETWORK = root.replace(/:\d+$/, "");
/** The second app: the wallet where the desk has it; else the first of the desk's that is an app with a page of its own. */
const WALLET = "tokens";
const NOT_A_SECOND = ["accounts", "auth-sig", "appstore"];
let second = WALLET;
/** The sign-in page's addresses, as common-lib src/account.ts writes them for an app (`signInPage`; a press's address says `asked=1`). */
const SIGN_IN_PAGE = `${S}://${SUPERVISOR}/sign-in.html`;
const questionAt = (app) => `${SIGN_IN_PAGE}?${new URLSearchParams({ step: "account", intent: "guest", app, path: "/", asked: "1" })}`;
const listAt = (app) => `${SIGN_IN_PAGE}?${new URLSearchParams({ step: "account", app, path: "/", asked: "1" })}`;
/** The one button of the vault's page the walk may press, once (Vault ui src/passkey/page.ts). */
const PASSKEY_BUTTON = "Use your passkey";
/** What an app's entering page says where the visitor is signed in and the key did not come (CommonApi, the entering page's script). */
const SENTENCE = "You are signed in, but this browser did not get your key for this app, so nothing can be sent from it yet.";
/** The question's words for the person's sign-out and for an app's "Log out" (src/sign-in/leave-press.ts `signOutWords`; src/sign-in/main.ts, the `intent=guest` road). */
const STAY = "Stay signed in";
const KEY_FILE_BACK = "Its key file brings it back.";
/** How long the tab is given to come to rest. */
const REST_MS = 90000;
/** How long an app's page is given to be drawn. */
const VIEW_MS = 60000;
/** How long Home is given to say who is signed in. */
const DOCK_MS = 30000;

/**
 * Words of a page, for a line: an address without what follows its `?` or `#`, the second app's host written
 * <app>.<network>, the account <A>, the network's name <network>, a long run of letters and digits as that, and cut.
 */
const plain = (text, most = 200) =>
    String(text ?? "")
        .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1")
        .replace(/\s+/g, " ")
        .trim()
        .split(`${second}.${root}`)
        .join("<app>.<network>")
        .split(`${second}.${NETWORK}`)
        .join("<app>.<network>")
        .split(A)
        .join("<A>")
        .split(root)
        .join("<network>")
        .split(NETWORK)
        .join("<network>")
        .replace(/[0-9A-Za-z+/=_-]{40,}/g, "<a long value>")
        .slice(0, most);
/** A page of the network, for a line: the first name of its host (the second app's written <app>) and its file. */
const pageName = (host, file) => {
    const first = host.split(".")[0];
    return `${first === second ? "<app>" : first}${file}`;
};
const reason = (e) => plain(String(e?.message ?? e).split("\n")[0], 300);
const quoted = (list) => list.map((one) => `"${plain(one, 120)}"`).join(", ") || "nothing";
/** Whom a page names, for a line and for a check: "the account", "nobody", or "another name". */
const names = (said) => (said === A ? "the account" : said === undefined || said === null || said === "" ? "nobody" : "another name");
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
const place = (page) => pageName(hostOf(page), fileOf(page));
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
/** A reading ONCE IT RESTS: `read` gives the same at two looks a second apart, and gives something. `ms` at most; the last reading either way. */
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

// ------------------------------------------------------------ what is told: failed requests, and cookies by name
/** An ear: what it throws ends nothing. */
const ear = (hear) => (heard) =>
    void Promise.resolve()
        .then(() => hear(heard))
        .catch(() => undefined);
/** The visitor's browser is listened to: every answer of 400 or more from a host of the network (method, host, file, status), and every request to one that failed outright. No body is read. */
const listen = (p) => {
    const heard = { refused: [], failed: [] };
    p.context.on("response", ear((answer) => {
        const to = new URL(answer.url());
        if (ours(to.host) && answer.status() >= 400) heard.refused.push({ method: answer.request().method(), host: to.host, file: to.pathname, status: answer.status() });
    }));
    p.context.on("requestfailed", ear((r) => {
        const to = new URL(r.url());
        if (ours(to.host)) heard.failed.push({ why: r.failure()?.errorText ?? "no reason given" });
    }));
    p.heard = heard;
    return p;
};
const markOf = (p) => ({ refused: p.heard.refused.length, failed: p.heard.failed.length });
/** What the node answered the browser since `since`, for a told line. */
const nodeSaid = (p, since) => {
    const refused = p.heard.refused.slice(since.refused);
    const failed = p.heard.failed.slice(since.failed);
    const kinds = new Map();
    for (const one of failed) kinds.set(one.why, (kinds.get(one.why) ?? 0) + 1);
    return `answers of 400 or more from the network's hosts: ${refused.length}${refused.length ? ` [${refused.slice(0, 10).map((one) => `${one.method} ${plain(pageName(one.host, one.file), 80)}: ${one.status}`).join(" | ")}${refused.length > 10 ? " | and more" : ""}]` : ""}; requests that failed outright: ${failed.length}${failed.length ? ` (${[...kinds].slice(0, 4).map(([why, n]) => `${plain(why, 40)}: ${n}`).join(", ")})` : ""}`;
};
/** The cookies the browser holds for Home, for the sign-in pages' host and for the second app, each BY NAME: no value is read into a line. */
const cookiesSaid = async (p) => {
    const said = [];
    for (const first of [DOCK, "supervisor", second]) {
        const held = await p.context.cookies(`${S}://${first}.${root}/`).catch(() => []);
        said.push(`${first === second ? "<app>" : first}: ${[...new Set(held.map((cookie) => cookie.name))].sort().join(", ") || "none"}`);
    }
    return `cookies by name: ${said.join("; ")}`;
};
/** Whose session the browser holds at a host of the network, by the library's own reading of it (signin-lib.mjs `sessionSub`): the account it names, nobody, or that it could not be read. */
const sessionAt = async (p, first) => {
    try {
        return { sub: await sessionSub(p, first) };
    } catch {
        return { unread: true };
    }
};
const sessionSaid = (session) => (session.unread ? "a session that could not be read" : names(session.sub));

// ------------------------------------------------------------ what stands on a page
/** A window with a key on its page: no picture of it, and a failure reads none of its text (signin-lib.mjs `secretOn`). */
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
    return plain((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "", 400);
};
/** What a document draws, as text: cut, and written as every line is. */
const textOf = async (where, most = 300) => plain((await where.locator("body").innerText({ timeout: 3000 }).catch(() => "")) ?? "", most);
/** A picture, by its file's name alone; where none may be taken, the library's words for that. */
const picture = async (p, name) => {
    const said = String(await snap(p, name).catch(() => "none"));
    return said.startsWith("/") ? path.basename(said) : plain(said, 120);
};
/** Home as it stands, by its own record for a test (`window.__home`) and by what it draws. */
const homeShows = (page) =>
    page
        .evaluate(() => {
            const h = window.__home;
            const shown = (id) => {
                const el = document.getElementById(id);
                return !!el && !el.hidden && el.getClientRects().length > 0;
            };
            return { there: !!h, account: h?.account ?? null, active: h?.active ?? null, desktop: shown("desktop"), welcome: shown("welcome") };
        })
        .catch(() => undefined);
/** One look at a page of the vault's: its file, its screen's words, and whether that screen waits for a press. */
const vaultScreen = async (page) => {
    const screen = { file: fileOf(page), title: await wordsOf(page, "title"), lede: await wordsOf(page, "lede"), act: await wordsOf(page, "act"), cancel: await wordsOf(page, "cancel") };
    // (A page that could not be asked is taken as at work.)
    const busy = (await page.locator("#busy:not([hidden])").count().catch(() => 1)) > 0;
    return { ...screen, waits: screen.title !== "" && !busy && (screen.act !== "" || screen.cancel !== "") };
};
const screenSaid = (screen) => `#title: "${screen.title}"; #lede: "${screen.lede}"; ${screen.act ? `its button (#act): "${screen.act}"` : "no button (#act)"}; ${screen.cancel ? `its way back (#cancel): "${screen.cancel}"` : "no way back (#cancel)"}`;
/** The elements the sign-in page, the vault's page and an entering page say a thing with: a title, a line under it, a notice, of each view. None is a field, and none holds a key. */
const SAID_WITH = ["title", "lede", "notice", "acct-title", "acct-lede", "acct-notice", "leave-title", "leave-detail", "leave-go", "leave-stay", "working-title", "working-detail", "refused-title", "btn-refused-retry", "done-detail"];
/**
 * WHERE THE TAB STANDS AND WHAT ITS PAGE SAYS, for a line that did not hold. On the sign-in page, the vault's and an
 * entering page: the words of the elements those pages say a thing with, of no field. At Home: who its dock names
 * and what is in front. Anywhere else: what the page draws. OF A WINDOW WITH A KEY ON ITS PAGE only the named
 * elements are read, wherever it stands.
 */
const stood = async (p) => {
    const page = p.page;
    const where = `the tab stands at ${place(page)}`;
    const elements = async () => {
        const words = [];
        for (const id of atEntering(page) ? ["status", "again", "on"] : SAID_WITH) {
            const said = await wordsOf(page, id);
            if (said) words.push(`#${id}: "${said}"`);
        }
        return `the page says ${words.join("; ") || "nothing in the elements read"}`;
    };
    if (p.marked || [SUPERVISOR, VAULT].includes(hostOf(page)) || atEntering(page)) return `${where}; ${await elements()}${p.marked ? " (a key is, or was, on this window's page: nothing else of it is read)" : ""}`;
    if (!atHome(page)) return `${where}; the page draws: "${await textOf(page, 400)}"`;
    const h = await homeShows(page);
    if (!h) return `${where}; Home's page could not be asked`;
    return `${where}; Home's dock names ${names(h.account)}${h.welcome ? ", and Home shows its welcome for a visitor nobody knows" : ""}; in front: ${h.active ? `the app ${h.active === second ? "<app>" : plain(h.active, 24)}` : h.desktop ? "the desk" : "neither an app nor the desk"}`;
};
/** A line of a page's log, for a line that did not hold: an address in it without what follows its `?` or `#`. */
const logLine = (line) => plain(String(line).replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1"), 240);

// ------------------------------------------------------------ a line, and its wrong-expectation line
const GATE = 5;
const tally = { held: new Set(), gate: { held: [], not: [] }, other: { held: [], not: [] }, plants: { red: [], held: [] } };
/**
 * ONE LINE. `gate`: its place among the five of the gate, or 0. `ground`: the lines it stands on; where one of them
 * did not hold the line is not walked, says so, and is counted as not held. Where `body` comes to its end the line is
 * "ok" with what it says; where it throws, "FAIL" with its words, and what stood on the page follows. THE WALK GOES ON
 * EITHER WAY. After both: what the node answered in the line (told).
 */
const line = async (p, id, gate, label, ground, body) => {
    const head = `${id}${gate ? ` [GATE ${gate}/${GATE}]` : ""} ${label}`;
    const kept = gate ? tally.gate : tally.other;
    const lacking = ground.filter((one) => !tally.held.has(one));
    if (lacking.length) {
        kept.not.push(id);
        console.log(`FAIL ${head} — NOT REACHED: it stands on ${lacking.join(" and ")}, which did not hold`);
        return;
    }
    const since = markOf(p);
    p.log.length = 0;
    try {
        const said = await body(p.page);
        tally.held.add(id);
        kept.held.push(id);
        console.log(`ok   ${head} — ${said}`);
    } catch (e) {
        kept.not.push(id);
        console.log(`FAIL ${head} — ${plain(String(e?.message ?? e).split("\n")[0], 1500)}`);
        console.log(`     where the line stood: ${await stood(p).catch((x) => `not read (${reason(x)})`)}`);
        console.log(`     a picture of it: ${await picture(p, "not-held")}`);
        if (!p.marked) for (const one of p.log.slice(-10)) console.log(`     the page's log: ${logLine(one)}`);
    }
    console.log(`     told: ${nodeSaid(p, since)}`);
};
/**
 * THE WRONG-EXPECTATION LINE of a line that held (PLANTS=1): `again` makes the line's own check over the line's own
 * reading with an expectation that is wrong (`wrong`, in words), and must throw there.
 */
const plant = (id, wrong, again) => {
    if (!PLANTS) return;
    try {
        again();
    } catch (e) {
        tally.plants.red.push(id);
        console.log(`     PLANT ${id}, red as planted — expecting, wrongly, ${wrong}: ${plain(String(e?.message ?? e).split("\n")[0], 500)}`);
        return;
    }
    tally.plants.held.push(id);
    console.log(`     PLANT ${id} IS NOT RED — expecting, wrongly, ${wrong}: the line's check held all the same`);
};

// ------------------------------------------------------------ the checks, each over a reading and an expectation
/** The question's four texts against what is expected of them: the title, the detail (whole, one of several, or its last sentence), the press, the other press. */
const questionHolds = (seen, want) => {
    check(seen.title === want.title, `the question's title reads "${plain(seen.title, 160)}"; expected: "${plain(want.title, 160)}"`);
    if (want.ends !== undefined) check(seen.detail.endsWith(want.ends), `the question's detail reads "${plain(seen.detail, 400)}"; expected to end: "${plain(want.ends, 200)}"`);
    if (want.details !== undefined) check(want.details.includes(seen.detail), `the question's detail reads "${plain(seen.detail, 400)}"; expected: ${want.details.map((one) => `"${plain(one, 400)}"`).join(", or ")}`);
    check(seen.go === want.go, `the question's press reads "${plain(seen.go, 60)}"; expected: "${want.go}"`);
    check(seen.stay === want.stay, `the question's other press reads "${plain(seen.stay, 60)}"; expected: "${want.stay}"`);
};
/** Whom Home is: its dock's name and its session against `want` ("the account" or "nobody"; for nobody, a session that does not name the account). */
const homeHolds = (seen, want) => {
    check(seen.atHome, `the tab is not at Home: it stands at ${seen.place}`);
    check(names(seen.dock) === want, `Home's dock names ${names(seen.dock)}; expected: ${want}`);
    check(!seen.session.unread, "Home's session could not be read");
    check((names(seen.session.sub) === "the account") === (want === "the account"), `Home's session names ${names(seen.session.sub)}; expected: ${want}`);
};
/** The account's row of the sign-in page's list: one row names the account, and it begins with `want` ("Log in as" or "Continue as"). */
const rowHolds = (rows, want) => {
    const mine = rows.filter((row) => row.label.split(" ").includes(A));
    check(mine.length === 1, `the list has ${mine.length} row(s) that name the account; its rows: ${quoted(rows.map((row) => row.label))}`);
    check(mine[0].label.startsWith(`${want} ${A}`), `the account's row reads "${plain(mine[0].label, 120)}"; expected to begin: "${want} <A>"`);
};
/** The second app as Home has it: its page drawn in Home's frame, the app in front, and Home's dock naming the account. */
const inHomeHolds = (seen) => {
    check(seen.where === "home", `the second app's page is ${seen.where === "tab" ? "the tab's own page" : "not drawn"}; expected: drawn in Home's frame`);
    check(seen.front === second, `in front in Home: ${seen.front ? "another app" : "no app"}; expected: <app>`);
    check(names(seen.dock) === "the account", `Home's dock names ${names(seen.dock)}; expected: the account`);
};
/**
 * Whom the browser is after the second app's address was typed, against `want` ("nobody", or "the account"): Home's
 * dock, and the sessions at Home's host (read where the tab rested, and again at Home) and at the app's.
 */
const nobodyBackHolds = (seen, want) => {
    check(seen.atHome, `Home's dock could not be read: the tab stands at ${seen.place}`);
    check(names(seen.dock) === want, `Home's dock names ${names(seen.dock)}; expected: ${want}`);
    for (const [whose, session] of [["Home's host", seen.home], ["<app>'s host", seen.app], ["Home's host, read again at Home,", seen.homeAgain]]) {
        check(!session.unread, `the session at ${whose} could not be read`);
        check((names(session.sub) === "the account") === (want === "the account"), `the session at ${whose} names ${names(session.sub)}; expected: ${want === "the account" ? "the account" : "not the account"}`);
    }
};

// ------------------------------------------------------------ what a person presses
/** Home, read: where the tab is, whom its dock names, whether its welcome shows, and whose session its host has. */
const homeRead = async (p) => {
    const h = await homeShows(p.page);
    return { atHome: atHome(p.page), place: place(p.page), dock: h?.account ?? "", welcome: !!h?.welcome, session: await sessionAt(p, DOCK) };
};
/** Home's own first address typed into the tab, and its dock naming the account: else what needs Home as the account ends here. */
const toHome = async (p) => {
    const page = p.page;
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    // (On a page of Home's host the sign-in page's documents are gone.)
    if (hostOf(page) === HOME) unmark(p);
    check(atHome(page), `Home's address led the tab to ${place(page)}`);
    const dock = await page
        .waitForFunction((name) => window.__home?.account === name, A, { timeout: DOCK_MS })
        .then(() => A)
        .catch(() => page.evaluate(() => window.__home?.account ?? null).catch(() => "not read"));
    check(dock === A, `Home's dock names ${names(dock)}: nothing can be done as the account from here`);
};
/** The desk's icons, each by its app and the name under it. */
const deskIcons = (page) => page.evaluate(() => [...document.querySelectorAll("#track .slot")].map((slot) => ({ key: slot.dataset.key ?? "", name: (slot.querySelector(".name")?.textContent ?? "").trim() })));
/** Home's desk in front, as the account: at Home's own first address, else by the network menu's "Home". Gives its icons. */
const toDesk = async (p) => {
    const page = p.page;
    await toHome(p);
    const up = () => page.locator("#desktop:not([hidden])").first().isVisible();
    if (!(await until(page, up, 15000))) {
        await page.click("#net", { timeout: T });
        await page.waitForSelector("#panel-net.open", { timeout: T });
        await page.locator('#panel-net.open [data-do="desktop"]:visible').first().click({ timeout: T });
        check(await until(page, up, 15000), `Home's desk did not come in front, at Home's first address or by the network menu's "Home"`);
    }
    return (await atRest(page, () => deskIcons(page), 15000)) ?? [];
};
/**
 * THE SECOND APP OPENED AS A PERSON OPENS IT: by its icon on the desk; where that icon takes no press, by Home's
 * address of the app. Waits until the app's page has drawn. Gives how it was opened and where it is drawn, in words.
 */
const openSecond = async (p) => {
    const page = p.page;
    const icons = await toDesk(p);
    if (!icons.some((icon) => icon.key === second)) {
        const other = icons.find((icon) => icon.key && !NOT_A_SECOND.includes(icon.key));
        check(other, `the desk has no icon of an app with a page of its own; its icons: ${quoted(icons.map((icon) => icon.name))}`);
        second = other.key;
    }
    const icon = page.locator(`#track .slot[data-key="${second}"] .launch`).first();
    const name = plain(await page.locator(`#track .slot[data-key="${second}"] .name`).first().innerText().catch(() => ""), 40);
    const pressed = await icon.click({ timeout: 10000 }).then(
        () => true,
        () => false,
    );
    if (!pressed) await page.goto(`${S}://${HOME}/@${second}/`).catch(() => {});
    const app = appIn(page, second, root);
    await app.shown({ ms: VIEW_MS });
    return `${pressed ? `by its icon on the desk, "${name}"` : `by Home's address of it (its icon on the desk, "${name}", took no press)`}, and its page is drawn ${app.where() === "home" ? "in Home's frame" : "as the tab's own page"}`;
};
/** The second app as it stands in the tab: where its page is drawn, which app Home has in front, and whom Home's dock names. */
const secondRead = async (page) => {
    const h = await homeShows(page);
    return { where: appIn(page, second, root).where(), front: h?.active ?? "", dock: h?.account ?? "" };
};
/** Where the second app's page stands in the tab, for a told line. */
const drawnSaid = (where) => (where === "home" ? "is drawn in Home's frame" : where === "tab" ? "is the tab's own page" : "is not drawn");
/**
 * Where the tab comes to rest once a key is handed in, with nothing pressed: `home` (at Home, and still there a moment
 * later); `entering` (on an entering page while its line says SENTENCE); `vault` (on a page of the vault's whose
 * screen waits for a press, the same at two looks a second apart); `notice` (on the sign-in page, whose account step
 * stands with a notice, the same at two looks a second apart); `nowhere` (none of these within the time).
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
            const status = await wordsOf(page, "status");
            if (status === SENTENCE && atEntering(page)) return { entering: { status, host: hostOf(page) } };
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
 * THE KEY HANDED IN on the sign-in page's form for a key file, which stands with the account's name in it: the key
 * is pasted and the form's button pressed; nothing is pressed after that until the tab comes to rest, but the vault's
 * "Use your passkey", once, where the vault's page waits on it. The end is Home, whose session and whose dock name
 * the account.
 */
const handKeyIn = async (p) => {
    const page = p.page;
    const button = plain(await page.locator("#import-go").innerText().catch(() => ""), 40);
    mark(p);
    await page.fill("#import-key", key);
    await page.click("#import-go");
    let rest = await comesToRest(page);
    let passkey = "";
    if (rest.vault && rest.vault.act === PASSKEY_BUTTON) {
        passkey = `; the vault's page waited on "${PASSKEY_BUTTON}", which was pressed once`;
        await page.click("#act").catch(() => undefined);
        rest = await comesToRest(page);
    }
    // (The sign-in page's document, where the key was pasted, is gone once the tab is on a page of another host.)
    if (hostOf(page) !== SUPERVISOR) unmark(p);
    check(rest.home, `the key was handed in ("${button}")${passkey}, and the tab came to rest ${restSaid(rest)}`);
    const seen = await homeRead(p);
    const dock = await page
        .waitForFunction((name) => window.__home?.account === name, A, { timeout: DOCK_MS })
        .then(() => A)
        .catch(() => seen.dock);
    homeHolds({ ...seen, dock }, "the account");
    return `the key was handed in ("${button}")${passkey}, and the tab came to rest at Home, whose session and whose dock name the account`;
};
/**
 * THE WAY IN: a signed-out visit to Home ends on Home's welcome, whose "Sign in" leads to the sign-in page; the
 * account is named and this device has no passkey for it; the visitor chooses "Sign in with a key file", a passkey is
 * made for the visitor, and the account's key is handed in.
 */
const wayIn = async (p) => {
    const page = p.page;
    await page.goto(`${S}://${HOME}/`);
    await page.waitForSelector('#welcome:not([hidden]) [data-do="sign-in"]', { timeout: T });
    await page.click('#welcome [data-do="sign-in"]');
    await welcome(page);
    check(hostOf(page) === SUPERVISOR, `a signed-out visit to Home ended at ${place(page)}`);
    await page.fill("#start-name", A);
    await page.waitForSelector("#btn-create:not([disabled])", { timeout: T });
    await page.click("#btn-create");
    // No passkey on this device: the vault's page says so with a button and a way back.
    await page.waitForSelector("#cancel:not([hidden])", { timeout: T });
    check(hostOf(page) === VAULT, `the passkey is asked for at ${place(page)}`);
    await page.click("#cancel");
    await page.waitForSelector("#below button", { timeout: T });
    const offered = (await page.locator("#below button").allTextContents()).join(" / ");
    check(offered.includes("Sign in with a key file"), `the sign-in page offers: ${plain(offered)}`);
    await page.click('#below button:has-text("Sign in with a key file")');
    // A passkey is made for the visitor on the vault's page; then the key is asked for.
    await page.waitForSelector("#import-key", { timeout: 60000 });
    await page.fill("#import-for", A);
    const said = await handKeyIn(p);
    const asks = prompts(p);
    return `${said}; passkeys made ${asks.create}, the passkey asked for ${asks.get} time(s)`;
};
/** The tab at rest, wherever: the same address at looks a second and a half apart, its document loaded. `ms` at most. Gives where, in words. */
const restsAnywhere = async (page, ms = 45000) => {
    const end = Date.now() + ms;
    let last;
    let since = 0;
    for (;;) {
        const now = page.url();
        const loaded = await page.evaluate(() => document.readyState === "complete").catch(() => false);
        if (now !== last || !loaded) {
            last = now;
            since = Date.now();
        } else if (Date.now() - since >= 1500) return { rested: true, at: place(page) };
        if (Date.now() > end) return { rested: false, at: place(page) };
        await page.waitForTimeout(250);
    }
};
/**
 * THE QUESTION, BY ITS ADDRESS for `app`: the tab is sent there, and the question's four texts are read once its
 * view is up. Where another view comes in its place, what the page then says is the failure's words.
 */
const toQuestion = async (p, app) => {
    const page = p.page;
    await page.goto(questionAt(app)).catch(() => {});
    const up = await until(page, () => page.locator("#view-leave:not([hidden]) #leave-go").first().isVisible(), T);
    check(up, `the question did not come at its address within ${T / 1000} s: ${await stood(p)}`);
    const read = async (id) => ((await page.locator(`#${id}`).first().innerText({ timeout: 3000 }).catch(() => "")) ?? "").replace(/\s+/g, " ").trim();
    return { title: await read("leave-title"), detail: await read("leave-detail"), go: await read("leave-go"), stay: await read("leave-stay") };
};
const questionSaid = (seen) => `its title "${plain(seen.title, 160)}", its detail "${plain(seen.detail, 400)}", its presses "${plain(seen.go, 60)}" and "${plain(seen.stay, 60)}"`;
/** The rows of the sign-in page's list of accounts (src/sign-in/account.ts `showChooser`), each by what it reads and what its press is; none where the list is not up. */
const rowsRead = (page) =>
    page
        .evaluate(() => {
            const list = document.getElementById("acct-list");
            if (!list || list.hidden || list.getClientRects().length === 0) return [];
            return [...list.querySelectorAll("button[data-how]")].map((row) => ({ label: (row.textContent ?? "").replace(/\s+/g, " ").trim(), how: row.dataset.how ?? "" }));
        })
        .catch(() => []);
const rowsSaid = (rows) => rows.map((row) => `"${plain(row.label, 120)}" (${plain(row.how, 24)})`).join(", ") || "none";
/**
 * THE SIGN-IN PAGE'S LIST for the dock, as a person signed out of Home comes to it: Home's welcome and its "Sign in";
 * where that leads to a screen without the list, the sign-in page's own address of its account step, and the words
 * say which. Gives how, and the rows at rest.
 */
const toList = async (p) => {
    const page = p.page;
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    const press = page.locator('#welcome:not([hidden]) [data-do="sign-in"]').first();
    const listUp = async () => (await rowsRead(page)).length > 0;
    let how = "";
    if (await until(page, () => press.isVisible(), 15000)) {
        await press.click({ timeout: T });
        how = (await until(page, listUp, 15000)) ? `by Home's "Sign in"` : "";
        if (!how) how = `by the sign-in page's address of its account step (Home's "Sign in" led to ${place(page)}, a screen without the list)`;
    } else how = `by the sign-in page's address of its account step (Home, at ${place(page)}, showed no "Sign in" to press)`;
    if (!(await listUp())) await page.goto(listAt(DOCK)).catch(() => {});
    check(await until(page, listUp, T), `the sign-in page's list did not come ${how}: ${await stood(p)}`);
    return { how, rows: (await atRest(page, () => rowsRead(page), 10000)) ?? [] };
};

// ------------------------------------------------------------ the walk
const began = Date.now();
const a = listen(Object.assign(await person("A", true), { marked: false }));
console.log(`the walk began ${new Date(began).toISOString()}; the account is given by whoever runs this and written <A> in every line; the wrong-expectation lines are ${PLANTS ? "made (PLANTS=1)" : "not made"}`);

await line(a, "L1a", 1, "A signs in by its key file: the tab rests at Home, whose session and whose dock name the account", [], () => wayIn(a));

await line(a, "L1b", 0, "A opens a second app: its page is drawn in Home, in front, and Home's dock names the account", ["L1a"], async (page) => {
    const how = await openSecond(a);
    inHomeHolds(await secondRead(page));
    return `the second app, written <app>${second === WALLET ? " (the wallet)" : " (the desk has no wallet)"}, was opened ${how}; it is in front in Home, whose dock names the account; the session at <app>'s own host names ${sessionSaid(await sessionAt(a, second))}; ${await cookiesSaid(a)}; a picture: ${await picture(a, "second-app")}`;
});

await line(a, "L2", 2, `the question's address for the dock: its title is "Sign out <A>?", its detail ends "${KEY_FILE_BACK}", its presses are "Sign out" and "${STAY}"`, ["L1a"], async () => {
    const seen = await toQuestion(a, DOCK);
    questionHolds(seen, { title: `Sign out ${A}?`, ends: KEY_FILE_BACK, go: "Sign out", stay: STAY });
    plant("L2", `the words of an app's "Log out" for the dock`, () => questionHolds(seen, { title: `Log out of ${DOCK}.${NETWORK}?`, ends: "other apps are not affected.", go: "Log out", stay: STAY }));
    return `the question came at its address, ${questionSaid(seen)}; a picture: ${await picture(a, "question-dock")}`;
});

await line(a, "L3", 0, `"${STAY}" pressed at the question: the tab rests at Home, which is A's still`, ["L2"], async (page) => {
    await toQuestion(a, DOCK);
    await page.click("#leave-stay", { timeout: T });
    const rest = await comesToRest(page);
    check(rest.home, `"${STAY}" was pressed, and the tab came to rest ${restSaid(rest)}`);
    const dock = await page
        .waitForFunction((name) => window.__home?.account === name, A, { timeout: DOCK_MS })
        .then(() => A)
        .catch(() => undefined);
    const seen = await homeRead(a);
    homeHolds({ ...seen, dock: dock ?? seen.dock }, "the account");
    return `"${STAY}" was pressed, and the tab came to rest at Home, whose dock and whose session name the account`;
});

await line(a, "L4a", 3, `the question again, "Sign out" pressed: the tab rests at Home`, ["L2"], async (page) => {
    const seen = await toQuestion(a, DOCK);
    check(seen.go === "Sign out", `the question's press reads "${plain(seen.go, 60)}" this time`);
    await page.click("#leave-go", { timeout: T });
    // (At Home, still there a second later, and Home's page loaded: the press ends at the dock's first page.)
    const rested = await until(
        page,
        async () => {
            if (!atHome(page)) return false;
            await page.waitForTimeout(1000);
            return atHome(page) && (await page.evaluate(() => document.readyState === "complete").catch(() => false));
        },
        REST_MS,
    );
    check(rested, `"Sign out" was pressed, and the tab did not come to rest at Home within ${REST_MS / 1000} s: ${await stood(a)}`);
    return `"Sign out" was pressed, and the tab came to rest at Home (${place(page)})`;
});

await line(a, "L4b", 4, "Home is nobody's: its dock names nobody, and its session does not name the account", ["L4a"], async (page) => {
    // (Home says who is there once it has asked: read once it shows its welcome or names somebody, and at rest.)
    await until(page, async () => ((await homeShows(page))?.welcome || (await homeShows(page))?.account ? true : undefined), DOCK_MS);
    const seen = (await atRest(page, () => homeRead(a), 10000)) ?? (await homeRead(a));
    homeHolds(seen, "nobody");
    plant("L4b", "that Home is the account's still", () => homeHolds(seen, "the account"));
    return `Home's dock names ${names(seen.dock)} and its session ${sessionSaid(seen.session)}; Home ${seen.welcome ? "shows" : "does not show"} its welcome for a visitor nobody knows; ${await cookiesSaid(a)}; a picture: ${await picture(a, "home-nobody")}`;
});

await line(a, "L5", 5, `the sign-in page's list: the account's row begins "Log in as <A>", and none reads "Continue as <A>"`, ["L4a"], async () => {
    const { how, rows } = await toList(a);
    rowHolds(rows, "Log in as");
    plant("L5", `that the account's row begins "Continue as <A>"`, () => rowHolds(rows, "Continue as"));
    return `the list came ${how}; its rows: ${rowsSaid(rows)}; a picture: ${await picture(a, "list")}`;
});

await line(a, "L6", 0, "the second app's address typed after the sign-out: Home's dock names nobody, and no session at Home's or the app's host names the account", ["L1b", "L4a"], async (page) => {
    await page.goto(`${S}://${second}.${root}/`).catch(() => {});
    const rest = await restsAnywhere(page);
    const where = appIn(page, second, root).where();
    const sessions = { home: await sessionAt(a, DOCK), app: await sessionAt(a, second) };
    // (Home's dock is read at Home: where the tab rests anywhere else, at Home's own first address, to which nothing is pressed.)
    const stayed = atHome(page);
    if (!stayed) await page.goto(`${S}://${HOME}/`).catch(() => {});
    await until(page, async () => ((await homeShows(page))?.welcome || (await homeShows(page))?.account ? true : undefined), DOCK_MS);
    const home = (await atRest(page, () => homeRead(a), 10000)) ?? (await homeRead(a));
    const seen = { atHome: home.atHome, place: home.place, dock: home.dock, home: sessions.home, app: sessions.app, homeAgain: home.session };
    nobodyBackHolds(seen, "nobody");
    plant("L6", "that the app's address brought the account back (Home's dock and the sessions name it)", () => nobodyBackHolds(seen, "the account"));
    return `the app's own address was typed, and nothing pressed; Home's dock, read ${stayed ? "where the tab rested" : "at Home's own first address"}, names ${names(seen.dock)}; the session at Home's host names ${sessionSaid(seen.home)}, read again at Home ${sessionSaid(seen.homeAgain)}, and the session at <app>'s host ${sessionSaid(seen.app)}; told: the tab ${rest.rested ? "came to rest" : "was, 45 s later, still on its way,"} at ${rest.at}, where the app's page ${drawnSaid(where)}; ${await cookiesSaid(a)}`;
});

await line(a, "L7", 0, "the account's row pressed: the page asks for the account's key file again, and Home's session still does not name the account", ["L5"], async (page) => {
    const { how, rows } = await toList(a);
    const mine = rows.filter((row) => row.label.split(" ").includes(A));
    check(mine.length === 1, `the list, come ${how}, has ${mine.length} row(s) that name the account: ${rowsSaid(rows)}`);
    await page.locator("#acct-list button[data-how]").filter({ hasText: A }).first().click({ timeout: T });
    // THE FORM FOR A KEY FILE (src/sign-in/account.ts `showImport`), with the name in it and no key: nothing is asked
    // for by itself, and nothing brings the account back until a key is handed in.
    const up = await until(page, () => page.locator("#import-key").first().isVisible(), T);
    check(up, `the row "${plain(mine[0].label, 120)}" was pressed, and the form for a key file did not come: ${await stood(a)}`);
    const forName = await page.inputValue("#import-for", { timeout: 3000 }).catch(() => "");
    const keyLength = (await page.inputValue("#import-key", { timeout: 3000 }).catch(() => "")).length;
    check(forName === A, `the form for a key file names ${names(forName)} in its field for the account`);
    check(keyLength === 0, "the form's field for the key is not empty");
    const session = await sessionAt(a, DOCK);
    check(!session.unread && names(session.sub) !== "the account", `Home's session names ${sessionSaid(session)} after the press`);
    return `the row "${plain(mine[0].label, 120)}" (${plain(mine[0].how, 24)}) was pressed; the form for a key file stands, with the account's name in it and no key, its button "${plain(await page.locator("#import-go").innerText().catch(() => ""), 40)}"; Home's session names ${sessionSaid(session)}; a picture: ${await picture(a, "key-asked")}`;
});

await line(a, "L8", 0, `A signs in again and opens the second app; the question's address for that app reads as an app's "Log out"; pressed, Home is A's still and the account's row begins "Continue as <A>"`, ["L1b", "L7"], async (page) => {
    // (The form L7 left standing takes the key: the way back in for an account held by a key file.)
    check(await page.locator("#import-key").first().isVisible().catch(() => false), `the form for a key file stands no more: ${await stood(a)}`);
    const back = await handKeyIn(a);
    const how = await openSecond(a);
    inHomeHolds(await secondRead(page));
    const before = await sessionAt(a, second);
    const seen = await toQuestion(a, second);
    const logOut = {
        title: `Log out of ${second}.${NETWORK}?`,
        details: [
            `${second}.${NETWORK} is open as ${A} in this browser. Logging out ends that; your account stays on this browser, and other apps are not affected.`,
            `Logging out ends what ${second}.${NETWORK} holds of your account in this browser. Other apps are not affected.`,
        ],
        go: "Log out",
        stay: STAY,
    };
    questionHolds(seen, logOut);
    const shot = await picture(a, "question-app");
    await page.click("#leave-go", { timeout: T });
    const rest = await restsAnywhere(page);
    const after = await sessionAt(a, second);
    // (The list where the tab came to rest, if it is up there; else by the sign-in page's address of its account step for the app.)
    let listed = "where the tab came to rest";
    if (!(await rowsRead(page)).length) {
        listed = "at the sign-in page's address of its account step for the app";
        await page.goto(listAt(second)).catch(() => {});
    }
    const rows = (await atRest(page, () => rowsRead(page), 15000)) ?? [];
    rowHolds(rows, "Continue as");
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    const dock = await page
        .waitForFunction((name) => window.__home?.account === name, A, { timeout: DOCK_MS })
        .then(() => A)
        .catch(() => undefined);
    const home = await homeRead(a);
    const stands = { ...home, dock: dock ?? home.dock };
    homeHolds(stands, "the account");
    plant("L8", `that the app's "Log out" signed the browser out, as the dock's question does (Home nobody's)`, () => homeHolds(stands, "nobody"));
    return `${back}; the second app was opened ${how}; the question came at its address for the app, ${questionSaid(seen)} (the detail is the one for an app ${seen.detail === logOut.details[0] ? "the page's record has open as the account" : "the page's record names nobody for"}); "Log out" was pressed, and the tab ${rest.rested ? "came to rest" : "was, 45 s later, still on its way,"} at ${rest.at}; the list, read ${listed}: ${rowsSaid(rows)}; Home's dock and its session name the account; told: the session at <app>'s host named ${sessionSaid(before)} before the press and ${sessionSaid(after)} after it; ${await cookiesSaid(a)}; a picture: ${shot}`;
});

// THE END: the gate's count apart from the other lines', and the wrong-expectation lines' where they are made.
const ended = Date.now();
const PLANTED = ["L2", "L4b", "L5", "L6", "L8"];
const notMade = PLANTED.filter((id) => !tally.plants.red.includes(id) && !tally.plants.held.includes(id));
console.log(`\nthe walk ended ${new Date(ended).toISOString()}, ${Math.round((ended - began) / 1000)} s after it began`);
console.log(`THE GATE: ${tally.gate.held.length} of ${GATE} held${tally.gate.not.length ? `; NOT HELD: ${tally.gate.not.join(", ")}` : ""}`);
console.log(`the other lines: ${tally.other.held.length} of ${tally.other.held.length + tally.other.not.length} held${tally.other.not.length ? `; NOT HELD, each its own find: ${tally.other.not.join(", ")}` : ""}`);
if (PLANTS) console.log(`the wrong-expectation lines: ${tally.plants.red.length} of ${PLANTED.length} red as planted${tally.plants.held.length ? `; NOT RED: ${tally.plants.held.join(", ")}` : ""}${notMade.length ? `; not made (the line did not hold): ${notMade.join(", ")}` : ""}`);
const fails = tally.gate.not.length + tally.other.not.length;
console.log(`${tally.gate.held.length + tally.other.held.length} held, ${fails} FAIL`);
await browser.close();
process.exit(fails === 0 && (!PLANTS || tally.plants.red.length === PLANTED.length) ? 0 : 1);

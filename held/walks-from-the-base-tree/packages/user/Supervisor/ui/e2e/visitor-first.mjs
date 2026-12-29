// THE NODE IS TOLD OF THE VISITOR BEFORE THE VAULT'S OWN PAGE READS THE CHAIN (Supervisor ui src/sign-in/
// visitor-first.ts; gofractally/psibase#3532): in a browser that keeps the vault's storage apart under each site, a
// sign-in goes by the vault's own page, which reads the account's record through the vault's host, and the node
// answers that read only for a browser it knows. So the sign-in page first posts ONCE to its own host
// (/common/accept-session, a form that sets the visitor's cookie alone, and only where none stands), and goes on to
// the vault's page when that is answered 200. This walk is one sign-in, and holds that pair end to end.
//
//   PSIBASE_HOST=<host> PSIBASE_CA=<the directory of the CA the node's certificate is under> \
//   KEY_ACCOUNT=<an account held by a key file> KEY_FILE=<the file of its private key> node visitor-first.mjs <port>
//   (key-account-chain.mjs beside this file makes such a chain and such an account, and gives the walk all four.)
//
// THE BROWSER is Chromium with the vault's own test switch on (Vault ui src/place.ts): the vault's frames keep what
// they store per top-level origin, as a browser does that keeps a framed origin's storage apart. Without the switch
// Chromium's sign-in page does not go by the vault's page, and makes no such post.
//
// THE ACCOUNT is held by a key file, which the sign-in page takes ("Sign in with a key file"): the visitor has no
// passkey for it, makes one of their own on the way, and pastes the key. WHAT THAT LEAVES OUT: where the vault's
// storage is kept apart such an account's key stays under the sign-in pages, and an app's pages are given none. The
// app's entering page says so in one sentence, with two ways on; the walk takes "Go on without it", ends where Home
// says who is signed in, and signs nothing there.
//
// ONCE THE KEY IS HANDED IN THE WALK PRESSES NOTHING until the tab comes to rest: at Home, on the entering page's
// sentence, or on a screen of the vault's that waits for a press. The visitor chose the account for the app on the
// sign-in page a moment before, so the vault's page has nothing to ask on this way: a screen of its that waits for a
// press is one that stopped, and the walk says its words and answers it with nothing. What was heard up to the rest
// is what the lines of the early post and of the vault's read hold, each by itself; the entering page's sentence is
// held next, and only then is its one link pressed, once.
//
// WHAT IT HOLDS, after the one sign-in, from what the browser itself said of its requests:
//   THE EARLY POST      one POST to /common/accept-session whose form has the member `ifNoVisitor`, made by the
//                       sign-in page as a request of its own (no navigation), to that page's own host, before EACH
//                       of the tab's visits to the vault's page on the way in (vault/grant.html): as many posts as
//                       visits, each before its own. (A sign-in that the entering page sends round once more visits
//                       the vault's page twice, and posts twice; the second sets nothing, a cookie standing.)
//   ITS ANSWER          200, each
//   THE VISITOR'S COOKIE  none before the key is handed in; read when the first post's answer came, and before any
//                       other post to the route: the browser holds it
//   THE VAULT'S READ    what the vault's page on the way in asks of its own host for the account's record (POST
//                       /proxy/auth-sig/graphql: the one request of the vault's pages to that path) is asked after
//                       the early post's answer, and answered 200
//   THE ENTERING PAGE   after the vault's page the tab comes to rest on Home's entering page, which says that the key
//                       did not come and shows its two ways on
//   THEN HOME           one press of "Go on without it": Home, whose session and whose dock name the account
//
// WHAT IT KEEPS OF A REQUEST: its place among the window's doings, its host, its kind, the page that asked, the NAMES
// of a form's members (and of the two that are flags, their values), a status. Of an address the tab goes to: its
// host, its file and the NAMES of what its query carries. Never a form's token, a header, a cookie's value, a value
// of an address's query or an answer's body. THE KEY FILE'S TEXT is said to the library as it is read (signin-lib.mjs
// `secretRead`), so no line this process writes holds it; while it is on the page no picture is taken and a failure
// reads none of the page's text but the words of the elements named below, which never hold it.
import fs from "node:fs";

// BEFORE signin-lib.mjs IS LOADED (loading it starts the browser): a run that was not told its account ends here.
const K = process.env.KEY_ACCOUNT;
const keyFile = process.env.KEY_FILE;
if (!K || !keyFile || !fs.existsSync(keyFile)) {
    console.error("visitor-first.mjs: KEY_ACCOUNT names an account held by a key file and KEY_FILE the file of its private key (key-account-chain.mjs gives both). Nothing was walked.");
    process.exit(2);
}
const { S, T, accounts, check, done, noSecretOn, person, prompts, root, secretOn, secretRead, sessionSub, step, welcome } = await import("./signin-lib.mjs");
const key = fs.readFileSync(keyFile, "utf8").trim();
secretRead(key);

const SWITCH = "psibase-vault.test.partitioned";
const ROUTE = "/common/accept-session";
const READ = "/proxy/auth-sig/graphql";
const ENTER = "/common/enter";
const COOKIE = "__Secure-VISITOR";
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const HOME = `home.${root}`;
/** What an app's entering page says where the visitor is signed in and the key did not come (CommonApi, the entering page's script). */
const SENTENCE = "You are signed in, but this browser did not get your key for this app, so nothing can be sent from it yet.";
/** Its two ways on, as they read under that sentence. */
const LINKS = { again: "Try again", on: "Go on without it" };
/** How long the tab is given to come to rest once the key is handed in. */
const REST_MS = 90000;
/** A page as the walk names it: the app's name and the file, with nothing of the address's query. */
const pageName = (host, file) => `${host.split(".")[0]}${file}`;

accounts({ K });
const a = await person("A", true);
await a.context.addInitScript((name) => {
    if (location.hostname.startsWith("vault.")) localStorage.setItem(name, "1");
}, SWITCH);

// ------------------------------------------------------------ what the window did, in the order it did it
/** The place of each thing heard: one count for the tab's pages, the requests asked and their answers. */
let place = 0;
/** The tab's pages: { at, host, file, names }. `names`: what the address's query carries, by name; never a value. */
const road = [];
/** Every POST to the route, to any host: { at, host, how, from, names, flags, status, answeredAt, cookie, cookieAt, failed }. */
const posts = [];
/** Every POST of the vault's host to its read: { at, from, status, answeredAt, failed }. */
const reads = [];
/** The window's requests by count: asked, ended whole, failed, and the failed by their reason. */
const count = { asked: 0, ended: 0, failed: 0, why: new Map() };
const asked = new Map();
const holdsCookie = async () => (await a.context.cookies()).some((c) => c.name === COOKIE);
/** An ear: what it throws ends nothing, and is said. */
const ear = (hear) => (heard) => void Promise.resolve().then(() => hear(heard)).catch((e) => console.log(`     (not heard: ${String(e?.message ?? e).split("\n")[0]})`));
a.page.on("framenavigated", ear((frame) => {
    if (frame !== a.page.mainFrame() || !frame.url().startsWith("https://")) return;
    const at = new URL(frame.url());
    road.push({ at: ++place, host: at.host, file: at.pathname, names: [...new Set([...at.searchParams].filter(([, value]) => value !== "").map(([name]) => name))].sort() });
}));
a.context.on("request", ear((r) => {
    count.asked++;
    if (r.method() !== "POST") return;
    const to = new URL(r.url());
    const route = to.pathname === ROUTE;
    if (!route && !(to.host === VAULT && to.pathname === READ)) return;
    const page = new URL(r.frame().url());
    const from = { host: page.host, file: page.pathname, top: r.frame().parentFrame() === null };
    if (!route) {
        const read = { at: ++place, from };
        reads.push(read);
        return void asked.set(r, read);
    }
    // (The form's members by name, and the two flags: the token's value is read into nothing.)
    const form = new URLSearchParams(r.postData() ?? "");
    const post = { at: ++place, host: to.host, how: r.resourceType(), from, names: [...new Set(form.keys())].sort(), flags: { visitorOnly: form.get("visitorOnly"), ifNoVisitor: form.get("ifNoVisitor") } };
    posts.push(post);
    asked.set(r, post);
}));
a.context.on("response", ear(async (answer) => {
    const entry = asked.get(answer.request());
    if (!entry) return;
    entry.status = answer.status();
    entry.answeredAt = ++place;
    // (The visitor's cookie as the browser has it when the early post is answered: by name, there or not.)
    if (entry.names?.includes("ifNoVisitor")) {
        entry.cookie = await holdsCookie();
        entry.cookieAt = ++place;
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

const early = () => posts.filter((post) => post.names.includes("ifNoVisitor"));
const answer = (entry) => entry.status ?? `none (${entry.failed ?? "not answered yet"})`;
const from = (entry) => `${pageName(entry.from.host, entry.from.file)}${entry.from.top ? "" : " in a frame"}`;
const isGrant = (p) => p.host === VAULT && p.file === "/grant.html";
const isSignIn = (p) => p.host === SUPERVISOR && p.file === "/sign-in.html";
/** The vault's page on the way in, as the tab's own page: the asker whose read of the record the walk holds. */
const byGrantPage = (read) => read.from.host === VAULT && read.from.file === "/grant.html" && read.from.top;
/** Requests by count and by their answers: "3 (200: 2, 401: 1)". */
const tally = (entries) => {
    const by = new Map();
    for (const entry of entries) by.set(String(answer(entry)), (by.get(String(answer(entry))) ?? 0) + 1);
    return `${entries.length}${entries.length ? ` (${[...by].map(([status, n]) => `${status}: ${n}`).join(", ")})` : ""}`;
};
/** Requests by the page that asked, each with its tally. */
const byAsker = (entries) => [...new Set(entries.map(from))].map((asker) => `${asker} ${tally(entries.filter((entry) => from(entry) === asker))}`).join("; ") || "none";
/** The tab's pages in order, each named once where it comes twice in a row; a long road by its two ends and a count. */
const roadSaid = () => {
    const names = road.map((p) => pageName(p.host, p.file)).filter((name, i, all) => name !== all[i - 1]);
    return names.length > 20 ? `${names.slice(0, 12).join(" > ")} > (${names.length - 17} more) > ${names.slice(-5).join(" > ")}` : names.join(" > ");
};
/** How often the tab went from the vault's page on the way in to the vault's passkey page: a round between the two. */
const rounds = () => road.filter((p, i) => i > 0 && p.host === VAULT && p.file === "/passkey.html" && isGrant(road[i - 1])).length;
/**
 * The tab's visits to the vault's page on the way in: { at, names, fromSignIn, again }. A visit is the tab's coming
 * there from another page (the page asked for again while the tab stands on it is the same visit). `names`: what the
 * visit's first address carries, by name. `fromSignIn`: the tab came from the sign-in page; `again`: and an address of
 * that page, as the tab stood on it just before, carried `enterAgain`.
 */
const visits = () =>
    road.flatMap((p, i) => {
        if (!isGrant(p) || (i > 0 && isGrant(road[i - 1]))) return [];
        let fromSignIn = false;
        let again = false;
        for (let j = i - 1; j >= 0 && isSignIn(road[j]); j--) {
            fromSignIn = true;
            again ||= road[j].names.includes("enterAgain");
        }
        return [{ at: p.at, names: p.names, fromSignIn, again }];
    });
const NTH = ["first", "second", "third"];
/** Visits by count; of the first three, what each address carries (names only) and where the tab came from. */
const visitsSaid = (list) =>
    `${list.length}${list
        .slice(0, NTH.length)
        .map((visit, i) => `; the ${NTH[i]} address carries ${visit.names.join(", ") || "nothing"} (the tab came ${visit.fromSignIn ? `from the sign-in page, whose address carried ${visit.again ? "" : "no "}enterAgain` : "from another page than the sign-in page"})`)
        .join("")}${list.length > NTH.length ? "; the rest not said" : ""}`;
const countSaid = () => `requests asked ${count.asked}, ended whole ${count.ended}, failed ${count.failed}${count.failed ? ` (${[...count.why].map(([why, n]) => `${why} ${n}`).join(", ")})` : ""}`;

/** The walk's looks at the visitor's cookie, each by name: there or not. */
let cookieBefore;
let cookieAtRest;
const look = (reading) => (reading === undefined ? "not read" : reading ? "held" : "not held");
const cookieSaid = () => `${COOKIE} before the key was handed in: ${look(cookieBefore)}; when the early post's answer came: ${look(early()[0]?.cookie)}; where the tab came to rest: ${look(cookieAtRest)}`;
/** What was heard, by count: for a failure's words. */
const heardSaid = () =>
    `early posts: ${tally(early())}; ${cookieSaid()}; reads of the record by vault/grant.html: ${tally(reads.filter(byGrantPage))}, by other pages: ${byAsker(reads.filter((read) => !byGrantPage(read)))}; the tab's visits to the vault's page on the way in: ${visitsSaid(visits())}; rounds between the vault's two pages: ${rounds()}; ${countSaid()}; the tab's road: ${roadSaid()}`;
/** A step of the walk: where it fails, its words go on with what was heard. */
const hold = (label, body) =>
    step(a, label, async (page) => {
        try {
            return await body(page);
        } catch (e) {
            throw new Error(`${String(e?.message ?? e).split("\n")[0]}. WHAT WAS HEARD: ${heardSaid()}`);
        }
    });

/** The words of one element a page says a thing with, where it shows; else nothing. */
const wordsOf = async (page, id) => {
    const el = page.locator(`#${id}`).first();
    if (!(await el.isVisible().catch(() => false))) return "";
    return ((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
};
const atHome = (page) => {
    const at = new URL(page.url());
    return at.host === HOME && !at.pathname.startsWith(ENTER);
};
const atEntering = (page) => {
    const at = new URL(page.url());
    return at.host === HOME && at.pathname.startsWith(ENTER);
};
/**
 * Where the tab stands and what its page says, for a failure's words: the words of the elements a page of the vault
 * and the sign-in page say a thing with, and on an entering page its line and its two links; of no field. (Read
 * whether or not a key is on the page: none of these holds one.)
 */
const stood = async (page) => {
    const at = new URL(page.url());
    const words = [];
    for (const id of atEntering(page) ? ["status", "again", "on"] : ["title", "lede", "refused-title", "notice", "acct-notice"]) {
        const said = await wordsOf(page, id);
        if (said) words.push(`#${id}: "${said}"`);
    }
    return `the tab stands at ${pageName(at.host, at.pathname)}; the page says ${words.join("; ") || "nothing in the elements read"}`;
};

/** One look at a page of the vault's: its file, its screen's words, and whether that screen waits for a press. */
const vaultScreen = async (page) => {
    const screen = { file: new URL(page.url()).pathname, title: await wordsOf(page, "title"), lede: await wordsOf(page, "lede"), act: await wordsOf(page, "act"), cancel: await wordsOf(page, "cancel") };
    // (A page that could not be asked is taken as at work.)
    const busy = (await page.locator("#busy:not([hidden])").count().catch(() => 1)) > 0;
    return { ...screen, waits: screen.title !== "" && !busy && (screen.act !== "" || screen.cancel !== "") };
};
/**
 * Where the tab comes to rest once the key is handed in, with nothing pressed:
 *   `home`      at Home, and still there a moment later;
 *   `entering`  on Home's entering page while its line says SENTENCE (its line and its two links as read). The page's
 *               other words are no rest: what it says of a page that is slow to come goes when the page comes;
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
            const screen = { status: await wordsOf(page, "status"), again: await wordsOf(page, "again"), on: await wordsOf(page, "on") };
            if (screen.status === SENTENCE && atEntering(page)) return { entering: screen };
        } else if (new URL(page.url()).host === VAULT) {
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
/** Where the tab came to rest (`comesToRest`), and the tab's visits to the vault's page and the early posts by then. */
let rest;
let visitsAtRest;
let earlyAtRest;
const restSaid = () =>
    rest.home
        ? "at Home"
        : rest.entering
          ? `at ${pageName(HOME, ENTER)}, which says that the key did not come`
          : rest.vault
            ? `at ${pageName(VAULT, rest.vault.file)}, on a screen that waits for a press`
            : `nowhere within ${REST_MS / 1000} s`;
/** Who Home says is signed in: its session, and what its dock has (Home ui src/main.ts, `window.__home`). */
const homeSays = async (page) => ({
    session: await sessionSub(a, "home"),
    dock: await page
        .waitForFunction((who) => window.__home?.account === who, K, { timeout: T })
        .then(() => K)
        .catch(() => page.evaluate(() => String(window.__home?.account)).catch(() => "not read")),
});

await hold(`THE WAY IN: a signed-out visit to Home ends on Home's welcome, whose "Sign in" leads to the sign-in page; ${K} is an account and this device has no passkey for it; the visitor chooses "Sign in with a key file", a passkey is made for the visitor, and the account's key is pasted and handed in. Nothing is pressed after that until the tab comes to rest, and where it does is said`, async (page) => {
    await page.goto(`${S}://${HOME}/`);
    // (Home's own page is served to a visitor nobody knows: its welcome has the one press that begins a sign-in.)
    await page.waitForSelector('#welcome:not([hidden]) [data-do="sign-in"]', { timeout: T });
    await page.click('#welcome [data-do="sign-in"]');
    await welcome(page);
    check(new URL(page.url()).host === SUPERVISOR, `a signed-out visit to Home ended at ${pageName(new URL(page.url()).host, new URL(page.url()).pathname)}`);
    await page.fill("#start-name", K);
    await page.waitForSelector("#btn-create:not([disabled])", { timeout: T });
    await page.click("#btn-create");
    // No passkey on this device: the vault's page says so with a button and a way back.
    await page.waitForSelector("#cancel:not([hidden])", { timeout: T });
    check(new URL(page.url()).host === VAULT, `the passkey is asked for at ${pageName(new URL(page.url()).host, new URL(page.url()).pathname)}`);
    await page.click("#cancel");
    await page.waitForSelector("#below button", { timeout: T });
    const offered = (await page.locator("#below button").allTextContents()).join(" / ");
    check(offered.includes("Sign in with a key file"), `offered: ${offered}`);
    await page.click('#below button:has-text("Sign in with a key file")');
    // A passkey is made for the visitor on the vault's page; then the key is asked for.
    await page.waitForSelector("#import-key", { timeout: 60000 });
    check(prompts(a).create === 1, `passkeys made: ${prompts(a).create}`);
    await page.fill("#import-for", K);
    cookieBefore = await holdsCookie();
    secretOn(a);
    await page.fill("#import-key", key);
    await page.click("#import-go");
    rest = await comesToRest(a.page);
    visitsAtRest = visits();
    earlyAtRest = early();
    cookieAtRest = await holdsCookie();
    // (The sign-in page's document, where the key was pasted, is gone once the tab is on a page of another host.)
    if (new URL(a.page.url()).host !== SUPERVISOR) noSecretOn(a);
    return `the key was handed in, and the tab came to rest ${restSaid()}; the tab's visits to the vault's page on the way in: ${visitsSaid(visitsAtRest)}; rounds between the vault's two pages: ${rounds()}; ${countSaid()}; the tab's road: ${roadSaid()}; ${COOKIE} before the key was handed in: ${look(cookieBefore)}`;
});

/** Places among the window's doings, the first four of them. */
const placesSaid = (entries) => `${entries.slice(0, 4).map((entry) => entry.at).join(", ") || "none"}${entries.length > 4 ? ", and more" : ""}`;

await hold("THE EARLY POST: one before each visit of the tab to the vault's page on the way in, made by the sign-in page as a request of its own, to that page's own host", async () => {
    const seen = earlyAtRest;
    const counts = `visits of the tab to the vault's page: ${visitsAtRest.length}, the window's doings number ${placesSaid(visitsAtRest)}; early posts: ${seen.length}, the window's doings number ${placesSaid(seen)}`;
    check(seen.length !== 0, `no post seen (posts to ${ROUTE} in all: ${posts.length}); ${counts}`);
    check(visitsAtRest.length !== 0, `the tab never went to the vault's page on the way in; ${counts}`);
    check(seen.length === visitsAtRest.length, `not one post to a visit; ${counts}`);
    seen.forEach((post, i) => {
        const which = `the ${NTH[i] ?? `${i + 1}th`} early post`;
        check(post.from.host === SUPERVISOR && post.from.file === "/sign-in.html" && post.from.top, `${which} was asked from ${from(post)}`);
        check(post.host === post.from.host, `${which} was sent to ${post.host.split(".")[0]}, from a page of ${post.from.host.split(".")[0]}`);
        check(post.how === "fetch", `${which} was made as a ${post.how}`);
        check(post.flags.visitorOnly === "1" && post.flags.ifNoVisitor === "1", `${which}: the form's flags are visitorOnly=${post.flags.visitorOnly}, ifNoVisitor=${post.flags.ifNoVisitor}`);
        // (Before its own visit, and after the visit before: one post to a visit, and none left over.)
        check((i === 0 || post.at > visitsAtRest[i - 1].at) && post.at < visitsAtRest[i].at, `${which} does not stand before its own visit; ${counts}`);
    });
    const [post] = seen;
    const others = posts.filter((other) => !seen.includes(other));
    return `${counts}; each post a ${post.how} of ${from(post)} to POST ${pageName(post.host, ROUTE)}, with visitorOnly=1 and ifNoVisitor=1, before its own visit; the form's members: ${post.names.join(", ")}; other posts to the route: ${others.length}${others.length ? ` (${others.slice(0, 3).map((other) => `${pageName(other.host, ROUTE)} as a ${other.how}: ${other.names.join(", ")}`).join("; ")}${others.length > 3 ? "; and more" : ""})` : ""}`;
});

await hold("ITS ANSWER: each early post is answered 200", async () => {
    check(earlyAtRest.every((post) => post.status === 200), `the early posts were answered ${tally(earlyAtRest)}`);
    return `answered ${tally(earlyAtRest)}`;
});

await hold(`THE VISITOR'S COOKIE: before the key is handed in the browser holds no ${COOKIE}; when the first early post's answer came, and before any other post to the route, it holds one`, async () => {
    const [post] = earlyAtRest;
    check(cookieBefore === false, `before the key was handed in the browser's ${COOKIE} was ${look(cookieBefore)}: this line cannot then say which answer set it`);
    check(post.cookie !== undefined, "the browser's cookies were not read when the first answer came");
    const between = posts.filter((other) => other !== post && other.at > post.at && other.at < post.cookieAt);
    check(between.length === 0, `${between.length} other post(s) to the route were asked before the cookies were read`);
    check(post.cookie === true, `when the first answer came the browser held no ${COOKIE}`);
    const before = posts.filter((other) => other.at < post.at).length;
    return `not held before, held when the first answer came (by name; its value is not read). ${cookieSaid()}; posts to the route before the first early one: ${before}`;
});

await hold("THE VAULT'S READ: the vault's page on the way in asks its own host for the account's record after the first early post's answer, and is answered 200", async () => {
    const [post] = earlyAtRest;
    const mine = reads.filter(byGrantPage);
    const othersSaid = byAsker(reads.filter((read) => !byGrantPage(read)));
    check(mine.length !== 0, `the vault's page on the way in asked for no record (other reads of that path: ${othersSaid})`);
    const sooner = mine.filter((read) => !(read.at > post.answeredAt));
    check(sooner.length === 0, `${sooner.length} of ${mine.length} asked before the first early post was answered (the first at ${mine[0].at}; the answer at ${post.answeredAt})`);
    check(mine.every((read) => read.status === 200), `answered ${tally(mine)}`);
    return `reads by vault/grant.html, POST ${pageName(VAULT, READ)}: ${tally(mine)}, in ${visitsAtRest.length} visit(s); the first asked at ${mine[0].at}, with the first early post answered at ${post.answeredAt}; other reads of that path: ${othersSaid}`;
});

await hold(`THE ENTERING PAGE SAYS THAT THE KEY DID NOT COME: after the vault's page the tab comes to rest, with nothing pressed, on Home's entering page, which says "${SENTENCE}" and shows its two ways on, "${LINKS.again}" and "${LINKS.on}"`, async (page) => {
    const [post] = early();
    check(road.some((p) => isGrant(p) && p.at > post.answeredAt), "the tab did not go to the vault's page after the early post's answer");
    if (rest.nowhere) check(false, `the tab came to rest ${restSaid()}: not at Home, not on the entering page's sentence, not on a screen of the vault's that waits for a press; ${await stood(page)}`);
    if (rest.vault) {
        const screen = rest.vault;
        check(false, `the tab came to rest ${restSaid()}, which says #title: "${screen.title}"; #lede: "${screen.lede}"; ${screen.act ? `its button (#act): "${screen.act}"` : "no button (#act)"}; ${screen.cancel ? `its way back (#cancel): "${screen.cancel}"` : "no way back (#cancel)"}. The walk pressed neither`);
    }
    if (rest.home) {
        // (Said as what happened; nothing is pressed and nothing is tried a second time.)
        const says = await homeSays(page);
        check(false, `the tab reached Home with nothing pressed, and the entering page's sentence was not what it came to rest on. Home's session is ${says.session}; Home's dock says the account is ${says.dock}`);
    }
    // (The line's words are what ended the wait: `comesToRest`. Its two links are held here, by their words as shown.)
    const screen = rest.entering;
    check(screen.again === LINKS.again && screen.on === LINKS.on, `under the sentence the two ways on read #again: "${screen.again || "(not shown)"}", #on: "${screen.on || "(not shown)"}"`);
    return `#status: "${screen.status}"; shown under it #again: "${screen.again}", #on: "${screen.on}"; before it the tab went from the sign-in page to the vault's page ${visitsAtRest.filter((visit) => visit.fromSignIn).length} time(s); its visits to the vault's page: ${visitsSaid(visitsAtRest)}; rounds between the vault's two pages: ${rounds()}; early posts by then: ${tally(early())}; ${countSaid()}`;
});

await hold(`THEN HOME: one press of "${LINKS.on}", and the tab is at Home, whose session and whose dock name ${K}`, async (page) => {
    const before = { visits: visits().length, early: early().length };
    await page.click("#on");
    await page.waitForURL((at) => at.host === HOME && !at.pathname.startsWith(ENTER), { timeout: T });
    const says = await homeSays(page);
    check(says.session === K, `Home's session is ${says.session}`);
    check(says.dock === K, `Home's dock says the account is ${says.dock}`);
    // (Still there once its dock has said who is signed in: Home sent the tab nowhere else for want of the key.)
    check(atHome(page), `the tab stands at ${pageName(new URL(page.url()).host, new URL(page.url()).pathname)}`);
    const control = ((await page.locator("#me").first().innerText({ timeout: 2000 }).catch(() => "")) ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    return `Home's session and Home's dock name ${K}; Home's own account control shows "${control}"; after the press the tab went to the vault's page ${visits().length - before.visits} more time(s) and ${early().length - before.early} more early post(s) were made; ${countSaid()}; the tab's road: ${roadSaid()}`;
});

await done("(a key-file account where the vault's storage is kept apart: its key stays under the sign-in pages, and nothing is signed in Home by this walk)");

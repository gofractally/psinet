// TWO APPS' PAGES OPENED TOGETHER IN A BROWSER THAT HOLDS NO CLIENT KEY (gofractally/psibase#2378), in Playwright's
// WebKit, where the supervisor's client key is kept in a cookie of the supervisor's host.
//
// THE CASE. A page that uses the legacy supervisor gives its tab a frame of the supervisor's host. As it starts, the
// frame loads the key this browser's records are sealed under, and makes one where the browser holds none. Two such
// frames that start together each find none. What must hold is that both end on ONE key and that the browser keeps
// that one: a frame that starts on a key the browser does not keep seals records that no later page opens.
//
// THE TWO PAGES are Config's and Explorer's, each at its own address in a tab of its own: both use the legacy
// supervisor and ask it who is signed in as they are first drawn.
//
// EACH ROUND, in a browser context of its own:
//   the state   one of two, by what the node asks of a visitor.
//               A VISITOR NOBODY KNOWS (GATE=off: the node's identity gate is off, as a test node has it until it is
//               told otherwise, so an app's page is served to anybody): the context is new, nothing is signed in, the
//               browser holds no cookie at all, and nothing is pressed in the whole round.
//               A SIGNED-IN ACCOUNT (without GATE=off: the node sends a signed-out visitor to the sign-in page): an
//               account held by a key file signs in (Home's welcome, the sign-in page, "Sign in with a key file", a
//               passkey made, the key handed in); each of the two apps is opened once, so that its host holds the
//               session and its page is served from then on; every tab is closed; the ONE cookie that holds the
//               client key is removed, by its name, and nothing else is.
//   together    two new tabs; both addresses are asked for before either answer is awaited.
//   again       both tabs are loaded again, together.
//
// THE HOLD (HOLD_MS=<ms>). A node on this machine answers in a few ms, so two frames' requests are in flight together
// only by chance; on a network a request's way there and back takes tens to hundreds of ms, and the case is one of two
// requests in flight together. With HOLD_MS every POST to the cookie's route is held that long and then goes on as it
// is: nothing of the request or of its answer is changed, and the walk answers nothing. It stands for a network's
// round trip. It is a model, and the one fixed time in the walk: no condition is waited for by it.
//
// WHAT IS HEARD (listened to, never changed): the browser's POSTs to the route that sets that cookie, each with the tab
// it came from, whether it asks the node to keep what stands, its status and, where the node's answer says so, whether
// a value stood. A VALUE (posted, answered, or the cookie's own) IS NEVER PRINTED, KEPT OR WRITTEN: it is turned at
// once into a label (k1, k2, ...) that says equal or not equal within one round, and nothing else. In each tab the
// messages the app's page gets from the supervisor's frame are counted by their type alone; of a plugin call the
// supervisor's frame is asked, its plugin and method, never its arguments; of its answer, the kind (nothing, a text,
// an error by its name and words), never a text's own words. No picture is taken.
//
// WHAT A FRAME STARTS ON, read from outside (its requests and their answers, not its memory): the value of its last
// answer where that answer says a value stood; nothing where that answer says none stood; and where the node's
// answers name no value, the value the frame posted last.
//
// HELD, each round:
//   H1  BOTH FRAMES STARTED: neither tab is told that the supervisor's start failed, by message or in its console,
//       and each app's page gets an answer to a plugin call. Said with it: the first call each page asked and the
//       kind of that call's answer, which for a visitor nobody knows is the answer to "who is signed in".
//   H2  ONE KEY: every frame that posted starts on one and the same value.
//   H3  THE BROWSER KEEPS IT: the cookie is there once, and holds that value.
//   H4  LOADED AGAIN: every frame starts on the value the cookie held, every answer that says so says it stood, the
//       cookie holds it still, and H1 holds again.
//
// SAID, NOT HELD: where each tab stands (its own app's page, or another, with that page's words), every post in the
// order of its times (sent, gone on where it is held, answered), how many asked to keep what stands, how many
// answers said a value stood and how many said none did, the distinct values posted, the shape of the round, and
// whether it is A ROUND OF THE CASE: one where both frames' first requests were out before the answer to either came,
// so that both were asking while the browser held no key. Said beside that, and counted for nothing: whether the later
// of the two frames was there before the first answer to any post came, which is wider, since a frame asks some tens
// of ms after it is there. Where requests are held: what a held request carried, where the node's answers tell it
// (the cookie as it stood when the request was asked, or as it stood when it went on). A round in which a tab is not
// served its own app's page ends the run: the state the rounds are for is not there. The shapes, where the node's
// answers say whether a value stood:
//   S1  one frame's first request carried no value, the other's carried one;
//   S2  both first requests carried none, and the two frames end on one value;
//   S3  both first requests carried none, and each frame ends on a value of its own.
//
// THE WAY IN'S ARRANGEMENT (the signed-in state alone: a visitor nobody knows has no way in and presses nothing). How
// the walk gets from Home's welcome to the sign-in page is found in the first round, with
// ears in Home's page on what each way gives the page: the pointer pressed where "Sign in" is drawn; if the tab has
// not left Home's page, the keyboard (the control focused, Enter); if it has not left then either, the sign-in page
// asked for at its own address, which is the walk's arrangement and no person's road. The first that gets through is
// used in every round, and each round says which it is. A press after that is given a short time to show that it
// arrived; a pointer's press that does not is made once more by the keyboard, and that is said. The case under test
// presses nothing: no held line depends on the arrangement.
//
// The browser's passkey, in the signed-in state, is the software stand-in of the vault's walks; it says the pages do
// their part and nothing of a device. The round's first step failing in the first round ends the run: nothing after it
// can be walked. Under this engine the supervisor's worker is given the arrangement of first-contact.mjs beside this
// file, which puts lines before the worker's own file and touches no request to the cookie's route.
//
//   PSIBASE_HOST=<host> [GATE=off] [ROUNDS=5]
//   [KEY_ACCOUNT=<an account held by a key file> KEY_FILE=<the file of its private key>: needed without GATE=off, and
//    not read with it]
//   [PLAYWRIGHT_CORE=<a directory that holds node_modules/playwright-core>] [SAID=<a line about this run, printed first>]
//   [RUN_MS=<no round begins after this many ms>] [HOLD_MS=<every POST to the cookie's route is held this many ms>]
//       node two-pages-no-client-key.mjs <https-port>
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { softPasskeys } from "../../../Vault/e2e/soft-passkey.mjs";
import { firstContact } from "./first-contact.mjs";

const port = process.argv[2];
const host = process.env.PSIBASE_HOST;
/** The round's state is a visitor nobody knows: the node's identity gate is off, nothing signs in, nothing is pressed. */
const VISITOR = process.env.GATE === "off";
const K = process.env.KEY_ACCOUNT ?? "";
const keyFile = process.env.KEY_FILE;
if (!port || !host || (!VISITOR && (!K || !keyFile || !fs.existsSync(keyFile)))) {
    console.error("two-pages-no-client-key.mjs: PSIBASE_HOST names the network and the port is the one argument; without GATE=off, KEY_ACCOUNT names an account held by a key file and KEY_FILE the file of its private key. Nothing was walked.");
    process.exit(2);
}
const pw = createRequire(process.env.PLAYWRIGHT_CORE ? path.join(process.env.PLAYWRIGHT_CORE, "/") : path.join(process.cwd(), "/"))("playwright-core");
const ROUNDS = Math.max(1, Number(process.env.ROUNDS ?? 5) || 5);
const root = `${host}:${port}`;
// (A visitor nobody knows hands no key in: the file is not read.)
const key = VISITOR ? "" : fs.readFileSync(keyFile, "utf8").trim();

/** The two apps whose pages are opened together. */
const APPS = ["config", "explorer"];
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const HOME = `home.${root}`;
/** The client key's name in a request's body, and the cookie's own. */
const NAME = "HOSTDB-KEY";
const COOKIE = `__Host-${NAME}`;
const ROUTE = "/common/set-host-cookie";
const ENTER = "/common/enter";
/** What a page's console says where the supervisor's frame could not start. */
const FAILURE = "Supervisor startup failed";
/** The messages a page gets from the supervisor's frame that the walk counts. */
const STARTED = "SUPERVISOR_INITIALIZED";
const START_FAILED = "SUPERVISOR_STARTUP_FAILED";
const ANSWERED = "FUNCTION_CALL_RESPONSE";
/** The message the supervisor's frame gets from a page that asks a plugin call. */
const ASKED = "FUNCTION_CALL_REQUEST";
const T = 60000;
/** How long a tab is given to come to rest once the key is handed in, and an app's page to be drawn at its first visit. */
const REST_MS = 90000;
/** How long the two tabs are given to say whether their frames started. */
const ANSWER_MS = 60000;
/** How long nothing more must be posted before the tabs are taken to be at rest. */
const QUIET_MS = 1500;
/**
 * THE HOLD: how long every POST to the cookie's route is held before it goes on, to stand for a network's round trip
 * (0: not held). It is a model, and the one fixed time in the walk: no condition is waited for by it.
 */
const HOLD_MS = Math.max(0, Number(process.env.HOLD_MS ?? 0) || 0);

const origin = (app) => `https://${app}.${root}`;
/** A page as the walk names it: the app's name and the file, with nothing of the address's query. */
const pageName = (hostOf, file) => `${String(hostOf).split(".")[0]}${file}`;
/**
 * Words of a page or of the browser, for a line: the key's text, the account and the network's host written as that,
 * a long run of letters and digits (an id, a hash, a key) written as that, and cut.
 */
const keyParts = [...new Set(key.split(/\s+/).filter((part) => part.length >= 8))];
/** `what` written as `as` wherever it is in `words`; where there is no `what`, the words as they are. */
const written = (words, what, as) => (what ? words.split(what).join(as) : words);
const plain = (text, most = 200) =>
    written(
        keyParts
            .reduce((words, part) => words.split(part).join("<the key>"), written(String(text ?? ""), key, "<the key>"))
            .replace(/\s+/g, " ")
            .trim()
            // (What an address carries after its path is never said.)
            .replace(/(https?:\/\/[^\s"'`)<>?#]*)[?#][^\s"'`)<>]*/g, "$1 <and more, not said>"),
        K,
        "<account>",
    )
        .split(root)
        .join("<host>")
        .split(host)
        .join("<host>")
        .replace(/[0-9A-Za-z+/=_-]{20,}/g, "<a long value>")
        .slice(0, most);
const reason = (e) => plain(String(e?.message ?? e).split("\n")[0], 300);
const yes = (is) => (is ? "yes" : "no");
const check = (ok, what) => {
    if (!ok) throw new Error(what);
};
/** An ear: what it throws ends nothing, and is said. */
const ear = (hear) => (heard) => void Promise.resolve().then(() => hear(heard)).catch((e) => console.log(`     (not heard: ${reason(e)})`));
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
const atEntering = (page) => fileOf(page).startsWith(ENTER);
/** The words of one element a page says a thing with, where it shows; else nothing. Of no field. */
const wordsOf = async (page, id) => {
    const el = page.locator(`#${id}`).first();
    if (!(await el.isVisible().catch(() => false))) return "";
    return plain((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "", 300);
};
/**
 * Where a tab stands and what its page says, for a failure's words: the elements a page says a thing with, and no field.
 * On Home's own page, which holds no key: whether its welcome and the welcome's "Sign in" are there and shown, what it
 * says where the node did not answer, and the page's first words.
 */
const stood = async (page) => {
    if (hostOf(page) === HOME && !atEntering(page)) {
        const welcome = page.locator("#welcome");
        const signIn = page.locator('#welcome [data-do="sign-in"]');
        const shown = (loc) => loc.first().isVisible().catch(() => false);
        // What is drawn on the stage and what of it takes no press, by element, id and class: no word of a page, no field.
        const stage = await page
            .evaluate(() => {
                const said = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).join(".")}` : ""}${el.hasAttribute("inert") ? " (inert)" : ""}`;
                const drawn = (el) => !el.hidden && el.getClientRects().length > 0;
                const stage = document.getElementById("stage");
                const holds = document.getElementById("welcome")?.closest("[inert]");
                return {
                    stage: stage ? said(stage) : "none",
                    children: stage ? [...stage.children].filter(drawn).map(said) : [],
                    panels: [...document.querySelectorAll(".panel")].filter(drawn).map(said),
                    holds: holds ? said(holds) : "nothing",
                    body: [...document.body.attributes].map((a) => a.name),
                };
            })
            .catch(() => undefined);
        const stageSaid = stage ? `the stage is ${stage.stage}; drawn in it: ${stage.children.join(", ") || "nothing"}; panels drawn: ${stage.panels.join(", ") || "none"}; what makes the welcome take no press: ${stage.holds}; the body's attributes: ${stage.body.join(" ") || "none"}` : "the stage was not read";
        return `the tab stands at ${pageName(hostOf(page), fileOf(page))}, its document ${await page.evaluate(() => document.readyState).catch(() => "not read")}; #welcome is there ${await welcome.count().catch(() => -1)} time(s), shown: ${yes(await shown(welcome))}; its "Sign in" is there ${await signIn.count().catch(() => -1)} time(s), shown: ${yes(await shown(signIn))}; #unreached: "${await wordsOf(page, "unreached")}"; ${plain(stageSaid, 600)}; the page's words: "${plain(await page.locator("body").innerText({ timeout: 2000 }).catch(() => "(not read)"), 300)}"`;
    }
    // One of the two apps' own pages, which hold no key and no field the walk fills: the page's first words.
    if (APPS.some((app) => hostOf(page) === `${app}.${root}`) && !atEntering(page))
        return `the tab stands at ${pageName(hostOf(page), fileOf(page))}, its document ${await page.evaluate(() => document.readyState).catch(() => "not read")}; the page's first words: "${plain(await page.locator("body").innerText({ timeout: 2000 }).catch(() => "(not read)"), 160)}"`;
    const words = [];
    for (const id of atEntering(page) ? ["status", "again", "on"] : ["title", "lede", "refused-title", "notice", "acct-notice"]) {
        const said = await wordsOf(page, id);
        if (said) words.push(`#${id}: "${said}"`);
    }
    return `the tab stands at ${pageName(hostOf(page), fileOf(page))}; the page says ${words.join("; ") || "nothing in the elements read"}`;
};

let passed = 0;
let failed = 0;
const line = (round, ok, label, said) => {
    if (ok) passed += 1;
    else failed += 1;
    console.log(`${ok ? "ok  " : "FAIL"} [round ${round}] ${label} — ${said}`);
};
const told = (round, label, said) => console.log(`told [round ${round}] ${label}: ${said}`);

// (What the one who runs it says of this run, where it says anything: the first line.)
if (process.env.SAID) console.log(`told THE RUN: ${plain(process.env.SAID, 300)}`);
if (HOLD_MS) console.log(`told THE RUN: the route's requests are held ${HOLD_MS} ms to stand for a network's round trip (every POST to the cookie's route waits that long and then goes on as it is; its answer is the node's own and the walk answers nothing; this is the one fixed time in the walk, a model and no wait for a condition)`);
const browser = await pw.webkit.launch({ headless: true });
/** What the rounds came to, for the last lines. */
const rounds = [];
/**
 * THE WAY IN'S ARRANGEMENT, found in the first round and used in every round after it: how the walk gets from Home's
 * welcome to the sign-in page, and how it presses from there on.
 *   "pointer"   the pointer pressed where the control is drawn;
 *   "keyboard"  the control focused and Enter pressed;
 *   "address"   the sign-in page asked for at its own address (and the presses after it by the pointer).
 * The first that takes the tab off Home's page within STEP_MS is the arrangement. The case under test presses
 * nothing, so no held line depends on which it is.
 */
let arrangement;
const ARRANGED = { pointer: "by the pointer, pressed where the control is drawn", keyboard: "by the keyboard (the control focused, Enter)", address: "from the sign-in page's own address, the presses after it by the pointer" };
/** How long a press is given to show that it arrived. */
const STEP_MS = 10000;
/** Home's "Sign in", on its welcome. */
const SIGN_IN = '#welcome:not([hidden]) [data-do="sign-in"]';

const walkRound = async (n) => {
    /** A value's label within this round: equal values have one label. Nothing of the value is in it. */
    const salt = randomBytes(16);
    const labels = new Map();
    const label = (value) => {
        if (typeof value !== "string" || value === "") return undefined;
        const digest = createHash("sha256").update(salt).update(value).digest("hex");
        if (!labels.has(digest)) labels.set(digest, `k${labels.size + 1}`);
        return labels.get(digest);
    };

    const R = { phase: "before", t0: Date.now(), posts: [], asked: new Map(), went: new Map(), commits: [], heard: [], failures: [], tabs: {}, docs: [], errors: [], lost: new Map(), ears: [] };
    const clock = () => Date.now() - R.t0;
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
    await firstContact(context, "webkit");
    // THE HOLD: a POST to the cookie's route waits, and then goes on as it is. When it went on is kept by the request.
    if (HOLD_MS)
        await context.route(
            (url) => url.host === SUPERVISOR && url.pathname === ROUTE,
            async (route) => {
                if (route.request().method() === "POST") {
                    await new Promise((done) => setTimeout(done, HOLD_MS));
                    R.went.set(route.request(), clock());
                }
                await route.continue().catch(() => {});
            },
        );
    // (A visitor nobody knows makes no passkey: the stand-in is not put into that context.)
    const soft = VISITOR ? undefined : await softPasskeys(context, { prf: true });
    const tabOf = (page) => APPS.find((app) => R.tabs[app] === page) ?? "another tab";

    // ------------------------------------------------------------ the ears
    // A message as a frame gets it: its type; of a plugin call, its plugin and method; of an answer, its kind. The
    // call's own id pairs an answer with its call in the walk's memory, and is in no line.
    await context.exposeBinding("__walkHeard", (source, type, kind, id) => {
        let at = "";
        try {
            at = new URL(source.frame.url()).host.split(".")[0];
        } catch {
            /* a frame with no address heard it */
        }
        R.heard.push({ page: source.page, at, type: String(type).slice(0, 40), phase: R.phase, kind: plain(kind ?? "", 240), id: String(id ?? "").slice(0, 64) });
    });
    // THE EARS OF A PRESS, in Home's own page (which holds no key): each pointer, click and key event as the page gets
    // it, by its type, its own point, what the page's hit test names at that point, and its target. Of a key, whether
    // it is Enter. Nothing else of the page.
    // (A visitor nobody knows presses nothing and does not visit Home: these ears are not put into that context.)
    if (!VISITOR) await context.exposeBinding("__walkPress", (source, said) => {
        R.ears.push({ page: source.page, type: String(said?.type).slice(0, 20), x: said?.x, y: said?.y, hit: plain(said?.hit, 80), target: plain(said?.target, 80), trusted: said?.trusted === true, key: String(said?.key ?? "").slice(0, 12) });
    });
    if (!VISITOR) await context.addInitScript(() => {
        if (window.top !== window || !location.host.startsWith("home.")) return;
        const name = (el) => (!el || !el.tagName ? "nothing" : `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.getAttribute("data-do") ? ` data-do=${el.getAttribute("data-do")}` : ""}>`);
        const hear = (event) => {
            const pointed = typeof event.clientX === "number";
            window.__walkPress?.({
                type: event.type,
                x: pointed ? Math.round(event.clientX) : null,
                y: pointed ? Math.round(event.clientY) : null,
                hit: pointed ? name(document.elementFromPoint(event.clientX, event.clientY)) : "",
                target: name(event.target),
                trusted: event.isTrusted === true,
                key: event.type.startsWith("key") ? (event.key === "Enter" ? "Enter" : "another key") : "",
            });
        };
        for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "keydown", "keyup"]) window.addEventListener(type, hear, true);
    });
    await context.addInitScript(() => {
        const counted = ["SUPERVISOR_INITIALIZED", "SUPERVISOR_STARTUP_FAILED", "FUNCTION_CALL_RESPONSE", "FUNCTION_CALL_REQUEST"];
        const cut = (text, most) => String(text ?? "").slice(0, most);
        // Of a call: its plugin and method, and nothing of its arguments.
        const callOf = (args) => `${cut(args?.service, 30)}:${cut(args?.plugin, 30)}/${cut(args?.intf, 30)}.${cut(args?.method, 40)}`;
        // Of an answer: its kind. An error says its name and its words; a text says that it is one, and not its words.
        const kindOf = (result) => {
            if (result === null) return "nothing (null)";
            if (result === undefined) return "nothing (no result in the answer)";
            if (typeof result === "string") return "a text";
            if (typeof result === "object" && typeof result.message === "string" && typeof result.name === "string") return `an error, ${cut(result.name, 40)}: ${cut(result.message, 160)}`;
            return Array.isArray(result) ? `a list of ${result.length}` : `a value of the type ${typeof result}`;
        };
        window.addEventListener("message", (event) => {
            const data = event?.data;
            const type = data?.type;
            if (!counted.includes(type)) return;
            const id = typeof data.id === "string" ? data.id : "";
            if (type === "FUNCTION_CALL_REQUEST") window.__walkHeard?.(type, callOf(data.args), id);
            else if (type === "FUNCTION_CALL_RESPONSE") window.__walkHeard?.(type, kindOf(data.result), id);
            else window.__walkHeard?.(type, "", "");
        });
    });
    context.on("page", (page) => {
        page.on("framenavigated", ear((frame) => {
            let at;
            try {
                at = new URL(frame.url());
            } catch {
                return;
            }
            if (at.host !== SUPERVISOR) return;
            R.commits.push({ phase: R.phase, page, frame, at: clock(), file: at.pathname });
        }));
        page.on("console", ear((message) => {
            const text = message.text();
            if (text.includes(FAILURE)) R.failures.push({ page, phase: R.phase, text: plain(text, 240) });
            if (message.type() === "error") R.errors.push({ page, text: plain(text, 160) });
        }));
        page.on("pageerror", ear((e) => void R.errors.push({ page, text: plain(String(e?.message ?? e).split("\n")[0], 160) })));
    });
    context.on("request", ear((r) => {
        if (r.method() !== "POST") return;
        const to = new URL(r.url());
        if (to.pathname !== ROUTE) return;
        let body;
        try {
            body = JSON.parse(r.postData() ?? "");
        } catch {
            body = undefined;
        }
        // (The route sets other cookies too: a body that names another is not this walk's.)
        if (body !== undefined && body?.name !== NAME) return;
        let frame;
        let from = "(no frame)";
        try {
            frame = r.frame();
            const at = new URL(frame.url());
            const parent = frame.parentFrame();
            from = pageName(at.host, at.pathname);
            if (parent) {
                const over = new URL(parent.url());
                from += ` in a frame of ${pageName(over.host, over.pathname)}`;
            }
        } catch {
            /* a request no frame is named for */
        }
        const entry = { request: r, phase: R.phase, at: clock(), tab: frame ? tabOf(frame.page()) : "no tab", frame, from, shown: body !== undefined, keep: body?.keep === true, posted: label(body?.value) };
        R.posts.push(entry);
        R.asked.set(r, entry);
    }));
    context.on("response", ear((answer) => {
        const asking = answer.request();
        // (A tab's own documents, by page and status: the road a failure's words tell.)
        try {
            if (asking.isNavigationRequest() && asking.frame().parentFrame() === null) {
                const to = new URL(answer.url());
                R.docs.push({ page: asking.frame().page(), name: pageName(to.host, to.pathname), status: answer.status() });
            }
        } catch {
            /* a request no frame is named for is no tab's document */
        }
        const entry = R.asked.get(asking);
        if (!entry) return;
        entry.status = answer.status();
        entry.answeredAt = clock();
    }));
    context.on("requestfinished", ear(async (r) => {
        const entry = R.asked.get(r);
        if (!entry) return;
        try {
            const said = JSON.parse(await (await r.response()).text());
            if (typeof said?.stood === "boolean" && typeof said?.value === "string") {
                entry.stood = said.stood;
                entry.answered = label(said.value);
            }
        } catch {
            /* an answer that is not of that form names no value */
        }
        entry.read = true;
    }));
    context.on("requestfailed", ear((r) => {
        // (Every request that had no answer, by the host asked and the browser's reason: for a failure's words.)
        let kind = "(no address)";
        try {
            kind = new URL(r.url()).host.split(".")[0];
        } catch {
            /* a request with no address */
        }
        kind += `: ${plain(r.failure()?.errorText ?? "no reason given", 60)}`;
        R.lost.set(kind, (R.lost.get(kind) ?? 0) + 1);
        const entry = R.asked.get(r);
        if (!entry) return;
        entry.failed = r.failure()?.errorText ?? "no reason given";
        entry.read = true;
    }));

    /** How often a page of `app`'s own host got a message of a type, in a tab and a phase. */
    const heardBy = (page, app, type, phase) => R.heard.filter((h) => h.page === page && h.at === app && h.type === type && h.phase === phase).length;
    const failuresOf = (page, phase) => R.failures.filter((f) => f.page === page && f.phase === phase);
    const postsOf = (phase, app) => R.posts.filter((p) => p.phase === phase && (app === undefined || p.tab === app));
    /** What was heard of a tab on the way, for a failure's words: its documents, its errors, and the requests of the round that had no answer. */
    const waySaid = (page) => {
        const docs = R.docs.filter((d) => d.page === page);
        const errors = R.errors.filter((e) => e.page === page);
        const lost = [...R.lost].sort((x, y) => y[1] - x[1]);
        return `the tab's documents: ${docs.map((d) => `${d.name} ${d.status}`).join(", ") || "none"}; errors in its console: ${errors.length}${errors.length ? ` (${errors.slice(0, 3).map((e) => `"${e.text}"`).join("; ")})` : ""}; requests of the round with no answer: ${lost.reduce((sum, [, count]) => sum + count, 0)}${lost.length ? ` (${lost.slice(0, 4).map(([kind, count]) => `${kind} x${count}`).join("; ")})` : ""}`;
    };
    /**
     * One step of the way in: where it fails, its words say which step, what the browser library said of it (its own
     * log of the press, with nothing of a key, an account or a host), where the tab stands and what was heard of it.
     */
    /**
     * A PRESS WHERE THE CONTROL IS DRAWN, as the tree's walks of this engine press: the control is shown and in the
     * window, the pointer is pressed at its middle, and what the press did is the next step's to see. What the page's
     * own hit test names at that point is kept for the step's words: the control (or a part of it), what holds the
     * control, or something else, which is a thing drawn over it and ends the step.
     */
    const presses = [];
    const locOf = (page, control) => (typeof control === "string" ? page.locator(control) : control).first();
    const byPointer = async (page, control, what) => {
        const loc = locOf(page, control);
        await loc.waitFor({ state: "visible", timeout: STEP_MS });
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        const box = await loc.boundingBox();
        check(box, `${what} is not drawn`);
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const view = page.viewportSize();
        check(x >= 0 && y >= 0 && x <= view.width && y <= view.height, `${what} is drawn outside the window: its middle is at ${Math.round(x)}, ${Math.round(y)} of ${view.width} x ${view.height}`);
        const hit = await loc.evaluate(
            (el, [px, py]) => {
                const at = document.elementFromPoint(px, py);
                const name = at ? `<${at.tagName.toLowerCase()}${at.id ? ` id="${at.id}"` : ""}>` : "nothing";
                return { name, how: !at ? "nothing" : el === at || el.contains(at) ? "the control" : at.contains(el) ? "what holds it" : "something else" };
            },
            [x, y],
        );
        // (Where the hit test does not name the control itself, where the tab stands at that moment is kept beside it.)
        presses.push({ what, by: "the pointer", how: hit.how, name: hit.name, at: `${Math.round(x)},${Math.round(y)}`, where: hit.how === "the control" ? "" : await stood(page).catch(() => "") });
        check(hit.how !== "something else" && hit.how !== "nothing", `${what}: at its middle (${Math.round(x)}, ${Math.round(y)}) the page's own hit test names ${plain(hit.name, 60)}, which neither is the control nor holds it`);
        await page.mouse.click(x, y);
    };
    /** A PRESS BY THE KEYBOARD: the control is shown, takes the focus, and Enter is pressed. */
    const byKeyboard = async (page, control, what) => {
        const loc = locOf(page, control);
        await loc.waitFor({ state: "visible", timeout: STEP_MS });
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        await loc.focus();
        const focused = await loc.evaluate((el) => document.activeElement === el);
        presses.push({ what, by: "the keyboard", how: focused ? "the control" : "not focused", name: "", at: "", where: "" });
        check(focused, `${what} did not take the focus`);
        await page.keyboard.press("Enter");
    };
    /** Whether a press arrived, within STEP_MS: the tab's address changed, the control is no longer shown, or `effect` says so. */
    const arrived = async (page, loc, address, effect) => {
        const end = Date.now() + STEP_MS;
        for (;;) {
            if (page.url() !== address || !(await loc.isVisible().catch(() => false)) || (effect ? await effect().catch(() => false) : false)) return true;
            if (Date.now() > end) return false;
            await page.waitForTimeout(200);
        }
    };
    /** The presses the keyboard made in the pointer's place, where the pointer's press did not arrive: by control. */
    const inPlace = [];
    /**
     * A PRESS OF THE WAY IN, after the sign-in page is reached: made as the arrangement says, and given STEP_MS to
     * arrive. Where the arrangement is not the keyboard's and the pointer's press did not arrive, the same control is
     * pressed once by the keyboard, which is said; where neither arrives the step ends.
     */
    const press = async (page, control, what, effect) => {
        const loc = locOf(page, control);
        const address = page.url();
        if (arrangement === "keyboard") {
            await byKeyboard(page, loc, what);
            return check(await arrived(page, loc, address, effect), `${what} was pressed by the keyboard, and within ${STEP_MS / 1000} s nothing showed that the press arrived`);
        }
        await byPointer(page, loc, what);
        if (await arrived(page, loc, address, effect)) return;
        inPlace.push(what);
        await byKeyboard(page, loc, what);
        check(await arrived(page, loc, address, effect), `${what} was pressed by the pointer and then by the keyboard, and within ${STEP_MS / 1000} s of each nothing showed that the press arrived`);
    };
    const pressesSaid = () => {
        const pointer = presses.filter((p) => p.by === "the pointer");
        const off = pointer.filter((p) => p.how !== "the control");
        return `presses by the pointer ${pointer.length} (the page's own hit test named the control at ${pointer.length - off.length} of them${off.length ? `; at the others: ${off.map((p) => `${p.what}: ${plain(p.name, 60)} [${p.where}]`).join("; ")}` : ""}), by the keyboard ${presses.length - pointer.length}${inPlace.length ? `; pressed by the keyboard where the pointer's press did not arrive: ${inPlace.join(", ")}` : ""}`;
    };
    /** What the ears heard in Home's page since a place in their list. */
    const earsSaid = (page, from) => {
        const heard = R.ears.slice(from).filter((e) => e.page === page);
        return heard.length ? heard.map((e) => `${e.type}${e.key ? ` (${e.key})` : ""}${typeof e.x === "number" ? ` at ${e.x},${e.y}, where the page's hit test names ${e.hit}` : ""}, its target ${e.target}${e.trusted ? "" : ", not the browser's own"}`).join("; ") : "nothing";
    };
    const leftHome = async (page, ms) => {
        const end = Date.now() + ms;
        for (;;) {
            if (hostOf(page) !== HOME) return true;
            if (Date.now() > end) return false;
            await page.waitForTimeout(200);
        }
    };
    /**
     * FROM HOME'S WELCOME TO THE SIGN-IN PAGE. Where the arrangement is not known yet (the first round) each way is
     * tried in turn, with the ears on, and what each came to is said: the pointer, then the keyboard, then the sign-in
     * page's own address. Where it is known, that way alone is taken.
     */
    const toSignIn = async (page) => {
        const first = arrangement === undefined;
        const what = 'Home\'s "Sign in"';
        const attempt = async (by, label, make) => {
            const from = R.ears.length;
            let said = "";
            let left = false;
            try {
                await make();
                left = await leftHome(page, first ? STEP_MS : T);
            } catch (e) {
                said = ` It ended early: ${reason(e)}.`;
            }
            // (The ears' words come a moment after the press.)
            if (!left) await page.waitForTimeout(300);
            const made = presses[presses.length - 1];
            if (first) told(n, label, `${by === "pointer" ? `pressed at ${made?.at ?? "no point"}, where the page's own hit test names ${made ? (made.how === "the control" ? "the control" : `${plain(made.name, 60)} (${made.how})`) : "nothing read"}` : `the control focused: ${yes(made?.how === "the control")}, Enter pressed`}.${said} What the page got: ${earsSaid(page, from)}. Tabs in the context: ${context.pages().length}. The tab left Home's page within ${(first ? STEP_MS : T) / 1000} s: ${yes(left)}`);
            if (left) arrangement = by;
            return left;
        };
        if (first || arrangement !== "address") await page.locator(SIGN_IN).first().waitFor({ state: "visible", timeout: T });
        if ((first || arrangement === "pointer") && (await attempt("pointer", "THE WAY IN, STEP 1, THE POINTER", () => byPointer(page, SIGN_IN, what)))) return;
        check(first || arrangement !== "pointer", `${what} was pressed by the pointer, as in the first round, and the tab did not leave Home's page`);
        if ((first || arrangement === "keyboard") && (await attempt("keyboard", "THE WAY IN, STEP 2, THE KEYBOARD", () => byKeyboard(page, SIGN_IN, what)))) return;
        check(first || arrangement !== "keyboard", `${what} was pressed by the keyboard, as in the first round, and the tab did not leave Home's page`);
        if (first) told(n, "THE WAY IN, STEP 3, THE ADDRESS", "neither press took the tab off Home's page; the walk asks for the sign-in page at its own address, as Home's press would with no request of the vault's: this is the walk's arrangement, and no person's road");
        arrangement = "address";
        await page.goto(`${origin("supervisor")}/sign-in.html?${new URLSearchParams({ app: "home", path: "/", asked: "1" })}`, { timeout: T });
    };
    const way = async (what, page, body, { keyOnPage = false } = {}) => {
        try {
            return await body();
        } catch (e) {
            // (While the key is on the page the library's log of a press is not repeated: its first line alone.)
            throw new Error(`${what}: ${keyOnPage ? reason(e) : plain(String(e?.message ?? e), 700)}. WHERE THE TAB STANDS: ${await stood(page).catch(() => "not read")}. WHAT WAS HEARD: ${waySaid(page)}; ${pressesSaid()}`);
        }
    };

    // ------------------------------------------------------------ what a phase came to
    /** What a frame starts on, by its posts in the order they left. */
    const startOf = (posts) => {
        const last = posts[posts.length - 1];
        if (!last) return { none: "it posted nothing" };
        if (last.failed) return { none: `its last post failed (${plain(last.failed, 60)})` };
        if (last.status === undefined) return { none: "its last post was not answered" };
        if (last.status < 200 || last.status > 299) return { none: `its last post was answered ${last.status}` };
        if (last.stood === true) return { on: last.answered };
        if (last.stood === false) return { none: "its last answer says no value stood" };
        return last.posted ? { on: last.posted } : { none: "its last post's body was not shown" };
    };
    const startSaid = (start) => (start.on ? start.on : `nothing (${start.none})`);
    const postSaid = (p, i) =>
        `${p.tab}#${i + 1} from ${p.from}, sent +${p.at} ms${R.went.has(p.request) ? `, held, gone on at +${R.went.get(p.request)} ms` : ""}${p.shown ? `${p.keep ? ", asks to keep what stands" : ", a plain set"}, posts ${p.posted ?? "no value"}` : ", its body not shown"}; ${p.failed ? `failed (${plain(p.failed, 60)})` : p.status === undefined ? "not answered" : `answered ${p.status} at +${p.answeredAt} ms${p.stood === undefined ? ", the answer names no value" : `, says a value stood: ${yes(p.stood)}, names ${p.answered}`}`}`;
    /** Every post of a phase by tab, and the order of what happened by the walk's clock. */
    const phaseSaid = (phase) => {
        const all = postsOf(phase);
        const byTab = Object.fromEntries(APPS.map((app) => [app, postsOf(phase, app)]));
        const other = all.filter((p) => !APPS.includes(p.tab));
        const events = [];
        for (const app of APPS)
            byTab[app].forEach((p, i) => {
                events.push({ at: p.at, said: `${app}#${i + 1} sent` });
                if (R.went.has(p.request)) events.push({ at: R.went.get(p.request), said: `${app}#${i + 1} gone on` });
                if (p.answeredAt !== undefined) events.push({ at: p.answeredAt, said: `${app}#${i + 1} answered` });
            });
        events.sort((x, y) => x.at - y.at);
        const stoodYes = all.filter((p) => p.stood === true).length;
        const stoodNo = all.filter((p) => p.stood === false).length;
        const posted = new Set(all.map((p) => p.posted).filter(Boolean));
        const counts = `posts ${all.length}, of them asking to keep what stands ${all.filter((p) => p.keep).length}; answers saying a value stood ${stoodYes}, saying none stood ${stoodNo}, naming no value ${all.filter((p) => p.read && !p.failed && p.stood === undefined).length}; distinct values posted ${posted.size}`;
        return {
            byTab,
            counts,
            said: `${counts}${other.length ? `; posts from no tab of the two: ${other.length}` : ""}. ${APPS.map((app) => (byTab[app].length ? byTab[app].map(postSaid).join(" | ") : `${app}: no post`)).join(" || ")}. In order: ${events.map((e) => `${e.said} +${e.at}`).join(", ") || "nothing"}`,
        };
    };
    const shapeOf = (byTab) => {
        const posting = APPS.filter((app) => byTab[app].length);
        if (posting.length === 0) return "no frame posted";
        const all = posting.flatMap((app) => byTab[app]);
        if (!all.every((p) => p.stood !== undefined)) return `the node's answers name no value: ${posting.length} frame(s) posted, ${new Set(all.map((p) => p.posted).filter(Boolean)).size} distinct value(s)`;
        if (posting.length === 1) return `one frame only posted (${posting[0]}'s)`;
        const none = posting.filter((app) => byTab[app][0].stood === false).length;
        if (none === 0) return "a value stood before either frame asked";
        if (none === 1) return "S1 (one frame's first request carried no value, the other's carried one)";
        const starts = posting.map((app) => startOf(byTab[app]).on);
        return starts[0] !== undefined && starts[0] === starts[1] ? "S2 (both first requests carried none, and the two frames end on one value)" : "S3 (both first requests carried none, and each frame ends on a value of its own)";
    };
    /** When a tab's supervisor frame was there in a phase: the frame that posted, else the first frame of that host. */
    const commitOf = (phase, app) => {
        const mine = R.commits.filter((c) => c.phase === phase && c.page === R.tabs[app]);
        const first = postsOf(phase, app)[0];
        const ofPoster = first ? mine.filter((c) => c.frame === first.frame && c.at <= first.at) : [];
        return (ofPoster.length ? ofPoster[ofPoster.length - 1] : mine[0])?.at;
    };
    /**
     * Whether the two frames were asking while the browser held no key, by the walk's clock: both frames' first
     * requests were out before the answer to either came. Said beside it, and counted for nothing: whether the later
     * frame was there before the first answer to any post came, which is wider (a frame asks some tens of ms after it
     * is there).
     */
    const caseOf = (phase) => {
        const firsts = APPS.map((app) => postsOf(phase, app)[0]);
        const out = firsts.map((p) => p?.at);
        const back = firsts.map((p) => p?.answeredAt);
        const came = back.filter((at) => at !== undefined);
        const is = out.every((at) => at !== undefined) && came.length > 0 && Math.max(...out) < Math.min(...came);
        const commits = APPS.map((app) => commitOf(phase, app));
        const answers = postsOf(phase).map((p) => p.answeredAt).filter((at) => at !== undefined);
        const first = answers.length ? Math.min(...answers) : undefined;
        const wide = commits.every((at) => at !== undefined) && first !== undefined && Math.max(...commits) < first;
        const time = (at) => (at === undefined ? "no time" : `+${at} ms`);
        return {
            is,
            wide,
            said: `${yes(is)}, by the requests (the first request was out in ${APPS.map((app, i) => `${app}'s tab at ${time(out[i])}, its answer came at ${time(back[i])}`).join("; in ")}). Said beside it, by the frames' times: ${yes(wide)} (the supervisor's frame was there in ${APPS.map((app, i) => `${app}'s tab at ${time(commits[i])}`).join(", in ")}; the first answer to a post came at ${time(first)})`,
        };
    };
    /**
     * What a held request carried, where the lines tell it: a request that was out before another frame's answer came
     * and went on after it. Where the node then says a value stood, the cookie was put on the request as it went on;
     * where it says none stood, the request went on with what the browser held as it was asked.
     */
    const carriedSaid = (phase) => {
        const all = postsOf(phase);
        if (all.length && all.every((p) => p.stood === undefined)) return "the node's answers do not say what a request carried";
        const tells = [];
        for (const p of all) {
            const went = R.went.get(p.request);
            if (went === undefined || p.stood === undefined) continue;
            const before = all.filter((q) => q !== p && q.answeredAt !== undefined && q.status >= 200 && q.status <= 299 && p.at < q.answeredAt && q.answeredAt < went);
            if (!before.length) continue;
            tells.push({ stood: p.stood, said: `${p.tab}'s request, out at +${p.at} ms, went on at +${went} ms, after an answer that came at +${Math.min(...before.map((q) => q.answeredAt))} ms; of it the node says a value stood: ${yes(p.stood)}` });
        }
        if (!tells.length) return "no request of this phase tells it (none was out before another frame's answer came and gone on after it)";
        const on = tells.filter((t) => t.stood).length;
        return `${tells.map((t) => t.said).join("; ")}. So, as the node tells it: ${on === tells.length ? "the cookie is put on a held request as it goes on, after the hold" : on === 0 ? "a held request goes on with what the browser held when it was asked, before the hold" : "the requests do not agree"}`;
    };
    /** The cookie as the browser holds it for the supervisor's host: how often, and its value's label. */
    const cookieNow = async () => {
        const mine = (await context.cookies([`https://${SUPERVISOR}/`])).filter((c) => c.name === COOKIE);
        return { count: mine.length, on: mine.length === 1 ? label(mine[0].value) : undefined };
    };
    /** Waits until both tabs said whether their frames started and nothing more is posted. */
    const rests = async () => {
        const end = Date.now() + ANSWER_MS;
        for (;;) {
            const mine = postsOf(R.phase);
            const open = mine.some((p) => !p.read);
            const last = Math.max(0, ...mine.flatMap((p) => [p.at, p.answeredAt ?? 0]));
            const said = APPS.every((app) => heardBy(R.tabs[app], app, ANSWERED, R.phase) > 0 || heardBy(R.tabs[app], app, START_FAILED, R.phase) > 0 || failuresOf(R.tabs[app], R.phase).length > 0);
            if (said && !open && clock() - last >= QUIET_MS) return true;
            if (Date.now() > end) return false;
            await R.tabs[APPS[0]].waitForTimeout(200);
        }
    };
    /** H1's reading of a phase: by tab, what the app's page was told. */
    const startedSaid = (phase) => {
        const tabs = APPS.map((app) => {
            const page = R.tabs[app];
            const failures = failuresOf(page, phase);
            // The first call the supervisor's frame in this tab was asked, and the answer the app's page got to that
            // call (paired by the call's own id); where the call was not heard, the first answer the page got.
            const call = R.heard.find((h) => h.page === page && h.at === "supervisor" && h.type === ASKED && h.phase === phase);
            const answers = R.heard.filter((h) => h.page === page && h.at === app && h.type === ANSWERED && h.phase === phase);
            const answer = call ? answers.find((h) => h.id !== "" && h.id === call.id) : answers[0];
            return {
                app,
                first: call ? `its first call, ${call.kind}, is answered: ${answer ? answer.kind : "by nothing heard"}` : `no call was heard in the supervisor's frame${answer ? `; the first answer its page got: ${answer.kind}` : ""}`,
                answered: heardBy(page, app, ANSWERED, phase),
                started: heardBy(page, app, STARTED, phase),
                refused: heardBy(page, app, START_FAILED, phase),
                failures,
                noStart: startOf(postsOf(phase, app)).none,
                posted: postsOf(phase, app).length,
            };
        });
        const ok = tabs.every((t) => t.refused === 0 && t.failures.length === 0 && t.answered > 0);
        return {
            ok,
            failure: tabs.find((t) => t.failures.length)?.failures[0].text,
            said: tabs
                .map((t) => `${t.app}'s page: told the supervisor started ${t.started} time(s), told its start failed ${t.refused} time(s), answers to a plugin call ${t.answered} (${t.first})${t.failures.length ? `, its console: "${t.failures[0].text}"` : ", no failure in its console"}${t.posted && t.noStart ? `; its frame starts on nothing (${t.noStart})` : ""}`)
                .join("; "),
        };
    };

    /** Where each of the two tabs stands: at its own app's page or not, what that page says, and what was heard of it. */
    const tabsSaid = async () => {
        const tabs = [];
        for (const app of APPS) {
            const page = R.tabs[app];
            const served = hostOf(page) === `${app}.${root}` && !atEntering(page);
            let frames = 0;
            for (const frame of page.frames()) {
                try {
                    if (frame !== page.mainFrame() && new URL(frame.url()).host === SUPERVISOR) frames += 1;
                } catch {
                    /* a frame with no address */
                }
            }
            tabs.push({ served, said: `${app}'s tab ${served ? "is at its own app's page" : "is NOT at its own app's page"}: ${await stood(page).catch(() => "not read")}; frames of the supervisor's host in it: ${frames}; ${waySaid(page)}` });
        }
        return { served: tabs.every((t) => t.served), said: tabs.map((t) => t.said).join(" || ") };
    };

    const result = { round: n, walked: false };
    const STATE = VISITOR
        ? "THE STATE: a visitor nobody knows, in a new browser context that holds no cookie at all and has no tab open"
        : "THE STATE: the account is signed in, both apps' hosts hold the session, no tab is open and the client key's cookie is gone";
    try {
        // ------------------------------------------------------------ the state
        let stateSaid;
        if (VISITOR) {
            // Nothing is signed in and nothing is pressed: the context as the browser makes it, read and not changed.
            try {
                const held = await context.cookies();
                check(held.length === 0, `the new context holds ${held.length} cookie(s)`);
                check(context.pages().length === 0, `tabs open in the new context: ${context.pages().length}`);
                stateSaid = `cookies the browser holds: ${held.length}; tabs open: ${context.pages().length}; nothing is signed in and nothing is pressed (the node's identity gate is off, as the one who runs this says with GATE=off)`;
            } catch (e) {
                line(n, false, STATE, plain(String(e?.message ?? e), 600));
                return result;
            }
        } else
        try {
            const page = await context.newPage();
            await way("Home's address is asked for", page, () => page.goto(`${origin("home")}/`));
            // (Home's own page is served to a visitor nobody knows: its welcome has the one press that begins a sign-in.)
            await way('Home\'s welcome is shown and the tab gets from it to the sign-in page', page, () => toSignIn(page));
            await way("the sign-in page shows its first screen", page, async () => {
                await page.waitForSelector("#view-welcome:not([hidden])", { timeout: STEP_MS });
                check(hostOf(page) === SUPERVISOR, `a signed-out visit to Home ended at ${pageName(hostOf(page), fileOf(page))}`);
            });
            await way("the account is named and the sign-in page's button pressed", page, async () => {
                await page.fill("#start-name", K);
                await press(page, "#btn-create:not([disabled])", "the sign-in page's button");
            });
            // No passkey on this device: the vault's page says so with a button and a way back.
            await way("the vault's page says there is no passkey here, and its way back is pressed", page, async () => {
                await page.waitForSelector("#cancel:not([hidden])", { timeout: STEP_MS });
                check(hostOf(page) === VAULT, `the passkey is asked for at ${pageName(hostOf(page), fileOf(page))}`);
                await press(page, "#cancel", "the vault page's way back");
            });
            await way('"Sign in with a key file" is offered and pressed', page, async () => {
                await page.waitForSelector("#below button", { timeout: STEP_MS });
                const offered = (await page.locator("#below button").allTextContents()).join(" / ");
                check(offered.includes("Sign in with a key file"), `offered: ${plain(offered)}`);
                await press(page, '#below button:has-text("Sign in with a key file")', '"Sign in with a key file"');
            });
            // A passkey is made for the visitor on the vault's page; then the key is asked for.
            await way("a passkey is made and the key is asked for", page, async () => {
                await page.waitForSelector("#import-key", { timeout: STEP_MS });
                await page.fill("#import-for", K);
            });
            let wentOn = false;
            await way(
                "the key is handed in and the tab comes to rest at Home",
                page,
                async () => {
                    await page.fill("#import-key", key);
                    // (The press arrived where the page has emptied the key's field: asked of the page as yes or no, the field's text is not read.)
                    await press(page, "#import-go", "the button that hands the key in", () =>
                        page.evaluate(() => {
                            const field = document.getElementById("import-key");
                            return !field || field.value === "";
                        }),
                    );
                    // Nothing is pressed until the tab is at Home, and still there a moment later. (What the chain and the
                    // plugins do from here is given its own time: it is no press's.)
                    const end = Date.now() + REST_MS;
                    let since = 0;
                    for (;;) {
                        if (hostOf(page) === HOME && !atEntering(page)) {
                            await page.waitForTimeout(400);
                            if (hostOf(page) === HOME && !atEntering(page)) break;
                        } else if (atEntering(page) && !wentOn && (await wordsOf(page, "on")) !== "") {
                            // An entering page that stopped, with its two ways on, the same a second later.
                            if (!since) since = Date.now();
                            else if (Date.now() - since >= 1000) {
                                // (Reached by the address the vault gave no request for: the key for Home did not come, and the walk goes on into Home without it.)
                                check(arrangement === "address", `the tab stopped on an entering page that waits for a press; ${await stood(page)}`);
                                await press(page, "#on", "the entering page's way on without the key");
                                wentOn = true;
                            }
                        } else since = 0;
                        check(Date.now() <= end, `the tab did not come to rest at Home within ${REST_MS / 1000} s once the key was handed in`);
                        await page.waitForTimeout(300);
                    }
                },
                { keyOnPage: true },
            );
            // (The sign-in page's document, where the key was pasted, is gone: the tab is on a page of another host.)
            await way("Home's dock names the account", page, () => page.waitForFunction((name) => window.__home?.account === name, K, { timeout: STEP_MS }));
            const made = soft.asked.filter((a) => a.op === "create" && a.ok).length;

            // Each app once, at its own address: its host holds the session from then on.
            const visits = [];
            for (const app of APPS) {
                const tab = await context.newPage();
                const began = Date.now();
                await tab.goto(`${origin(app)}/`, { waitUntil: "commit", timeout: T });
                let pressed = false;
                let last;
                let since = 0;
                for (;;) {
                    if (hostOf(tab) === `${app}.${root}` && !atEntering(tab) && heardBy(tab, app, ANSWERED, "before") > 0) break;
                    if (hostOf(tab) === SUPERVISOR && !pressed) {
                        // The sign-in page asks which account the app is to see.
                        const row = tab.locator(`#acct-list button:has-text("Continue as ${K}")`).first();
                        if (await row.isVisible().catch(() => false)) {
                            await press(tab, row, `${app}'s "Continue as <account>"`);
                            pressed = true;
                        }
                    } else if (hostOf(tab) === VAULT || atEntering(tab)) {
                        // A screen that waits for a press the walk does not make: the same at two looks a second apart.
                        const said = await stood(tab);
                        const waits = atEntering(tab) ? (await wordsOf(tab, "again")) !== "" : (await wordsOf(tab, "act")) !== "" && (await tab.locator("#busy:not([hidden])").count().catch(() => 1)) === 0;
                        if (!waits || said !== last) {
                            last = waits ? said : undefined;
                            since = Date.now();
                        } else if (Date.now() - since >= 1000) check(false, `${app}'s first visit stopped on a screen that waits for a press: ${said}`);
                    }
                    if (Date.now() - began > REST_MS) check(false, `${app}'s page was not drawn with an answer to a plugin call within ${REST_MS / 1000} s; ${await stood(tab)}`);
                    await tab.waitForTimeout(200);
                }
                visits.push(`${app} in ${Math.round((Date.now() - began) / 100) / 10} s${pressed ? ', "Continue as <account>" pressed' : ", nothing pressed"}`);
                await tab.close();
            }
            await page.close();
            check(context.pages().length === 0, `tabs still open: ${context.pages().length}`);

            // The one cookie, by its name.
            const before = await cookieNow();
            check(before.count === 1, `the browser held the client key's cookie ${before.count} time(s) before it was removed`);
            const earlier = postsOf("before");
            await context.clearCookies({ name: COOKIE });
            const after = await cookieNow();
            check(after.count === 0, `the client key's cookie is still there ${after.count} time(s) once removed`);
            stateSaid = `THE WAY IN'S ARRANGEMENT: ${ARRANGED[arrangement]}${wentOn ? "; the entering page stopped without the key for Home and the walk went on into Home" : ""}. Signed in by the key file (passkeys made: ${made}; ${pressesSaid()}); each app opened once and closed (${visits.join("; ")}); the client key's cookie stood once and is removed, nothing else is; posts of that cookie on the way: ${earlier.length} (${earlier.filter((p) => p.keep).length} asking to keep what stands)`;
        } catch (e) {
            line(n, false, STATE, `${arrangement ? `THE WAY IN'S ARRANGEMENT: ${ARRANGED[arrangement]}. ` : ""}${plain(String(e?.message ?? e), 2400)}`);
            return result;
        }
        line(n, true, STATE, stateSaid);
        result.walked = true;

        // ------------------------------------------------------------ together
        for (const app of APPS) R.tabs[app] = await context.newPage();
        R.phase = "together";
        R.t0 = Date.now();
        // Both addresses are asked for before either answer is awaited.
        const going = APPS.map((app) => R.tabs[app].goto(`${origin(app)}/`, { waitUntil: "commit", timeout: T }));
        const went = await Promise.allSettled(going);
        const rested = await rests();
        const where = await tabsSaid();
        told(n, "WHERE THE TABS STAND, TOGETHER", where.said);
        result.served = where.served;
        const first = phaseSaid("together");
        const shape = shapeOf(first.byTab);
        const ofCase = caseOf("together");
        told(n, "THE POSTS, TOGETHER", `${first.said}${rested ? "" : `. The tabs did not come to rest within ${ANSWER_MS / 1000} s`}${went.some((w) => w.status === "rejected") ? `. A tab's address was not reached: ${went.filter((w) => w.status === "rejected").map((w) => reason(w.reason)).join("; ")}` : ""}`);
        told(n, "THE SHAPE", shape);
        told(n, "A ROUND OF THE CASE", ofCase.said);
        if (HOLD_MS) told(n, "WHAT A HELD REQUEST CARRIED", carriedSaid("together"));
        result.ofCase = ofCase.is;
        result.wide = ofCase.wide;
        result.shape = shape.split(" (")[0];
        result.counts = first.counts;

        const h1 = startedSaid("together");
        result.failure = h1.failure;
        line(n, h1.ok, "H1 BOTH FRAMES STARTED: neither tab is told that the supervisor's start failed, and each app's page gets an answer to a plugin call", h1.said);

        const starts = APPS.filter((app) => first.byTab[app].length).map((app) => ({ app, start: startOf(first.byTab[app]) }));
        const on = new Set(starts.map((s) => s.start.on).filter(Boolean));
        const one = starts.length > 0 && starts.every((s) => s.start.on) && on.size === 1 ? [...on][0] : undefined;
        result.keys = on.size;
        line(n, one !== undefined, "H2 ONE KEY: every frame that posted starts on one and the same value", starts.length ? `${starts.map((s) => `${s.app}'s frame starts on ${startSaid(s.start)}`).join("; ")}; distinct values the frames start on: ${on.size}` : "no frame posted: the state the round is for was not there");

        const kept = await cookieNow();
        line(n, one !== undefined && kept.count === 1 && kept.on === one, "H3 THE BROWSER KEEPS IT: the cookie is there once, and holds the value the frames start on", `the cookie is there ${kept.count} time(s)${kept.count === 1 ? ` and holds ${kept.on}` : ""}; ${one !== undefined ? `the frames start on ${one}` : `there is no one value the frames start on${kept.on ? ` (${starts.filter((s) => s.start.on === kept.on).map((s) => `${s.app}'s frame`).join(" and ") || "no frame"} starts on what the cookie holds)` : ""}`}`);

        // ------------------------------------------------------------ again
        R.phase = "again";
        R.t0 = Date.now();
        const again = await Promise.allSettled(APPS.map((app) => R.tabs[app].reload({ waitUntil: "commit", timeout: T })));
        const restedAgain = await rests();
        told(n, "WHERE THE TABS STAND, LOADED AGAIN", (await tabsSaid()).said);
        const second = phaseSaid("again");
        told(n, "THE POSTS, LOADED AGAIN", `${second.said}${restedAgain ? "" : `. The tabs did not come to rest within ${ANSWER_MS / 1000} s`}${again.some((w) => w.status === "rejected") ? `. A tab was not loaded again: ${again.filter((w) => w.status === "rejected").map((w) => reason(w.reason)).join("; ")}` : ""}`);
        const h1Again = startedSaid("again");
        const startsAgain = APPS.filter((app) => second.byTab[app].length).map((app) => ({ app, start: startOf(second.byTab[app]) }));
        const answersAgain = postsOf("again").filter((p) => p.stood !== undefined);
        const keptAgain = await cookieNow();
        const same = kept.count === 1 && kept.on !== undefined && startsAgain.length > 0 && startsAgain.every((s) => s.start.on === kept.on) && answersAgain.every((p) => p.stood === true && p.answered === kept.on) && keptAgain.count === 1 && keptAgain.on === kept.on;
        line(
            n,
            same && h1Again.ok,
            "H4 LOADED AGAIN: every frame starts on the value the cookie held, every answer that says so says it stood, the cookie holds it still, and neither tab is told of a failed start",
            `the cookie held ${kept.on ?? "no one value"}; ${startsAgain.length ? startsAgain.map((s) => `${s.app}'s frame starts on ${startSaid(s.start)}`).join("; ") : "no frame posted"}; answers saying a value stood ${answersAgain.filter((p) => p.stood).length} of ${answersAgain.length} that say; the cookie is there ${keptAgain.count} time(s)${keptAgain.count === 1 ? ` and holds ${keptAgain.on}` : ""}; ${h1Again.said}`,
        );
        return result;
    } finally {
        await context.close().catch(() => {});
    }
};

/** Where the one who runs it gives the run a time (RUN_MS): no round begins after it. */
const RUN_MS = Number(process.env.RUN_MS ?? 0) || 0;
const began = Date.now();
for (let n = 1; n <= ROUNDS; n++) {
    if (RUN_MS && n > 1 && Date.now() - began > RUN_MS) {
        console.log(`told THE RUN: ${Math.round((Date.now() - began) / 1000)} s have passed, more than the ${Math.round(RUN_MS / 1000)} s after which no round begins; rounds ${n} to ${ROUNDS} are not walked`);
        break;
    }
    let result;
    try {
        result = await walkRound(n);
    } catch (e) {
        line(n, false, "THE ROUND: it is walked to its end", `it ended early: ${reason(e)}`);
        result = { round: n, walked: false };
    }
    rounds.push(result);
    if (n === 1 && !result.walked) {
        console.log("told THE RUN: the first round's state was not reached; the rounds after it are not walked");
        break;
    }
    if (result.walked && result.served === false) {
        console.log(`told THE RUN: in round ${n} a tab was not served its own app's page, so the state the rounds are for is not there; the rounds after it are not walked`);
        break;
    }
}
await browser.close().catch(() => {});
const walked = rounds.filter((r) => r.walked);
const ofCase = walked.filter((r) => r.ofCase);
console.log(`told THE ROUNDS: ${VISITOR ? "the state: a visitor nobody knows, nothing signed in, nothing pressed" : `the way in's arrangement: ${arrangement ? ARRANGED[arrangement] : "none found"}`}; walked ${walked.length} of ${ROUNDS}; rounds of the case, by the requests, ${ofCase.length} (said beside it, by the frames' times: ${walked.filter((r) => r.wide).length}); by round: ${rounds.map((r) => `${r.round}: ${r.walked ? `${r.ofCase ? "of the case" : "not of the case"}, ${r.shape}; ${r.counts}; distinct values the frames start on ${r.keys}; the start's failure sentence: ${r.failure ? `"${r.failure}"` : "none"}` : "not walked"}`).join(" | ")}`);
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

// A NEW PERSON GETS AN ACCOUNT THROUGH A SIGN-IN PROVIDER AND SIGNS IN AGAIN, in one browser, on a chain that runs
// already: nothing of the chain is started, stopped or asked here but through the pages. TWO PASSES:
//   PASS 1  through a STAND-IN PROVIDER that this program serves: she comes with no account, asks for one on the
//           sign-in page, is sent to the provider and back vouched for, is given an invitation, makes her account on
//           the invitation's page by its own button and a passkey, ends in Home as that account, signs out by Home's
//           menu, and signs in again by the row the sign-in page shows for her.
//   PASS 2  through the sign-up service's built-in stand-in ("Development sign-in (no identity check)"), on a chain
//           that was opened with it, by the invitation's other road: "Other options", and the account's secret key
//           typed in place of a passkey.
//
//   node step-one-new-person.mjs <the network's host> <its https port>
//     PASS=1|2|both     which passes are walked (default both)
//     DEV_PROVIDER=0|1  how the chain was opened: 1 with the built-in stand-in, 0 without. It is said by whoever
//                       runs this, because the walk holds that the first page offers the built-in stand-in only
//                       where the chain was opened with it. PASS 2 needs 1.
//     PROVIDER_CA       the folder of the CA the node trusts for what it asks of others (ca.pem, ca.key). The
//                       stand-in's certificate is made under it, in the run folder. (Pass 1.)
//     PROVIDER_SECRET   the file of the provider's client secret, as it was set in the node's vault. (Pass 1.)
//     PROVIDER_PORT     the stand-in's port (default 8641); its host is provider-standin.localhost, its client id
//                       standin-walk: what the chain's sign-up service was pointed at.
//     PLANTS=1          the wrong-expectation lines (below)
//     CHAIN_TRUST       machine (default): the browser takes the chain's certificate as the machine's own trust does,
//                       because that is what a person's browser does: the walk's first act is one visit of Home's
//                       address, and a certificate the browser refuses ends the walk there, before any line, as no
//                       result. (Whoever runs this asks the same of the address first with one plain request by a
//                       tool that uses the machine's trust.) unchecked: certificate errors are ignored; taken only
//                       for a host under .localhost (a chain no other machine reaches), and said in the first line
//                       and the last but one.
//     SHOTS             a folder for pictures; without it none is taken
//     PLAYWRIGHT_CORE   a directory that holds node_modules/playwright-core
//     CHROME            the browser's program, where it is not the one Playwright keeps
// The browser is Chromium, headless, with its own checks as a person's browser has them. The walk has no terminal part.
//
// THE STAND-IN PROVIDER is an https server of this program on this machine's own addresses: GET /authorize answers
// 302 back to the client's redirect_uri with a code and the state; POST /token answers an access token for a code it
// gave; GET /user answers {id, login} for a token it gave. IT REFUSES AS A PROVIDER REFUSES, and gives no token then:
// /authorize for a client id it does not know, a way back that is not the sign-up service's callback, or anything
// asked for but a code (400, on a page of its own: the browser is sent nowhere); /token for a client id it does not
// know or a secret that is not the one set (401 invalid_client), for a grant it does not give (400
// unsupported_grant_type), and for a code it did not give, another redirect_uri or a verifier that does not fit
// (400 invalid_grant). What it refused for is kept by name. Its certificate is made for this run under PROVIDER_CA
// (openssl), and the browser is told that certificate's public key and no other: nothing is added to a trust store.
// THE CLIENT SECRET IS KEPT AS A DIGEST ONLY: the file is read once, its SHA-256 is taken (of the text as the file
// holds it, and of it without a final line end), and the text is dropped. What the node presents at /token is
// compared by digest; a line says whether it was the one set, and its length. OF WHAT IT WAS ASKED the stand-in keeps
// the method, the path, the NAMES of a form's or a query's members, the client id, and what it judged; never the
// body of /token, never an Authorization header, never a code, a state or a token.
//
// ONE VISITOR OF EACH ROAD. <A> (pass 1) HAS A PASSKEY DEVICE, in the form the tree's walks give it (Home ui
// e2e/arrive.mjs `passkeys`): it gives a secret, keeps the passkey itself, verifies its person and answers by itself.
// A virtual device is one page's, so the window the invitation's page opens is given its own as it opens; where the
// vault's page asked before the window had it, the page offers its own press, which is pressed and told. A passkey
// opens its account only in the window it was made in: she signs in again in that window. <B> (pass 2) HAS NO DEVICE:
// the account's secret key, typed on the vault's own page, stands where a passkey would. That key is made here for
// the run, is said to the output guard before it is used (secret-on-page.mjs), and is printed nowhere. While the
// vault's window can hold it no picture is taken of that window, and a failure reads only named elements there, none
// of which is a field.
//
// THE LINES, each its own line, "ok" where it held and "FAIL" where it did not. A LINE THAT DOES NOT HOLD ENDS
// NOTHING: the walk goes on with every line it can still reach, and a line whose ground did not hold says so and is
// counted as not held. THE GATE LINES are counted apart, by pass:
//   S1   [GATE 1]  a visitor with no account reaches the way in from the sign-in page: "Create an account" under
//                  "New here?", and pressed, the sign-up service's first page
//   S2   [GATE 1]  that page offers the provider named `github`
//   S3   [GATE 1]  the browser is sent to the stand-in and back: one /authorize with the client id, a state and the
//                  sign-up service's own callback, and the tab passes that callback
//   S4   [GATE 1]  the node asked /token once, with the client id and the secret that was set, and /user once.
//                  Refused, it says what for and what the page shows her then, and S5 to S7 are not reached.
//   S5   [GATE 1]  an invitation is hers: the tab rests on an invitation's own page, whose name field is open
//   S6   [GATE 1]  the invitation's page makes her account: a name, "Create passkey", a passkey of her device in the
//                  vault's window, and that window comes to rest at Home
//   S7   [GATE 1]  Home is hers: its dock and its session name the account
//   S12g [GATE 1]  she signs out by Home's menu and in again by her row: the question comes, the list has exactly
//                  one row that names her, and pressed, Home's dock and session name her again
//   S8             the built-in stand-in is on the first page exactly where the chain was opened with it
//   S9             what the invitation's page shows of what it gives: no "Favor by", and no favor with an amount
//   S10            begun at the first page's own address: a visitor who comes back from the provider with a state
//                  nobody gave is refused in words
//   S13            in between, after the question's press and before her row's: Home's dock names nobody and Home's
//                  session does not name her
//   S11            begun at the first page's own address: a second visitor the provider vouches for with the SAME id
//                  is given no invitation
//   D1   [GATE 2]  the first page offers the built-in stand-in, under its own label
//   D2   [GATE 2]  one visitor through it is given an invitation, makes an account by the typed key and ends in Home
//                  as it
//
// A STEP A PERSON HAS A CONTROL FOR IS NOT REPLACED BY A TYPED ADDRESS. Where Home's menu takes no press in 10 s, or
// Home's "Sign in" does not lead to the list, the line is a FAIL there and says what is in front; it then goes on by
// the address to learn the rest, and everything after is told, not held.
//
// PLANTS=1: after EVERY line has held, its own check is made once more over the same reading with an expectation
// that is wrong, and must fail there: "red as planted". One that holds is said as that, and the walk is not green.
//
// TOLD AFTER A LINE, never held: every answer of 400 or more from a host of the network or from the stand-in, by
// method, page and status; how many requests failed outright; what the stand-in was asked, by path and count; where
// a line says so, cookies BY NAME, the passkey requests a person was shown and the page that made each, the screens
// of the vault's window in order, and the road taken where two exist. No body is read, no header or cookie's value
// is printed, nothing of an address's query or of what follows its `#`.
//
// WHAT A LINE PRINTS: the accounts are written <A> and <B>, the network <network>, the stand-in <provider>, any other
// account @<account>, a long run of letters and digits as that; a picture by its file's name alone. THE LAST LINE
// says which half of "offered only where the chain was opened with it" this chain could show.
import { execFileSync } from "node:child_process";
import { X509Certificate, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { newPersonSteps, newSecretKey } from "./new-person-steps.mjs";
import { secretLines } from "./secret-on-page.mjs";

// ------------------------------------------------------------ what the run was told
const stop = (why) => {
    console.error(`step-one-new-person.mjs: ${why} Nothing was walked.`);
    process.exit(2);
};
const [hostGiven, portGiven, ...more] = process.argv.slice(2);
if (!hostGiven || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(hostGiven) || !/^\d+$/.test(portGiven ?? "") || more.length)
    stop("usage: node step-one-new-person.mjs <the network's host> <its https port> (there is no default: a default would be somebody's chain).");
const PASS = process.env.PASS ?? "both";
if (!["1", "2", "both"].includes(PASS)) stop(`PASS is ${JSON.stringify(PASS)}: it is 1, 2 or both.`);
const PASS1 = PASS !== "2";
const PASS2 = PASS !== "1";
if (!["0", "1"].includes(process.env.DEV_PROVIDER ?? "")) stop("DEV_PROVIDER says how the chain was opened: 1 with the built-in stand-in, 0 without.");
const DEV = process.env.DEV_PROVIDER === "1";
if (PASS2 && !DEV) stop("pass 2 walks the built-in stand-in, which this chain was not opened with (DEV_PROVIDER=0).");
if (!["0", "1", undefined].includes(process.env.PLANTS)) stop(`PLANTS is ${JSON.stringify(process.env.PLANTS)}: it is 1 for the wrong-expectation lines, or left out.`);
const PLANTS = process.env.PLANTS === "1";
const TRUST = process.env.CHAIN_TRUST ?? "machine";
if (!["machine", "unchecked"].includes(TRUST)) stop(`CHAIN_TRUST is ${JSON.stringify(TRUST)}: it is machine or unchecked.`);
const UNCHECKED = TRUST === "unchecked";
if (UNCHECKED && hostGiven !== "localhost" && !hostGiven.endsWith(".localhost")) stop("CHAIN_TRUST=unchecked is taken only for a host under .localhost.");
const PROVIDER_PORT = process.env.PROVIDER_PORT ?? "8641";
const CA = process.env.PROVIDER_CA;
const SECRET_FILE = process.env.PROVIDER_SECRET;
if (PASS1) {
    if (!/^\d+$/.test(PROVIDER_PORT) || PROVIDER_PORT === portGiven) stop("PROVIDER_PORT is the stand-in's port, and not the chain's.");
    if (!CA || !fs.existsSync(path.join(CA, "ca.pem")) || !fs.existsSync(path.join(CA, "ca.key"))) stop("PROVIDER_CA names the folder of the CA the node trusts (ca.pem, ca.key).");
    if (!SECRET_FILE || !fs.statSync(SECRET_FILE, { throwIfNoEntry: false })?.isFile()) stop("PROVIDER_SECRET names the file of the provider's client secret.");
}
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const S = "https";
const T = 30000;
const root = `${hostGiven}:${portGiven}`;
const NETWORK = hostGiven;
const DOCK = "home";
const HOME = `home.${root}`;
const SUPERVISOR = `supervisor.${root}`;
const VAULT = `vault.${root}`;
const SIGNUP = `x-signup.${root}`;
const INVITE = `invite.${root}`;
const PROVIDER_HOST = "provider-standin.localhost";
const PROVIDER = `${PROVIDER_HOST}:${PROVIDER_PORT}`;
const CLIENT_ID = "standin-walk";
const ENTER = "/common/enter";
/** The sign-in page's addresses, as the shared library writes them for the dock (common-lib src/account.ts `signInPage`, `links.signOut`). */
const SIGN_IN_PAGE = `${S}://${SUPERVISOR}/sign-in.html`;
const questionAt = `${SIGN_IN_PAGE}?${new URLSearchParams({ step: "account", intent: "guest", app: DOCK, path: "/", asked: "1" })}`;
const listAt = `${SIGN_IN_PAGE}?${new URLSearchParams({ step: "account", app: DOCK, path: "/", asked: "1" })}`;
/** The pages' own words (XSignup ui src/how.js, src/common.js; XSignup.cpp; Supervisor ui src/sign-in/new-here.ts). The invitation's and the vault's presses are the shared steps' (new-person-steps.mjs). */
const CREATE = "Create an account";
const DEV_LABEL = "Development sign-in (no identity check)";
const WRONG_STATE = "That sign-in did not complete. Try again.";
const HAS_ACCOUNT = 'That sign-in has an account already. Log in with its username. If its passkey is gone, enter the username and choose "Recover it".';
const HAS_ACCOUNT_AT_INVITE = "That sign-in has the account ";
const DOCK_MS = 30000;

// ------------------------------------------------------------ the keys and the names of the run
// WHAT THIS PROCESS WRITES HOLDS NO KEY THE WALK TYPES (secret-on-page.mjs `secretLines`): both of its streams are put
// behind the guard before anything else is written.
const lines = secretLines();
lines.guard(process);
// (The kinds of an account's name: the tree's own file, which asks the tree's account coder. Where it does not load
// there is no result: no line can say whom a page names.)
const { isHashed, numberText } = await import("../../../Tokens/ui/e2e/names.mjs").catch(() => stop("NO RESULT: the file that tells the kind of an account's name (Tokens ui e2e/names.mjs) did not load."));
const some = (from, n) => Array.from({ length: n }, () => from[Math.floor(Math.random() * from.length)]).join("");
/**
 * A name for the run: a letter, six letters and two digits (the invitation's page takes 8 or more characters, and a
 * name with a digit is one nobody pays for), of the kind whose number reads back as the name where one is found.
 */
const drawName = (first) => {
    let name = "";
    for (let i = 0; i < 2000; i++) {
        name = `${first}${some("abcdefghijklmnopqrstuvwxyz", 6)}${some("0123456789", 2)}`;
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
/** The kind of a name, for the first line: its number reads back as the name, or is a hash of it. */
const kindOf = (name) => (numberOf(name) === name ? "its number reads as the name" : "its number is a hash of the name");
const A = drawName("s");
const B = drawName("d");
const keyB = newSecretKey();
lines.say(keyB);
/** What a line never writes as it is, each with what stands in its place: the run's accounts and the handles the stand-in gives. */
const HIDDEN = [
    [A, "<A>"],
    [B, "<B>"],
];

// ------------------------------------------------------------ words for a line
const plain = (text, most = 200) => {
    let out = String(text ?? "")
        .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
    for (const [what, as] of [...HIDDEN, [PROVIDER, "<provider>"], [PROVIDER_HOST, "<provider>"], [root, "<network>"], [NETWORK, "<network>"]]) out = out.split(what).join(as);
    return out
        .replace(/@[a-z][a-z0-9-]{2,23}/g, "@<account>")
        .replace(/[0-9A-Za-z+/=_-]{40,}/g, "<a long value>")
        .slice(0, most);
};
// THE STEPS OF HER ROAD THAT ANOTHER WALK TAKES TOO are one copy, beside this file (new-person-steps.mjs): how a page
// is named and read, the waits, the passkey device, and what a person presses from the sign-up service's first page
// to the account made on the invitation's page.
const { BY_PASSKEY, BY_KEY, VAULT_PRESSES, check, hostOf, fileOf, pageName, place, atHome, shows, until, atRest, wordsOf, rawOf, giveDevice, sessionAt, homeShows, waysRead, firstPageRead, firstPageByAddress, pressWay, invitationRead, typeKey, makeAccount } = newPersonSteps({
    root,
    plain,
    say: lines.say,
    provider: PROVIDER,
});
const reason =(e) => plain(String(e?.message ?? e).split("\n")[0], 300);
const quoted = (list) => list.map((one) => `"${plain(one, 120)}"`).join(", ") || "nothing";
/** Whom a page names, against the account `who`: "the account", "nobody", or "another name". (The node writes an account as the text of its number.) */
const names = (said, who) => (typeof said === "string" && said !== "" && (said === who || said === numberOf(who)) ? "the account" : said === undefined || said === null || said === "" ? "nobody" : "another name");
/**
 * A failure that says more than its words: `said` is "stood" where the words say what the page shows already, and
 * "then" where they are about an earlier reading (the page as it stands now says nothing of it).
 */
const fail = (message, said) => Object.assign(new Error(message), { said });
const ours = (host) => host === root || host.endsWith(`.${root}`);
const roadSaid = (steps) => steps.map((step) => `${plain(pageName(step.host, step.file), 60)} ${step.status}`).join(" > ") || "nowhere";
/** The tab at rest, wherever: the same address at looks a second and a half apart, its document loaded. `ms` at most. */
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

// ------------------------------------------------------------ the run folder, and the stand-in provider
/** Everything this program makes on disk but pictures: made here, removed here on any end the process can act at. */
const RUN_PREFIX = path.join(os.tmpdir(), "step-one-");
const runDir = fs.mkdtempSync(RUN_PREFIX);
process.on("exit", () => {
    if (runDir.startsWith(RUN_PREFIX)) fs.rmSync(runDir, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(1));

const digest = (text) => createHash("sha256").update(text).digest();
const sameDigest = (a, b) => a.length === b.length && timingSafeEqual(a, b);
/** The client secret, AS DIGESTS: of the file's text, and of it without a final line end where it has one. The text is not kept. */
const secretSet = () => {
    const raw = fs.readFileSync(SECRET_FILE);
    const text = raw.toString("utf8");
    const cut = text.replace(/\r?\n$/, "");
    const forms = [{ as: "as the file holds it", digest: digest(text) }];
    if (cut !== text) forms.push({ as: "as the file's text without its final line end", digest: digest(cut) });
    raw.fill(0);
    return { forms, length: cut.length, lineEnd: cut !== text };
};
/**
 * A certificate for the stand-in's host under the CA, made in the run folder (XAdmin ui e2e/production-walk.mjs
 * `makeCertificate`: signed with SHA-256 by name). Gives its files, and what tells the browser its public key.
 */
const mintLeaf = () => {
    const at = (name) => path.join(runDir, name);
    fs.writeFileSync(
        at("tls.cnf"),
        `[req]\ndistinguished_name = dn\nprompt = no\n[dn]\nCN = ${PROVIDER_HOST}\n[v3_leaf]\nbasicConstraints = critical, CA:FALSE\nkeyUsage = critical, digitalSignature\nextendedKeyUsage = serverAuth\nsubjectAltName = DNS:${PROVIDER_HOST}\nauthorityKeyIdentifier = keyid\n`,
    );
    // (What openssl says is not passed on, and a step that fails is named by what it makes: its command names folders.)
    const ssl = (makes, args) => {
        try {
            execFileSync("openssl", args, { stdio: "ignore" });
        } catch {
            throw new Error(`openssl did not make ${makes}`);
        }
    };
    ssl("the certificate's key", ["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", at("tls.key")]);
    fs.chmodSync(at("tls.key"), 0o600);
    ssl("the certificate's request", ["req", "-new", "-key", at("tls.key"), "-config", at("tls.cnf"), "-out", at("tls.csr")]);
    ssl("the certificate under the CA", ["x509", "-req", "-sha256", "-in", at("tls.csr"), "-CA", path.join(CA, "ca.pem"), "-CAkey", path.join(CA, "ca.key"), "-CAserial", at("tls.srl"), "-CAcreateserial", "-days", "30", "-extfile", at("tls.cnf"), "-extensions", "v3_leaf", "-out", at("tls.leaf.pem")]);
    const leaf = fs.readFileSync(at("tls.leaf.pem"), "utf8");
    const spki = new X509Certificate(leaf).publicKey.export({ type: "spki", format: "der" });
    // (What the stand-in presents is its certificate and the CA's after it: a client that has the CA checks with it.)
    return { key: fs.readFileSync(at("tls.key")), cert: leaf + fs.readFileSync(path.join(CA, "ca.pem"), "utf8"), pin: `--ignore-certificate-errors-spki-list=${createHash("sha256").update(spki).digest("base64")}` };
};

/** The stand-in: what it was asked (as the head of this file says), how it answers the next /authorize, and whom it vouches for next. */
const provider = { asked: [], how: "grant", next: undefined, codes: new Map(), tokens: new Map(), servers: [], listens: [], secret: undefined };
/** An identity the stand-in vouches for: an id made for the run (another run on the same chain is another person), and a handle. */
const identity = () => {
    const who = { id: 100000000 + Math.floor(Math.random() * 900000000), login: `standin-${some("abcdefghijklmnopqrstuvwxyz", 6)}` };
    HIDDEN.push([who.login, "<handle>"], [String(who.id), "<id>"]);
    return who;
};
const authorize = (url, said, answer) => {
    const q = url.searchParams;
    let back;
    try {
        back = new URL(q.get("redirect_uri") ?? "");
    } catch {
        back = undefined;
    }
    Object.assign(said, {
        names: [...new Set(q.keys())].sort(),
        clientId: (q.get("client_id") ?? "").slice(0, 64),
        responseType: (q.get("response_type") ?? "").slice(0, 24),
        scope: (q.get("scope") ?? "").slice(0, 64),
        state: (q.get("state") ?? "").length,
        challenge: (q.get("code_challenge") ?? "").length > 0,
        back: back ? { host: back.host, file: back.pathname } : undefined,
        how: provider.how,
        refused: "",
    });
    // (A provider that does not know the client, or the address it is to send the browser back to, sends the browser
    // nowhere: it says so on a page of its own.)
    const refuse = (what, words) => {
        said.refused = what;
        return answer(400, words);
    };
    if (q.get("client_id") !== CLIENT_ID) return refuse("the client id", "The stand-in does not know this client.");
    if (!back || back.protocol !== "https:" || back.host !== SIGNUP || back.pathname !== "/oauth/callback") return refuse("redirect_uri", "The stand-in does not send a browser back to this address.");
    if (q.get("response_type") !== "code") return refuse("response_type", "The stand-in gives a code and nothing else.");
    const code = `code-${randomBytes(12).toString("hex")}`;
    provider.codes.set(code, { who: provider.next, challenge: q.get("code_challenge") ?? "", redirect: q.get("redirect_uri") });
    back.searchParams.set("code", code);
    back.searchParams.set("state", provider.how === "wrong-state" ? randomBytes(16).toString("base64url") : (q.get("state") ?? ""));
    return answer(302, "", { Location: back.toString() });
};
const token = (req, body, said, answer) => {
    const form = new URLSearchParams(body.toString("utf8"));
    let clientId = form.get("client_id") ?? "";
    let presented = form.get("client_secret");
    let by = presented === null ? "not at all" : "in the form";
    const basic = /^Basic (.+)$/i.exec(req.headers.authorization ?? "")?.[1];
    if (presented === null && basic) {
        const text = Buffer.from(basic, "base64").toString("utf8");
        const colon = text.indexOf(":");
        if (colon >= 0) {
            clientId = text.slice(0, colon);
            presented = text.slice(colon + 1);
            by = "in an Authorization header";
        }
    }
    const given = presented === null ? undefined : digest(presented);
    const match = given ? provider.secret.forms.find((one) => sameDigest(one.digest, given)) : undefined;
    const code = form.get("code") ?? "";
    const kept = provider.codes.get(code);
    // (A code that was given with a challenge is redeemed only with the verifier the challenge was made of.)
    const fits = !kept ? false : kept.challenge === "" ? true : createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url") === kept.challenge;
    Object.assign(said, {
        names: [...new Set(form.keys())].sort(),
        clientId: clientId.slice(0, 64),
        grant: (form.get("grant_type") ?? "").slice(0, 40),
        secret: { by, length: presented === null ? 0 : presented.length, set: !!match, as: match?.as ?? "" },
        code: kept ? "one it gave" : "none it gave",
        verifier: !kept ? "not judged" : kept.challenge === "" ? "was not needed (no challenge came with the code's asking)" : fits ? "fits the challenge" : "does not fit the challenge",
        redirect: !kept ? "not judged" : form.get("redirect_uri") === kept.redirect ? "the same" : "another",
        refused: "",
        error: "",
    });
    // (Refused as a provider refuses: the client first, then what it asks. A code that was asked for wrongly is spent.)
    const refuse = (status, error, what) => {
        said.refused = what;
        said.error = error;
        if (kept) provider.codes.delete(code);
        return answer(status, { error }, status === 401 && by === "in an Authorization header" ? { "WWW-Authenticate": 'Basic realm="stand-in"' } : {});
    };
    if (clientId !== CLIENT_ID) return refuse(401, "invalid_client", "the client id");
    if (!match) return refuse(401, "invalid_client", "the secret");
    if ((form.get("grant_type") ?? "") !== "authorization_code") return refuse(400, "unsupported_grant_type", "grant_type");
    if (!kept) return refuse(400, "invalid_grant", "the code");
    if (form.get("redirect_uri") !== kept.redirect) return refuse(400, "invalid_grant", "redirect_uri");
    if (!fits) return refuse(400, "invalid_grant", "code_verifier");
    provider.codes.delete(code);
    const access = `token-${randomBytes(16).toString("hex")}`;
    provider.tokens.set(access, kept.who);
    return answer(200, { access_token: access, token_type: "bearer", scope: "read:user" });
};
const user = (req, said, answer) => {
    const bearer = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "")?.[1];
    const who = bearer ? provider.tokens.get(bearer) : undefined;
    said.bearer = !bearer ? "none" : who ? "one it gave" : "none it gave";
    if (!who) return answer(401, { message: "Bad credentials" });
    return answer(200, { id: who.id, login: who.login });
};
const answerProvider = (req, res) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
        size += chunk.length;
        if (size <= 65536) chunks.push(chunk);
    });
    req.on("end", () => {
        const url = new URL(req.url, `https://${PROVIDER_HOST}`);
        const said = { method: req.method, path: url.pathname };
        const answer = (status, body, headers = {}) => {
            said.status = status;
            provider.asked.push(said);
            const text = typeof body === "string" ? body : JSON.stringify(body);
            res.writeHead(status, { "Content-Type": typeof body === "string" ? "text/plain" : "application/json", "Content-Length": Buffer.byteLength(text), "Cache-Control": "no-store", ...headers });
            res.end(text);
        };
        try {
            if (req.method === "GET" && url.pathname === "/authorize") return authorize(url, said, answer);
            if (req.method === "POST" && url.pathname === "/token") return token(req, Buffer.concat(chunks), said, answer);
            if (req.method === "GET" && url.pathname === "/user") return user(req, said, answer);
            return answer(404, "no such address");
        } catch {
            // (Nothing of what was sent is repeated, here or in a line.)
            return answer(500, "the stand-in could not answer");
        }
    });
};
/** The stand-in listens on this machine's own two addresses: 127.0.0.1 (needed), and ::1 where the machine has it (a name under .localhost may be found at either). */
const startProvider = async () => {
    let leaf;
    try {
        provider.secret = secretSet();
    } catch {
        stop("the file PROVIDER_SECRET names could not be read.");
    }
    try {
        leaf = mintLeaf();
    } catch (e) {
        stop(`the stand-in's certificate was not made under PROVIDER_CA: ${String(e?.message ?? e).split("\n")[0].slice(0, 80)}.`);
    }
    const listen = (address) =>
        new Promise((resolve) => {
            const server = https.createServer({ key: leaf.key, cert: leaf.cert }, answerProvider);
            server.once("error", (e) => resolve({ address, error: String(e.code ?? e.message) }));
            server.listen(Number(PROVIDER_PORT), address, () => {
                provider.servers.push(server);
                resolve({ address });
            });
        });
    provider.listens = [await listen("127.0.0.1"), await listen("::1")];
    if (provider.listens[0].error) stop(`the stand-in could not listen on 127.0.0.1 at its port (${provider.listens[0].error}).`);
    return leaf.pin;
};
const askedSince = (mark) => provider.asked.slice(mark);
/** How often the node asked the stand-in's /token and /user since `mark`, and whether a token was given, in words. */
const nodeAskedSaid = (mark) => {
    const asked = askedSince(mark);
    const tokens = asked.filter((one) => one.path === "/token");
    return `the node asked /token ${tokens.length} time(s)${tokens.some((one) => one.status !== 200) ? ` (refused for: ${tokens.filter((one) => one.status !== 200).map((one) => one.refused || "a reason it did not name").join(", ")})` : ""} and /user ${asked.filter((one) => one.path === "/user").length} time(s) for her`;
};
/** What the stand-in was asked since `mark`, by path and count, for a told line. */
const providerSaid = (mark) => {
    const by = new Map();
    for (const one of askedSince(mark)) by.set(`${one.method} ${one.path}`, [...(by.get(`${one.method} ${one.path}`) ?? []), one.status]);
    return `the stand-in was asked: ${[...by].map(([what, statuses]) => `${plain(what, 40)} ${statuses.length} (answered ${statuses.join(", ")})`).join("; ") || "nothing"}`;
};

// ------------------------------------------------------------ the browser, and a visitor
const pin = PASS1 ? await startProvider() : undefined;
const { chromium } = createRequire(process.env.PLAYWRIGHT_CORE ? path.join(process.env.PLAYWRIGHT_CORE, "/") : import.meta.url)("playwright-core");
const exe = process.env.CHROME ?? path.join(os.homedir(), "Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64", "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
const browser = await chromium.launch({ executablePath: exe, headless: true, ...(pin ? { args: [pin] } : {}) });
/** An ear: what it throws ends nothing. */
const ear = (hear) => (heard) =>
    void Promise.resolve()
        .then(() => hear(heard))
        .catch(() => undefined);
/**
 * ONE VISITOR: a browser profile of their own; with `device`, a passkey device for their tab (the shared steps' `giveDevice`). Listened to: every
 * answer of 400 or more from the network's hosts and the stand-in (method, host, file, status), every request to them
 * that failed outright, the tab's own road through them (host, file, status of each navigation's answers), and every
 * passkey request a page makes (which of the two, the page that makes it, and whether it is a silent look, which
 * shows a person nothing). No body is read.
 */
const visitor = async (label, device = false) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, ignoreHTTPSErrors: UNCHECKED });
    const p = { label, device, context, page: undefined, log: [], heard: { refused: [], failed: [] }, road: [], passkeys: [], marked: false };
    await context.exposeBinding("__walkPasskeyAsked", (_source, said) => {
        try {
            p.passkeys.push(JSON.parse(said));
        } catch {
            // (Not what the ear below sends: not counted.)
        }
    });
    await context.addInitScript(() => {
        if (!navigator.credentials) return;
        const where = Object.getPrototypeOf(navigator.credentials);
        if (where.__walkEars) return;
        where.__walkEars = true;
        for (const op of ["get", "create"]) {
            const real = where[op];
            where[op] = function (options) {
                if (options && options.publicKey) window.__walkPasskeyAsked?.(JSON.stringify({ op, host: location.host, file: location.pathname, top: window.top === window, silent: options.uiMode === "immediate" }));
                return real.call(this, options);
            };
        }
    });
    context.on("page", (page) => {
        page.on("console", (m) => p.log.push(`[console.${m.type()}] ${m.text().slice(0, 300)}`));
        page.on("pageerror", (e) => p.log.push(`[pageerror] ${e.message.slice(0, 300)}`));
    });
    context.on("response", ear((answer) => {
        const to = new URL(answer.url());
        if (!ours(to.host) && to.host !== PROVIDER) return;
        const request = answer.request();
        if (answer.status() >= 400) p.heard.refused.push({ method: request.method(), host: to.host, file: to.pathname, status: answer.status() });
        if (!request.isNavigationRequest()) return;
        // (A window's first navigation is asked before its frame is made: that one is a window's own, and no frame's.)
        let top = true;
        try {
            top = request.frame().parentFrame() === null;
        } catch {
            top = true;
        }
        if (top) p.road.push({ host: to.host, file: to.pathname, status: answer.status() });
    }));
    context.on("requestfailed", ear((r) => {
        const to = new URL(r.url());
        if (ours(to.host) || to.host === PROVIDER) p.heard.failed.push({ why: r.failure()?.errorText ?? "no reason given" });
    }));
    p.page = await context.newPage();
    if (device) await giveDevice(p, p.page);
    return p;
};
/** Passkey requests, for a line: those a person is shown, each by what it asks and the page that asks it; and how many silent looks. */
const passkeysSaid = (list) => {
    const shown = list.filter((one) => !one.silent);
    const silent = list.length - shown.length;
    return `${shown.length}${shown.length ? ` (${shown.map((one) => `${one.op === "create" ? "to make a passkey" : "to use one"}, asked by ${plain(pageName(String(one.host), String(one.file)), 60)}${one.top ? "" : " in a frame"}`).join("; ")})` : ""}${silent ? `, and ${silent} silent look(s), which show a person nothing` : ""}`;
};
const markOf = (p) => ({ refused: p.heard.refused.length, failed: p.heard.failed.length, asked: provider.asked.length });
/** What the node and the stand-in answered the browser since `since`, and what the stand-in was asked, for a told line. */
const nodeSaid = (p, since) => {
    const refused = p.heard.refused.slice(since.refused);
    const failed = p.heard.failed.slice(since.failed);
    const kinds = new Map();
    for (const one of failed) kinds.set(one.why, (kinds.get(one.why) ?? 0) + 1);
    return `answers of 400 or more to the browser: ${refused.length}${refused.length ? ` [${refused.slice(0, 10).map((one) => `${one.method} ${plain(pageName(one.host, one.file), 80)}: ${one.status}`).join(" | ")}${refused.length > 10 ? " | and more" : ""}]` : ""}; requests that failed outright: ${failed.length}${failed.length ? ` (${[...kinds].slice(0, 4).map(([why, n]) => `${plain(why, 40)}: ${n}`).join(", ")})` : ""}${PASS1 ? `; ${providerSaid(since.asked)}` : ""}`;
};
/** The cookies the browser holds for the hosts a sign-up passes, each BY NAME (a name made from a hash is written without it): no value is read into a line. */
const cookiesSaid = async (p) => {
    const said = [];
    for (const first of [DOCK, "supervisor", "x-signup", "invite", "vault"]) {
        const held = await p.context.cookies(`${S}://${first}.${root}/`).catch(() => []);
        said.push(`${first}: ${[...new Set(held.map((cookie) => cookie.name.replace(/^(__Host-SIGNUP-(?:T-)?)[0-9a-f]+$/, "$1<mark>")))].sort().join(", ") || "none"}`);
    }
    return `cookies by name: ${said.join("; ")}`;
};
const sessionSaid =(session, who) => (session.unread ? "a session that could not be read" : names(session.sub, who));

// ------------------------------------------------------------ what stands on a page
/** A picture, by its file's name alone; none of a window that can hold a key, and none where no folder was named. */
let shot = 0;
const picture = async (p, name) => {
    if (!SHOTS) return "none (SHOTS names no folder)";
    if (p.marked) return "none (a key can be on this window's page)";
    const file = `${String(++shot).padStart(2, "0")}-${name}.png`;
    return p.page.screenshot({ path: path.join(SHOTS, file), fullPage: true }).then(
        () => file,
        () => "none (the picture could not be taken)",
    );
};
/**
 * WHAT A PERSON HAS IN FRONT OF A CONTROL THAT TAKES NO PRESS: that the control is not drawn; or what is drawn over
 * its middle, by its tag, its id and its words; or that nothing is over it.
 */
const inFront = (page, selector) =>
    page
        .evaluate((sel) => {
            const el = document.querySelector(sel);
            const box = el?.getBoundingClientRect();
            if (!el || !box || box.width === 0 || box.height === 0) return { drawn: false };
            const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
            if (!top || top === el || el.contains(top)) return { drawn: true, covered: false, off: el.disabled === true };
            let named = top;
            while (!named.id && named.parentElement && named.parentElement !== document.body) named = named.parentElement;
            const frame = top.tagName === "IFRAME";
            return { drawn: true, covered: true, frame, what: `${named.tagName.toLowerCase()}${named.id ? `#${named.id}` : ""}`, words: frame ? "" : (named.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 400) };
        }, selector)
        .then(
            (seen) => (!seen.drawn ? "the control is not drawn" : !seen.covered ? `nothing is drawn over it${seen.off ? ", and it is off" : ""}` : `over it is drawn ${plain(seen.what, 60)}${seen.frame ? " (a frame)" : ""}${seen.words ? `, which says "${plain(seen.words, 300)}"` : ""}`),
            () => "what is in front could not be read",
        );
/** The elements the pages of a sign-up say a thing with: a title, a line under it, a notice. None is a field, and none holds a key. */
const SAID_WITH = ["#title", "#host", "#lede", "#notice", "#start-said", "#acct-title", "#acct-notice", "#leave-title", "#leave-detail", "#leave-go", "#working-title", "#refused-title", "#act", "#sk-why", "#invite h1", "#invite p.lede", "#handle-says", "#invite p.alert"];
/**
 * WHERE THE TAB STANDS AND WHAT ITS PAGE SAYS, for a line that did not hold. At Home: whom its dock names and what is
 * in front. On every other page of the network: the words of the elements those pages say a thing with, of no field.
 * Anywhere else: where, and nothing of the page.
 */
const stood = async (p) => {
    const page = p.page;
    const where = `the tab stands at ${place(page)}`;
    if (atHome(page) && !p.marked) {
        const h = await homeShows(page);
        if (!h) return `${where}; Home's page could not be asked`;
        return `${where}; Home's dock names ${h.account ? "somebody" : "nobody"}${h.welcome ? ", and Home shows its welcome for a visitor nobody knows" : ""}; in front: ${h.active ? `the app ${plain(h.active, 24)}` : h.desktop ? "the desk" : "neither an app nor the desk"}`;
    }
    if (!ours(hostOf(page))) return `${where}; nothing of that page is read`;
    const words = [];
    for (const selector of SAID_WITH) {
        const said = await wordsOf(page, selector);
        if (said) words.push(`${selector}: "${said}"`);
    }
    return `${where}; the page says ${words.join("; ") || "nothing in the elements read"}${p.marked ? " (a key can be on this window's page: nothing else of it is read)" : ""}`;
};
const logLine = (one) => plain(String(one).replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1"), 240);

// ------------------------------------------------------------ a line, and its wrong-expectation line
const tally = { held: new Set(), gate: { 1: { held: [], not: [] }, 2: { held: [], not: [] } }, other: { held: [], not: [] }, plants: { due: [], red: [], held: [] } };
/**
 * ONE LINE. `gate`: the pass whose gate it is of (1 or 2), or 0. `ground`: what it stands on, each a line (by its
 * name) or a look that says in words what is lacking; where one is lacking the line is not walked, says so, and is
 * counted as not held. Where `body` comes to its end the line is "ok" with what it says; where it throws, "FAIL" with
 * its words, and what stood on the page follows (unless the words say it, or are about an earlier reading). THE WALK
 * GOES ON EITHER WAY. After both: what was answered and asked in the line (told).
 */
const line = async (p, id, gate, label, ground, body) => {
    const head = `${id}${gate ? ` [GATE, pass ${gate}]` : ""} ${label}`;
    const kept = gate ? tally.gate[gate] : tally.other;
    tally.plants.due.push(id);
    const lacking = ground.map((one) => (typeof one === "function" ? one() : tally.held.has(one) ? "" : `${one}, which did not hold`)).filter(Boolean);
    if (lacking.length) {
        kept.not.push(id);
        console.log(`FAIL ${head} — NOT REACHED: it stands on ${lacking.join(", and on ")}`);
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
        console.log(`FAIL ${head} — ${plain(String(e?.message ?? e).split("\n")[0], 4000)}`);
        if (!e?.said) console.log(`     where the line stood: ${await stood(p).catch((x) => `not read (${reason(x)})`)}`);
        if (e?.said !== "then") {
            console.log(`     a picture of it: ${await picture(p, "not-held")}`);
            if (!p.marked) for (const one of p.log.slice(-12)) console.log(`     the page's log: ${logLine(one)}`);
        }
    }
    console.log(`     told: ${nodeSaid(p, since)}`);
};
/** THE WRONG-EXPECTATION LINE of a line that held (PLANTS=1): `again` makes the line's own check over the line's own reading with an expectation that is wrong (`wrong`, in words), and must throw there. */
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
/** The sign-in page's "New here?" against the state expected of it, and for "offered" its one press and where that press leads. */
const wayInHolds = (seen, want) => {
    check(seen.state === want, `"New here?" on the sign-in page is in the state "${plain(seen.state, 24)}"${seen.said ? `, and says "${seen.said}"` : ""}; expected: "${want}"`);
    if (want !== "offered") return;
    check(seen.buttons.some((one) => one.name === "new" && one.label === CREATE), `under "New here?" the presses are ${quoted(seen.buttons.map((one) => one.label))}; expected: "${CREATE}"`);
    check(seen.first.at === pageName(SIGNUP, "/"), `"${CREATE}" was pressed, and the tab stands at ${seen.first.at}; expected: the sign-up service's first page`);
    check(seen.first.title === CREATE, `the sign-up service's first page is titled "${plain(seen.first.title, 120)}"${seen.first.notice ? `, and says "${seen.first.notice}"` : ""}; expected: "${CREATE}"`);
};
const waysSaid = (ways) => ways.map((one) => `\`${plain(one.name, 24)}\` ("${plain(one.label, 80)}")`).join(", ") || "no way";
/** The ways the first page offers: one is named `name` (and, where `label` is given, reads so). */
const offerHolds = (ways, name, label) => {
    const mine = ways.filter((one) => one.name === name);
    check(mine.length === 1, `the first page offers ${waysSaid(ways)}; expected: one named \`${name}\``);
    if (label !== undefined) check(mine[0].label === label, `the way named \`${name}\` reads "${plain(mine[0].label, 120)}"; expected: "${label}"`);
};
/** The built-in stand-in among the first page's ways: there under its own label (`want`), or not there at all. */
const builtInHolds = (ways, want) => {
    if (want) return offerHolds(ways, "dev", DEV_LABEL);
    check(!ways.some((one) => one.name === "dev" || one.label === DEV_LABEL), `the first page offers the built-in stand-in: ${waysSaid(ways)}; expected: not offered`);
};
/** The round to the provider and back: one /authorize as a client asks it, answered with the way back, and the tab's road through the callback. */
const roundHolds = (seen, want) => {
    const asked = seen.asked.filter((one) => one.path === "/authorize");
    check(asked.length === 1, `the stand-in was asked /authorize ${asked.length} time(s); expected: once; the tab came to rest at ${seen.rest}`);
    const one = asked[0];
    check(one.clientId === want.clientId, `/authorize named the client "${plain(one.clientId, 64)}"; expected: "${want.clientId}"`);
    check(one.responseType === "code" && one.state > 0, `/authorize asked for "${plain(one.responseType, 24)}" with a state of ${one.state} character(s); expected: "code" and a state`);
    check(one.back && one.back.host === SIGNUP && one.back.file === "/oauth/callback", `/authorize named the way back ${one.back ? plain(pageName(one.back.host, one.back.file), 80) : "nowhere"}; expected: x-signup/oauth/callback`);
    check(one.status === 302, `the stand-in refused /authorize for ${one.refused || "a reason it did not name"} (${one.status}), and sent the browser nowhere`);
    const back = seen.road.find((step) => step.host === SIGNUP && step.file === "/oauth/callback");
    check(back, `the tab's road, ${roadSaid(seen.road)}, does not pass x-signup/oauth/callback`);
    check(back.status >= 300 && back.status < 400, `the sign-up service answered its callback ${back.status}; expected: the tab sent on`);
};
/** What the node asked the stand-in: /token and /user as often as expected, /token with the client id and the secret as expected and not refused, /user with the token given. */
const nodeAskedHolds = (seen, want) => {
    const tokens = seen.asked.filter((one) => one.path === "/token");
    const users = seen.asked.filter((one) => one.path === "/user");
    check(tokens.length === want.token, `the node asked /token ${tokens.length} time(s); expected: ${want.token}`);
    const one = tokens[0];
    const refused = one.status === 200 ? "" : `; the stand-in refused it for ${one.refused || "a reason it did not name"} (${one.status}${one.error ? ` ${one.error}` : ""}) and gave no token`;
    check(one.clientId === want.clientId, `/token named the client "${plain(one.clientId, 64)}"; expected: "${want.clientId}"${refused}`);
    check(one.secret.set === want.secret, `the secret presented at /token was ${one.secret.set ? "" : "NOT "}the one set (set: ${one.secret.set ? "yes" : "no"}; presented ${one.secret.by}; its length: ${one.secret.length}); expected: ${want.secret ? "the one set" : "another"}${refused}`);
    check(one.status === 200, `/token came with ${one.names.join(", ")}, a code that is ${one.code}, a verifier that ${one.verifier}, and ${one.redirect} redirect_uri${refused}`);
    check(users.length === want.user, `the node asked /user ${users.length} time(s); expected: ${want.user}`);
    check(users[0].bearer === "one it gave" && users[0].status === 200, `/user came with a token that is ${users[0].bearer}, and was answered ${users[0].status}`);
};
/** An invitation's own page, with its name field open, at the host expected. */
const invitationHolds = (seen, want) => {
    check(seen.host === want, `the tab stands at ${seen.at}${seen.notice ? `, which says "${seen.notice}"` : ""}; expected: a page of ${want.split(".")[0]}`);
    check(/^\/i\/[0-9a-z]{1,7}$/.test(seen.file), `the tab stands at ${seen.at}; expected: an invitation's address`);
    check(seen.fragment > 0, "the invitation's address has nothing after #");
    check(seen.form, `the invitation's page shows no open name field: ${seen.head ? `it says "${seen.head}"` : "it says nothing"}`);
};
/** What the invitation's page says of a favor: whether it says "Favor by", and whether a row that names a favor has an amount. */
const giftHolds = (seen, want) => {
    const favors = seen.rows.filter((row) => /favor/i.test(row.name));
    check(/Favor by/i.test(seen.text) === want.favorBy, `the invitation's page ${/Favor by/i.test(seen.text) ? "says" : "does not say"} "Favor by"; expected: it ${want.favorBy ? "does" : "does not"}`);
    check(favors.some((row) => row.amount !== "") === want.amount, `of its rows that name a favor (${favors.map((row) => `"${plain(row.name, 60)}" "${plain(row.amount, 40)}"`).join(", ") || "none"}), ${favors.some((row) => row.amount !== "") ? "one has" : "none has"} an amount; expected: ${want.amount ? "one has" : "none has"}`);
};
/** Where the window that makes the account came to rest. */
const accountHolds = (seen, want) =>
    check(
        seen.end === want,
        `${seen.byKey ? (seen.screen ? `the key was typed at the vault's "${seen.screen}"` : "the vault's window did not ask for the secret key") : `"${BY_PASSKEY}" was pressed`}, and the window ${seen.end === "Home" ? "came to rest at Home" : `stood at ${seen.end} when ${seen.stopped || "the wait for Home ended"}`}; the vault's screens, in order: ${quoted(seen.screens)}; expected: ${want}`,
    );
/** Whom Home is: its dock's name and its session against `want` ("the account" or "nobody"; for nobody, a session that does not name the account). */
const homeHolds = (seen, want) => {
    check(seen.atHome, `the tab is not at Home: it stands at ${seen.place}`);
    check(names(seen.dock, seen.who) === want, `Home's dock names ${names(seen.dock, seen.who)}; expected: ${want}`);
    check(!seen.session.unread, "Home's session could not be read");
    check((names(seen.session.sub, seen.who) === "the account") === (want === "the account"), `Home's session names ${names(seen.session.sub, seen.who)}; expected: ${want}`);
};
/** A visitor the sign-up service does not take: no invitation, and a page of the service that says why in the words expected. */
const SAYS_WRONG_STATE = { says: (notice) => notice === WRONG_STATE, words: `"${WRONG_STATE}"` };
const SAYS_HAS_ACCOUNT = { says: (notice) => notice === HAS_ACCOUNT || notice.startsWith(HAS_ACCOUNT_AT_INVITE), words: "that the sign-in has an account already" };
const refusedHolds = (seen, want) => {
    check(!seen.invited, `she was given an invitation: the tab stands at ${seen.at}${seen.head ? `, headed "${seen.head}"` : ""}; ${seen.asked}`);
    check(seen.onSignup && want.says(seen.notice), `the tab came to rest at ${seen.rest} (${seen.at}), which says "${plain(seen.notice, 300)}"; expected: ${want.words}; ${seen.asked}`);
};

// ------------------------------------------------------------ what a person presses
const homeRead = async (p, who) => {
    const h = await homeShows(p.page);
    return { who, atHome: atHome(p.page), place: place(p.page), dock: h?.account ?? "", front: h?.active ?? "", welcome: !!h?.welcome, session: await sessionAt(p, DOCK) };
};
/**
 * THE WAY IN, as a person with no account takes it: Home, which shows its welcome and a "Sign in" (or sends the tab
 * on by itself: the words say which); the sign-in page's first screen, and what stands under "New here?" once the
 * sign-up service has answered; where a press is offered there, it is pressed, and the page it leads to is read.
 */
const wayIn = async (p) => {
    const page = p.page;
    if (!atHome(page)) await page.goto(`${S}://${HOME}/`).catch(() => {});
    const press = page.locator('#welcome:not([hidden]) [data-do="sign-in"]').first();
    const firstScreen = async () => hostOf(page) === SUPERVISOR && (await shows(page, "#view-welcome:not([hidden])"));
    await until(page, async () => (await press.isVisible().catch(() => false)) || (await firstScreen()), T);
    let how = "Home sent the tab to the sign-in page by itself";
    if (atHome(page)) {
        const dock = (await homeShows(page))?.account ? "somebody" : "nobody";
        check(await press.isVisible().catch(() => false), `Home shows no "Sign in" to a visitor with no account (its dock names ${dock}): ${await stood(p)}`);
        await press.click({ timeout: T });
        how = `by Home's "Sign in" (Home's dock named ${dock})`;
    }
    check(await until(page, firstScreen, T), `the sign-in page's first screen did not come: ${await stood(p)}`);
    const state = () => page.locator("#start-new").first().getAttribute("data-state").catch(() => "");
    await until(page, async () => ["offered", "closed", "unasked"].includes(await state()), T);
    const seen = {
        how,
        state: (await state()) ?? "",
        said: await wordsOf(page, "#start-said"),
        buttons: await page.locator("#start-new:not([hidden]) #start-providers button").evaluateAll((all) => all.map((b) => ({ name: b.dataset.provider ?? "", label: (b.textContent ?? "").replace(/\s+/g, " ").trim() }))).catch(() => []),
        first: { at: "not walked", title: "", lede: "", notice: "", ways: [] },
    };
    if (seen.buttons.some((one) => one.name === "new")) {
        const from = p.road.length;
        await page.locator('#start-providers button[data-provider="new"]').first().click({ timeout: T });
        seen.first = await firstPageRead(page);
        seen.by = p.road.slice(from).some((step) => step.file.startsWith(ENTER)) ? "by an app's entering page" : "straight from the sign-in page";
    }
    return seen;
};
/** Home once its dock names `who`, or as it stands when the time is up. */
const homeAs = async (p, who) => {
    await until(p.page, async () => names((await homeShows(p.page))?.account, who) === "the account", DOCK_MS);
    return homeRead(p, who);
};
/** The rows of the sign-in page's list of accounts, each by what it reads and what its press is; none where the list is not up. */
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
 * THE SIGN-IN PAGE'S LIST for the dock, as a person signed out of Home comes to it: Home's address, and its "Sign in"
 * (or Home sends the tab on by itself). Where that does not lead to the list, `why` says so with what stood there,
 * and the list is then asked for by its own address: whoever called decides what that makes of its line.
 */
const toList = async (p) => {
    const page = p.page;
    await page.goto(`${S}://${HOME}/`).catch(() => {});
    const press = page.locator('#welcome:not([hidden]) [data-do="sign-in"]').first();
    const listUp = async () => hostOf(page) === SUPERVISOR && (await rowsRead(page)).length > 0;
    let how = "";
    let why = "";
    const first = await until(page, async () => ((await press.isVisible().catch(() => false)) ? "press" : (await listUp()) ? "list" : undefined), 15000);
    if (first === "list") how = "with no press: Home sent the tab to the sign-in page by itself";
    else if (first === "press") {
        await press.click({ timeout: T });
        if (await until(page, listUp, 15000)) how = `by Home's "Sign in"`;
        else why = `Home's "Sign in" did not lead to the list of accounts: ${await stood(p)}`;
    } else why = `Home showed no "Sign in" to press: ${await stood(p)}`;
    if (why) {
        await page.goto(listAt).catch(() => {});
        how = "by the list's own address";
    }
    const up = !!(await until(page, listUp, why ? T : 2000));
    return { how, why, up, rows: up ? ((await atRest(page, () => rowsRead(page), 10000)) ?? []) : [] };
};

// ------------------------------------------------------------ the walk
const began = Date.now();
const finish = async (status) => {
    await browser.close().catch(() => {});
    for (const server of provider.servers) server.close();
    process.exit(status);
};
console.log(
    `the walk began ${new Date(began).toISOString()}; pass${PASS === "both" ? "es 1 and 2" : ` ${PASS}`}; the chain was opened ${DEV ? "with" : "without"} the built-in stand-in (DEV_PROVIDER); the chain's certificate: ${UNCHECKED ? "NOT CHECKED (CHAIN_TRUST=unchecked, a host under .localhost)" : "taken as the machine's own trust takes it"}; the accounts' names are made in the run and written <A> (${kindOf(A)}; a passkey device) and <B> (${kindOf(B)}; no device, a typed key); the wrong-expectation lines are ${PLANTS ? "made (PLANTS=1)" : "not made"}`,
);
if (PASS1)
    console.log(
        `the stand-in provider listens at ${provider.listens.map((one) => `${one.address}${one.error ? ` (not: ${plain(one.error, 40)})` : ""}`).join(" and ")}, with a certificate made for the run whose key alone the browser is told; the client secret's file holds ${provider.secret.length} characters${provider.secret.lineEnd ? " and a final line end" : ""}, kept as a digest only`,
    );

// THE CHAIN IS REACHED AT ALL, before any line: a browser that refuses its certificate, or a chain that does not
// answer, is no result of the walk.
const a = await visitor("A", PASS1);
const reached = await a.page.goto(`${S}://${HOME}/`).then(
    () => "",
    (e) => String(e?.message ?? e).split("\n")[0],
);
if (reached) {
    console.log(`NO RESULT: Home's address was not reached (${plain(reached.replace(/^.*?(net::\S+).*$/, "$1"), 120)}). ${/CERT|SSL/.test(reached) ? "The browser did not take the chain's certificate: the machine's trust does not hold it. " : ""}Nothing was walked.`);
    await finish(2);
}

if (PASS1) {
    const her = identity();
    let way;
    let round;
    let invitation;
    let roundMark = 0;

    await line(a, "S1", 1, `a visitor with no account reaches the way in from the sign-in page: "${CREATE}" under "New here?", which leads to the sign-up service's first page`, [], async () => {
        way = await wayIn(a);
        wayInHolds(way, "offered");
        plant("S1", `that "New here?" says this host makes no accounts`, () => wayInHolds(way, "closed"));
        return `the sign-in page came ${way.how}; under "New here?": ${quoted(way.buttons.map((one) => one.label))}; pressed, the tab came ${way.by} to ${way.first.at}, titled "${plain(way.first.title, 80)}", which says "${way.first.lede}"; a picture: ${await picture(a, "first-page")}`;
    });

    await line(a, "S2", 1, "the sign-up service's first page offers the provider named `github`", ["S1"], async () => {
        offerHolds(way.first.ways, "github");
        plant("S2", "that a provider named `google` is offered", () => offerHolds(way.first.ways, "google"));
        return `its ways: ${waysSaid(way.first.ways)}`;
    });

    await line(a, "S8", 0, `the built-in stand-in is on the first page exactly where the chain was opened with it (it was opened ${DEV ? "with" : "without"} it)`, ["S1"], async () => {
        builtInHolds(way.first.ways, DEV);
        plant("S8", `that it is ${DEV ? "not offered" : "offered"}`, () => builtInHolds(way.first.ways, !DEV));
        return DEV ? `it is offered, as "${DEV_LABEL}"` : `it is not offered; the ways: ${waysSaid(way.first.ways)}`;
    });

    await line(a, "S3", 1, `the browser is sent to the stand-in and back: one /authorize with the client id \`${CLIENT_ID}\`, a state and the sign-up service's own callback, and the tab passes that callback`, ["S2"], async () => {
        provider.how = "grant";
        provider.next = her;
        roundMark = provider.asked.length;
        const from = a.road.length;
        const rest = await pressWay(a, "github");
        round = { asked: askedSince(roundMark), road: a.road.slice(from), rest, granted: false };
        round.granted = round.asked.some((one) => one.path === "/token" && one.status === 200);
        roundHolds(round, { clientId: CLIENT_ID });
        plant("S3", "that the stand-in was asked for another client", () => roundHolds(round, { clientId: "another-client" }));
        const one = round.asked.find((asked) => asked.path === "/authorize");
        return `/authorize came with ${one.names.join(", ")}; scope "${plain(one.scope, 64)}"; the tab's road: ${roadSaid(round.road)}; it came to rest at ${rest}`;
    });

    await line(a, "S4", 1, `the node asked /token once, with the client id \`${CLIENT_ID}\` and the secret that was set, and /user once`, ["S3"], async () => {
        // (The node asks while the browser waits in the callback: read once the tab has come to rest.)
        round.asked = askedSince(roundMark);
        round.granted = round.asked.some((one) => one.path === "/token" && one.status === 200);
        const want = { token: 1, user: 1, clientId: CLIENT_ID, secret: true };
        try {
            nodeAskedHolds(round, want);
        } catch (e) {
            throw fail(`${e.message}; what the page shows her then: ${await stood(a)}`, "stood");
        }
        plant("S4", "that the secret presented was not the one set", () => nodeAskedHolds(round, { ...want, secret: false }));
        const asked = round.asked.find((one) => one.path === "/token");
        return `the secret presented was the one set: yes (${asked.secret.as}), presented ${asked.secret.by}; its length: ${asked.secret.length}; /token came with ${asked.names.join(", ")}, grant_type "${plain(asked.grant, 40)}", a code that is ${asked.code}, a verifier that ${asked.verifier}, and ${asked.redirect} redirect_uri; /user came with the token given`;
    });

    await line(a, "S5", 1, "an invitation is hers: the tab rests on an invitation's own page, whose name field is open", ["S3", () => (round?.granted ? "" : "a token from the stand-in, which gave the node none (S4)")], async () => {
        invitation = await invitationRead(a);
        invitationHolds(invitation, INVITE);
        plant("S5", "that the tab stands on a page of the sign-up service still", () => invitationHolds(invitation, SIGNUP));
        return `the tab stands at ${invitation.at}, with ${invitation.fragment} characters after # (read into no line); the page is headed "${invitation.head}"; its presses: ${quoted(invitation.buttons)}; ${await cookiesSaid(a)}; a picture: ${await picture(a, "invitation")}`;
    });

    await line(a, "S9", 0, `what the invitation's page shows of what it gives: no "Favor by", and no favor with an amount`, ["S5"], async () => {
        giftHolds(invitation, { favorBy: false, amount: false });
        plant("S9", `that the page says "Favor by"`, () => giftHolds(invitation, { favorBy: true, amount: false }));
        return `under its heading the page says ${invitation.hostGives ? `"${invitation.hostGives}"` : "nothing of what the host gives"}; its rows: ${invitation.rows.map((row) => `"${plain(row.name, 60)}" "${plain(row.amount, 40)}"`).join(", ") || "none"}`;
    });

    await line(a, "S6", 1, `the invitation's page makes her account: a name, "${BY_PASSKEY}", a passkey of her device in the vault's window, and that window comes to rest at Home`, ["S5"], async () => {
        const made = await makeAccount(a, A);
        accountHolds(made, "Home");
        plant("S6", "that the window comes to rest at the sign-in page", () => accountHolds(made, "the sign-in page"));
        return `the name was typed and found free; "${BY_PASSKEY}" opened the vault's window, which was given her device${made.did.length ? `; ${made.did.join("; ")}` : ""}; the vault's screens, in order: ${quoted(made.screens)}; the window's road: ${roadSaid(made.road)}; it came to rest at Home; the invitation's page then said "${made.left}"; passkey requests she was shown: ${passkeysSaid(made.asked)}`;
    });

    await line(a, "S7", 1, "Home is hers: its dock and its session name the account", ["S6"], async (page) => {
        const seen = await homeAs(a, A);
        homeHolds(seen, "the account");
        plant("S7", "that Home is nobody's", () => homeHolds(seen, "nobody"));
        let carries = [];
        try {
            carries = [...new Set(new URL(page.url()).searchParams.keys())];
        } catch {
            // (No address: nothing is told of it.)
        }
        return `Home's dock and its session name the account; Home's address carries ${carries.join(", ") || "nothing"} (by name); in front: ${seen.front ? `the app ${plain(seen.front, 24)}` : "no app"}; ${await cookiesSaid(a)}; a picture: ${await picture(a, "home-hers")}`;
    });

    const c = await visitor("C");
    await line(c, "S10", 0, "begun at the first page's own address: a visitor who comes back from the provider with a state nobody gave is refused in words, and is given no invitation", ["S2"], async (page) => {
        provider.how = "wrong-state";
        provider.next = identity();
        const mark = provider.asked.length;
        try {
            const first = await firstPageByAddress(c);
            offerHolds(first.ways, "github");
            const rest = await pressWay(c, "github");
            const seen = { invited: hostOf(page) === INVITE, onSignup: hostOf(page) === SIGNUP, at: place(page).replace(/\/i\/.*$/, "/i/<the invitation>"), head: await wordsOf(page, "#invite h1"), rest, notice: await rawOf(page, "#notice"), asked: nodeAskedSaid(mark) };
            refusedHolds(seen, SAYS_WRONG_STATE);
            plant("S10", "that she is told the sign-in has an account already", () => refusedHolds(seen, SAYS_HAS_ACCOUNT));
            return `the stand-in sent her back with a state of its own making, and the tab came to rest at ${seen.at}, which says "${plain(seen.notice, 300)}"; ${seen.asked}`;
        } finally {
            provider.how = "grant";
        }
    });

    // S13's reading, taken inside S12g: Home after the question's press and before her row's, and by which road the question came.
    let between;
    let betweenRoad = "";
    await line(a, "S12g", 1, "she signs out by Home's menu and in again by her row: the question comes, the list has exactly one row that names her, and pressed, Home's dock and session name her again", ["S7"], async (page) => {
        const told = [];
        let failed = "";
        let toldBefore = 0;
        let byAddress = false;
        let back;
        /** A step of the line: the first that does not hold is the line's FAIL; what does not hold after it is told. */
        const hold = (ok, what) => {
            if (ok) return;
            if (failed) return void told.push(`not so: ${what}`);
            failed = what;
            toldBefore = told.length;
        };
        const walk = async () => {
            // HOME'S OWN WAY OUT, as a person takes it: the account's menu, and "Sign out" in it.
            let at = "#me";
            try {
                await page.click("#me", { timeout: 10000 });
                at = '#panel-me [data-do="sign-out"]';
                await page.locator(`${at}:visible`).first().click({ timeout: 10000 });
            } catch {
                hold(false, `Home's account menu took no press in 10 s (${at === "#me" ? "its button" : `its "Sign out"`}): ${await inFront(page, at)}; ${await stood(a)}`);
                byAddress = true;
                await page.goto(questionAt).catch(() => {});
            }
            if (!(await until(page, () => shows(page, "#view-leave:not([hidden]) #leave-go"), T))) return hold(false, `the question on the way out did not come ${byAddress ? "by its address" : "by Home's menu"}: ${await stood(a)}`);
            told.push(`the question came ${byAddress ? "by its address" : "by Home's menu"}, titled "${await wordsOf(page, "#leave-title")}", saying "${await wordsOf(page, "#leave-detail")}", its presses "${await wordsOf(page, "#leave-go")}" and "${await wordsOf(page, "#leave-stay")}"`);
            await page.click("#leave-go", { timeout: T });
            const rest = await restsAnywhere(page);
            told.push(`pressed, the tab ${rest.rested ? "came to rest" : "was, 45 s later, still on its way,"} at ${rest.at}`);
            // (S13's reading. Home's dock is read at Home: where the tab rests anywhere else, at Home's own first address.)
            const stayed = atHome(page);
            if (!stayed) await page.goto(`${S}://${HOME}/`).catch(() => {});
            await until(
                page,
                async () => {
                    const h = await homeShows(page);
                    return h?.welcome || h?.account || !atHome(page) ? true : undefined;
                },
                DOCK_MS,
            );
            between = { ...((await atRest(page, () => homeRead(a, A), 10000)) ?? (await homeRead(a, A))), readAt: stayed ? "where the tab rested" : "at Home's own first address" };
            betweenRoad = byAddress ? "by its address, after S12g's FAIL at Home's menu" : "by Home's menu";
            told.push(`in between, Home's dock named ${names(between.dock, A)} and its session ${sessionSaid(between.session, A)} (S13 holds that reading)`);
            const list = await toList(a);
            if (list.why) {
                hold(false, list.why);
                byAddress = true;
            }
            if (!list.up) return hold(false, `the list of accounts did not come ${list.how || "at all"}: ${await stood(a)}`);
            told.push(`the list came ${list.how}; its rows: ${rowsSaid(list.rows)}`);
            const mine = list.rows.filter((row) => row.label.split(" ").includes(A));
            hold(mine.length === 1, `the list has ${mine.length} row(s) that name her: ${rowsSaid(list.rows)}`);
            if (mine.length === 0) return undefined;
            // HER ROW, and what its press asks, answered as a person with her device answers it: the device answers the
            // passkey by itself; the vault's own press and the sign-in page's "Continue as" are pressed where they show.
            const asked = a.passkeys.length;
            const from = a.road.length;
            await page.locator("#acct-list button[data-how]").filter({ hasText: A }).first().click({ timeout: T });
            const did = [];
            const screens = [];
            let pressed = 0;
            let continued = 0;
            let stopped = "";
            for (const end = Date.now() + 120000; ; ) {
                if (atHome(page) && names((await homeShows(page))?.account, A) === "the account") break;
                if (Date.now() > end) {
                    stopped = "Home did not come as her within 120 s";
                    break;
                }
                if (hostOf(page) === VAULT) {
                    const title = await rawOf(page, "#title");
                    if (title && title !== screens.at(-1)) screens.push(title);
                    if (await shows(page, "#sk-field")) {
                        stopped = `the vault's page asked for a secret key ("${plain(title, 120)}"): she has a passkey, and no key to type`;
                        break;
                    }
                    if (await shows(page, "#act:not([hidden])")) {
                        const press = await rawOf(page, "#act");
                        if (!VAULT_PRESSES.includes(press) || pressed >= 2) {
                            stopped = `the vault's page showed "${plain(title, 120)}", "${await wordsOf(page, "#lede")}", with the press "${plain(press, 60)}"`;
                            break;
                        }
                        await page.click("#act", { timeout: T }).catch(() => {});
                        pressed += 1;
                        did.push(`the vault's page offered its own press "${press}", which was pressed`);
                    }
                } else if (hostOf(page) === SUPERVISOR && screens.length > 0 && continued < 2 && (await shows(page, `#acct-list button:has-text("Continue as ${A}")`))) {
                    await page.locator(`#acct-list button:has-text("Continue as ${A}")`).first().click({ timeout: T }).catch(() => {});
                    continued += 1;
                    did.push(`the sign-in page showed "Continue as <A>", which was pressed`);
                }
                await page.waitForTimeout(250);
            }
            told.push(`her row "${plain(mine[0].label, 120)}" (${plain(mine[0].how, 24)}) was pressed${did.length ? `; ${did.join("; ")}` : ""}; the vault's screens after it, in order: ${quoted(screens)}; the tab's road: ${roadSaid(a.road.slice(from))}; passkey requests she was shown after it: ${passkeysSaid(a.passkeys.slice(asked))}`);
            if (stopped) return hold(false, `${stopped}: ${await stood(a)}`);
            back = await homeAs(a, A);
            const hers = await Promise.resolve()
                .then(() => homeHolds(back, "the account"))
                .then(
                    () => "",
                    (e) => e.message,
                );
            hold(hers === "", hers);
            if (hers === "") told.push("Home's dock and its session name her again");
            return undefined;
        };
        const broke = await walk().then(
            () => "",
            (e) => String(e?.message ?? e).split("\n")[0],
        );
        if (broke) hold(false, `the line's walk broke: ${broke}`);
        if (failed) {
            const before = told.slice(0, toldBefore);
            const after = told.slice(toldBefore);
            throw new Error(`${failed}${before.length ? `; before it: ${before.join("; ")}` : ""}${after.length ? `; TOLD${byAddress ? ", by the address," : ""} after the FAIL, not held: ${after.join("; ")}` : ""}`);
        }
        plant("S12g", "that Home is nobody's at the end", () => homeHolds(back, "nobody"));
        return `${told.join("; ")}; a picture: ${await picture(a, "home-hers-again")}`;
    });

    await line(a, "S13", 0, "in between, after the question's press and before her row's: Home's dock names nobody, and Home's session does not name her", [() => (between ? "" : "the question's press, which was not made (S12g)")], async () => {
        try {
            homeHolds(between, "nobody");
        } catch (e) {
            throw fail(`${e.message}; the question came ${betweenRoad}, and Home was read ${between.readAt}`, "then");
        }
        plant("S13", "that Home is hers still", () => homeHolds(between, "the account"));
        return `the question came ${betweenRoad}; after its press Home, read ${between.readAt}, named nobody in its dock, and its session named ${sessionSaid(between.session, A)}; Home ${between.welcome ? "showed" : "did not show"} its welcome for a visitor nobody knows`;
    });

    const d = await visitor("D");
    await line(d, "S11", 0, "begun at the first page's own address: a second visitor the provider vouches for with the SAME id is given no invitation, and is told the sign-in has an account", ["S7"], async (page) => {
        provider.how = "grant";
        provider.next = her;
        const mark = provider.asked.length;
        const first = await firstPageByAddress(d);
        offerHolds(first.ways, "github");
        const rest = await pressWay(d, "github");
        const seen = { invited: hostOf(page) === INVITE, onSignup: hostOf(page) === SIGNUP, at: place(page).replace(/\/i\/.*$/, "/i/<the invitation>"), head: await wordsOf(page, "#invite h1"), rest, notice: await rawOf(page, "#notice"), asked: nodeAskedSaid(mark) };
        refusedHolds(seen, SAYS_HAS_ACCOUNT);
        plant("S11", "that she is told the sign-in did not complete", () => refusedHolds(seen, SAYS_WRONG_STATE));
        return `the stand-in vouched for the same id, and the tab came to rest at ${seen.at}, which says "${plain(seen.notice, 300)}"; ${seen.asked}`;
    });
    await c.context.close().catch(() => {});
    await d.context.close().catch(() => {});
}

if (PASS2) {
    const e = PASS1 ? await visitor("E") : a;
    let way;
    await line(e, "D1", 2, `the sign-up service's first page offers the built-in stand-in, as "${DEV_LABEL}"`, [], async () => {
        way = await wayIn(e);
        wayInHolds(way, "offered");
        offerHolds(way.first.ways, "dev", DEV_LABEL);
        plant("D1", "that its press reads as a provider's does", () => offerHolds(way.first.ways, "dev", `Continue with ${DEV_LABEL}`));
        return `the sign-in page came ${way.how}; "${CREATE}" led ${way.by} to ${way.first.at}; its ways: ${waysSaid(way.first.ways)}`;
    });

    await line(e, "D2", 2, `one visitor with no passkey device, through the built-in stand-in, is given an invitation, makes an account by "${BY_KEY}" and the typed key, and ends in Home as it`, ["D1"], async () => {
        const rest = await pressWay(e, "dev");
        const invitation = await invitationRead(e);
        invitationHolds(invitation, INVITE);
        const made = await makeAccount(e, B, keyB);
        accountHolds(made, "Home");
        const seen = await homeAs(e, B);
        homeHolds(seen, "the account");
        plant("D2", "that Home is nobody's", () => homeHolds(seen, "nobody"));
        return `the built-in stand-in was pressed, and the tab came to rest at ${rest}, headed "${invitation.head}", which says ${invitation.hostGives ? `"${invitation.hostGives}"` : "nothing of what the host gives"}; the name was typed and found free; "${BY_KEY}" opened the vault's window, which asked for the key under "${made.screen}"; the vault's screens, in order: ${quoted(made.screens)}; the window's road: ${roadSaid(made.road)}; it came to rest at Home, whose dock and whose session name the account (written <B>); passkey requests a person would have been shown: ${passkeysSaid(made.asked)}; ${await cookiesSaid(e)}; a picture: ${await picture(e, "home-second")}`;
    });
}

// THE END: each pass's gate counted apart from the other lines, the wrong-expectation lines where they are made, and
// last which half of "offered only where the chain was opened with it" this chain could show.
const ended = Date.now();
console.log(`\nthe walk ended ${new Date(ended).toISOString()}, ${Math.round((ended - began) / 1000)} s after it began`);
for (const pass of [1, 2]) {
    const gate = tally.gate[pass];
    if (gate.held.length + gate.not.length) console.log(`THE GATE OF PASS ${pass}: ${gate.held.length} of ${gate.held.length + gate.not.length} held${gate.not.length ? `; NOT HELD: ${gate.not.join(", ")}` : ""}`);
}
if (tally.other.held.length + tally.other.not.length) console.log(`the other lines: ${tally.other.held.length} of ${tally.other.held.length + tally.other.not.length} held${tally.other.not.length ? `; NOT HELD, each its own find: ${tally.other.not.join(", ")}` : ""}`);
const notMade = tally.plants.due.filter((id) => !tally.plants.red.includes(id) && !tally.plants.held.includes(id));
if (PLANTS) console.log(`the wrong-expectation lines: ${tally.plants.red.length} of ${tally.plants.due.length} red as planted${tally.plants.held.length ? `; NOT RED: ${tally.plants.held.join(", ")}` : ""}${notMade.length ? `; not made (the line did not hold): ${notMade.join(", ")}` : ""}`);
const held = tally.gate[1].held.length + tally.gate[2].held.length + tally.other.held.length;
const fails = tally.gate[1].not.length + tally.gate[2].not.length + tally.other.not.length;
console.log(`${held} held, ${fails} FAIL${UNCHECKED ? " (the chain's certificate was NOT CHECKED)" : ""}`);
const shown = (ids) => (ids.some((id) => tally.held.has(id)) ? "shown" : "NOT shown");
console.log(
    DEV
        ? `of "the built-in stand-in is offered only where the chain was opened with it", this chain could show one half: opened WITH it, the first page offers it (${shown(["S8", "D1"])}); "opened without it, it is not offered" was not walked`
        : `of "the built-in stand-in is offered only where the chain was opened with it", this chain could show one half: opened WITHOUT it, the first page does not offer it (${shown(["S8"])}); "opened with it, it is offered" was not walked`,
);
await finish(fails === 0 && (!PLANTS || tally.plants.red.length === tally.plants.due.length) ? 0 : 1);

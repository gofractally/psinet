import { offer, type Price, type Budget } from "./quote";
import { picture } from "./guest-picture";
import { loadPrepared, type PqlPrepared } from "../../../../../external/psio/js/src/pql-prepared";
import nameArtifact from "./queries/name.graphql";
import giftArtifact from "./queries/gift.graphql";
import creationArtifact from "./queries/creation.graphql";
import { accountNumberFromString } from "../../../../shared-ui/lib/account-codec.ts";
// A link's public preview stays at Invite. Its bearer fragment is handed to the
// public Home route, which strips it immediately and hosts this app at /join.html.
// Invite checks and signs here under Home. Only public keys and an opaque
// round reference pass through the Home relay. Vault never holds the invitation.
import { arrivalPath, askNext, vaultWindow } from "./arrival";
import { consume, prepare, restore } from "./prepare";
import { drawFailure } from "./failure";
import { reviewedPurchase, type After, INVITE_KEY_CHECKER, type Node, type Sent, askCheckers, askHead, failedReply, failureOf, formOf, pushReader, refusalOf, sendFresh, standingNow } from "./create";
import { LABEL, RULE, WORDS, asTyped, leaveField, nameField } from "./name-field";
import { fromB64url, open, sign, toHex } from "./link";
import { giveRows, headOf, hostGives, hostNameOf } from "./rows";

type Record = {
    id: string;
    network: string;
    inviter: string;
    fuel: string;
    gift: string;
    /** The favor the invite's record holds: the bare number of steps, in digits; "": none. Never drawn as an amount (rows.ts `giveRows`). */
    favor: string;
    state: string;
    /** The account it made, in the document its inviter is given; empty for everybody else. Not read here. */
    account: string;
    expires: number;
    secret: string;
};

let record: Record;
const main = document.getElementById("invite")!;
const root = location.host.split(".").slice(1).join(".");
const hostOf = (app: string) => `${location.protocol}//${app}.${root}`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => {
    const made = document.createElement(tag);
    if (text !== undefined) made.textContent = text;
    if (className) made.className = className;
    return made;
};
const day = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(undefined, { day: "numeric", month: "long" });

// ---------------------------------------------------------- the node

type Creation = { sender: string; service: string; method: string; data: string };
type CreateArgs = { maximum: bigint; id: number; account: string; owner: string; ownerSeq: string; active: string; activeSeq: string };
const checkName = loadPrepared<{ name: string }, { nameCheck: Standing }>(nameArtifact);
const checkGift = loadPrepared<{ id: number }, { giftInvite: Budget & { state: string; fromHost: boolean } | null }>(giftArtifact);
const buildAction = loadPrepared<CreateArgs, { creation: Creation | null }>(creationArtifact);

async function ask<V extends object, T>(operation: PqlPrepared<V, T>, variables: V): Promise<T> {
    const reply = await fetch("/pql", {
        method: "POST",
        headers: { "Content-Type": "application/x-pql" },
        body: operation.request(variables).slice(),
        cache: "no-store",
    });
    if (!reply.ok) throw new Error(`the network answered ${reply.status}`);
    const said = operation.read(new Uint8Array(await reply.arrayBuffer()));
    if (said.errors?.length || !said.data) throw new Error(said.errors?.[0]?.message ?? "the network answered nothing");
    return said.data;
}

/** Sends a packed signed transaction and waits for the block it is in. What the chain said, if it refused. */
const send = async (transaction: Uint8Array<ArrayBuffer>): Promise<Sent> => {
    let reply: Response;
    try {
        reply = await fetch("/proxy/transact/push_transaction?wait_for=block", {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: transaction,
            cache: "no-store",
        });
    } catch {
        return { ok: false, why: "unreachable" };
    }
    if (!reply.ok) return { ok: false, why: refusalOf(reply.status, await reply.text().catch(() => "")) };
    const said = (await reply.json().catch(() => ({}))) as { outcome?: string; error?: string | null };
    // (Tried and not applied: what the chain said is kept for whoever helps, once. Its words alone: create.ts `pushReader`.)
    return readPush(said, linkSecret);
};
/** What is never written out with the chain's words: the invitation's secret, as the link has it. */
let linkSecret = "";
const readPush = pushReader((...said) => console.warn(...said));

/** The node at this host and the invite's key, as the creating transaction needs them (create.ts): the node is asked for its signing head and which code checks a key, and sent the transaction, and packs nothing. */
const node = (key: CryptoKey): Node => ({
    head: askHead,
    checkers: askCheckers,
    sign: (bytes) => sign(key, bytes),
    send,
});

// ------------------------------------------------------------ the page

/**
 * WHETHER A HOST'S SIGN-UP MADE THIS INVITE, and not a person (rows.ts): the invite service's word, asked before
 * anything is drawn. Then the page names the host, as this page's own address shows it, and no account and no favor.
 */
let fromHost = false;
/** Until the service has said which: nobody is named (a page that could not ask names no account either). */
let kindKnown = false;
const HOST = hostNameOf(location.host);

const head = (title: string) => {
    // (The view changes: a field the person was in is left before it goes out of the page.)
    leaveField();
    main.replaceChildren();
    const { account, words } = headOf(fromHost || !kindKnown, record.inviter, record.state, title, record.network);
    if (account) {
        const icon = el("img");
        icon.alt = "";
        icon.width = icon.height = 72;
        icon.className = "identicon";
        main.append(icon);
        void picture(account, hostOf).then((src) => {
            if (src) icon.src = src;
            else icon.remove();
        }).catch(() => icon.remove());
    }
    const line = el("h1");
    if (account) line.append(el("b", `@${account}`), ` ${words}`);
    else line.textContent = words;
    main.append(line);
    document.title = account ? `@${account} ${words}` : words;
};

/** A state in which there is nothing to do here: what it is, and one way on. */
const over = (title: string, says: string) => {
    head(title);
    main.append(el("p", says, "lede"));
    const home = el("a", `Go to ${record.network}`, "button ghost");
    home.href = hostOf("home");
    home.target = "_top";
    main.append(home);
};

const rows = () => {
    const list = el("dl", undefined, "gives");
    const row = (name: string, note: string, amount: string) => {
        const term = el("dt", name);
        if (note) term.append(el("small", note));
        list.append(term, el("dd", amount));
    };
    for (const given of giveRows(fromHost, record)) row(given.name, given.note, given.amount);
    return list;
};

type Standing = Price & { ok: boolean; problem: string; taken: boolean };
const nameCheck = async (name: string): Promise<Standing> => (await ask(checkName, { name })).nameCheck;
const giftNow = async () => (await ask(checkGift, { id: parseInt(record.id, 36) })).giftInvite;
const stateNow = async (): Promise<string> => (await giftNow())?.state ?? "unknown";

const OVER: { [state: string]: [string, string] } = {
    used: ["invited you", "This invitation has already been used. An invitation makes one account."],
    expired: ["invited you", "This invitation has expired. Ask for a new one."],
    cancelled: ["invited you", "This invitation was cancelled. Ask for a new one."],
};

const start = async (secret: string, request: string, error?: string, name = "") => {
    if (record.state === "unknown" || !record.state) return over("No such invitation", "This link does not lead to an invitation. Check that you have all of it.");
    const gift = await giftNow();
    fromHost = gift?.fromHost === true;
    kindKnown = true;
    if (record.state !== "open") return over(...OVER[record.state] ?? ["invited you", "This invitation cannot be used."]);

    // The link's secret: all of it, and the one that opens this invite's key.
    linkSecret = secret;
    if (!secret) return over("invited you", "This link is incomplete: the part after # is missing. Open the whole link you were sent, or ask for it again.");
    const key = fromB64url(secret)?.length === 16 ? await open(record.secret, secret) : undefined;
    if (!key) return over("invited you", "This link is damaged: the part after # is not the one this invitation was made with. Open the whole link you were sent, or ask for it again.");

    head(`has invited you to ${record.network}`);
    if (fromHost) {
        const given = hostGives(HOST, record.gift, record.fuel);
        if (given) main.append(el("p", given, "lede host-gives"));
    } else main.append(rows());
    // (Asked while the person chooses a name; the page does not wait for it.)
    const destination = fromHost ? askNext(hostOf("x-signup"), record.id) : undefined;

    const form = el("form");
    form.noValidate = true;
    const label = el("label", LABEL);
    label.htmlFor = WORDS.id!;
    const field = el("div", undefined, "field");
    const input = nameField(el("input"));
    input.setAttribute("aria-describedby", "handle-says");
    const face = el("img");
    face.alt = "";
    face.className = "handle-picture";
    face.hidden = true;
    field.append(el("span", "@"), input, face);
    let maximum = 0n;
    const says = el("p", RULE, "says");
    says.id = "handle-says";
    says.setAttribute("role", "status");
    const go = el("button", "Create passkey", "button primary");
    go.type = "submit";
    go.disabled = true;
    const note = el("p", `Save your passkey on this device. This invitation is valid once, until ${day(record.expires)}.`, "note");
    const alert = el("p", "", "alert");
    alert.setAttribute("role", "alert");
    alert.hidden = true;
    // WHAT IS SAID IS ABOVE THE FIELD (the rule, what is wrong, what failed): a list a browser draws under a field
    // covers the button for a moment, never words the person has to read.
    // ANOTHER WAY THAN A PASSKEY: the account's secret key, typed on the vault's page (never here). Small text under
    // the button, pressed for the same name the button is.
    const other = el("button", "Other options", "other");
    other.type = "button";
    other.disabled = true;
    form.append(label, says, alert, field, go, other, note);
    main.append(form);

    if (typeof window.SharedWorker === "undefined" || !navigator.locks?.request) {
        input.disabled = true;
        alert.textContent = "This browser can’t keep your apps signed in. Open the invitation in an up-to-date browser outside the messaging app.";
        alert.hidden = false;
        return;
    }
    if (!window.PublicKeyCredential || !navigator.credentials) {
        input.disabled = true;
        alert.textContent = "This browser has no passkeys, and an account here is opened with one. Open the link in a current Safari, Chrome, Edge or Firefox, on a device with a screen lock.";
        alert.hidden = false;
        return;
    }

    // THE NAME, checked as it is typed: the last answer asked for is the one shown.
    let checked = "";
    let free = false;
    let turn = 0;
    let busy = false;
    // What the last failure left a press able to do, and the name it was for (create.ts `AFTER`): none yet.
    let after: After | undefined;
    let failedName: string | undefined;
    // THE BUTTON AND THE FIELD are what create.ts `formOf` says of all of it, and nothing else decides them.
    const formNow = () => formOf(input.value, { busy, checked, free, after, failedName });
    const draw = () => {
        const now = formNow();
        other.disabled = go.disabled = !now.press;
        input.disabled = !now.field;
    };
    const check = async () => {
        const name = input.value;
        const mine = ++turn;
        free = false;
        checked = "";
        draw();
        maximum = 0n;
        face.hidden = true;
        face.removeAttribute("src");
        says.textContent = "";
        says.className = "says";
        if (!name) return void (says.textContent = RULE);
        await new Promise((r) => setTimeout(r, 180));
        if (mine !== turn) return;
        try {
            void picture(name, hostOf).then((src) => {
                if (!src || mine !== turn) return;
                face.src = src;
                face.hidden = false;
            }).catch(() => { /* A picture outage must not bar registration. */ });
            const standing = await nameCheck(name);
            if (mine !== turn) return;
            checked = name;
            const amount = offer(standing, gift);
            free = standing.ok && amount.ok;
            if (free) maximum = BigInt(standing.priceUnits);
            says.textContent = standing.ok ? amount.text : standing.problem;
            says.className = free ? "says ok" : "says bad";
        } catch {
            if (mine !== turn) return;
            says.textContent = "The name could not be checked. Check your connection.";
            says.className = "says bad";
        }
        draw();
    };
    input.addEventListener("input", () => {
        // (What an account's name is written in: typing a capital gives its small letter, and what no name has is not taken.)
        const typed = asTyped(input.value);
        if (typed !== input.value) input.value = typed;
        // (A failure's sentence goes with the typing, unless it is why this very name cannot be pressed.)
        alert.hidden = !formNow().reason;
        void check();
    });

    /** `code`: which failure (create.ts `AFTER`). Its sentence is shown, and the button and the field are what its kind leaves. */
    const fail = (code: string, detail?: string) => {
        busy = false;
        const { text, after: left } = failureOf(code, { otherWay: byKey, fromHost, inviter: record.inviter });
        after = left;
        failedName = input.value;
        // (The chain's own words for a refusal that has no sentence of its own: behind "Details", as text.)
        drawFailure<HTMLElement>(alert, text, detail, (tag) => document.createElement(tag), (into, ...parts) => into.append(...parts));
        alert.hidden = false;
        go.textContent = "Create passkey";
        draw();
    };

    /** `otherWay`: the press was of "Other options" (arrival.ts `vaultWindow`). */
    const begin = async (otherWay: boolean) => {
        if (go.disabled) return;
        byKey = otherWay;
        const name = input.value;
        busy = true;
        alert.hidden = true;
        leaveField();
        input.disabled = true;
        go.textContent = "Opening Vault…";
        draw();
        try {
            // Check again before leaving for Vault. Never raise a signed limit
            // automatically, even when the gift would cover the new price.
            const fresh = await nameCheck(name);
            if (fresh.ok && BigInt(fresh.priceUnits) > maximum) {
                busy = false;
                go.textContent = "Create passkey";
                alert.textContent = "The price went up. Review the new amount before continuing.";
                alert.hidden = false;
                return await check();
            }
            const standing = await standingNow({ state: stateNow, checkers: askCheckers, name: async () => fresh }, INVITE_KEY_CHECKER);
            if (standing.code !== "not-confirmed") return fail(standing.code, standing.detail);
            const next = await destination;
            const vault = vaultWindow(hostOf("vault"), name, arrivalPath(record.inviter, record.id, next), `${location.origin}/i/${record.id}`, otherWay);
            const address = await prepare(vault, secret, maximum);
            onFailure = () => fail("no-answer");
            relay(request, "begin", address);
        } catch {
            fail("no-answer");
        }
    };
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        void begin(false);
    });
    other.addEventListener("click", () => void begin(true));
    if (name) {
        input.value = name;
        await check();
    }
    if (error) fail(error);

};

/** The person's last press was "Other options": what is said after it speaks of the secret key (arrival.ts `wayWords`). */
let byKey = false;

// Only Home relays the Vault reply to this frame. The single-use
// envelope has already bound the account, invite, options and full destination.
// The server authenticates this transaction as the invitation credential.
// The account's new public keys are arguments, never the signing credential.
const redeem = async (name: string, key: { sign: CryptoKey; publicKey: Uint8Array<ArrayBuffer> }, pair: { owner: unknown; active: unknown }, maximum: bigint) => {
    const create = async (said: { owner?: { key?: unknown; seq?: unknown }; active?: { key?: unknown; seq?: unknown } }) => {
        const part = (spec?: { key?: unknown; seq?: unknown }) => (typeof spec?.key === "string" && /^[0-9a-f]+$/i.test(spec.key) && /^\d+$/.test(String(spec.seq)) ? { key: spec.key.toLowerCase(), seq: String(spec.seq) } : undefined);
        const [owner, active] = [part(said.owner), part(said.active)];
        if (!owner || !active) return { created: false, code: "refused" };
        const { creation } = await ask(buildAction, {
            maximum, id: parseInt(record.id, 36), account: name, owner: owner.key, ownerSeq: owner.seq, active: active.key, activeSeq: active.seq,
        });
        if (!creation) return { created: false, code: "name-invalid" };
        if (maximum !== 0n && (creation.method !== "joinNamed" ||
            !reviewedPurchase(creation.data, name, maximum, owner, active))) return { created: false, code: "refused" };
        if (maximum === 0n && creation.method === "joinNamed") return { created: false, code: "refused" };
        const inviter = accountNumberFromString(record.inviter);
        if (!inviter || (accountNumberFromString(creation.sender) & ~255n) !== inviter) return { created: false, code: "refused" };
        // THE CREATING TRANSACTION, made only now: the vault's window has made the passkey (however long the person
        // took over it) and told the keys. Its header is counted from the head read at this moment, and it is signed
        // and sent at once; if the chain refuses the header's time, once more from a new head (create.ts).
        const sent = await sendFresh(
            node(key.sign),
            { sender: creation.sender, service: creation.service, method: creation.method, rawData: creation.data },
            { account: INVITE_KEY_CHECKER, rawData: toHex(key.publicKey) },
        );
        if (sent.ok) return { created: true };
        // A consumed invitation alone does not identify which device redeemed it.
        // Never confirm the provisional Vault on another device's success.
        if (sent.why === "unreachable") return { created: false, code: "not-confirmed" };
        return failedReply(sent);
    };
    return create(pair as Parameters<typeof create>[0]);
};

let onFailure: (() => void) | undefined;
function relay(request: string, stage: "begin" | "keys" | "complete", address: string, created = false) {
    window.parent.postMessage({ v: 1, type: "join/relay", request, stage, address, created }, hostOf("home"));
}

// Fetch the same public record as the social preview. Parse only its data
// element; no server-provided markup is put into the live document.
async function load(id: string) {
    if (!/^[0-9a-z]{1,7}$/.test(id)) throw new Error();
    const reply = await fetch("/i/" + id, { cache: "no-store", redirect: "error" });
    if (!reply.ok) throw new Error();
    const page = new DOMParser().parseFromString(await reply.text(), "text/html");
    const found: Record = JSON.parse(page.getElementById("invite-record")?.textContent ?? "{}");
    if (found.id !== id) throw new Error();
    record = found;
}

function run() {
    if (window === top) {
        // The HTTP response still contains the title, image and description for
        // preview crawlers. Browsers only navigate to the fixed Home origin.
        const hit = /^\/i\/([a-z0-9]{1,7})$/.exec(location.pathname);
        if (hit) location.replace(`${hostOf("home")}/@invite/i/${hit[1]}${location.hash}`);
        return;
    }
    if (window.parent !== top) return;
    if (location.pathname !== "/join.html") return;
    const origin = hostOf("home");
    let request = "";
    let keys: ((pair: { owner: unknown; active: unknown }) => Promise<void>) | undefined;
    const interrupt = () => {
        leaveField();
        main.textContent = "This invitation could not be opened. Check your connection and reopen the original link.";
    };
    const receive = async (e: MessageEvent) => {
        const m = e.data;
        if (e.source !== window.parent || e.origin !== origin || m?.v !== 1 || typeof m.request !== "string") return;
        try {
            if (request && m.request === request) {
                if (m.type === "join/failed") (onFailure ?? interrupt)();
                if (m.type === "join/keys" && keys) {
                    const perform = keys;
                    keys = undefined;
                    await perform(m);
                }
                return;
            }
            if (request || m.type !== "join/show") return;
            request = m.request;
            const returning = /^(finish|retry)=(i[0-9a-f]{20}\.[A-Za-z0-9_-]{22})(?:\.([a-z-]{1,32}))?$/.exec(m.secret);
            if (returning) main.textContent = "Creating account…";
            await load(m.id);
            if (!returning) return await start(m.secret || "", request);
            const [, step, ticket, reason] = returning;
            const saved = await consume(ticket);
            if (!saved) return interrupt();
            const to = new URL(saved.destination);
            if (to.origin !== hostOf("vault") || to.searchParams.get("return") !== `${location.origin}/i/${record.id}`) return interrupt();
            const name = to.searchParams.get("account") ?? "";
            if (step === "retry") return await start(saved.secret, request, reason ?? "cancelled", name);
            const key = await open(record.secret, saved.secret);
            if (!key) return interrupt();
            linkSecret = saved.secret;
            const address = saved.destination + "#join=" + ticket;
            keys = async (pair) => {
                const outcome = await redeem(name, key, pair, saved.maximum).catch(() => ({ created: false }));
                if (!outcome.created) restore(saved, ticket);
                main.textContent = outcome.created ? "Opening Home…" : "Returning to your invitation…";
                relay(request, "complete", address, outcome.created);
            };
            relay(request, "keys", address);
        } catch {
            interrupt();
        }
    };
    window.addEventListener("message", receive);
    window.parent.postMessage({ v: 1, type: "join/ready" }, origin);
}
run();

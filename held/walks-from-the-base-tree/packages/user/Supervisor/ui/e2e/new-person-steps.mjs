// THE STEPS OF A NEW PERSON'S ROAD TO AN ACCOUNT, as a person takes them, for any walk: the sign-up service's first
// page, a way of it pressed, the invitation's page read, the account made there by its own button and a passkey or by
// "Other options" and the account's secret key typed on the vault's own page, and Home read. ONE COPY: a walk that
// needs a new person asks for these and writes none of its own.
//
// Nothing here starts a browser, reads the command line or prints. A step is given a VISITOR, the walk's own record of
// one person: `{ context, page, road, passkeys, marked }` (`road`: the answers of the tab's own navigations, as
// `{ host, file, status }`, which the walk's ear fills; `passkeys`: the passkey requests its pages made; `marked`: a
// key can be on the window's page, so the walk pictures and reads nothing of it but named elements). A step moves
// `page` to the window the person goes on in, and sets and clears `marked`.
//
//   import { newPersonSteps, newSecretKey } from "<...>/Supervisor/ui/e2e/new-person-steps.mjs";
//   const steps = newPersonSteps({ root, plain, say, provider });
//     root      the network's host with its port, "psibase.localhost:8080"
//     plain     (text, most) => the text as the walk's lines may carry it (its accounts and hosts written otherwise)
//     say       (secret) => void: told every secret before it can reach a page (the walk's output guard)
//     provider  the host, with its port, of a sign-in provider the walk itself serves; left out where it serves none
import { createHash, randomBytes } from "node:crypto";

/** A new secret key: 32 random bytes, written the way a secret key is written (52 characters; Home ui e2e/secret-key-steps.mjs `newSecretKey`). */
export const newSecretKey = () => {
    const A58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    const payload = Buffer.concat([Buffer.from([0x80]), randomBytes(32), Buffer.from([1])]);
    const sum = createHash("sha256").update(createHash("sha256").update(payload).digest()).digest().subarray(0, 4);
    let n = BigInt(`0x${Buffer.concat([payload, sum]).toString("hex")}`);
    let out = "";
    for (; n > 0n; n /= 58n) out = A58[Number(n % 58n)] + out;
    return out;
};

export const newPersonSteps = ({ root, plain, say, provider }) => {
    const S = "https";
    const T = 30000;
    const REST_MS = 90000;
    const DOCK = "home";
    const HOME = `${DOCK}.${root}`;
    const VAULT = `vault.${root}`;
    const SIGNUP = `x-signup.${root}`;
    const INVITE = `invite.${root}`;
    const ENTER = "/common/enter";
    /** The sign-up service's first page, as the sign-in page sends a visitor there (Supervisor ui src/sign-in/main.ts `startSignup`). */
    const firstPageAt = `${S}://${SIGNUP}/?${new URLSearchParams({ app: DOCK, path: "/" })}`;
    /** The invitation's two presses (Invite ui src/accept.ts). */
    const BY_PASSKEY = "Create passkey";
    const BY_KEY = "Other options";
    /** The vault's own presses on a passkey's road: it asks from a button where the browser wants a press first (Vault ui src/passkey/page.ts `withGesture`). */
    const VAULT_PRESSES = ["Create the passkey", "Use your passkey"];

    const check = (ok, what) => {
        if (!ok) throw new Error(what);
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
    /** A page, for a line: the first name of its host (the walk's own provider written <provider>) and its file. */
    const pageName = (host, file) => `${provider !== undefined && host === provider ? "<provider>" : host.split(".")[0]}${file}`;
    const place = (page) => pageName(hostOf(page), fileOf(page));
    const atHome = (page) => hostOf(page) === HOME && !fileOf(page).startsWith(ENTER);
    const shows = (page, selector) => page.locator(selector).first().isVisible().catch(() => false);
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
    /** The words of one element a page says a thing with, where it shows; else nothing. */
    const wordsOf = async (page, selector, most = 400) => {
        const el = page.locator(selector).first();
        if (!(await el.isVisible().catch(() => false))) return "";
        return plain((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "", most);
    };
    /** The same, as the page has them: for a check against a page's own sentence. */
    const rawOf = async (page, selector) => {
        const el = page.locator(selector).first();
        if (!(await el.isVisible().catch(() => false))) return "";
        return ((await el.innerText({ timeout: 1000 }).catch(() => "")) ?? "").replace(/\s+/g, " ").trim();
    };

    /**
     * A PASSKEY DEVICE, in the form the tree's walks give it (Home ui e2e/arrive.mjs `passkeys`): it gives a secret,
     * keeps the passkey itself, verifies its person, and answers by itself. A virtual device is ONE PAGE'S: a window a
     * page opens is given its own.
     */
    const DEVICE = { protocol: "ctap2", ctap2Version: "ctap2_1", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, hasLargeBlob: true, automaticPresenceSimulation: true };
    const giveDevice = async (p, page) => {
        const cdp = await p.context.newCDPSession(page);
        await cdp.send("WebAuthn.enable");
        await cdp.send("WebAuthn.addVirtualAuthenticator", { options: DEVICE });
    };

    /** Whose session the browser holds at a host of the network: the account its cookie's own payload names (as the node writes it), nobody, or that it could not be read. */
    const sessionAt = async (p, first) => {
        try {
            const cookie = (await p.context.cookies(`${S}://${first}.${root}/`)).find((one) => one.name === "__Host-SESSION");
            if (!cookie || !cookie.value) return { sub: undefined };
            return { sub: JSON.parse(Buffer.from(cookie.value.split(".")[1], "base64url").toString()).sub };
        } catch {
            return { unread: true };
        }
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

    /** The ways the sign-up service's first page offers, each by its name and what its press reads. */
    const waysRead = (page) => page.locator("#providers button").evaluateAll((all) => all.map((b) => ({ name: b.dataset.provider ?? "", label: (b.textContent ?? "").replace(/\s+/g, " ").trim() }))).catch(() => []);
    /** The sign-up service's first page once it has said what it does: its title, its lines and its ways. */
    const firstPageRead = async (page) => {
        await until(page, async () => hostOf(page) === SIGNUP && fileOf(page) === "/" && ((await waysRead(page)).length > 0 || (await rawOf(page, "#title")) !== "" || (await rawOf(page, "#notice")) !== ""), 60000);
        const ways = (await atRest(page, () => waysRead(page), 5000)) ?? [];
        return { at: place(page), title: await rawOf(page, "#title"), lede: await wordsOf(page, "#lede"), notice: await wordsOf(page, "#notice"), ways };
    };
    /** The first page by its own address, as the sign-in page writes it for a visitor: for a visitor whose way in is not what the line is about. */
    const firstPageByAddress = async (p) => {
        await p.page.goto(firstPageAt).catch(() => {});
        return firstPageRead(p.page);
    };
    /** A way of the first page pressed, and where the tab comes to rest: an invitation's page, a page of the service with a notice, a page of the walk's own provider, or an error page of the browser's. */
    const pressWay = async (p, name) => {
        const page = p.page;
        await page.locator(`#providers button[data-provider="${name}"]`).first().click({ timeout: T });
        const rest = await until(
            page,
            async () => {
                if (hostOf(page) === INVITE && (await shows(page, "#invite h1"))) return "an invitation's page";
                if (hostOf(page) === SIGNUP && (await rawOf(page, "#notice")) !== "") return fileOf(page) === "/ready" ? "the page that makes the invitation, with a notice" : "the first page, with a notice";
                // (A grant passes the stand-in without a page of its own: a page of it that stays is its refusal.)
                const stays = async (there) => {
                    if (!there()) return false;
                    await page.waitForTimeout(700);
                    return there();
                };
                if (provider !== undefined && (await stays(() => hostOf(page) === provider))) return "a page of the stand-in's own: it sent the browser nowhere";
                if (await stays(() => page.url().startsWith("chrome-error://"))) return "an error page of the browser's own: the address it was sent to did not answer it";
                return undefined;
            },
            REST_MS,
        );
        return rest || `nowhere within ${REST_MS / 1000} s`;
    };
    /**
     * An invitation's page, read (Invite ui src/accept.ts draws it into `#invite`): where the tab is, whether the name
     * field is open, and what the page says it gives. The part after # is counted, and said to the output guard; it is
     * read into no line.
     */
    const invitationRead = async (p) => {
        const page = p.page;
        await until(page, async () => hostOf(page) === INVITE && ((await shows(page, "#invite form #handle:not([disabled])")) || (await shows(page, "#invite p.lede"))), 15000);
        let fragment = 0;
        try {
            const after = new URL(page.url()).hash.slice(1);
            fragment = after.length;
            if (after.length >= 16) say(after);
        } catch {
            // (An address that is none: counted as nothing.)
        }
        const gives = await page
            .evaluate(() => ({
                rows: [...document.querySelectorAll("#invite dl.gives dt")].map((dt) => ({ name: (dt.firstChild?.textContent ?? "").trim(), amount: (dt.nextElementSibling?.textContent ?? "").trim() })),
                text: (document.getElementById("invite")?.innerText ?? "").replace(/\s+/g, " ").trim(),
            }))
            .catch(() => ({ rows: [], text: "" }));
        return {
            host: hostOf(page),
            file: fileOf(page),
            at: place(page).replace(/\/i\/.*$/, "/i/<the invitation>"),
            fragment,
            form: await shows(page, "#invite form #handle:not([disabled])"),
            head: await wordsOf(page, "#invite h1"),
            notice: await wordsOf(page, "#notice"),
            hostGives: await wordsOf(page, "#invite p.host-gives"),
            rows: gives.rows,
            text: gives.text,
            buttons: [await wordsOf(page, '#invite form button[type="submit"]'), await wordsOf(page, "#invite form button.other")],
        };
    };
    /** The account's secret key typed on the vault's own page, which asks for it: the top page of the vault's host and no frame. Gives the screen's title. */
    const typeKey = async (p, key) => {
        const page = p.page;
        check(hostOf(page) === VAULT && fileOf(page) === "/passkey.html", `a secret key is asked for at ${place(page)}: it is typed on the vault's own page only`);
        check(await page.evaluate(() => window.top === window), "the page that asks for the secret key is in a frame");
        const title = await wordsOf(page, "#title");
        p.marked = true;
        await page.fill("#sk-field", key);
        check(await until(page, async () => (await page.locator("#sk-go").first().getAttribute("aria-disabled")) !== "true", T), `the key was typed at the vault's "${title}", and its button stays off: "${await wordsOf(page, "#sk-why")}"`);
        await page.click("#sk-go", { timeout: T });
        return title;
    };
    /**
     * THE ACCOUNT MADE ON THE INVITATION'S PAGE: the name typed and found free, and one of the page's two roads. Without
     * `key`: "Create passkey", the page's own button; the window it opens is given the visitor's device, which answers
     * what the vault's page asks of it. With `key`: "Other options" under that button, and the key typed where the
     * vault's window asks for it. Either way the person goes on in that window: the vault's screens are told in order,
     * the vault's own press is pressed where it is one of a passkey's road, any other press it offers ends the wait as a
     * find, and the window is followed until it rests at Home. The invitation's page is read once more and closed.
     */
    const makeAccount = async (p, name, key) => {
        const byKey = key !== undefined;
        const invite = p.page;
        await invite.fill("#handle", name);
        const free = await until(invite, async () => ((await invite.locator("#handle-says").first().innerText().catch(() => "")) ?? "").includes(`${name} is free`), T);
        check(free, `the name was typed, and the invitation's page says of it: "${await wordsOf(invite, "#handle-says")}"`);
        const selector = byKey ? "#invite form button.other" : '#invite form button[type="submit"]';
        const label = await rawOf(invite, selector);
        check(label === (byKey ? BY_KEY : BY_PASSKEY), `the invitation's ${byKey ? "small press under its button" : "button"} reads "${plain(label, 80)}"; expected: "${byKey ? BY_KEY : BY_PASSKEY}"`);
        const from = p.road.length;
        const asked = p.passkeys.length;
        const [vault] = await Promise.all([p.context.waitForEvent("page", { timeout: T }), invite.locator(selector).first().click({ timeout: T })]);
        p.page = vault;
        if (byKey) p.marked = true;
        else await giveDevice(p, vault);
        const seen = { byKey, screen: "", screens: [], did: [], stopped: "" };
        let typed = false;
        let pressed = 0;
        for (const end = Date.now() + 150000; ; ) {
            if (atHome(vault)) {
                await vault.waitForTimeout(600);
                if (atHome(vault)) break;
                continue;
            }
            if (Date.now() > end) {
                seen.stopped = "the wait for Home ended";
                break;
            }
            if (hostOf(vault) === VAULT) {
                const title = await rawOf(vault, "#title");
                if (title && title !== seen.screens.at(-1)) seen.screens.push(title);
                if (byKey && !typed && (await shows(vault, "#sk-field"))) {
                    seen.screen = await typeKey(p, key);
                    typed = true;
                } else if (!byKey && (await shows(vault, "#fb-keep:not([hidden])"))) {
                    // (A password to keep is on this screen: nothing of the window is pictured or read from here.)
                    p.marked = true;
                    seen.stopped = "the vault's page showed a password to keep, as for a passkey that gives no secret";
                    break;
                } else if (await shows(vault, "#act:not([hidden])")) {
                    const press = await rawOf(vault, "#act");
                    if (!byKey && VAULT_PRESSES.includes(press) && pressed < 2) {
                        await vault.click("#act", { timeout: T }).catch(() => {});
                        pressed += 1;
                        seen.did.push(`the vault's page offered its own press "${press}", which was pressed`);
                    } else {
                        seen.stopped = `the vault's page showed "${plain(title, 120)}", "${await wordsOf(vault, "#lede")}", with the press "${plain(press, 60)}"`;
                        break;
                    }
                }
            }
            await vault.waitForTimeout(250);
        }
        // (The vault's document, where a key was typed, is gone once the window is on a page of another host.)
        if (hostOf(vault) !== VAULT) p.marked = false;
        const left = plain(await invite.locator("#invite").first().innerText({ timeout: 2000 }).catch(() => ""), 200);
        await invite.close().catch(() => {});
        return { ...seen, end: atHome(vault) && !seen.stopped ? "Home" : place(vault), left, road: p.road.slice(from), asked: p.passkeys.slice(asked) };
    };

    return {
        BY_PASSKEY,
        BY_KEY,
        VAULT_PRESSES,
        check,
        hostOf,
        fileOf,
        pageName,
        place,
        atHome,
        shows,
        until,
        atRest,
        wordsOf,
        rawOf,
        giveDevice,
        sessionAt,
        homeShows,
        waysRead,
        firstPageRead,
        firstPageByAddress,
        pressWay,
        invitationRead,
        typeKey,
        makeAccount,
    };
};

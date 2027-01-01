import { appNamePattern } from "../../../../shared-ui/lib/account-form.ts";
import { accountName } from "../../../CommonApi/common/packages/common-lib/src/account-number";
import { otherAccountKeyWords, otherAppKeyWords } from "./arrive";
import { type Who, throughHome } from "./asks";
import { couldNotAsk } from "./roles-core";
// WHICH APP BILLS IS THE CHAIN'S WORD.
//
// The account's fuel is said by the app that bills, and which app that is differs from network to network: a
// network names one, or none (nobody bills there, and there is no fuel to show). So the dock holds no such name of
// its own. It reads the chain's: the transaction service's read `billingService`, asked through the dock's own
// host for the account that is signed in (asks.ts `throughHome`: there is no address to ask at for a visitor, and
// a visitor's dock shows no account line that would need one).
//
// THE READ IS ONE PREPARED QUERY (billing-query.ts, a part of the page by itself), POSTed at the service's `/pql`;
// the answer is packed bytes, read to the `{ data, errors }` a GraphQL answer is. No text of a query is sent, and
// THE ANSWER NAMES THE APP BY ITS ACCOUNT NUMBER (`{ value }`, the number in decimal digits), not by a text: the
// name is what that number spells (`accountName`).
//
// The first successful answer is kept for the load. A failed read can be retried by the first grid's bounded
// retries (main.ts `askStart`) or the next event that opens the account's figures (`openFigures`).

/** The service that answers for the chain itself. */
const CHAIN_APP = "transact";
/** How long the node is given to answer. After that the read is not had by that asking. */
const BILLING_ASK_MS = 10_000;

/** The app the chain names as the one that bills; `null`: it names none, nobody bills. */
export type Billing = string | null;

/** An account number as the prepared answer writes it: decimal digits, no sign, no leading zero, at most 64 bits' worth. */
const NUMBER = /^[1-9][0-9]{0,19}$/;

/**
 * THE CHAIN'S ANSWER, READ STRICTLY. An app: `billingService` is `{ value }`, an account's number, and the number
 * spells an app's account name. `null`: the member is there, it is `null`, and the answer carries no error: the chain
 * names none. `undefined`: NOT READ, for everything else (an answer with errors, no data, no such member, a value
 * that is no account's number or whose number spells no app's name; a bare text is none either: the prepared answer
 * never holds one). "Nobody bills" is said only by an answer that says it: a read that failed is never taken for it,
 * since that would take the fuel off the bar of an account that is billed.
 */
export const billingOf = (reply: unknown): Billing | undefined => {
    if (typeof reply !== "object" || reply === null) return undefined;
    const { data, errors } = reply as { data?: unknown; errors?: unknown };
    if (errors !== undefined && !(Array.isArray(errors) && errors.length === 0)) return undefined;
    if (typeof data !== "object" || data === null) return undefined;
    // (A member that is not there is `undefined`, which is no account: not read.)
    const named = (data as { billingService?: unknown }).billingService;
    if (named === null) return null;
    if (typeof named !== "object") return undefined;
    const number = (named as { value?: unknown }).value;
    if (typeof number !== "string" || !NUMBER.test(number)) return undefined;
    const name = accountName(BigInt(number));
    return appNamePattern.test(name) ? name : undefined;
};

/**
 * THE REQUEST, for `who`: the node's own answer, never the browser's copy of an earlier one. `undefined` (not read)
 * for a visitor, who is asked for nothing, and wherever the node does not answer with the read: the request fails,
 * the node refuses it, or the answer is not the read's (bytes that are no answer are a failure of the reading).
 */
export const askBilling =
    (fetcher: typeof fetch) =>
    async (who: Who): Promise<Billing | undefined> => {
        const at = throughHome(who, CHAIN_APP, "/pql");
        if (!at) return undefined;
        try {
            const { WHO_BILLS } = await import("./billing-query");
            const reply = await fetcher(at, { method: "POST", headers: { "Content-Type": "application/x-pql" }, body: WHO_BILLS.request() as BodyInit, cache: "no-store", signal: AbortSignal.timeout(BILLING_ASK_MS) });
            return reply.ok ? billingOf(WHO_BILLS.read(new Uint8Array(await reply.arrayBuffer()))) : undefined;
        } catch {
            return undefined;
        }
    };

/**
 * THE CHAIN'S WORD, KEPT FOR THE LOAD. `read` asks where it is not had; an answer (an app, or `null`) is kept and
 * not asked for again. A READ THAT FAILED KEEPS NOTHING: `app` stays `undefined`, and the next `read` asks again.
 * Two reads under way together wait for ONE request. Nothing here asks by itself.
 */
export const billing = (ask: () => Promise<Billing | undefined>) => {
    let app: Billing | undefined;
    let underWay: Promise<Billing | undefined> | undefined;
    return {
        /** The app that bills; `null`: nobody bills; `undefined`: not read (not asked yet, or the read failed). */
        get app(): Billing | undefined {
            return app;
        },
        read(): Promise<Billing | undefined> {
            if (app !== undefined) return Promise.resolve(app);
            underWay ??= Promise.resolve()
                .then(ask)
                .catch(() => undefined)
                .then((said) => {
                    underWay = undefined;
                    if (said !== undefined) app = said;
                    return said;
                });
            return underWay;
        },
    };
};

/**
 * WHAT THE ACCOUNT'S PANEL SAYS OF REMOVING A PUBLISHED KEY, by the chain's word (`said`, as `billing` holds it).
 * The removal is one transaction of the account's. THAT IT IS "PAID FROM YOUR FUEL" IS SAID ONLY WHERE THE CHAIN
 * NAMES AN APP THAT BILLS: where it names none there is no fuel, and where its word is not read the dock does not
 * know of any, so the sentence that could be untrue on the network it is read on is not said there.
 * - `account`: the account's own row holds another passkey's key;
 * - `app`: the row of the app named does;
 * - `removing`: while the removal is under way.
 */
export const keyWords = (said: Billing | undefined) => {
    const paid = typeof said === "string" ? ", paid from your fuel" : "";
    // The sentences are the dock's own (arrive.ts): one place holds them. What pays is said after the transaction
    // they name; billing.test.ts holds that they name it in these words.
    const withCost = (words: string) => words.replace("(one transaction of your account's)", `(one transaction of your account's${paid})`);
    return {
        account: withCost(otherAccountKeyWords()),
        app: (app: string) => withCost(otherAppKeyWords(app)),
        removing: `Removing… One transaction of your account's${paid}.`,
    };
};

// Resolve the network's billing slot before saving an initial grid.
export const resourceCandidates = (names: readonly string[], provider: Billing | undefined) => {
    // Only an explicit null can remove the provider. Reject an unread answer so askStart retries before saving the grid.
    if (provider === undefined) throw couldNotAsk("billingService did not answer");
    return [...new Set(names.flatMap((name) => name === "$billing" ? (provider === null ? [] : [provider]) : [name]))];
};

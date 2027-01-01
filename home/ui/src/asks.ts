import { accountNamePattern, appNamePattern } from "../../../../shared-ui/lib/account-form.ts";
// A visitor can read only the network's public branding.
//
// Home's page asks other apps through its own host (its content policy lets it ask nowhere else), and it does so
// FOR THE PERSON WHO IS SIGNED IN: their apps, the pictures of those, a download. With
// nobody signed in there is nobody to ask for. Only publicBrand is available, with credentials omitted. Home offers sign
// in, and frames an app's own page as it does for anybody. What a visitor sees of an app (the store's
// list and its pictures, say) is that app's own page, asking its own host.
//
// THIS FILE IS THE ONE PLACE AN ADDRESS OF THAT KIND IS MADE. Every request of Home's for something of another app
// takes its address from `throughHome`, which has none for a visitor; and the test beside this file reads Home's
// sources and fails if such an address is written anywhere else. So "who is asked for" cannot be forgotten at one
// place: there is no address to ask at without saying who.

/** Who Home is open as: an account; `null`: nobody (a visitor); `undefined`: not known yet. */
export type Who = string | null | undefined;

// THE APPS WHOSE CLIENT PLUGINS THE DOCK ASKS BY NAME, as each app's own view (hooks-live.ts asks; `dockMayAsk`, below,
// says which apps the dock's own questions may go to). The store's is in store.ts (`STORE_APP`); the dock's own in carry.ts.
// (THE APP THAT BILLS IS NOT AMONG THEM: which app says the account's fuel is the chain's word, billing.ts.)
/** The app whose plugin says a balance. */
export const WALLET_APP = "tokens";
export const CONTACTS_APP = "contacts";
export const PROFILE_APP = "profiles";
export const KEY_ROOTS_APP = "key-roots";
export const HOSTS_APP = "hosts";
/** The role registry's app: the one whose client plugin the dock asks which accounts an account may act as. */
export const REGISTRY_APP = "roles";
/** The accounts app: the one whose client plugin the dock asks for accounts' pictures, whom an account's signing is done by, and what an account given by its number is called. */
export const ACCOUNTS_APP = "accounts";

/**
 * WHICH APPS' PLUGINS THE DOCK'S OWN QUESTIONS MAY GO TO, with what the dock's page knows of `app` (main.ts hands
 * it; the dock's carrier holds every question, channel and live query of the dock's own to it: carry.ts `asks`):
 * - `listed`: an app the store lists (the balance, the store itself).
 * - `dock`: the dock itself, whose own plugin keeps its settings file.
 * - `onStack`: an auth service on the stack of roles in use, listened to for a change of members.
 * - `bills`: the app the chain names as the one that bills (billing.ts), asked the account's fuel, LISTED IN THE STORE
 *   OR NOT: the chain's own word names it, and a network need not list it, or have a store at all.
 * AND FIVE OF THE NETWORK'S OWN, LISTED IN THE STORE OR NOT, each made by a package of the base: the Hosts registry
 * (the question about a host is put only after the registry is read, and a network whose store does not list Hosts
 * must not thereby answer every such question "not registered"), the key directory (the account's own panel), the
 * role registry (the Roles section), profiles (where an account that is sent to is reached) and accounts (the
 * pictures of accounts; whom an account's signing is done by: its auth service; and what an account given by its
 * number is called).
 * OF ACCOUNTS THE DOCK ONLY READS: it asks for pictures by a call (hooks-live.ts `pictures`, `rings`) and opens two
 * live queries (`authServices`, `accountNames`); it says no press to that plugin, and a live query is never a
 * press (carry.ts `live`).
 * NO OTHER APP BY ITS NAME: an app the store does not list is not asked, whatever it is called.
 */
export const dockMayAsk = (app: string, known: { listed: boolean; dock: boolean; onStack: boolean; bills: boolean }): boolean =>
    known.listed || known.dock || app === HOSTS_APP || app === KEY_ROOTS_APP || app === REGISTRY_APP || app === PROFILE_APP || app === ACCOUNTS_APP || known.onStack || known.bills;

/** Whether Home may ask anything of another app: only for an account that is signed in. Not for a visitor, and not before it is known. */
export const mayAskApps = (who: Who): who is string => typeof who === "string" && who.length > 0;

const NAME = accountNamePattern;
const APP = appNamePattern;
const DOOR = "/proxy/";

/**
 * THE ADDRESS, AT HOME'S OWN HOST, OF `path` OF `app`, to ask at for `who`. Undefined for a visitor, while who is
 * signed in is not known, and for what is not an app's name or a path: there is then nothing to ask.
 */
export const throughHome = (who: Who, app: string, path: string): string | undefined => (mayAskApps(who) && APP.test(app) && path.startsWith("/") ? `${DOOR}${app}${path}` : undefined);

/**
 * WHO THE NODE SAYS THIS HOST'S SESSION IS FOR, from its answer at Home's own `/common/whoami` (a page of Home's
 * that is not the dock asks it itself). An account; `null`: nobody; `undefined`: the answer does not say.
 */
export const whoOf = (answer: unknown): Who => {
    if (typeof answer !== "object" || answer === null) return undefined;
    const said = (answer as { account?: unknown }).account;
    if (said === null || said === "") return null;
    return typeof said === "string" && NAME.test(said) ? said : undefined;
};

/** A public network profile or a single raw chunk referenced by it.
 * Only used with credentials omitted. All app and user queries still go through throughHome. */
export const publicBrand = (cid?: string): string | undefined => cid === undefined
    ? DOOR + "branding/pql"
    : /^bafkrei[a-z2-7]{52}$/.test(cid) ? DOOR + "ipfs/ipfs/" + cid : undefined;

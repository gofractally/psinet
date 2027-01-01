// THE NETWORK'S NAME AND LOGO IN THE DOCK (README, decision 42): read from the network's own profile document, the
// way Branding's PROFILE.md says a page reads it, and kept on the device for the first picture of the next load.
//
//   1. `branding`'s query says which document is the network's (`networkProfile`: a content id). Asked through
//      the dock’s own host. A visitor can only read a public profile, with credentials omitted. ONE PREPARED
//      QUERY at the service's `/pql` (brand-query.ts).
//   2. The document comes from the network's Files by that id, and IS CHECKED: at most 16 KiB, and its SHA-256 is
//      the one the id names. It is pjson (pjson.ts: psio's decoder).
//   3. Its `icon` is the id of the logo, fetched and checked the same way (at most 32 KiB; a PNG, JPEG or WebP),
//      and shown from memory (a `data:` address: the dock's policy lets a picture come from nowhere but the dock).
//
// A network with no profile has no name of this kind and no logo: the bar shows what it showed before (the proven
// name, or the host, and a letter). Nothing here is an account's.
//
// THE RECORD IS HELD TO THE CHAIN IT WAS READ ON (brand-core.ts `brandKeeper`): the first picture is the record's,
// and once this load's id is in (`brand.network`) a record of another chain, or of none, is dropped.
import { type Brand, BRAND_KEY, MAX_LOGO, MAX_PROFILE, brandKeeper, byId, digestOf, imageType, names, readProfile } from "./brand-core";
import { type Who, publicBrand, throughHome } from "./asks";
import { readPjson } from "./pjson";

const listeners = new Set<() => void>();
const keeper = brandKeeper(
    {
        read: () => {
            try {
                return localStorage.getItem(BRAND_KEY);
            } catch {
                return null;
            }
        },
        write: (text) => {
            try {
                localStorage.setItem(BRAND_KEY, text);
            } catch {
                // Not kept.
            }
        },
        drop: () => {
            try {
                localStorage.removeItem(BRAND_KEY);
            } catch {
                // Not kept.
            }
        },
    },
    () => {
        for (const fn of listeners) fn();
    },
);

/** The bytes an id names, checked; undefined: they did not come, are too many, or are not the id's. */
const checked = async (who: Who, id: string, most: number): Promise<Uint8Array | undefined> => {
    if (!digestOf(id)) return undefined;
    const address = who ? byId(who, id) : publicBrand(id);
    if (!address) return undefined;
    const reply = await fetch(address, { credentials: who ? "same-origin" : "omit", redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!reply.ok) return undefined;
    const bytes = new Uint8Array(await reply.arrayBuffer());
    if (!bytes.length || bytes.length > most) return undefined;
    return names(id, new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))) ? bytes : undefined;
};
const dataAddress = (type: string, bytes: Uint8Array) => {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(binary)}`;
};

// A sign-out or a later event invalidates every earlier in-flight answer.
// Only commit a complete checked profile, never a mixture of two revisions.
let generation = 0;
let confirmed = false;
const read = async (who: Who): Promise<boolean> => {
    const mine = ++generation;
    const address = who ? throughHome(who, "branding", "/pql") : publicBrand();
    if (!address || who === undefined) return false;
    // ONE PREPARED QUERY (brand-query.ts, a part of the page by itself), POSTed as one; the answer is packed bytes,
    // read to the `{ data, errors }` a GraphQL answer is. Bytes that are no answer are a failure of the reading.
    const { NETWORK_PROFILE } = await import("./brand-query");
    const reply = await fetch(address, {
        method: "POST", credentials: who ? "same-origin" : "omit", redirect: "error",
        cache: "no-store", signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/x-pql" }, body: NETWORK_PROFILE.request() as BodyInit,
    });
    if (!reply.ok) return false;
    const answer = NETWORK_PROFILE.read(new Uint8Array(await reply.arrayBuffer()));
    // (A branding service that refuses, or that has other definitions of the field, says so in an error and gives
    // no data: nothing is concluded.)
    if (mine !== generation || answer.errors?.length || !answer.data || !("networkProfile" in answer.data)) return false;
    const id = answer.data.networkProfile;
    if (id === null) {
        confirmed = true;
        keeper.took(undefined);
        return true;
    }
    if (typeof id !== "string" || !digestOf(id)) return false;
    if (confirmed && keeper.now?.profile === id && keeper.now.logo) return true;
    const document = await checked(who, id, MAX_PROFILE);
    if (!document || mine !== generation) return false;
    const said = readProfile(readPjson(document));
    const next: Omit<Brand, "network"> = { profile: id, ...(said.name ? { name: said.name } : {}) };
    if (said.icon) {
        const image = await checked(who, said.icon, MAX_LOGO);
        const type = image && imageType(image);
        if (!image || !type || mine !== generation) return false;
        next.logo = dataAddress(type, image);
    }
    confirmed = true;
    keeper.took(next);
    return true;
};

export const brand = {
    read: (who: Who): Promise<boolean> => read(who).catch(() => false),
    /** This load's chain id is in, or is not had (undefined): said before the first `read` (main.ts). */
    network(id: string | undefined) {
        confirmed = id !== undefined;
        keeper.network(id);
    },
    /** The network's name as people read it, where its profile says one. */
    get name(): string | undefined {
        return confirmed ? keeper.now?.name : undefined;
    },
    /** Its logo, as an address a picture can be shown from. */
    get logo(): string | undefined {
        return confirmed ? keeper.now?.logo : undefined;
    },
    /** `fn` is called when either becomes another. */
    onChange: (fn: () => void) => void listeners.add(fn),
};

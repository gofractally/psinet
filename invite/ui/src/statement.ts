// The signed invitation, version 2: its byte layout and its digest.
//
// An invitation is 320 bytes of fixed layout: nothing in it has a length of its own and
// nothing is optional, so a given invitation is written in one way only. The table of the
// layout, with a drawing, is in invite/statement/README.md; the Rust codec is that crate.
// Both codecs are held to one vector file, statement.vector.json, beside this file.
//
// What is signed, and what a registered link's record keeps, is the DIGEST: sha256 over
// the domain tag and then the 320 bytes. The tag names the version.
//
// This file reads and writes the bytes and works out the digest. It does not judge an
// invitation: whether it is in time, whose it is and what it may spend is the invite
// service's to decide when the link is used.

export type Bytes = Uint8Array<ArrayBuffer>;

/** The size of an invitation in bytes. Every invitation has exactly this size. */
export const STATEMENT_LENGTH = 320;

/** The size of a key in an invitation: a point of P-256, not compressed (04, X, Y). */
export const KEY_LENGTH = 65;

/** What goes in front of the bytes when they are hashed: the text and its ending zero. */
export const DOMAIN_TAG: Bytes = Uint8Array.from([
    ...Array.from("psibase/invite/2", (c) => c.charCodeAt(0)),
    0,
]);

/**
 * The link is registered: the chain holds a record of it, and that record's own funds pay for
 * it. Without it: a free link.
 */
export const FLAG_REGISTERED = 1;

/**
 * An account that exists already may accept the link. KEPT FOR LATER: the bit has its place so
 * that the layout need not change, and until accepting is built an invitation with it is
 * refused, for reading and writing alike.
 */
export const FLAG_EXISTING_ACCOUNT = 2;

const FLAGS_ALLOWED = FLAG_REGISTERED;
const FLAGS_KNOWN = FLAG_REGISTERED | FLAG_EXISTING_ACCOUNT;

/** The values of `flavor`. The codec carries the byte as it is. */
export const FLAVOR_PLAIN = 0;
export const FLAVOR_GIFT = 1;
export const FLAVOR_HOST = 2;

/**
 * An invitation's fields, in the order of the bytes. An account is its number; a 64-bit number
 * is a bigint.
 */
export type Statement = {
    chainId: Bytes;
    inviteService: bigint;
    child: bigint;
    parent: bigint;
    authSequence: bigint;
    inviteId: Bytes;
    issuerKey: Bytes;
    temporaryKey: Bytes;
    validFrom: bigint;
    expires: bigint;
    maxUses: number;
    flavor: number;
    billing: bigint;
    token: number;
    starterFuel: bigint;
    gift: bigint;
    maxTransactionBytes: number;
    maxClaimGas: bigint;
    optionalTarget: bigint;
    flags: number;
    app: bigint;
    appArg: Bytes;
};

/** The fields' names and sizes in the order of the bytes. The sizes add up to STATEMENT_LENGTH. */
export const FIELDS: readonly (readonly [keyof Statement, number])[] = [
    ["chainId", 32],
    ["inviteService", 8],
    ["child", 8],
    ["parent", 8],
    ["authSequence", 8],
    ["inviteId", 16],
    ["issuerKey", KEY_LENGTH],
    ["temporaryKey", KEY_LENGTH],
    ["validFrom", 8],
    ["expires", 8],
    ["maxUses", 4],
    ["flavor", 1],
    ["billing", 8],
    ["token", 4],
    ["starterFuel", 8],
    ["gift", 8],
    ["maxTransactionBytes", 4],
    ["maxClaimGas", 8],
    ["optionalTarget", 8],
    ["flags", 1],
    ["app", 8],
    ["appArg", 32],
];

/**
 * Why bytes are not an invitation, or why an invitation is not written: in the words the vector
 * file uses.
 */
export type Refusal = "length" | "unknown flag" | "reserved flag";

/** Whether what `decode` or `encode` answered is a refusal. */
export const refused = (answer: Statement | Bytes | Refusal): answer is Refusal =>
    typeof answer === "string";

// An unknown bit is looked for first: both kinds of bit together are refused as unknown.
const flagsRefusal = (flags: number): Refusal | undefined => {
    if (flags & ~FLAGS_KNOWN) return "unknown flag";
    if (flags & ~FLAGS_ALLOWED) return "reserved flag";
    return undefined;
};

/**
 * Reads an invitation. Refused: any size but 320 bytes; a flag nobody knows; a flag kept for
 * later.
 */
export const decode = (bytes: Uint8Array): Statement | Refusal => {
    if (bytes.length !== STATEMENT_LENGTH) return "length";
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let at = 0;
    const step = (size: number) => (at += size) - size;
    const some = (size: number): Bytes => {
        const from = step(size);
        return Uint8Array.from(bytes.subarray(from, from + size));
    };
    const u8 = () => view.getUint8(step(1));
    const u32 = () => view.getUint32(step(4), true);
    const u64 = () => view.getBigUint64(step(8), true);
    // (The members of an object are worked out in the order they are written: the order of the
    // bytes.)
    const statement: Statement = {
        chainId: some(32),
        inviteService: u64(),
        child: u64(),
        parent: u64(),
        authSequence: u64(),
        inviteId: some(16),
        issuerKey: some(KEY_LENGTH),
        temporaryKey: some(KEY_LENGTH),
        validFrom: u64(),
        expires: u64(),
        maxUses: u32(),
        flavor: u8(),
        billing: u64(),
        token: u32(),
        starterFuel: u64(),
        gift: u64(),
        maxTransactionBytes: u32(),
        maxClaimGas: u64(),
        optionalTarget: u64(),
        flags: u8(),
        app: u64(),
        appArg: some(32),
    };
    if (at !== STATEMENT_LENGTH) throw new Error("the fields do not fill the invitation");
    return flagsRefusal(statement.flags) ?? statement;
};

/**
 * Writes the invitation. Refused where `decode` would refuse the bytes: nothing is written that
 * cannot be read. A field that does not fit its place (bytes of another size, a number that is
 * not whole or is out of range) is the caller's mistake and throws a RangeError.
 */
export const encode = (statement: Statement): Bytes | Refusal => {
    const out = new Uint8Array(STATEMENT_LENGTH);
    const view = new DataView(out.buffer);
    let at = 0;
    const step = (size: number) => (at += size) - size;
    const some = (name: string, value: Uint8Array, size: number) => {
        if (!(value instanceof Uint8Array) || value.length !== size)
            throw new RangeError(`${name} is ${size} bytes`);
        out.set(value, step(size));
    };
    const whole = (name: string, value: number, most: number) => {
        if (!Number.isInteger(value) || value < 0 || value > most)
            throw new RangeError(`${name} is a whole number from 0 to ${most}`);
        return value;
    };
    const u8 = (name: string, value: number) => view.setUint8(step(1), whole(name, value, 0xff));
    const u32 = (name: string, value: number) =>
        view.setUint32(step(4), whole(name, value, 0xffffffff), true);
    const u64 = (name: string, value: bigint) => {
        if (typeof value !== "bigint" || value < 0n || value > 0xffffffffffffffffn)
            throw new RangeError(`${name} is a bigint from 0 to 2^64 - 1`);
        view.setBigUint64(step(8), value, true);
    };
    some("chainId", statement.chainId, 32);
    u64("inviteService", statement.inviteService);
    u64("child", statement.child);
    u64("parent", statement.parent);
    u64("authSequence", statement.authSequence);
    some("inviteId", statement.inviteId, 16);
    some("issuerKey", statement.issuerKey, KEY_LENGTH);
    some("temporaryKey", statement.temporaryKey, KEY_LENGTH);
    u64("validFrom", statement.validFrom);
    u64("expires", statement.expires);
    u32("maxUses", statement.maxUses);
    u8("flavor", statement.flavor);
    u64("billing", statement.billing);
    u32("token", statement.token);
    u64("starterFuel", statement.starterFuel);
    u64("gift", statement.gift);
    u32("maxTransactionBytes", statement.maxTransactionBytes);
    u64("maxClaimGas", statement.maxClaimGas);
    u64("optionalTarget", statement.optionalTarget);
    u8("flags", statement.flags);
    u64("app", statement.app);
    some("appArg", statement.appArg, 32);
    if (at !== STATEMENT_LENGTH) throw new Error("the fields do not fill the invitation");
    return flagsRefusal(statement.flags) ?? out;
};

/** The bytes that are hashed: the domain tag, then the invitation's 320 bytes. */
export const signedBytes = (statement: Uint8Array): Bytes => {
    if (statement.length !== STATEMENT_LENGTH)
        throw new RangeError(`an invitation is ${STATEMENT_LENGTH} bytes`);
    const out = new Uint8Array(DOMAIN_TAG.length + STATEMENT_LENGTH);
    out.set(DOMAIN_TAG);
    out.set(statement, DOMAIN_TAG.length);
    return out;
};

/**
 * The digest of an invitation's bytes: sha256 over `signedBytes`. It is what the issuer of a
 * free link signs and what the record of a registered link keeps. (A key of this page signs it
 * by signing `signedBytes` with ECDSA over SHA-256: the browser hashes the bytes itself.) The
 * bytes are hashed as they are: whether they read as an invitation is `decode`'s to say.
 */
export const digest = async (statement: Uint8Array): Promise<Bytes> =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", signedBytes(statement)));

// SubjectPublicKeyInfo of a P-256 key, up to the point: SEQUENCE (89 bytes) of the algorithm
// (id-ecPublicKey, prime256v1) and a BIT STRING (66 bytes, none unused).
const P256_KEY_HEAD = [
    0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a,
    0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
];

/**
 * A key of an invitation as a claim of a transaction holds it: the DER SubjectPublicKeyInfo of
 * the P-256 key whose point is `key`. The temporary key, in this form, is the key of the claim
 * of the transaction that uses the link. The 65 bytes are copied as they are: whether they are
 * a point of the curve is the chain's key checker's to say.
 */
export const claimKey = (key: Uint8Array): Bytes => {
    if (key.length !== KEY_LENGTH) throw new RangeError(`a key is ${KEY_LENGTH} bytes`);
    return Uint8Array.from([...P256_KEY_HEAD, ...key]);
};

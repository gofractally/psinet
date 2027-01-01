import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
    DOMAIN_TAG,
    FIELDS,
    FLAG_EXISTING_ACCOUNT,
    FLAG_REGISTERED,
    KEY_LENGTH,
    STATEMENT_LENGTH,
    type Bytes,
    type Refusal,
    type Statement,
    claimKey,
    decode,
    digest,
    encode,
    refused,
    signedBytes,
} from "./statement";

// The vector file the Rust codec reads too (invite/statement/tests/vector.rs). Its first entry
// says how to read it.
type Stated = Record<keyof Statement, string | number>;
type Vector = {
    domainTag: string;
    statementLength: number;
    valid: { name: string; fields: Stated; bytes: string; digest: string }[];
    refused: { name: string; bytes: string; reason: Refusal }[];
    claimKeys: { point: string; claim: string }[];
};
const vector = JSON.parse(
    readFileSync(new URL("./statement.vector.json", import.meta.url), "utf8"),
) as Vector;

const toHex = (bytes: Uint8Array) =>
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string): Bytes =>
    Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

// An invitation's fields as the vector file states them: bytes as hex, 64-bit numbers as
// decimal text.
const shown = (statement: Statement): Stated =>
    Object.fromEntries(
        FIELDS.map(([name]) => {
            const value = statement[name];
            if (value instanceof Uint8Array) return [name, toHex(value)];
            return [name, typeof value === "bigint" ? value.toString() : value];
        }),
    ) as Stated;
const wide = new Set<keyof Statement>(
    FIELDS.filter(([, size]) => size === 8).map(([name]) => name),
);
const stated = (fields: Stated): Statement =>
    Object.fromEntries(
        FIELDS.map(([name]) => {
            const value = fields[name];
            if (typeof value === "number") return [name, value];
            return [name, wide.has(name) ? BigInt(value) : fromHex(value)];
        }),
    ) as Statement;

const must = <T>(answer: T | Refusal): T => {
    if (typeof answer === "string") throw new Error(`refused: ${answer}`);
    return answer;
};

// The first valid case's bytes: what the tests below change.
const good = () => fromHex(vector.valid[0].bytes);
const offsetOf = (field: keyof Statement) => {
    let at = 0;
    for (const [name, size] of FIELDS) {
        if (name === field) return at;
        at += size;
    }
    throw new Error(`no field ${field}`);
};

describe("the signed invitation, version 2", () => {
    it("reads and writes the vector's invitations and gives their digests", async () => {
        expect(toHex(DOMAIN_TAG)).toBe(vector.domainTag);
        expect(vector.statementLength).toBe(STATEMENT_LENGTH);
        expect(vector.valid.length).toBe(3);
        for (const one of vector.valid) {
            const bytes = fromHex(one.bytes);
            expect(shown(must(decode(bytes))), one.name).toEqual(one.fields);
            expect(toHex(must(encode(stated(one.fields)))), one.name).toBe(one.bytes);
            expect(toHex(await digest(bytes)), one.name).toBe(one.digest);
            expect(toHex(signedBytes(bytes))).toBe(vector.domainTag + one.bytes);
        }
        // The three cases are three different invitations.
        expect(must(decode(fromHex(vector.valid[0].bytes))).flags & FLAG_REGISTERED).toBe(0);
        const second = must(decode(fromHex(vector.valid[1].bytes)));
        expect(second.flags & FLAG_REGISTERED).toBe(FLAG_REGISTERED);
        expect(new Set(vector.valid.map((one) => one.digest)).size).toBe(3);
    });

    it("reads bytes that lie inside a larger buffer", () => {
        const padded = new Uint8Array(STATEMENT_LENGTH + 7);
        padded.set(good(), 5);
        const inside = padded.subarray(5, 5 + STATEMENT_LENGTH);
        expect(shown(must(decode(inside)))).toEqual(vector.valid[0].fields);
    });

    it("names the fields as the vector does, and they fill the 320 bytes", () => {
        expect(FIELDS.reduce((sum, [, size]) => sum + size, 0)).toBe(STATEMENT_LENGTH);
        expect(FIELDS.length).toBe(22);
        const names = FIELDS.map(([name]) => name as string).sort();
        expect(names).toEqual(Object.keys(vector.valid[0].fields).sort());
    });

    it("refuses what the vector says is refused, for its reason", () => {
        expect(vector.refused.length).toBeGreaterThan(0);
        for (const one of vector.refused)
            expect(decode(fromHex(one.bytes)), one.name).toBe(one.reason);
        // The file holds every kind of refusal, and the two sizes beside the right one.
        const reasons = vector.refused.map((one) => one.reason);
        for (const reason of ["length", "unknown flag", "reserved flag"])
            expect(reasons).toContain(reason);
        const sizes = vector.refused.map((one) => one.bytes.length / 2);
        expect(sizes).toContain(STATEMENT_LENGTH - 1);
        expect(sizes).toContain(STATEMENT_LENGTH + 1);
    });

    it("refuses one byte short and one byte long", () => {
        const bytes = good();
        expect(refused(decode(bytes))).toBe(false);
        expect(decode(bytes.subarray(0, STATEMENT_LENGTH - 1))).toBe("length");
        expect(decode(bytes.subarray(1))).toBe("length");
        expect(decode(Uint8Array.from([...bytes, 0]))).toBe("length");
        expect(decode(new Uint8Array(0))).toBe("length");
        expect(decode(signedBytes(bytes))).toBe("length");
        expect(() => signedBytes(bytes.subarray(1))).toThrow(RangeError);
    });

    it("takes two flag bytes of the 256 and refuses the rest, reading and writing", () => {
        const at = offsetOf("flags");
        const fields = must(decode(good()));
        let taken = 0;
        for (let value = 0; value < 256; value++) {
            const bytes = good();
            bytes[at] = value;
            let expected: Refusal | undefined;
            if (value & ~(FLAG_REGISTERED | FLAG_EXISTING_ACCOUNT)) expected = "unknown flag";
            else if (value & FLAG_EXISTING_ACCOUNT) expected = "reserved flag";
            const read = decode(bytes);
            const written = encode({ ...fields, flags: value });
            expect(refused(read) ? read : undefined, `reading flags ${value}`).toBe(expected);
            expect(refused(written) ? written : undefined, `writing flags ${value}`).toBe(expected);
            if (!expected) taken++;
        }
        // Two values are taken: no flag, and the registered link's.
        expect(taken).toBe(2);
    });

    it("gives another digest when a byte of any field changes", async () => {
        const original = toHex(await digest(good()));
        const seen = new Set([original]);
        let at = 0;
        for (const [name, size] of FIELDS) {
            // The field's first byte and its last (one byte, for a field of one).
            for (const place of new Set([at, at + size - 1])) {
                const bytes = good();
                bytes[place] ^= 1;
                const changed = toHex(await digest(bytes));
                const why = `${name}: byte ${place} did not change the digest`;
                expect(seen.has(changed), why).toBe(false);
                seen.add(changed);
            }
            at += size;
        }
        expect(at).toBe(STATEMENT_LENGTH);
        // Every byte of the invitation is under the digest.
        for (let place = 0; place < STATEMENT_LENGTH; place++) {
            const bytes = good();
            bytes[place] ^= 0x80;
            expect(toHex(await digest(bytes)), `byte ${place}`).not.toBe(original);
        }
    });

    it("writes a key as a claim holds it, which is how the browser writes it too", async () => {
        expect(vector.claimKeys.length).toBe(2);
        for (const key of vector.claimKeys) {
            const point = fromHex(key.point);
            expect(point.length).toBe(KEY_LENGTH);
            expect(toHex(claimKey(point))).toBe(key.claim);
            const curve = { name: "ECDSA", namedCurve: "P-256" };
            const imported = await crypto.subtle.importKey("raw", point, curve, true, ["verify"]);
            const exported = new Uint8Array(await crypto.subtle.exportKey("spki", imported));
            expect(toHex(exported)).toBe(key.claim);
        }
        const first = must(decode(good()));
        expect(toHex(first.issuerKey)).toBe(vector.claimKeys[0].point);
        expect(toHex(first.temporaryKey)).toBe(vector.claimKeys[1].point);
        expect(() => claimKey(new Uint8Array(64))).toThrow(RangeError);
    });

    it("does not write a field that does not fit its place", () => {
        const fields = must(decode(good()));
        expect(refused(encode(fields))).toBe(false);
        expect(() => encode({ ...fields, issuerKey: new Uint8Array(64) })).toThrow(RangeError);
        expect(() => encode({ ...fields, appArg: new Uint8Array(33) })).toThrow(RangeError);
        expect(() => encode({ ...fields, maxUses: 0x100000000 })).toThrow(RangeError);
        expect(() => encode({ ...fields, token: -1 })).toThrow(RangeError);
        expect(() => encode({ ...fields, flavor: 1.5 })).toThrow(RangeError);
        expect(() => encode({ ...fields, flags: 256 })).toThrow(RangeError);
        expect(() => encode({ ...fields, gift: -1n })).toThrow(RangeError);
        expect(() => encode({ ...fields, expires: 1n << 64n })).toThrow(RangeError);
        const greatest = must(encode({ ...fields, expires: (1n << 64n) - 1n }));
        expect(greatest.length).toBe(STATEMENT_LENGTH);
    });
});

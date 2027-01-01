import { fromB64url } from "./link";

// Both documents are Invite under Home. Keep only ciphertext in this tab's
// Invite partition. The tab carries the opening key separately, in a fragment.
// Bind the envelope to the entire Vault destination, including account, network,
// return path, invitation id, and the choice of passkey or manual key.
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const aad = (destination: string) => new TextEncoder().encode("invite-approval-v2\n" + destination);
const address = (slot: string) => "signup:" + slot;
const maxAge = 15 * 60_000;
const mark = "join=";

export async function prepare(destination: string, secret: string, maximum = 0n) {
    const bytes = fromB64url(secret);
    if (bytes?.length !== 16) throw new Error("Invalid invitation");
    const raw = random(16);
    const iv = random(12);
    const slot = "i" + Array.from(random(10), (b) => b.toString(16).padStart(2, "0")).join("");
    const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
    const data = new Uint8Array(32);
    new DataView(data.buffer).setBigUint64(0, BigInt(Date.now()));
    data.set(bytes, 8);
    new DataView(data.buffer).setBigUint64(24, maximum);
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(destination) }, key, data));
    data.fill(0);
    sessionStorage.setItem(address(slot), encode(new Uint8Array([...iv, ...sealed])) + "\n" + destination);
    return destination + "#" + mark + slot + "." + encode(raw);
}

export function restore(saved: { envelope: string }, ticket: string) {
    sessionStorage.setItem(address(ticket.split(".")[0]), saved.envelope);
}

export async function consume(ticket: string) {
    const match = /^(i[a-f0-9]{20})\.([a-zA-Z0-9_-]{22})$/.exec(ticket);
    if (!match) return;
    const raw = fromB64url(match[2]);
    if (raw?.length !== 16 || encode(raw) !== match[2]) return;
    const slot = address(match[1]);
    const envelope = sessionStorage.getItem(slot);
    if (!envelope) return;
    sessionStorage.removeItem(slot);
    const [encrypted, destination] = envelope.split("\n");
    const box = fromB64url(encrypted);
    if (box?.length !== 60) return;
    const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: box.slice(0, 12), additionalData: aad(destination) }, key, box.slice(12)).catch(() => undefined);
    if (!data || data.byteLength !== 32) return;
    const age = Date.now() - Number(new DataView(data).getBigUint64(0));
    if (age >= 0 && age < maxAge) return { destination, secret: encode(new Uint8Array(data, 8, 16)), maximum: new DataView(data).getBigUint64(24), envelope };
}

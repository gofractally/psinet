import defaults from "./network-brand.json";

// Derived from the actual artwork at build time. A differently named network must use plain text.
declare const __HOME_LOGO__: string;
declare const __HOME_LETTERS__: string;
export type NetworkIdentity = { name: string; logo: string; wordmark: boolean; bundled: boolean };

export function networkIdentity(account: string | undefined, profile: { name?: string; logo?: string }): NetworkIdentity {
    const original = !account || account === defaults.network;
    const name = profile.name ?? (original ? defaults.name : account);
    const logo = profile.logo ?? "/psinet.png";
    const bundled = !profile.logo || profile.logo === __HOME_LOGO__;
    const wordmark = original && bundled && name === defaults.name && name.toLowerCase() === __HOME_LETTERS__.toLowerCase();
    return { name, logo, bundled, wordmark };
}

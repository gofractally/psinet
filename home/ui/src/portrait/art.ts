import { personCoin } from "./person-coin";
import { ROBOT_PARTS } from "./robot-parts";

// Both the small and the detailed rendition use the same account recipe
// as Contacts, Chat and Coinopoly. Photos are loaded as separate images.
export async function draw(account: string, large: boolean, photo: boolean) {
    const { svg } = await personCoin(account, { size: large ? 48 : 24, robots: ROBOT_PARTS, picture: photo ? "portrait" : undefined });
    const slot = svg.match(/<image href="portrait" [^>]*?width="([\d.]+)"[^>]*\/>/);
    const art = slot ? svg.replace(slot[0], "") : svg;
    return { src: "data:image/svg+xml," + encodeURIComponent(art), inset: slot ? (100 - Number(slot[1])) / 2 : 0 };
}

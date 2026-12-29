// These pages ship on psinet even where there is no App Store listing.
// Keep platform names (including reserved accounts) available to any explicit
// user choice, but offer only installed apps on the first Home screen.
import appStore from "../../../AppStore/icons/appstore.svg?raw";
import profile from "../../../AppStore/icons/profiles.svg?raw";
import key from "../../../../system/VerifyP384/listing/appstore/img/icon.svg?raw";
import { resourceCandidates, type Billing } from "./billing";
import { markPicture, type Named } from "./desk";
import { STORE_APP } from "./store";

const starters = new Set(["tokens", "ipfs", "profiles", "invite", "vserver", "accounts", "auth-sig"]);
export function startingApps(candidates: readonly Named[], provider: Billing | undefined): string[] {
    return resourceCandidates(candidates.map(({ app }) => app).filter((app) => starters.has(app)), provider);
}

// The Accounts page's own icon (system/Accounts/ui/index.html). The
// artwork is embedded, so opening an app or fetching its page is unnecessary.
const accounts = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='9' fill='#3b5bdb'/><circle cx='16' cy='13' r='5' fill='#fff'/><path d='M7 27a9 9 0 0 1 18 0z' fill='#fff'/></svg>";
const svg = (source: string) => "data:image/svg+xml," + encodeURIComponent(source.trim());
const localImages = new Map([
    ["accounts", svg(accounts)],
    ["profiles", svg(profile)],
    // AuthSig has no page icon. Reuse the platform key shape in its own color.
    ["auth-sig", svg(key.replace("P-384 keys", "Sign-in &amp; security").replace("#2fa59a", "#9b72ef").replace("#11665f", "#5c39bb"))],
    [STORE_APP, svg(appStore)],
]);

// The listing's current version always wins, including after a live update.
// Never add bundled icons to the Store's answers or grant an app a place.
export function appPicture(listed: { icon?: string } | undefined, told: Readonly<Record<string, string>>, app: string) {
    return listed?.icon ?? localImages.get(app) ?? markPicture(undefined, told, app);
}

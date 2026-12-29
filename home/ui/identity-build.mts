import fs from "node:fs";
import path from "node:path";

/** Read the compiled-in asset identity from the actual logo and lettering, in tests and builds alike. */
export function identityDefines(root: string) {
    return {
        __HOME_LOGO__: JSON.stringify("data:image/png;base64," + fs.readFileSync(path.resolve(root, "public/psinet.png")).toString("base64")),
        __HOME_LETTERS__: JSON.stringify(fs.readFileSync(path.resolve(root, "artwork/psinet-name.svg"), "utf8").match(/aria-label="([^"]+)"/)?.[1] ?? ""),
    };
}

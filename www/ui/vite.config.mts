import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import { type Plugin, defineConfig } from "vite";

import {
    createPsibaseConfig,
    createSharedViteConfig,
    verifyViteCache,
} from "../../../vite.shared";

const appDirectory = path.resolve(__dirname);
verifyViteCache(appDirectory);

// The page build stages Home's brand metadata and artwork in this workspace.
const { name } = JSON.parse(fs.readFileSync(path.resolve(appDirectory, "src/network-brand.json"), "utf8")) as { name: string };
const networkIdentity = (): Plugin => ({
    name: "network-identity",
    transformIndexHtml(html) {
        const title = name.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
        return html.replaceAll("__WORDMARK__", name === "Psinet" ? "psinet" : "").replaceAll("__NETWORK_TITLE__", () => title);
    },
});

// The page has inline scripts (who is in front on this device, read before
// the first picture; index.html), and its content policy allows scripts
// from its own host and those scripts by their hashes
// (../site-settings/_csp). A change to one that is not carried to the policy
// would be refused by the browser, silently, on a deployed page: the build
// stops instead and says what the policy must name.
const declaredUpFront = (appDirectory: string): Plugin => ({
    name: "www-declared-up-front",
    apply: "build",
    transformIndexHtml: {
        order: "post",
        handler(html, { filename }) {
            // The case files (signing.html) are a page with one small
            // script and nothing to wait for: none of this is theirs.
            if (path.basename(filename) !== "index.html") return [];
            const inline = [
                ...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g),
            ].map((m) => m[1]);
            const policy = fs.readFileSync(
                path.resolve(appDirectory, "../site-settings/_csp"),
                "utf8",
            );
            for (const script of inline) {
                const hash = `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
                if (!policy.includes(hash))
                    throw new Error(
                        `An inline script of index.html is not one the page's content policy allows. ` +
                            `script-src in www/site-settings/_csp must name ${hash}`,
                    );
            }
            return [];
        },
    },
});

// A static page: no framework and no shared UI, so none of the shared
// plugins (React, Tailwind) and no vendor chunk.
export default defineConfig((config) => ({
    plugins: [
        createSharedViteConfig({ manualChunks: {} }),
        // Keep the preferences script on the same content-addressed site.
        createPsibaseConfig(config, { appDirectory, bundleCommonLib: true }),
        networkIdentity(),
        declaredUpFront(appDirectory),
    ],
    build: {
        minify: true,
        sourcemap: false,
        modulePreload: false,
        rollupOptions: {
            input: {
                main: path.resolve(appDirectory, "index.html"),
                // The signing case files the landing page leads to: a
                // static page of its own (gofractally/psibase#2422).
                signing: path.resolve(appDirectory, "signing.html"),
            },
        },
    },
}));

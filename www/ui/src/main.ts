// The network's front page (the app `www`, served at www.<root>).
//
// `www` is a public app (gofractally/psibase#2329): it is served to someone who is not signed in, at the app's own
// expense. It is ONE page, the same for everyone, and static: no session, no supervisor, no plugin, and nothing asked
// of the network about the person. Someone signed in sees the same page with their mark and "Open Home" where a
// visitor has "Log in" and "Sign up": index.html decides that before the first picture, from the cookie of the
// network's domain that Home keeps.
//
// The page's words and pictures are in index.html; this fills in where its links go, and landing.ts moves what moves
// on it.
import { appInHome, homeAddress } from "./account-part";
import { landingPage } from "./landing";
import { signInForHome, signUpForHome } from "./sign-in-home";

const ROOT = location.host.slice(location.host.indexOf(".") + 1);

for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-sign-in]")) a.href = signInForHome(location);
for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-sign-up]")) a.href = signUpForHome(location);
for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-open-home]")) a.href = homeAddress(location);
// (A featured app: its place in Home. No link of this page leads to an app's own address.)
for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-app-link]")) a.href = appInHome(location, a.dataset.appLink) ?? a.href;
for (const el of document.querySelectorAll<HTMLElement>("[data-root]")) el.textContent = ROOT.replace(/:\d+$/, "");

landingPage();

# Signup and returning to Home

Use a disposable chain and its test provider. Each run creates an account. Supply a fresh friend link on standard input. The walk never needs a real user's passkey.

```sh
export PSIBASE_HOST=journey.lvh.me
export PLAYWRIGHT_CORE=/path/to/directory/containing/node_modules
ENGINE=webkit node signup-reopen.mjs 8976 www
ENGINE=chromium node signup-reopen.mjs 8976 friend < fresh-invite.txt
```

For a WebKit test of sibling origins on one site, use the second loopback suffix accepted by the Rust test node. The browser test resolves it through a local tunnel. The node rejects the reserved .test suffix in unattended mode. From the root of a clean built checkout use a fresh test CA. Keep its key inside the ignored output directory. There is no need to trust it on the machine or configure DNS.

```sh
mkdir -m 700 out/test-ca
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=Psinet-test \
  -keyout out/test-ca/ca.key -out out/test-ca/ca.pem
PSIBASE_CA="$(pwd -P)/out/test-ca" PSINET_HOST=journey.lvh.me PSINET_PORT=8976 sh tools/boot.sh --signup
```

The walk connects to the requested port on 127.0.0.1. Its CONNECT tunnel accepts only immediate children of the chosen host. TLS, sign-in, browser storage and origin checks run unchanged. WebKit treats sibling sites under a .localhost name as cross-site. Keep that case separate from the .lvh.me result. The normal development host still uses .localhost.

Both engines support both paths. Use a chain with the Psinet price schedule active. The disposable fixture assumes `q` is available and too expensive, `accounts` is taken, and the gift covers a seven-letter handle. Use fresh links for each run. The test waits for the actual price and a decodable image, checks affordability and changes the handle to catch stale pictures.

The sign-up view uses the published Invite PQL schema. Before leaving for Vault it seals the approved maximum in the same one-use envelope as the invitation secret. The view checks the packed purchase against the handle, maximum and both keys before it signs. The market can settle for less. A higher price requires a new decision.

The default smoke test reopens Home immediately after closing every tab. It checks the signed-in launcher, the host account in `/common/whoami`, the device account in Supervisor, the login and guest requests, and that the embedded Invite frame submitted the transaction. A second login, second tab or unexpected passkey prompt fails the test.

## Slow check

Run this explicitly in the exhaustive suite. The two-minute guest proof previously masked a missing Supervisor session on partitioned storage. Changing only the browser clock cannot expire proof held by the node. This case waits 130 seconds with all tabs closed and checks the same account on return.

```sh
ENGINE=webkit node signup-reopen.mjs 8976 www --after-expiry
ENGINE=chromium node signup-reopen.mjs 8976 friend --after-expiry < another-invite.txt
```

Use `TEST_BROWSER` for a Playwright executable. A local lab can set `TEST_CONNECT_PORT` to a loopback CONNECT proxy restricted to the test suffix and port. The browser context accepts the disposable lab certificate. Chromium uses a virtual authenticator. In WebKit the software authenticator runs only at the test Vault origin. This covers tab closure in a single browser context. Browser process restarts, device biometrics and third-party identity providers require separate checks.

## Why the order matters

1. A friend's `invite.<host>/i/…` serves the preview. The browser replaces that page with `home.<host>/@invite/i/…` in the same tab. From www, Sign up goes straight to the host provider, which issues a link and joins the same path.
2. Home removes the fragment before starting the frames. The embedded Invite page at `/join.html` receives `join/show`, checks the name and keeps the sealed choice. Home relays `join/relay` to Vault's `/enter.html` as `enter/invite`. The Vault frame prepares the one-time return in Home's partition.
3. Vault requests the passkey at its own top-level origin. Home's return route restores the frames and relays the public keys to Invite with `join/keys`. Invite signs and posts account creation from its frame. The invitation key remains with Invite.
4. A second automatic visit to Vault confirms the result and finalizes the account. The user approves the passkey once. Home collects the grant and Supervisor uses `arrive/finish` for the host cookie, guest session and plugin host.
5. WebKit can give the embedded Supervisor a separate store. The top-level Supervisor visit redeems the guest proof while it is valid and receives the signing grant in its own context. It needs no visible login form.

In the WebKit lab subdomains of `.localhost` did not carry the strict Vault transit cookie under Home. Use locally mapped names under one shared site for that case. Keep the cookie policy unchanged.

## Running alongside an interactive demo

Use the dedicated development hostname `journey-ci.lvh.me` for a second, disposable checkout.
Set `PSINET_HOST=journey-ci.lvh.me`, `PSIBASE_CA="$PWD/out/test-ca"` and a free
`PSINET_PORT` for the local signup boot. Use a test CA with no system trust.
Set `PSIBASE_HOST=journey-ci.lvh.me` when running the browser walk. Both engines
connect directly to loopback through the test's CONNECT proxy. No public
DNS or system hosts entry is needed. This exercises separate origins on
one site. It does not test cross-site cookies on `.localhost`.

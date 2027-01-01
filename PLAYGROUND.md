# Run psinet locally

Use a short path on an Apple silicon Mac or Linux (x86-64 or ARM64) with the [base build prerequisites](README.md#toolsbuildsh-the-cache),
Python 3.11 or later, the Brotli 1.2.0 command line tool and Chrome or Chromium, which the
apps' test suites run in. The SDK build uses Apple's
network sandbox on a Mac, and Landlock with seccomp on Linux (6.2 or newer). Playground fetches WASI SDK 29 using the host archive
and checksum in `psinet.lock`. This keeps other local WASI installations out
of the build. On macOS it can also find Homebrew's Node 24
or 22 if the default Node version is unsuitable. The stock boot script requires a development CA with `ca.pem` and
`ca.key` under `~/.psibase-dev-ca` or `$PSIBASE_CA`. Keep its key private.

```sh
# Use the XRooms build prepared in XROOMS.md on this branch.
export PSINET_XROOMS_BUILD="$PWD/psibase-rooms/build"
cd psinet-rooms
python3 -I tools/playground.py run
```

On a fresh checkout Playground selects both the executable and its four packs
from `psinet.lock`. It builds the platform, every library of Psibase an app
links, offline from the pinned Psibase commit, and installs it only if it is
the one `platform.lock` names. The SDK verifies the Files CID and compiler ABI
before use. Later builds reuse the verified platform under
`out/sdk-work/dependency-cache/platforms-v1`. Use `--platform-source DIR` for
an existing [offline platform](tools/PROVIDERS.md#platform-selection).
A bad platform, or one that is not the one named, stops the build.

Open [App Store under Home](https://home.devchain.localhost:8793/@appstore/),
[Exchange](https://home.devchain.localhost:8793/@ex/),
[Pit](https://home.devchain.localhost:8793/@pit/) ([three-node review](PIT.md)),
[Git](https://home.devchain.localhost:8793/@git/),
[GitHub](https://home.devchain.localhost:8793/@github/),
[Activity](https://home.devchain.localhost:8793/@activity/),
[Psibase Relay](https://home.devchain.localhost:8793/@relay/),
[Bitcoin Relay](https://home.devchain.localhost:8793/@btcrelay/),
[Ethereum Relay](https://home.devchain.localhost:8793/@ethrelay/),
[Fuel](https://home.devchain.localhost:8793/@fuel/),
[PsiDE](https://home.devchain.localhost:8793/@pside/),
[Coinopoly](https://home.devchain.localhost:8793/@oply/),
[Dev Store](https://home.devchain.localhost:8793/@devstore/),
[Teams](https://home.devchain.localhost:8793/@teams/),
[Chat](https://home.devchain.localhost:8793/@chat/) or
[Contacts](https://home.devchain.localhost:8793/@contacts/).
To choose a separate local host and port, set `PSINET_HOST` and `PSINET_PORT`
before running the commands. Use a single DNS label under `.localhost`.
Each checkout owns one chain under `out/chain`. The start command refuses an
existing chain. `sh tools/boot.sh stop` **removes that test chain and its data**.

Playground boots **the same psinet `ProdDefault`** used for a new network and test
images. It uses the committed psinet Home, Invite, the Fuel billing service and all
seventeen SDK apps. [Invite](invite/FROM.md) builds from this repository. Its two
packages use the pinned platform SDK and Rust tester. Accounts can sign up with the development provider and receive
test fuel. Transact bills their actions through `@fuel`. Guest browsing is enabled.
This branch needs the [XRooms build and common SDK](XROOMS.md#two-reproducible-checks).
XDefault installs XTimer, XPeers, XIntro and XRooms locally. The disposable
Playground configures the pinned older XIntro and XPeers for XRooms. Current
Psibase enables the service when no operator policy exists.
See [Pit network diagrams and test instructions](PIT.md).
The first boot builds a small client with the pinned Rust toolchain. PsiDE
includes its offline compilers, so a full boot can take several minutes.
Follow progress in `out/chain/psinet-first/boot.log`.

**Keep this node on loopback.** An unsigned test producer adds the pinned
`AuthAny.psi` at boot, so anyone with access can act as the producer. The package
is excluded from the network index. Use disposable accounts and test assets.
Playground refuses to replace an existing chain. Operators should use the verified
[network package directory](README.md#the-accounts) with their own keys,
billing and enrollment policy.

## Build once and check again

| Command | Work |
|---|---|
| `python3 -I tools/playground.py build` | Fetch only required gitlinks and locked SDK inputs, check the base cache, build packages, compare dependency locks with the target services, run all seventeen SDK app suites and assemble the package set. |
| `python3 -I tools/playground.py build --rebuild` | Rebuild application outputs from their pinned source archives. Preserve the base cache. |
| `python3 -I tools/playground.py start` | Verify the tested artifacts, boot a new local chain with all apps, initialize test billing, open development sign-up and verify. |
| `python3 -I tools/playground.py verify` | Read back the published files, code hashes, App Store listings, Home, Fuel, sign-up, query endpoints and network identity without altering the node. |

Use `--jobs 1` to run one app at a time on a smaller machine. The default is two.
The first install prepares one shared offline SDK. Each app uses the SDK's own worker limit.
The Git worktree and submodules must stay clean. To adopt an app change, commit it in
the app repository first and update both its gitlink and its `formula.toml` pin here.
For an SDK account, increase the numeric `packageVersion` when changing its pin.
The installer ignores the commit suffix when comparing versions. Both build and
assembly check first-parent history. In a shallow checkout fetch the previous
release and run `python3 -I tools/check-versions.py --base REV` with that commit.
Update the base only for a change to the underlying platform.

The base cache is `out/cache/<psibase commit>`. The tool verifies its manifest on
each run. See the [cache rules](README.md#toolsbuildsh-the-cache) for preparing it or
bringing a previously built set to a new checkout. With no cache the stock base build
runs. The base pin currently has no official output digest set. Use a trusted build.
A page cache miss invokes `sh tools/prepare-pages.sh`. It reuses the pin’s Yarn
workspace and PSIO JavaScript build or prepares them from locked inputs. To
seed this cache from a trusted page tree after preparing the base, run
`sh tools/prepare-pages.sh --from /path/to/out/pages/<pin>`.
The SDK download URLs can move. The hashes in `psinet.lock` must match.

`out/playground-build.json` records the source pins, packaging recipe, output inventories,
checksums and test counts. Cache hits recheck every original file and both package artifacts.
If only the packager changed, the build repacks those verified outputs without
running the compilers again. Tests and dependency checks still run. `out/set/FROM` records the package hashes,
Home and Fuel source trees and index hash. `python3 -I tools/set-folder.py check`
verifies the assembled set. A successful live check writes `out/playground-live.json`.

## What gets stored

The unmodified SDK build remains under `out/accounts/<account>/`. The installer archive
is `out/playground/<account>.psi`. Only the installer needs raw service code.
The pinned package boot path compresses that code at level 11 before SetCode.
The verifier compares the live code hash with `psibase code-hash` for each service
and query account. A valid Brotli stream can carry uncompressed bytes, so merely
inflating a stream and recognizing a Wasm module would miss a size regression.

Files stores source, site assets, listing artwork and Wasm using the existing per-file
Brotli convention. A compressed file carries the physical suffix `.br` and keeps its
logical name. We use quality 11 with a fitted window of at most 16 MiB, check an exact
round trip and retain raw bytes if compression would increase the size. Control files,
schemas and manifests remain readable by consumers that use the stored bytes directly.
Store screenshots keep their original PNG, JPEG or WebP encoding because the
Store rejects screenshots with an extra Brotli layer. Verification fetches every
listed screenshot from its public Store URL and compares the original bytes.
Precompressed SDK assets under `site/` retain their original bytes. The packager
validates the streams and rejects duplicate logical paths. The verifier compares
these responses before browser decompression.
The native code encoder and Files encoder can emit distinct streams of the same module.
Each has its own verified identity. Storage billing also counts the inflated module size.

Use the generated package set for these releases. On this pin, `psibase files deploy` rejects
compressed server code, including for a stored-folder rollback. Keep the tested package
and matching receipt to reinstall a version on a disposable chain. This process leaves the pinned base unchanged.

To verify an exported physical Files directory with the pinned SDK, authenticate its
inventory against a trusted build first. Keep the inventory outside the export. The
restore tool checks each stored size and SHA-256 before decoding, bounds output to the
declared size, checks the raw bytes and requires a fresh destination.

```sh
python3 -I tools/restore-app.py out/playground/chat.json /path/to/stored /path/to/recovered
version=$(python3 -I tools/sdk-release.py psinet.lock)
"out/sdk-work/psidk-$version/sdk/psidk" verify /path/to/recovered
```

## Updating Teams and the editor

A fresh build uses the gitlinks and the matching `formula.toml` pins. Publish
the tested app commits first. For each changed app, update its gitlink and
pin together and increment `packageVersion`. The installer compares numeric
versions and ignores the commit after `+`. Run `python3 -I tools/check-versions.py`
and the Playground build from a clean checkout.

With all app submodules initialized, run `python3 -I tools/check-transactions.py`
to check clients and shipped examples, including apps outside the install list.
The opener calls `host::open_transaction()` and submits or drops its own transaction.
A receiving plugin uses `host::join_callers_transaction().await?` for a required
transaction or `host::callers_transaction().await?` for an optional one. Only
the broker identifies the transaction. Keep numeric IDs out of app arguments,
including the PSSZ definitions copied into consumers.

Teams publishes TeamsWire v3 at `@teams/message-schema`. Both the compiled
schema and the live response must match the pinned source. Test peer sessions,
device sync and Chat handoffs with the three multi-user scenarios in
`apps/teams/tests`. A first team may require approval to keep files in Files.

PsiDE checks for the GitHub provider before asking for repository access.
When that provider is absent, check that opening a folder and opening Git
are still possible and that neither GitHub entry point requests a token.

## Home checks

Home shows the bundled Psinet logo before sign-in and checks its network
profile after sign-in. The launcher, toolbar and network menu use the same
versioned images as the App Store. Click the account menu to see the generated robot, Fuel and Tokens. A saved
Profiles photo takes the place of the robot. Remove the photo to restore it.
On a new application listing, App Store's Add creates a public association
between the account and app. The separate Home prompt controls the personal
launcher. Choose Allow once, Always allow or Not now. You can revoke the
standing permission under Settings → Apps. This grants no signing authority.

For a disposable local chain, run the Chromium checks with the local CA
and playwright-core installed. Each creates a separate test user. Set `CHROME` to the
browser's program on Linux, and `PLAYWRIGHT_CORE` to the folder that holds
`node_modules/playwright-core`.

```sh
export PSIBASE_HOST=devchain.localhost
export PSIBASE_CA="$HOME/.psibase-dev-ca"
export NODE_EXTRA_CA_CERTS="$PSIBASE_CA/ca.pem"
node home/ui/e2e/psinet-account.mjs 8793
node home/ui/e2e/psinet-store.mjs 8793
node tools/test-catalog.mjs 8793
node tools/test-lobby.mjs 8793
```

The lobby check opens the public room from Coinopoly, reloads it at its direct
address and checks Files before and after. It never posts or sets up a private
Chat identity. The catalog check decodes every screenshot on its listing page.

## Rust service inputs

Run `python3 -I tools/check-rust-services.py` with the app submodules populated.
The build checks production Rust services, queries, indexers, validators
and their local dependencies for JSON parsing through `serde_json`. Use
typed PSSZ for internal records and messages. JSON parsers add code and
single-threaded work, and can introduce floating-point instructions in
proof programs. Keep external JSON codecs at the client boundary.

The released SDK checks the entire Cargo manifest for Tickets and Coinopoly.
Those two pinned manifests retain unused declarations. Source use fails
the check. Remove both exceptions when the SDK accepts the updated manifests.
This check does not inspect precompiled third-party libraries or test code.

## Proof memory

Psinet allows 32 Wasm pages (2 MiB) for proof execution. Transact creates
the native limits at the end of boot. Fuel then changes only the default
8-page proof field. Existing custom limits and ordinary execution settings
are preserved. Verify the result with `{proofPages}` on Fuel's GraphQL endpoint.

This is a Psinet consensus choice. The deployed Playground services did not
require the increase. In the pinned Rust node, the original Ethereum verifier
declared 18 initial pages. An isolated build changing only the witness reader
to typed PSSZ declared 17 pages and passed all 20 proof fixtures at 32 pages.
Eight pages cannot instantiate either module. The 32-page cap leaves working
space for proofs without changing the ordinary service or gas limits. A
larger cap alone cannot make a floating-point module admissible. Changing
the cap on a live network requires the network's normal upgrade process.

When upgrading from a Fuel version without `proofLimit`, the installer
transaction already uses the old service for billing. Deploy the exact Fuel
module and inner schema first. Then reinstall the matching package in a
second transaction so the new service can process its own postinstall action.
For a local test chain, set `PSINET_URL` to the operator's endpoint and put
the pinned CLI on PATH. Both Fuel and the installer need fuel available.

```sh
package=out/set/share/psibase/packages/Fuel.psi
tmp=$(mktemp -d)
unzip -p "$package" service/fuel.wasm > "$tmp/fuel.wasm"
unzip -p "$package" service/fuel.json | python3 -c 'import json,sys; json.dump(json.load(sys.stdin)["schema"],sys.stdout)' > "$tmp/schema.json"
psibase deploy fuel "$tmp/fuel.wasm" "$tmp/schema.json" -a "$PSINET_URL"
psibase install --reinstall -z 11 -a "$PSINET_URL" "$package"
```

## Coverage

The seventeen SDK apps are Dev Store, AI, Civility, Veil, Contacts, Chat, Coinopoly,
Exchange (`@ex`), [Pit](PIT.md) (`@pit`), Forum, Teams (`@teams`), Git, GitHub, PsiDE, Activity,
Bitcoin Relay and Ethereum Relay. The Store features
Chat and PsiDE. Exchange installs its transaction, query and index services.
A new chain has no markets. Verification reads the public configuration and
the market and index queries without placing orders. For Pit, verification
also checks the binary desk response against the running chain ID. The catalog smoke test checks startup and artwork, without
using GitHub credentials or signing Git commits. Activity reads the signed-in
browser's transaction log after consent. The browser test declines, retries
and grants access. Relays start without peers, external feeds or checkpoints.
The Ethereum status page is available. Its verifier remains disabled. The
binary proof module passed the isolated fixture checks above. Granting
`isVerify` and choosing a trusted checkpoint are separate operator decisions.
The new wire format needs a matching proof producer and fresh state.
The Psibase relay uses the platform's matching services, verifier and clients.
Only its listing and artwork come from the standalone app.
Veil is unlisted because this App Store does not accept its category. The checks cover
the published application packages. They do not provision model weights, the optional
Civility and Veil host integrations, Vault key enrollment, or Coinopoly's offline worker.
The browser can play a local game. The separate [signed room probe](tools/test-signed-room/README.md)
creates a disposable account and buys fuel for it from the local producer's test balance.
The probe is outside the package verification suite. See the [Coinopoly tests](apps/coinopoly/README.md).

`formula.toml` includes seventeen SDK accounts and Fuel. The pinned base already
supplies BrotliSvc. Home replaces the base package of the same name. Eleven
more app projects from the trial are explicit build candidates only. Use
`sh tools/accounts.sh <account>` to build one of them. The default network
retains the base Accounts, App Store, Files, Profiles, Relay and Tokens.

Eight standalone apps in that trial still declare older interfaces in at
least one lock on this pin. These are the standalone Relay, Signing,
Bridge, Bitcoin, Ethereum, Favor, Tickets and Wiki. Check the changed Claim
shape, removed methods and Tickets' Tokens dependency before promoting those apps.
Keep the base Relay. A successful compile or an empty dependency lock does not exercise
live service calls. The last trial ran on a different base.

```sh
python3 -I tools/test-prepare-pages.py
python3 -I tools/test-playground.py
python3 -I tools/test-versions.py
python3 -I tools/test-restore-app.py
sh tools/test-safe-remove.sh
```

## Accounts and Tokens clients

The app gitlinks select the clients for account pictures and token images.
The pinned base has additional account publication and fuel billing methods.
To keep them, the build applies just the app changes since each reviewed
`[[client]]` revision in `formula.toml` to a disposable build tree. It builds
both client plugins and the Tokens UI. The node, services, CLI modules and
the Psibase checkout stay unchanged. A shallow clone may need one initial
fetch of the two starting revisions. Run `python3 -I tools/client-sites.py`
after preparing the page tree and building Fuel if assembling by hand.
`tools/playground.py build` already includes that step. A changed base or
app revision invalidates the cached packages. Resolve any patch conflicts
in the relevant app and review the two base interfaces before advancing pins.

Only Accounts contains the drawing and robot artwork. The Tokens client
chooses registered icons first and asks Accounts to draw missing faces in
batches. A missing ring or failed image load shows a lettered disc.
The publisher cannot force a fetch of an unaccepted token's icon.

# Local Playground

Use a short path on an Apple silicon Mac with the [base build prerequisites](README.md#toolsbuildsh-the-cache),
Python 3.11 or later and the Brotli 1.2.0 command line tool. The SDK build uses Apple's
network sandbox. The stock boot script requires a development CA with `ca.pem` and
`ca.key` under `~/.psibase-dev-ca` or `$PSIBASE_CA`. Keep its key private.

```sh
git clone https://github.com/gofractally/psinet.git
cd psinet
python3 -I tools/playground.py run
```

Open [Coinopoly under Home](https://home.playground18.localhost:8793/@oply/),
[Chat](https://home.playground18.localhost:8793/@chat/) or
[Contacts](https://home.playground18.localhost:8793/@contacts/).
To choose a separate local host and port, set `PSINET_HOST` and `PSINET_PORT`
before running the commands. Use a single DNS label under `.localhost`.
Each checkout owns one chain under `out/chain`. The start command refuses an
existing chain. `sh tools/boot.sh stop` **removes that test chain and its data**.

This profile uses DevDefault, development sign-in, guest access and disabled transaction
billing. Keep it on loopback, with test identities and test assets only. It never targets
a pre-existing node. The main network's Fuel, Invite and Home recipe remains separate.

## Build once and check again

| Command | Work |
|---|---|
| `python3 -I tools/playground.py build` | Fetch only required gitlinks and locked SDK inputs, check the base cache, build packages, compare dependency locks with the target services, run the six app suites. |
| `python3 -I tools/playground.py build --rebuild` | Rebuild application outputs from their pinned source archives. Preserve the base cache. |
| `python3 -I tools/playground.py start` | Verify the tested artifacts, boot a new local chain and install packages in order. |
| `python3 -I tools/playground.py verify` | Read back the published files, code hashes, App Store listings, Home, signup, query endpoints and network identity. |

Use `--jobs 1` to run one app at a time on a smaller machine. The default is two.
The first install prepares one shared offline SDK. Each app uses the SDK's own worker limit.
The Git worktree and submodules must stay clean. To adopt an app change, commit it in
the app repository first and update both its gitlink and its `formula.toml` pin here.
Update the base only for a change to the underlying platform.

The base cache is `out/cache/<psibase commit>`. The tool verifies its manifest on
each run. See the [cache rules](README.md#toolsbuildsh-the-cache) for preparing it or
bringing a previously built set to a new checkout. With no cache the stock base build
runs. The base pin currently has no official output digest set. Use a trusted build.
The SDK download URLs can move. The hashes in `psinet.lock` must match.

`out/playground-build.json` records the source pins, packaging recipe, output inventories,
checksums and test counts. Cache hits recheck every original file and both package artifacts.
Tests and dependency checks run again. A deployment also writes `out/playground-live.json`.

## What gets stored

The unmodified SDK build remains under `out/accounts/<account>/`. The installer archive
is `out/playground/<account>.psi`. Only the installer needs raw service code.
The stock `psibase install` path compresses that code at level 11 before SetCode.
The verifier compares the live code hash with `psibase code-hash` for each service
and query account. A valid Brotli stream can carry uncompressed bytes, so merely
inflating a stream and recognizing a Wasm module would miss a size regression.

Files stores source, site assets, listing artwork and Wasm using the existing per-file
Brotli convention. A compressed file carries the physical suffix `.br` and keeps its
logical name. We use quality 11 with a fitted window of at most 16 MiB, check an exact
round trip and retain raw bytes if compression would increase the size. Control files,
schemas and manifests remain readable by consumers that use the stored bytes directly.
The native code encoder and Files encoder can emit distinct streams of the same module.
Each has its own verified identity. Storage billing also counts the inflated module size.

Use the package installer for these releases. On this pin, `psibase files deploy` rejects
compressed server code, including for a stored-folder rollback. Keep the tested package
and matching receipt to reinstall a version on a disposable chain. No change to Psibase,
Supervisor or the normal account deployment path is needed for this profile.

To verify an exported physical Files directory with today's SDK, authenticate its
inventory against a trusted build first. Keep the inventory outside the export. The
restore tool checks each stored size and SHA-256 before decoding, bounds output to the
declared size, checks the raw bytes and requires a fresh destination.

```sh
python3 -I tools/restore-app.py out/playground/chat.json /path/to/stored /path/to/recovered
out/sdk-work/psidk-0.2.0-preview/sdk/psidk verify /path/to/recovered
```

## Coverage

The six installed accounts are AI, Civility, Veil, Contacts, Chat and Coinopoly.
Veil is unlisted because this App Store does not accept its category. The checks cover
the published application packages. They do not provision model weights, the optional
Civility and Veil host integrations, Vault key enrollment, or Coinopoly's offline worker.
The browser can play a local game. Signed lobby and settlement probes use temporary
credentials on the disposable chain. See the [signed room check](tools/test-signed-room/README.md)
and the [Coinopoly test instructions](apps/coinopoly/README.md).

The 29-account trial is preserved as three normal accounts, six Playground accounts
and twenty additional build candidates. The normal three are BrotliSvc, Dev Store and Fuel.
Only explicitly named candidates are built by `tools/accounts.sh`. The app formula
does not replace Accounts, App Store, Files, Profiles or Tokens from the base.

Twelve of the 27 standalone apps in that trial still declare older interfaces in at
least one lock on this pin. These are Relay, BTC Relay, ETH Relay, Signing, Exchange,
Bridge, Bitcoin, Ethereum, Favor, Forum, Tickets and Wiki. Check the changed Claim
shape, removed methods and Tickets' Tokens dependency before promoting those apps.
Keep the base Relay. A successful compile or an empty dependency lock does not exercise
live service calls. The last trial ran on a different base.

```sh
python3 -I tools/test-playground.py
python3 -I tools/test-restore-app.py
sh tools/test-safe-remove.sh
```

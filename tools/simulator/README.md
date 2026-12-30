# Rebuild the Psinet test chain

This is a maintainer recipe. Projects use the resulting CID-pinned inputs in PsiDE and psidk. They do not need Cargo or a node. The simulator itself lives in the pinned PsiDE project's `test-chain/src`. This directory owns the Psinet package selection, ABI checks, and native Tickets replay.

## Inputs

Use a clean Psinet checkout with the app submodules and a prepared copy of the Psibase commit in `psibase.lock`. The generator reads the PsiDE pin from `formula.toml` and the psio pin from Psibase's `libraries/psibase/kit.toml`. Use the matching `psitest-rs` and `cargo-psibase`, Psinet's pin-specific build cache containing `MANIFEST` and `share/psibase/packages`, a PsiSDK source checkout for Files CID verification, and an independently reviewed Rust Tickets release with `source/` and `server/`. The source CID checks the source folder only. Verify the release against those sources with psidk before use. Run this only with trusted compiler inputs and a trusted native tester.

The tested toolchain was Rust 1.100.0 with `wasm32-wasip1` and `wasm32-unknown-unknown`, Binaryen 133 (`wasm-merge`), Python 3.14 with zlib 1.2.12, Git and Node 25. Python 3.11 or newer is required for tomllib. Cargo runs with `--locked --offline` and needs the dependencies in this directory's Cargo.lock already cached. The cache must include the host test dependencies as well as the Wasm target. Use a new scratch directory without spaces. The script copies the needed source trees, writes everything into scratch, runs two full native tester boots, and builds both simulator variants. It never installs to a public network.

Set the environment variables below to your checked-out inputs. Obtain `TICKETS_SOURCE_CID` from the release review, independently of the files being checked.

```sh
python3 tools/simulator/refresh.py "$NEW_DIRECTORY" \
  --psibase "$PSIBASE" --psio "$PSIO" --cache "$PIN_CACHE" \
  --sdk "$PSISDK" --tickets "$TICKETS_RELEASE" \
  --source-cid "$TICKETS_SOURCE_CID" --cargo-psibase "$CARGO_PSIBASE" --tester "$PSITEST"
```

For an independently reviewed candidate, supply both `--pside PATH` and `--pside-pin FULL_COMMIT`. To reproduce an existing fixture add `--reference PATH_TO_KIT`. That mode keeps its recorded seed and checks every generated kit file against it. Native boot hashes can vary. The Rust comparison checks the status and summary links before masking only those varying hashes and delta lengths. The second run must reproduce the application state, transaction bytes, proofs, refusals, queries and events. A new reference gets a new kit digest.

## Outputs

* Use `kit/` as `inputs/test-chain-kit` for PsiDE and for contracts using the matching disposable Rust host. The kit includes 11 transaction modules, four live modules, their schemas and manifests, and the native oracle.
* Update Tickets' `tests/chain.json` from `kit/chain.json`, including embedded copies. Leave the editable branch scenario unpinned. The kit digest covers the service manifest and the native fixture.
* Use `out/test-chain.wasm` in `inputs/simulator`. For Home previews include `live.lock`, `supervisor.wasm`, `nft.wasm`, and `tokens.wasm` from the same output. Preserve each project's fixture options. The debugger is a separate `inputs/debugger/debug-service.wasm` mount.
* Regenerate the private contract host with the SDK's `tools/simulator/test-host/stage.py` using the same Psinet, PsiDE and Psibase revisions. Review and repin the resulting directories by Files CID together. Do not put these generated modules into the SDK.
* Keep `psitest.log` and `retry.log` for review. Recheck the recorded application effects with `python3 tools/simulator/check.py "$NEW_DIRECTORY/retry.log" "$NEW_DIRECTORY/kit"`.

## What the test proves

The native oracle boots Minimal, AuthSig, Tokens and Nft. It installs the actual Tickets module, query and validator using SetCode's uncompressed Brotli stream and authorizes the validator with `isVerify`. Only the private native test crate uses upstream Tokens and NFT imports because the full platform already exports them. The deployed Wasms stay byte-identical. Each verifier is identified by the full hash of the stored stream. The manifest separately pins the uncompressed Wasm. The browser ABI strips the hash with Psibase's shared verification helper and delivers service zero to the verifier.

The Tickets proof signs the admission statement. A separate simulator regression signs a transaction against its reference head using P-256 and executes the real VerifyR1 module. The simulator limits named calls to the active mode and excludes by-hash proofs from `getCalledServices`. The package loader checks the privileged and verifier flags used by this fixture. Synthetic accounts use AuthAny. A bounded Wasmi execution, a fixed test head, and local replay cannot establish production credential handling, consensus, exact economic metering, or full node behavior.

The [nested verifier regression](regression/README.md) exercises a signed Relay checkpoint and tests the isolation of calls between proof modules. Run it on the same scratch output.


### Portable client fixtures

Use the pin’s `cargo-psibase module` for the Supervisor, NFT and Tokens client modules and both simulator workers. The driver normalizes the paths in diagnostics and the crate identities used during compilation. Ordinary Cargo path remapping alone can leave different build directories producing different bytes.

The generator rebuilds the three clients in scratch from the verified Psibase and psio revisions. It checks import and export names and kinds against the corresponding package. In `live.lock`, `packageSHA256` identifies the original chain archive and `sha256` identifies the actual client bytes shipped with the simulator. The consensus modules and their stored hashes stay untouched. Install both Rust Wasm targets and cache the dependencies from Psibase’s `rust/Cargo.lock` and `packages/user/Cargo.lock` before running offline.

Before publishing, run the generator twice in different directories with the same reviewed kit and compare the entire `out` directories with `diff -qr`. Include the new `live.lock` and use the verified directory CIDs when updating project locks.

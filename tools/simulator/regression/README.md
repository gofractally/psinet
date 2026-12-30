# Nested verifier regression

Run after [refresh.py](../README.md) has built the native fixture. Use that same trusted scratch tree and pin cache. This check also requires the clean Relay submodule at the revision in `formula.toml`, `wasm-tools` with `parse` (tested with 1.246.2), and Cargo's offline cache for k256 0.13.4. The test appends three locked package records to a disposable workspace. Keep both scratch paths outside the source checkout.

```sh
python3 tools/simulator/regression/check.py "$REFRESH_DIR" "$NEW_DIRECTORY" \
  --cache "$PIN_CACHE"
```

To also check a separately built Relay verifier, add `--linked "$LINKED_VERIFY_RLY_WASM"` and choose a fresh output directory. Supply the final linked service module. The simulator does not provide WASI. The log distinguishes `pin` (the Relay package) and `linked` (your optional binary) and prints both the raw and stored identities. The extra binary is compressed with the pinned Rust implementation. The test recreates both the outer action and its inner claim using the new stored hash.

To test whether a build can replace the pinned verifier, supply its final Wasm with `--linked`. Each verifier first accepts its own six-signature checkpoint. The test then sends those same actions to the opposite simulator, preserving both the dispatch hash and the verifier in the claim. Equal stored hashes must succeed with six child calls. Different hashes must fail with `Unknown proof verifier` before any child call. Neither case may change state. The log prints a digest of each action's data on acceptance and refusal. With only the pinned package, this check is omitted.

The script verifies the package manifest, index and verifier flags before extracting VerifyK1 and Relay. It creates the proof inputs in scratch from Relay's signed test vector and its public synthetic signer pattern. It checks the original signatures, inserts an event root and signs again. No personal credentials are needed. Each valid checkpoint requires three confirmations from each of two producer sets.

The test runs the simulator's actual Wasmi dispatcher in a native Rust test. It inserts the verified test modules and matching code rows into that test instance only. The normal browser and contract-test kit keeps its original verifier set. A valid checkpoint must return one byte equal to 1. The first and sixth signature failures, plus a changed final byte of the child verifier identity, must be refused. The controls use a small Wasm caller to check proof isolation, forbidden calls, storage, sequence and event access, and handling of a child abort. Neither a successful proof nor a failure may change the database.

This exercises proof dispatch and verification. It does not install the Relay service, check external feeds or measure production gas.

### Rebuild the Relay verifier

Run from a clean Psinet checkout after the pinned native build. Use Python 3.12 or later, Git, Rust with the wasm32-wasip1 target, and Cargo's offline cache for that build. The local check used Rust 1.100.0. Set CHECK_DIR to a new directory outside the checkouts and cache.

```sh
pin=$(git -C psibase rev-parse HEAD)
build="$PWD/out/build/$pin"
python3 tools/simulator/regression/rebuild.py "$CHECK_DIR" \
  --cache "$PWD/out/cache/$pin" \
  --psio "$PWD/out/src/$pin/external/psio" \
  --cargo-psibase "$build/rust/release/cargo-psibase" \
  --psitest "$build/rust/rust-node-target/release/psitest-rs"
```

Use `--psinet`, `--psibase`, `--relay` or `--bridge` to point at separate checkouts. The script checks the Psinet pin, both app revisions from formula.toml, the psio revision from Psibase's kit.toml and the trusted local cache manifest, package index and verifier flags. Supply the native tools from the same pin build. A cache manifest records a local build and must come from a trusted source.

For each app, the script stages that app's merkle-core and relay-core Rust sources under the pinned Psibase Cargo manifests and lock. Relay supplies its verifier entry point. Bridge consumes Relay claims and has no checker of its own, so its run uses the platform's verifier entry point. Each run links a fresh checker with cargo-psibase, compares every byte against the module in Relay.psi and stops on any difference. Neither run deploys code. This checks the verifier build only. It does not build the app pages or test the service's claim lookup.

On success the directory contains verified.json and both rebuilt Wasms. Use `--linked "$CHECK_DIR/relay-verify-rly.wasm"` with check.py to exercise the recreated checker in the simulator. The simulator derives the claim identity from the stored compressed code. The raw Wasm digest in verified.json is for build comparison only.

# Nested verifier regression

Run after [refresh.py](../README.md) has built the native fixture. Use that same trusted scratch tree and pin cache. This check also requires the clean Relay submodule at the revision in `formula.toml`, `wasm-tools` with `parse` (tested with 1.246.2), and Cargo's offline cache for k256 0.13.4. The test appends three locked package records to a disposable workspace. Keep both scratch paths outside the source checkout.

```sh
python3 tools/simulator/regression/check.py "$REFRESH_DIR" "$NEW_DIRECTORY" \
  --cache "$PIN_CACHE"
```

To also check a separately built Relay verifier, add `--linked "$LINKED_VERIFY_RLY_WASM"` and choose a fresh output directory. Supply the final linked service module. The simulator does not provide WASI. The log distinguishes `pin` (the Relay package) and `linked` (your optional binary) and prints both the raw and stored identities. The extra binary is compressed with the pinned Rust implementation. The test recreates both the outer action and its inner claim using the new stored hash.

The script verifies the package manifest, index and verifier flags before extracting VerifyK1 and Relay. It creates the proof inputs in scratch from Relay's signed test vector and its public synthetic signer pattern. It checks the original signatures, inserts an event root and signs again. No personal credentials are needed. Each valid checkpoint requires three confirmations from each of two producer sets.

The test runs the simulator's actual Wasmi dispatcher in a native Rust test. It inserts the verified test modules and matching code rows into that test instance only. The normal browser and contract-test kit keeps its original verifier set. A valid checkpoint must return one byte equal to 1. The first and sixth signature failures, plus a changed final byte of the child verifier identity, must be refused. The controls use a small Wasm caller to check proof isolation, forbidden calls, storage, sequence and event access, and handling of a child abort. Neither a successful proof nor a failure may change the database.

This exercises proof dispatch and verification. It does not install the Relay service, check external feeds or measure production gas.

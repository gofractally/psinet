# Build a Psibase guest platform

A platform contains one version of the Rust guest libraries used by an app's Wasm and a manifest pinning their build. The SDK supplies the compiler. Psinet selects its platform with `platform.lock`. A release of an app may also select this platform independently.

## Reproduce one release

From this directory, use a complete local PsiSDK installation with its Cargo and Units inputs, a local Git repository containing the selected Psibase commit, and Node.js. The original verification used Node 25.9. Git reads immutable objects from the repository. It ignores working-tree changes. The commands run offline. Set `KIT` and `PSIBASE` to absolute paths.

```sh
node build.mjs "$KIT" "$PSIBASE" baseline ./original
node build.mjs "$KIT" "$PSIBASE" psinet ./network
node build.mjs "$KIT" "$PSIBASE" claims ./current
node --stack-size=12288 check-claims.mjs "$KIT" "$PSIBASE" ./current
```

The output directory must be new. It contains `platform.lock` and one directory named by a Files CID. Only the three files inside that folder enter its CID. These are `abi.json` and the two Rust archives named in the manifest. Keep that folder in the platform cache and put the lock alongside the app's `app.toml`. Both hosts read the same lock. The IDE and command-line kit verify the folder digest, the compiler ABI and the two payload hashes.

Append `--check` to validate source selection, transformations and compiler inputs without writing the package. Append `--pack DIR` to assemble and verify existing archives after validating those inputs. This faster operation requires the exact pair of prebuilt files in DIR. Full reproduction compiles both archives and checks both hashes. The script stages files in a temporary directory under the output parent. No checkout or SDK file is changed.

## Which version to choose

- `baseline` uses Psibase `becb3265e6d1c9854b3ae8d80a005c6088356b3d`. A claim stores the verifier identifier in eight bytes.
- `psinet` uses Psibase `7c5cb13a14bc1841c935dbe57b0d503233a7c828`. A claim carries the full 32-byte hash of the verifying code. The previous checker-list dependency reads 16-byte records. This revision expects 40 bytes. `tools/checker-reader.inc` includes the new pin's dependency-free checker reader unchanged in a private module of the guest. It changes the references inside `checkers.rs` to use that module. The profile fixes the hashes of all three source files after that step. A separate crate importing the old standalone reader directly would still receive the old API.
- `claims` selects Psibase `7bcb9f233ad3e6ac648e6627c89936587731245c` from Psinet `92cf632`. This revision adds the shared `SignFor`, `to_sign` and `signed_transaction` helpers and retains the full verifier hash. It removes the Invite module upstream. Its profile records the new producer driver and keeps the checker reader from the same revision as the guest.

The original producer and the 0.3 kit are both pinned for `claims`. Their 291 non-guest input records differ only in the client runtime, which is outside the guest library's 185-library dependency graph. The recipe checks this before it accepts the second inventory. Reproduction keeps the original producer metadata and requires byte-identical libraries and CID. The two earlier profiles require their original compiler inputs.

For `claims` the offline test compiles `tools/check-claims.rs` with the verified libraries and runs the Wasm against Psibase’s own `signed-transaction.json` and `checkers.json`. It checks packed transactions, IDs, signed hashes, rejection of an inconsistent block index, proof envelopes and checker records. It uses Git objects at the pinned commit. A host call fails this test.

The recipes exclude NFT, Invite and Tokens operations supplied separately. Each uses the same target, compiler, sysroot and external dependencies. The ABI digest describes these link inputs. Each chain separately defines its wire format. Validate the project's code, installed plugins and test fixtures against its selected chain before changing the lock.

## Audit a recipe

`toolchain.json` records the compiler and dependency digests, build options and original producer's Cargo driver digest. This last value preserves the identity of the recorded release even when the reproducing editor has changed. Reproduction checks the resulting library bytes. `tools/guest-externs.json` supplies the dependency edges used to compare the actual closure to the kit's ABI. The SDK's original guest preparation script is in `tools/prepare-guest.mjs`. The optional reader insertion occurs in a temporary copy only.

Each file in `profiles/` names a Git revision, the reviewed source projection and its output digests and CID. Keep existing profiles immutable. For a new compatible release, add a new profile with independently reviewed source hashes and verified output hashes. Review every affected chain ABI separately. New required compiler inputs need a new ABI. Source and compiler metadata are evidence for reproducibility. An independently trusted lock determines which bytes to accept.

## Check the demo

Build the sibling `probe-app` workspace with a copy of the desired `platform.lock` and a corresponding SDK lock. Its worker and service use the same source. The normal project tests check both payloads against known PSSZ layouts. To also assert the exact selected layout, pass the release directory or the path to `site/claim.wasm`.

```sh
node check-claim.mjs baseline ./first-release
node check-claim.mjs psinet ./second-release
node check-claim.mjs claims ./third-release
```

The worker must return 19 bytes for `baseline` and 43 for either full-hash profile. This test calls the real compiled code with two input values and refuses any host call.

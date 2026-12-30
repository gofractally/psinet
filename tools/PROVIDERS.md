# Building with provider packages

The SDK supplies the compiler and runtime. Projects select their own service interfaces, Rust source packages and test assets. Updating a dependency means reviewing a new consumer lock. Deploying an app to a chain is a separate operation.

Each entry under `packages` in `dependencies.lock` identifies a directory by its Files CID. The optional revision and locations help find a copy. The publisher label describes the expected provider. A CID establishes content identity. The reviewed Git revision and consumer lock establish which bytes the project trusts.

* `deps/<account>` holds the contract and any bindings, query inputs and live schema. The interfaces section still lists the exact methods a consumer selects.
* `libraries/<package>` holds Rust source and a Cargo manifest. Each transitive dependency has its own pin. Consumers use relative paths within the assembled project.
* `inputs/<name>` contains data such as C++ headers, web dependencies or an isolated test-chain fixture. Provider setup scripts never run.

* A lock can also mount complete UI and fixture directories at `ui/common`, `ui/vendor`, `ui/psio`, `ui/shared`, `tests/vendor`, `tests/psio` and `rust/vectors`. The project keeps its own entry points and scripts. Generate or update vendored inputs in the provider checkout. A generated directory inside a consumer shadows the pin and will fail verification if even one byte differs.

The SDK omits all these mounted inputs from the source snapshot. Keep a copy of the provider exports and selected platform for future reproducible builds, even if the app itself is already deployed. An old generator that writes to a mounted path must run against the export staging tree. Commit the complete folder in the provider repository, compute its Files CID, and update the consuming lock. A shared source change requires rebuilding each consumer that adopts it.

For a cold checkout, first install the platform if the project has a `platform.lock`, then import the exports. In PsiDE open **Dependencies** and choose the local provider cache. Browser and CLI caches are independent.

```sh
psidk platform install ./src --source /path/to/platforms
psidk deps fetch ./src --source /path/to/providers
psidk deps check ./src
psidk build ./src --profile release --out ./release
psidk audit --release ./release --json
```

## Measuring the stored release

Run `python3 -I tools/bundle-size.py old-release new-release` for two releases of the same account. Each input can be a build directory or a .psi with its adjacent JSON inventory. A directory uses the same per-file Brotli version, window, quality, eligibility and round-trip validation as the package builder. An archive uses the stored bytes and verifies the accompanying inventory. The report counts the Files payload before block sharing. Installer records, the separate SetCode action, block metadata, the provider cache and the platform cache are outside this measurement.

## Platform selection

`psibase.lock` selects the node, base packages and native build. The root
`platform.lock` independently selects the guest libraries linked by Cargo and
units projects. It identifies a Files directory and compiler ABI. Neither an
ABI match nor successful linking establishes chain protocol compatibility.
The selected guest can target an earlier protocol than the node. Verify
schema projections and the relevant live calls before deploying.

Playground runs the [offline builder](platform/README.md) on a cache miss
when no explicit source is supplied. Exactly one recipe must select the locked
Files CID and name the checkout’s Psibase commit. A different platform requires
an explicit source or a new recipe.

To supply a prebuilt platform, obtain the verified release folder. Put the directory named by the handle under a local folder, for
example `/path/to/platforms/<CID>/`. Keep `abi.json` and its two library files
together. No Git submodule contains those binaries. Use
`--platform-source /path/to/platforms` on the first Playground build or set
`PSINET_PLATFORM_SOURCE` when invoking `tools/accounts.sh` directly. Psidk
checks the CID and ABI before installing the platform under
`$PSIDK_DEPENDENCY_CACHE/platforms-v1/<CID>`. The cache defaults to
`out/sdk-work/dependency-cache`. A preloaded cache requires no source flag.
Keep any alternate writable cache inside `out/sdk-work/` for the macOS
build sandbox. To reuse a platform from another cache without granting write
access, point `--platform-source` at its `platforms-v1/` directory.

To test a different compatible platform, change the root lock and bump the
numeric `packageVersion` of every affected SDK package in `formula.toml`.
The resolver applies that selection only to private source copies, including
the editor's embedded projects. A different ABI needs a matching SDK and
updated project locks. The platform selection is part of the build receipt.
Compile caches are separated by the lock digest. The standalone app repos
keep their own original locks. If a starter changes, its local catalog gets
a new fingerprint and no longer claims its original upstream commit. A
stale catalog fails staging before the selection changes.

## Native Cargo workspaces

The [native staging command](native-workspace.py) prepares a disposable workspace for
apps such as [Bridge](../apps/bridge/README.md) that expect Psibase in a sibling
folder. Use Python 3.12+, Git, the matching `psidk` and a local PSIO checkout.
Initialize the app, Psibase and the library provider submodules first. The provider
repositories must contain the commits named in the app's dependency lock.

The command reads committed sources, verifies the library CIDs with an empty
cache, and checks the selected service declarations against the platform profile.
That keeps the native checker and lets the pinned library provide the Tokens
actions exactly once. All preparation happens outside the checkouts. Run
`cargo build --workspace --locked` and `cargo test --workspace --locked` in
the printed directory. Add `--offline` when Cargo's own crates are cached.

## Offline builds

Initialize the submodules and obtain the export refs before closing the network. In this development cut those refs live in each provider's local Git mirror under `refs/tags/cid45/` and `refs/tags/thin45/`. Keep the refs when transporting mirrors. A shallow checkout may lack the export commits. You may also prepopulate a local mirror with one directory per CID and pass its parent as `--cache`. This is an optional read-only build input. It is separate from the SDK's private, deduplicated cache.

With a matching SDK installed, use a fresh output directory outside the source tree. Here SDK names the directory containing psidk. Use a clean source archive without Git metadata as src.

```sh
export PSIDK_DEPENDENCY_CACHE="$PWD/out/sdk-work/dependency-cache"
python3 -I tools/app-deps.py src --cache out/providers --out out/resolved \
  --psidk "$SDK/psidk" --platform-lock platform.lock --platform-source /path/to/platforms
"$SDK/psidk" deps check out/resolved
"$SDK/psidk" build out/resolved --profile release --out out/app
"$SDK/psidk" test out/resolved --all
```

The offline build reads pinned Git trees from this checkout or the supplied mirror. The SDK recomputes each Files CID before storing verified objects in its own cache. The Rust service check inspects the same dependencies in a temporary directory that is discarded before compilation. Only the app's own source and locks enter the staged checkout. A changed, incomplete or misplaced dependency aborts the restore. The resolver handles nested examples and provider-only lock directories in the same operation as their enclosing project.

Test the mirror and failure behavior against a clean thin copy of Tickets with the same local provider refs.

```sh
python3 -I tools/test-app-deps.py "$SDK/psidk" src
```

## Changing a dependency

Review the provider's source revision and exported subtree. Recompute its Files directory CID using the UnixFS profile from Files, including every file in the subtree. Keep past exports accessible. Only consumers adopting the change need new locks. Review selected actions, argument types, returns, bounded sizes and live-query identity together. Build and test the updated consumer from an empty cache and again offline. Changes to the runtime or compiler require separate SDK review.

## Psinet preparation and verification

The Playground build and run preparation steps inspect each selected project's locks, including its nested examples. A missing package can come from an existing export commit or verified cache. When those are absent, preparation may initialize a declared submodule and fetch the exact revision from its configured origin. It never takes a remote URL from the lock as a Git command. Offline verification and the resolver itself never fetch Git objects. Keep published revisions reachable, including exports that are outside the history of the application's main branch.

The build receipt covers the Rust dependency check, its exact script and the project's selected locks. Test and validation commands use the emitted source tree covered by the receipt and check that the manifest, tests and dependency locks match the pinned sources. The target checks include query service accounts such as tokens+1. A compatible build still requires a matching SDK selected in psinet.lock.

Run the offline tests with `python3 -I tools/test-provider-sources.py`,
`python3 -I tools/test-platform.py` and `python3 -I tools/test-versions.py`.

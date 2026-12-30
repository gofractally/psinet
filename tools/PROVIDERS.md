# Building with provider packages

The SDK supplies the compiler and runtime. Projects select their own service interfaces, Rust source packages and test assets. Updating a dependency means reviewing a new consumer lock. Deploying an app to a chain is a separate operation.

Each entry under `packages` in `dependencies.lock` identifies a directory by its Files CID. The optional revision and locations help find a copy. The publisher label describes the expected provider. A CID establishes content identity. The reviewed Git revision and consumer lock establish which bytes the project trusts.

* `deps/<account>` holds the contract and any bindings, query inputs and live schema. The interfaces section still lists the exact methods a consumer selects.
* `libraries/<package>` holds Rust source and a Cargo manifest. Each transitive dependency has its own pin. Consumers use relative paths within the assembled project.
* `inputs/<name>` contains data such as C++ headers, web dependencies or an isolated test-chain fixture. Provider setup scripts never run.

## Offline builds

Initialize the submodules and obtain the export refs before closing the network. In this development cut those refs live in each provider's local Git mirror under `refs/tags/cid45/`. Keep the refs when transporting mirrors. A shallow checkout may lack the export commits. A populated CID cache also works when Git objects are unavailable.

With a matching SDK installed, use a fresh output directory outside the source tree. Here SDK names the directory containing psidk. Use a clean source archive without Git metadata as src.

```sh
python3 -I tools/app-deps.py src --cache out/providers --out out/resolved --psidk "$SDK/psidk"
"$SDK/psidk" deps check out/resolved
"$SDK/psidk" build out/resolved --profile release --out out/app
"$SDK/psidk" test out/resolved --all
```

The offline build reads pinned Git trees from this checkout or the supplied cache. The SDK recomputes each Files CID before the resolver promotes an entry. A changed, incomplete or misplaced dependency aborts the restore. The resolver handles nested examples and provider-only lock directories in the same operation as their enclosing project.

Test the mirror and failure behavior against a clean thin copy of Tickets with the same local provider refs.

```sh
python3 -I tools/test-app-deps.py "$SDK/psidk" src
```

## Changing a dependency

Review the provider's source revision and exported subtree. Recompute its Files directory CID using the UnixFS profile from Files, including every file in the subtree. Keep past exports accessible. Only consumers adopting the change need new locks. Review selected actions, argument types, returns, bounded sizes and live-query identity together. Build and test the updated consumer from an empty cache and again offline. Changes to the runtime or compiler require separate SDK review.

## Psinet preparation and verification

The Playground build and run preparation steps inspect each selected project's locks, including its nested examples. A missing package can come from an existing export commit or verified cache. When those are absent, preparation may initialize a declared submodule and fetch the exact revision from its configured origin. It never takes a remote URL from the lock as a Git command. Offline verification and the resolver itself never fetch Git objects. Keep published revisions reachable, including exports that are outside the history of the application's main branch.

The build validates the restored Rust dependencies before compilation. Test and validation commands use the emitted source tree covered by the receipt and check that the manifest, tests and dependency locks match the pinned sources. The target checks include query service accounts such as tokens+1. A compatible build still requires a matching SDK selected in psinet.lock.

Run the offline selection tests with `python3 -I tools/test-provider-sources.py`.

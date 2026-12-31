# Build the network's platform

A platform is every library of Psibase that an app links, built from one Psibase commit: `psibase`, `psibase_service`, the name, code and checker-list crates, the macro crate and its module, `psio` and its two macro modules, and the client plugin library. The SDK supplies the compiler, the standard library and the outside crates, and holds no library of Psibase. Psinet names its platform in `platform.lock`; an app is built against the platform its network names.

## Build it

```sh
sh tools/fetch.sh
sh tools/build.sh page-sources
node --stack-size=12288 tools/platform/build.mjs "$KIT" psibase "$PIN" "out/src/$PIN/external/psio" out/fetched/crates ./new
```

`$KIT` is an installed PsiSDK, the folder that holds `ide/`. `$PIN` is the Psibase commit of `psibase.lock`. The output folder must be new. It gets `platform.lock` and one folder named by the platform's handle, which holds the libraries and `abi.json`, the record that lists them. Add `--expect platform.lock` to fail unless the platform made is the one Psinet names; `tools/playground.py` does this before it installs a platform it built.

The builder reads sources from git objects, never from a working tree, and the commit names the psio commit itself (`cmake/PsibaseDependencies.cmake`). It runs the SDK's compiler in the SDK's own sandbox, takes nothing from the network and runs no program of the machine but `git`.

## What decides the bytes

- The SDK: its compiler and its outside libraries. Their digests are the `abi` of `platform.lock`.
- [`recipe.json`](recipe.json): which crates are compiled, in which order, with which settings.
- The folders of Psibase and psio the recipe reads. `abi.json` names each by its git id, not by the commit: a later commit that leaves those folders as they are gives the same platform, with the same handle.
- The eighteen outside crates the macro modules are made of. The SDK holds no copy of them as libraries, so they are compiled here from the archives `psinet.lock` names, and each archive must also be the one the commit's `rust/Cargo.lock` names.
- [`plugin-host.patch`](plugin-host.patch), below.

Two builds from the same inputs give the same handle.

## Where it differs from the commit

Every library is compiled from the commit's files as they are, with two exceptions the recipe states.

- **The client plugin library** has four host calls added by `plugin-host.patch`: `http_credential`, `git_public_key`, `git_sign_commit` and `git_sign_tag`. The apps `ai`, `git` and `github` call them, and Psibase does not have them. The patch goes when Psibase has the calls or those apps stop using them.
- **syn 1.0.109**, an outside crate, leaves out its macro support where the target is WebAssembly with WASI, and the SDK's compiler runs macro modules as exactly that. One piece of text is replaced, in the eight places the recipe counts.

## Change the recipe

A crate of Psibase that an app must link is one more line under `libraries` in `recipe.json`: its folder, its settings, and what it links. A dependency is a crate built earlier in the recipe (`crate`, or `crate@version` where two versions are built), or the SDK's one library of that crate, or, where the SDK holds a crate in two versions, the one named by its file (`crate=file`). A line marked `inside` is compiled into a macro module and is not a file of the platform.

An app links the platform's library as it was built, so an optional part of a library (a Cargo feature) is in the platform or it is in no app: the app's own `Cargo.toml` cannot switch it on. The recipe therefore builds `psio` with the parts Psibase's own library asks for (`chrono`, `async-graphql`) and with `pjson`, which the Exchange, Relay and Tokens app sources use. An app that needs a further part needs it added to the line of that library, which changes the handle.

After any change, build twice into two new folders and compare the two `platform.lock` files, then put the new one at the root of Psinet.

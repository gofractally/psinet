# psinet

psinet is one network made from fixed ingredients, and the commands that build it, boot it and
(later) test and deploy it as a whole.

The ingredients are git submodules, each pinned to one commit. Today there is one:
[psibase](https://github.com/gofractally/psibase) in `psibase/`, which is the node, the
consensus, the libraries and the app build (the SDK). The pinned commits are the formula. psinet
builds what the formula says, keeps what it built in a cache named by the pinned commit, and
boots a chain from that cache. Two people at the same commit of psinet build and boot the same
network.

psinet is for two things psibase's own repository does not do: tests of a whole network (several
nodes, the apps a launched network adds), and putting one known formula on machines with one
command. Neither is here yet; see "What is not here yet". What is here is the build, the cache
and the boot of one test chain.

psinet holds no node, no consensus code and no build system of its own. Nothing done here can
change what a block means: it chooses commits and packages, and runs psibase's own tools.

## The rules

1. **Work done for psinet does not commit in a submodule.** An edit to psibase lands in
   psibase's own repository, and psinet moves the pin. A person may try a change in place in
   `psibase/`; psinet's tools never write there. A build that has to write beside psibase's
   sources runs on a copy of the pinned commit under `out/`.
2. **A shortcoming of psibase is an issue on psibase**
   (<https://github.com/gofractally/psibase/issues>), never a patch from here and never a tool
   grown here to go around it.
3. **No compiled or generated output is tracked.** Everything built or fetched goes under
   `out/`, which git ignores.
4. **The pin is a commit the public psibase repository has**, on the branch named in
   `.gitmodules`. It moves by one commit here that moves the submodule and `psibase.lock`
   together.

## What is here

| Path | What it is |
|---|---|
| `psibase/` | psibase at the pinned commit (a submodule) |
| `psibase.lock` | the pin; later also the sha256 of each file of an official package set |
| `network.toml` | the parts list of a psinet chain: each part and where it comes from |
| `tools/build.sh` | builds what a boot needs from the pin into the cache |
| `tools/boot.sh` | boots one test chain from the cache, and removes it again |
| `tools/check-outputs.sh` | holds a cache folder to its own manifest |
| `out/` | not tracked: the cache, the copies, the build folders, the chain |

## The two commands

```sh
git clone <this repository> psinet
cd psinet
git submodule update --init psibase
sh tools/build.sh
sh tools/boot.sh Minimal
```

psibase's own submodules need not be fetched: `build.sh` fetches what a build needs into its
copy.

### `tools/build.sh`: the cache

The cache is one folder for each pinned commit, laid out as psibase's own build directory is:

```
out/cache/<pinned commit>/
    rust/rust-node-target/release/psinode-rs    the node program
    rust/release/psibase                        the psibase command-line tool
    share/psibase/packages/index.json           the package index
    share/psibase/packages/*.psi                each package the index names
    share/psibase/config.in                     read by the node
    MANIFEST                                    the commit, what built each part, a sha256 list
```

It has two parts, and `MANIFEST` records each when it is finished. A part that is recorded is
not built again; with both recorded the command does nothing and says so. `build.sh programs`
and `build.sh packages` build one part alone.

Nothing is built in `psibase/`. The build runs on a copy of the pinned commit,
`out/src/<commit>/`, made with `git archive`: the files of the commit and nothing else. Cargo's
target folders are `out/target/<commit>/` and the CMake build directory is
`out/build/<commit>/`.

**The programs** (the node program and the `psibase` tool) are built with cargo from the copy,
with the lock files of the pinned tree. So far it was run on macOS (Apple silicon) only. It
needs git, tar, and cargo with the compiler the pinned tree names as its own (Rust 1.100.0 at
this pin, through rustup). The crate `psio`, which psibase's tree names by a path that git does
not carry, is fetched into the copy from the repository and at the commit that psibase's CMake
declares. `PSINET_CARGO` names another cargo command, for example one that stays off the
network: `PSINET_CARGO="cargo +1.100.0 --offline"`.

**The packages** (the wasm services and the pages) are built by psibase's own CMake build in the
copy: the target `package-index`. That build needs much more: cmake 3.20 or newer, make, a C++
compiler, Boost, cargo with the two wasm targets, node 24 or older, npm, yarn, python3, perl,
zstd, `wasm-opt` of binaryen 133 or newer, and a wasi-sdk 29 or newer (`WASI_SDK_PREFIX`; on
Linux psibase's build fetches one itself). `build.sh` looks for the tools first and names each
one that is missing. **This way of filling the part was written from a reading of psibase's
CMake files and has not been run yet.**

A machine without those tools takes the packages from one that has them:

```sh
sh tools/build.sh --packages-from <folder>
```

`<folder>` is a package set built elsewhere **from the same commit**:

```
<folder>/share/psibase/packages/    index.json and the packages
<folder>/share/psibase/config.in
<folder>/SHA256SUMS                 made where the set was built (sha256sum)
<folder>/BUILT-FROM                 one line: the commit the set was built from
```

The set is refused when `BUILT-FROM` is not the pin: nothing of two commits is ever mixed. Every
file that is taken must have the sha256 that `SHA256SUMS` gives, and each package the one that
`index.json` gives. Only `index.json`, the packages it names and `config.in` are copied. The
manifest then says that the part was taken, not built here.

### `tools/boot.sh`: one test chain

```sh
sh tools/boot.sh <set> [<package>...]
sh tools/boot.sh stop
```

It boots the package set `<set>` (`Minimal`, `DevDefault`, ...) from the cache of the pin, with
the pinned tree's own boot script (`psibase/tools/page-load/boot-chain.sh`), then installs each
`<package>` from the cache. It is refused unless the pin of `psibase.lock`, the commit
`psibase/` is at and the commit of the manifest are one commit, both parts are in the cache, and
every file is what the manifest says.

Then it asks the chain two questions: whether its head moves (asked twice, over the node's own
socket), and what the node's sign-up service answers a visitor through the port.

The chain is a test node at `https://psinet-first.localhost:8921` (`PSINET_HOST`,
`PSINET_PORT`), in `out/chain/psinet-first`. psibase's script needs bash, python3, curl, openssl
and lsof, and a developer certificate authority to sign the host's certificate with (`ca.pem`
and `ca.key` in `$PSIBASE_CA`, by default `.psibase-dev-ca` in the home folder).

Everything the boot prints goes to `out/boot.log`, which holds the node's one-time admin
password. `boot.sh stop` stops the node by its process id and removes the chain's folder, the
log and the two certificate files, each by its exact path.

### `tools/check-outputs.sh`: the cache against its manifest

```sh
sh tools/check-outputs.sh [--official] [<cache folder>]
```

It refuses a cache folder in which a file the manifest lists is missing or differs by one byte,
and names the file. `boot.sh` runs it before every boot.

Two builds of one commit need not be the same bytes, and a build made here is not refused for
that. `psibase.lock` names the commit and, so far, no bytes. When an official package set of the
pin exists, its hashes are recorded in the lock (the lock says how); the check then says how
many files of the cache are the official ones, and refuses the others only with `--official`.

## Trying a change to psibase

The tools build the commit `psibase.lock` names, which `psibase/` has to be at; an edit that is
not in a commit is not built, and `build.sh` says so. To try a change: commit it in `psibase/`
on a branch of your own, write that commit in `psibase.lock`, then build and boot. That commit
gets a cache of its own. Neither change is committed here: the edit goes to psibase's
repository, and when it is there the pin is moved to it.

## Moving the pin

1. The commit is in the public repository, on the pinned branch.
2. `git -C psibase fetch origin` and `git -C psibase checkout --detach <commit>`.
3. In `psibase.lock`: `[pin] commit`.
4. One commit: `git add psibase psibase.lock`.
5. `sh tools/build.sh` fills the cache of the new commit. The caches of older commits stay under
   `out/` until somebody removes them.

## What is not here yet

- **No test of a whole network.** One node is booted and asked two questions. Nothing starts
  several nodes, and nothing tests the apps together.
- **No deploy command.** The cache is what a deployment would carry to a machine; nothing here
  carries it or starts a node that is not a test node.
- **Most parts of `network.toml` have no source.** The list says where each part is today.
  Nothing reads the list yet: the boot takes a package set of psibase and package names.
- **No official build.** The packages are to be built by the wasm compilers of psibase's SDK,
  and the hashes of that set recorded in the lock. Today a cache is a development build, or a
  set taken from another machine.
- **The packages have not been built by `build.sh` anywhere yet** (see above).
- **No pin of the compilers.** The Rust compiler is the one the pinned tree names; the other
  tools are whatever the machine has.

## Building an app

An app is described by a hand-written `app.toml` in its own folder, and psibase's app build
(`psibase/rust/app-build`) is to build each part of `network.toml` from one. It was tried once,
at an earlier pin (`5c0bbc002f`), on `packages/system/AuthAny`: three tools had to be built
first by three cargo commands, it compiled Rust services only, and what came out was a folder
for a running chain, not a package a boot takes. It has not been tried again at this pin.

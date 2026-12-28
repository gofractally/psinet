# psinet

psinet is one network made from fixed ingredients, and the commands that build it, boot it and
(later) test and deploy it as a whole.

The ingredients are git submodules, each pinned to one commit. Today there is one:
[psibase](https://github.com/gofractally/psibase) in `psibase/`, which is the node, the
consensus, the libraries and the app build (the SDK). The pinned commits are the formula. psinet
builds what the formula says, keeps what it built in a cache named by the pinned commit, and
boots a chain from that cache. Two people at the same commit of psinet build and boot the same
network.

A submodule is also where a change to an ingredient is tried: edit `psibase/` in place, and the
same two commands build and boot the tree as it stands, in a cache of its own that is never the
pin's. See "Trying a change to psibase".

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
   sources runs on a copy under `out/`: of the pinned commit, or of the tree as it stands.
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
| `tools/build.sh` | builds what a boot needs into a cache: the pin's, or the edited tree's |
| `tools/boot.sh` | boots one test chain from a cache, and removes it again |
| `tools/check-outputs.sh` | holds a cache folder to its own manifest |
| `out/` | not tracked: the caches, the copies, the build folders, the chain |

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
    rust/release/clpsi                          the terminal client
    share/psibase/packages/index.json           the package index
    share/psibase/packages/*.psi                each package the index names
    share/psibase/config.in                     read by the node
    MANIFEST                                    the commit, what built each part, a sha256 list
```

It has two parts, the programs and the packages, and `MANIFEST` records each when it is
finished. A part that is recorded is not built again; with both recorded the command does
nothing and says so. `build.sh programs` and `build.sh packages` build one part alone.

Nothing is built in `psibase/`. The build runs on a copy of the pinned commit,
`out/src/<commit>/`, made with `git archive`: the files of the commit and nothing else. Cargo's
target folders are `out/target/<commit>/` and the CMake build directory is
`out/build/<commit>/`.

**The programs** are three:

- `psinode-rs`, the node program: it runs a chain and serves it.
- `psibase`, the command-line tool: it boots a chain and installs packages on it.
- `clpsi`, the terminal client: a person's sign-in, keys and apps against a running chain.

They are built with cargo from the copy, with the lock files of the tree. So far that was run on
macOS (Apple silicon) only. It needs git, tar, and cargo with the compiler the tree names as its
own (Rust 1.100.0 at this pin, through rustup). The crate `psio`, which psibase's tree names by
a path that git does not carry, is fetched into the copy from the repository and at the commit
that psibase's CMake declares. `PSINET_CARGO` names another cargo command, for example one that
stays off the network: `PSINET_CARGO="cargo +1.100.0 --offline"`.
A machine can name it once, in a file `local.env` at the top of psinet (not tracked; the one
line `PSINET_CARGO=<command>` is read where the environment does not set it), so that no call
can forget it. A cache that holds some of the
three (one made before `clpsi` was built here) is not whole; `build.sh programs` builds the
ones it lacks.

**The packages** (the wasm services and the pages) are built by psibase's own CMake build in the
copy: the target `package-index`. That build needs much more: cmake 3.20 or newer, make, a C++
compiler, Boost, cargo with the two wasm targets, node 24 or older, npm, yarn, python3, perl,
zstd, `wasm-opt` of binaryen 133 or newer, and a wasi-sdk 29 or newer (`WASI_SDK_PREFIX`; on
Linux psibase's build fetches one itself). `build.sh` looks for the tools first and names each
one that is missing. It also downloads the sources of the wasm libraries and the npm packages
the pages need. **So far this build
has run on macOS (Apple silicon) only; "What is not here yet" says how far.**

psibase's build starts builds of its own. `PSINET_JOBS` bounds the outer one only;
`CMAKE_BUILD_PARALLEL_LEVEL` and `CARGO_BUILD_JOBS` in the environment bound most of the inner
ones. `PSINET_CMAKE_ARGS` is added to the command that configures the build. `build.sh --target
<name>` builds one target of psibase's build (one package, for example) and puts nothing in the
cache.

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

Then it asks the chain three questions: whether its head moves (asked twice, over the node's own
socket); what the node's sign-up service answers a visitor through the port; and, through the
cache's `clpsi`, which key checkers the chain names (a read that needs no sign-in).

The chain is a test node at `https://psinet-first.localhost:8921` (`PSINET_HOST`,
`PSINET_PORT`), in `out/chain/psinet-first`. There is one chain at a time: a second boot is
refused until `stop`. psibase's script needs bash, python3, curl, openssl and lsof, and a
developer certificate authority to sign the host's certificate with (`ca.pem` and `ca.key` in
`$PSIBASE_CA`, by default `.psibase-dev-ca` in the home folder).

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

Edit `psibase/` in place, then build and boot the tree as it stands:

```sh
sh tools/build.sh --edited                       # the programs and the packages
sh tools/build.sh --edited --packages-from-pin   # the programs; the packages are the pin's
sh tools/boot.sh --edited Minimal
sh tools/boot.sh stop
```

**What is built** is `psibase/` as it is on disk: its tracked files as they are now, and the
files git neither tracks nor ignores, at whatever commit `psibase/` is. `build.sh --edited`
copies them to `out/src/edited/` (a list from git, then rsync by content, each file keeping its
time) and removes from the copy what the tree no longer has. Nothing is written in `psibase/` or
its git folder. Because the copy, cargo's target folder (`out/target/edited/`) and the CMake
build directory (`out/build/edited/`) stay, the build after a small edit is a short one.

**There is one edited cache**, `out/cache/edited/`: never a pin's folder, and no folder the lock
can name. Its `MANIFEST` says first that it is EDITED, then the commit `psibase/` was at, the
pin, and every file that differs from that commit with its sha256; then the usual lines. The
cache is of one state of the tree. A run that finds the tree changed builds again the parts it
was asked for and takes every other part that was built from the tree out of the cache; it does
nothing only when the tree is byte for byte what the manifest was written for.

**`--packages-from-pin`** is for an edit that is in the programs alone: the packages of the
pin's cache are taken unchanged, the manifest says that they are the pin's, and `boot.sh
--edited` says at every boot that the edit is not in them. Without it the packages are built by
psibase's CMake build in the copy, which needs the tools named above.

**`boot.sh --edited`** boots from the edited cache, and only when asked so: plain `boot.sh`
boots the pin's. It uses the boot script of the copy that was built (the edit may be in it),
says which script it ran, that the chain is of an EDITED tree, and which files differ. One chain
is up at a time, of either kind, and `boot.sh stop` removes either.

Not built with the tree: an edit inside a git tree that lies in `psibase/` (its own submodules
are fetched at the commit the tree records; `external/psio` at the commit the tree's CMake
declares).

**A change is integrated when it lands in psibase's repository and the pin moves.** Nothing of
an edited tree is committed here, and nothing of the edited cache enters a pin's cache.

## Moving the pin

1. The commit is in the public repository, on the pinned branch.
2. `git -C psibase fetch origin` and `git -C psibase checkout --detach <commit>`.
3. In `psibase.lock`: `[pin] commit`.
4. One commit: `git add psibase psibase.lock`.
5. `sh tools/build.sh` fills the cache of the new commit. The caches of older commits stay under
   `out/` until somebody removes them.

## What is not here yet

- **No test of a whole network.** One node is booted and asked three questions. Nothing starts
  several nodes, and nothing tests the apps together.
- **No deploy command.** The cache is what a deployment would carry to a machine; nothing here
  carries it or starts a node that is not a test node.
- **Most parts of `network.toml` have no source.** The list says where each part is today.
  Nothing reads the list yet: the boot takes a package set of psibase and package names.
- **No official build.** The packages are to be built by the wasm compilers of psibase's SDK,
  and the hashes of that set recorded in the lock. Today a cache is a development build, or a
  set taken from another machine.
- **The package build is tried, not proven.** On macOS (Apple silicon), psibase's build was
  configured in the pin's copy and built three single packages through `build.sh --target`: a
  C++ service, a Rust service and a page; each installed on a booted chain. Then the whole set
  (`--target package-index`) was built there, and a chain booted from it. Not run yet: the
  last step of `build.sh packages` (the set into the cache), the build on Linux, and the build
  of an edited tree. On that machine the sources of the wasm libraries and the npm packages
  were already on disk; a first build elsewhere downloads them. The pin's cache holds packages
  taken from a Linux build.
- **`clpsi` does one read.** The boot asks the chain one question through it. The vault module
  it wants beside it for keys and sign-in (`vault.wasm`) is not built here.
- **No pin of the compilers.** The Rust compiler is the one the tree names; the other tools are
  whatever the machine has.

## Building an app

An app is described by a hand-written `app.toml` in its own folder, and psibase's app build
(`psibase/rust/app-build`) is to build each part of `network.toml` from one. It was tried once,
at an earlier pin (`5c0bbc002f`), on `packages/system/AuthAny`: three tools had to be built
first by three cargo commands, it compiled Rust services only, and what came out was a folder
for a running chain, not a package a boot takes. It has not been tried again at this pin.

# psinet

psinet is the parts list and the boot script of a psinet chain.

It builds on [psibase](https://github.com/gofractally/psibase), which is here as a git
submodule pinned to one commit (`psibase/`). psibase is the node, the consensus, the
libraries and the app build (the SDK). psinet is what a launched network adds: which apps a
psinet chain starts with, where each comes from, and the few commands that build them with
psibase's own tools and boot a chain from them.

So psinet holds no node, no consensus code and no build system of its own. Nothing done here
can change what a block means: it only chooses packages and installs them on psibase.

## The rule

1. **Nothing here writes in `psibase/`.** No patch, no generated file, no build output. psibase
   is a third-party vendor to this repository. A build that has to write beside psibase's
   sources runs on a copy under `out/`, never in the submodule.
2. **A shortcoming of psibase is an issue on psibase**
   (<https://github.com/gofractally/psibase/issues>), never a patch from here and never a tool
   grown here to go around it. What "build these apps and boot a chain" needs beyond a parts
   list and a few lines of shell is a shortcoming of the SDK.
3. **No compiled or generated output is tracked.** Everything built or fetched goes under
   `out/`, which git ignores.
4. **The pin is a commit the public psibase repository has**, on the branch named in
   `.gitmodules`. It moves by one commit here that moves the submodule and `psibase.lock`
   together.

## What is here

| Path | What it is |
|---|---|
| `psibase/` | psibase at the pinned commit (a submodule; read only) |
| `psibase.lock` | the pin, and the sha256 of each built output psinet takes from psibase |
| `network.toml` | the parts list of a psinet chain: each part and where it comes from |
| `tools/check-outputs.sh` | refuses a folder of built outputs that is not what the lock says |
| `tools/boot.sh` | boots one test chain from such a folder with psibase's own tools |
| `out/` | not tracked: everything built or fetched |

## Getting the tree

```sh
git clone <this repository> psinet
cd psinet
git submodule update --init psibase
```

psibase's own submodules are not needed here: psinet does not build psibase's C++.

## How to boot

A boot needs three things that psinet does not make:

- the base package set, built from the pinned commit of psibase (today on the Linux build
  machine: this tree cannot build psibase's C++ services);
- a node program (`psinode-rs`) and the `psibase` command-line tool for the machine the chain
  runs on, built from the same commit;
- the apps a psinet chain adds to the base set (`network.toml`), each built by psibase's app
  build. Most parts have no source decided yet; the list says where each is today.

`psibase.lock` names the files of the first two and what each must hash to. They are put in
one folder under `out/`, laid out as psibase's own build directory is (`share/psibase/...`,
`rust/release/psibase`, `rust/rust-node-target/release/psinode-rs`), and the folder is held to
the lock:

```sh
sh tools/check-outputs.sh out/<outputs>
```

It refuses the folder, and names the file, when a file the lock names is missing or differs
by one byte. Today the lock's hashes are of an older commit than the pin, and it holds no hash
for the node program and the `psibase` tool: the lock says why at each place, and the check
says both every time it runs.

Then one chain is booted on this machine, and removed again:

```sh
sh tools/boot.sh out/<outputs> <tree> <set> [<package>...]
sh tools/boot.sh stop
```

`<tree>` is a psibase tree at the commit the lock's hashes are of: its own boot script
(`tools/page-load/boot-chain.sh`) is what runs. `<set>` is the package set the chain is booted
with; each `<package>` is installed after the boot, from the same folder, by the folder's
`psibase install`. Then the node's sign-up service is asked for its status through the port,
as psibase's boot script asks it. The chain is a test node at
`https://psinet-first.localhost:8921`.

`boot.sh` refuses to mix commits: the tree, the lock's hashes and the folder's programs
(`<outputs>/rust/BUILT-FROM`, one line: the commit they were built from) must be one commit.
When that commit is the pin, `<tree>` is `psibase`. Until a set has been built from the pin it
is a copy of psibase at the older commit under `out/`, and the two programs are built from
that copy with cargo.

Everything the boot prints goes to `out/boot.log`, which holds the node's one-time admin
password. `boot.sh stop` stops the node by its process id and removes the chain's folder, the
log and the two certificate files the boot made.

## Building an app

An app is described by a hand-written `app.toml` in its own folder. psibase's app build
(`psibase/rust/app-build`) reads it, compiles the app's parts and makes the folder that is
deployed. psinet is to build each part of `network.toml` that way. So far it was tried on one
real app of the pin, `packages/system/AuthAny` (one Rust service, the account `auth-any`):

```sh
app-build plan   psibase/packages/system/AuthAny
CARGO_PSIBASE_PSITEST=<psitest-rs> \
app-build build  <copy>/packages/system/AuthAny out/app/auth-any/built <target> <cargo-psibase>
app-build layout psibase/packages/system/AuthAny out/app/auth-any/built out/app/auth-any/folder
```

What that takes at the pin:

- `app-build`, `cargo-psibase` and the tester `psitest-rs` are built first, each by a cargo
  command of its own, in three cargo workspaces of psibase. No one command makes them.
- cargo cannot run in the submodule as it is checked out: psibase's crates name psio at
  `external/psio`, which git does not carry. So `<copy>` is a copy of the pinned tree under
  `out/` with psio put there, and `build` runs in the copy. `plan` and `layout` read the
  submodule.
- `build` compiles Rust services only. An app with a client plugin, a terminal view or a C++
  part is refused whole; pages are built by their own command.
- What comes out is a folder for a running chain (`psibase files upload`, then
  `psibase files deploy`), not a package that `psibase boot` or `psibase install` takes.

Each of these is a shortcoming of the SDK, to be raised on psibase, not worked around here.

## Moving the pin

1. The commit is in the public repository, on the pinned branch.
2. `git -C psibase fetch origin` and `git -C psibase checkout --detach <commit>`.
3. In `psibase.lock`: `[pin] commit`.
4. When a package set built from that commit is here: `[built] commit` and `sums`, and every
   hash, taken from the folder of the new set (`shasum -a 256`); then
   `sh tools/check-outputs.sh out/<folder of the new set>` passes. Until then `[built]` stays
   where it is, the check says that it is not the pin, and nothing boots with the pin's tools.
5. One commit: `git add psibase psibase.lock`.

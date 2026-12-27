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
sh tools/check-outputs.sh out/<folder>
```

It refuses the folder, and names the file, when a file the lock names is missing or differs
by one byte. Today the lock's hashes are of an older commit than the pin, and it holds no hash
for the node program and the `psibase` tool: the lock says why at each place, and the check
says both every time it runs.

## Moving the pin

1. Wait for the commit to be in the public repository, and for a package set built from it.
2. `git -C psibase fetch origin` and `git -C psibase checkout --detach <commit>`.
3. In `psibase.lock`: `[pin] commit`, `[built] commit` and `sums`, and every hash, taken from
   the folder of the new set (`shasum -a 256`).
4. `sh tools/check-outputs.sh out/<folder of the new set>` passes.
5. One commit: `git add psibase psibase.lock`.

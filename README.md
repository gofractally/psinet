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
   `.gitmodules`.

## What is here

| Path | What it is |
|---|---|
| `psibase/` | psibase at the pinned commit (a submodule; read only) |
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
- the apps a psinet chain adds to the base set, each built by psibase's app build.

The steps that check those files and boot a chain from them are added to this tree one at a
time; this page says how each is run when it is here.

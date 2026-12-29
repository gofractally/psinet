# psinet

psinet is one network made from fixed ingredients, and the commands that build it, boot it and
(later) test and deploy it as a whole.

The ingredients are git submodules, each pinned to one commit. Today there are two:
[psibase](https://github.com/gofractally/psibase) in `psibase/`, which is the node, the
consensus, the libraries and the app build; and one app from a repository of its own, the
[Dev Store](https://github.com/gofractally/devstore) in `apps/devstore/`. The pinned commits
are the formula. psinet builds what the formula says, keeps what it built in a cache named by
the pinned commit, and boots a chain from that cache. Two people at the same commit of psinet
build and boot the same network.

What a network holds beyond its base is written as accounts: `formula.toml` lists them in
order, each is built into a folder named for its account, and one file of plain lines deploys
the folders. See "The accounts".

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

## What these scripts never do

No script of `tools/` removes what a variable has come to name: a folder that is in the way is
moved aside (to `out/accounts.before/` or `out/cache.before/`) and stays until a person looks
at it and removes it, and the few removals that are left (single files, a half-made folder of
the same run, and the folder of a stopped test chain) go through one function, `safe_remove`,
which takes only a real file or folder of the name it is told, below this psinet's own `out/`,
and which `sh tools/test-safe-remove.sh` tries on made-up folders.

## What is here

| Path | What it is |
|---|---|
| `psibase/` | psibase at the pinned commit (a submodule) |
| `apps/devstore/` | the Dev Store at its pinned commit (a submodule; another keeper's) |
| `fuel/` | the billing service as the account `fuel`: psibase's own, copied, the name turned |
| `home/` | the dock (the account `home`): psibase's own, copied, with psinet's own changes laid on it |
| `psibase.lock` | the pin; later also the sha256 of each file of an official package set |
| `formula.toml` | the accounts of the network, in order: account, source, pin, special acts |
| `psinet.lock` | the files psinet fetches and never builds, each with its sha256 |
| `network.toml` | the parts list of a psinet chain: each part and where it comes from |
| `tools/build.sh` | builds what a boot needs into a cache: the pin's, or the edited tree's |
| `tools/boot.sh` | boots one test chain from a cache, and removes it again |
| `tools/check-outputs.sh` | holds a cache folder to its own manifest |
| `tools/accounts.sh` | builds each account of the formula into `out/accounts/<account>/` |
| `tools/deploy-lines.sh` | makes the lines that deploy those folders, from the formula |
| `tools/run-lines.sh` | runs a file of lines: shows each, runs it, stops at the first failure |
| `tools/fetch.sh` | fetches the files of `psinet.lock` and checks each before it is used |
| `tools/image.sh` | makes an image of a test chain, and starts a chain from an image |
| `tools/check-lock.sh` | holds a `Cargo.lock` within others: no outside crate they do not name |
| `tools/package.sh` | makes an account of psinet's own tree into a package, for a boot: its service and, where it has them, its client plugin, its terminal view and its page |
| `tools/set-folder.py` | makes psinet's set folder: the base's packages, `Fuel`, psinet's `Home` in the place of the base's, a set of its own |
| `tools/page-tree.sh` | makes the tree psinet's pages are compiled in: a copy of the pin with what psibase's page build has first, nothing fetched |
| `tools/site-package.sh` | makes the package of a site psinet holds a copy of (the dock): its page compiled, every other part the pin's own package's |
| `tools/test-fuel-package.py` | holds the package `Fuel` to what a chain needs of it, without a chain: the listing action, the page, the modules |
| `tools/demo-fuel.sh` | shows `fuel` billing on the chain from an image, and keeps the record |
| `tools/test-safe-remove.sh` | tries the one removal the scripts have, on made-up folders |
| `out/` | not tracked: the caches, copies, build folders, accounts, images and the chain |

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
    rust/release/psicl                          the terminal client
    rust/rust-node-target/release/psinode-rs-create-snapshot
    rust/rust-node-target/release/psinode-rs-load-snapshot
                                                the two image programs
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

**The programs** are five; a boot needs the first three, an image all of them:

- `psinode-rs`, the node program: it runs a chain and serves it.
- `psibase`, the command-line tool: it boots a chain and installs packages on it.
- `psicl`, the terminal client: a person's sign-in, keys and apps against a running chain.
  **On psinet a terminal is run with `PSICL_FUEL_APP` set to nothing**: `psicl` asks the
  client plugin of the app that variable names (`vserver` when it is not set) what to add
  before each transaction is signed, and on psinet `vserver` bills nobody ("`fuel`'s client
  plugin, and the terminal", below).
- `psinode-rs-create-snapshot` and `psinode-rs-load-snapshot`, the two image programs, of the
  node's own package: one writes the newest signed state of a stopped node's database to a
  file, the other makes a database from such a file.

They are built with cargo from the copy, with the lock files of the tree. So far that was run on
macOS (Apple silicon) only. It needs git, tar, and cargo with the compiler the tree names as its
own (Rust 1.100.0 at this pin, through rustup). The crate `psio`, which psibase's tree names by
a path that git does not carry, is fetched into the copy from the repository and at the commit
that psibase's CMake declares. `PSINET_CARGO` names another cargo command, for example one that
stays off the network: `PSINET_CARGO="cargo +1.100.0 --offline"`.
A machine can name it once, in a file `local.env` at the top of psinet (not tracked; the one
line `PSINET_CARGO=<command>` is read where the environment does not set it), so that no call
can forget it. A cache that holds some of the
five (one made before the image programs were built here) is not whole; `build.sh programs`
builds the ones it lacks, and the manifest says which were added.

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

A machine that is not to compile the programs again takes the two a boot cannot do without
from a build somebody made on the same machine:

```sh
sh tools/build.sh programs --programs-from <folder> <commit>
```

`<folder>` holds `psinode-rs` and `psibase`, laid out as a cache is or in `bin/`; `<commit>`
is the commit of psibase the caller says that build was made at. **What a program was built
from cannot be read off it: the commit is the caller's word, and the manifest says so.** What
is checked: a `BUILT-FROM` of the folder must name the commit and a `SHA256SUMS` of the folder
must give each program's sha256; and the commit is the pin, or one the pin descends from since
which no file under `rust/` changed but the terminal client's own (`rust/psicl/`), nor
`external/`, nor the file that names the commit of `external/psio`. Each file of the pin that
differs is named. The terminal client and the two image programs are not taken: `build.sh
programs` builds them later, and until then a boot does not ask its third question and no
image is made. The copy of the pin is made all the same (`tools/accounts.sh` builds from it).

### `tools/boot.sh`: one test chain

```sh
sh tools/boot.sh <set> [<package>...]
sh tools/boot.sh --with <file> <set>         # the set, and one package file more in the boot
sh tools/boot.sh --set-folder ProdDefault    # from psinet's set folder (out/set), not the cache's
sh tools/boot.sh stop
```

It boots the package set `<set>` (`Minimal`, `DevDefault`, ...) from the cache of the pin, with
the pinned tree's own boot script (`psibase/tools/page-load/boot-chain.sh`), then installs each
`<package>` from the cache. It is refused unless the pin of `psibase.lock`, the commit
`psibase/` is at and the commit of the manifest are one commit, both parts are in the cache, and
every file is what the manifest says.

Then it asks the chain three questions: whether its head moves (asked twice, over the node's own
socket); what the node's sign-up service answers a visitor through the port; and, through the
cache's `psicl`, which key checkers the chain names (a read that needs no sign-in). `psicl`
is the terminal client's name since this pin. It ends with status 2 while a variable of its
earlier name is set ("psicl: CLPSI_HOME is set, and its name is PSICL_HOME now. Rename it, or
unset it."), so on a machine that still sets one this question gets no answer. From a cache
whose programs were taken (`build.sh programs --programs-from`) the boot says where they are
from, and that the third question is not asked: such a cache holds no `psicl`.

The chain is a test node at `https://psinet-first.localhost:8921` (`PSINET_HOST`,
`PSINET_PORT`), in `out/chain/psinet-first`. There is one chain at a time: a second boot is
refused until `stop`. psibase's script needs bash, python3, curl, openssl and lsof, and a
developer certificate authority to sign the host's certificate with (`ca.pem` and `ca.key` in
`$PSIBASE_CA`, by default `.psibase-dev-ca` in the home folder).

`--with <file>` hands psibase's `boot` a package file beside the set's name: it is installed
in its place among the set's packages, after what it needs. `--set-folder` has the boot read
its packages from psinet's set folder and from nowhere else (see "The billing service as the
account `fuel`"); the programs are still the cache's, by a link `out/set/rust`. A set without
the package `AuthAny` is not booted here as it is: `ProdDefault` is one, and its boot with no
key failed with "unknown service account: auth-any". Given the base's `AuthAny.psi` as a
file (`--with`), it boots as a test chain whose accounts are anybody's.

Everything the boot prints goes to `out/boot.log`, which holds the node's one-time admin
password. `boot.sh stop` stops the node by its process id and removes the chain's folder, the
log, the two certificate files and the note of the chain's kind, each by its own name.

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

## The accounts

What a network adds to its base is a list of accounts, and each account gets one folder. Three
files and four commands:

```sh
sh tools/accounts.sh        # formula.toml -> out/accounts/<account>/, a folder each
sh tools/boot.sh Minimal    # a test chain, as above
sh tools/deploy-lines.sh    # formula.toml -> out/deploy.lines, and prints them
sh tools/run-lines.sh       # runs the lines: shows each, stops at the first that fails
```

### `formula.toml`: the accounts, in order

The one list a person edits. A table for each account: `account`, `source` (the folder its app
is built from) and `pin` (the commit of the repository the source is in); `new = "yes"` where
the chain a boot makes does not have the account yet. A source is a folder of the pinned
psibase tree (`psibase/...`), whose pin is the one of `psibase.lock`; a submodule of psinet
(`apps/...`) at a commit of its own; or a folder of psinet's own tree, which has no pin in the
formula: it is built as psinet's own commit holds it. The formula names three: `brotli-svc`
from the psibase tree, `devstore` from the Dev Store's repository, and `fuel` from psinet's
own folder `fuel/`. With no account named, `accounts.sh`, `deploy-lines.sh` and `image.sh
make` take all of them.

Three keys say what the lines must do for an account besides its deploy, each only where it is
so. `new = "accounts"`: the account is made by the action `accounts.newAccount` sent as the
account `accounts`, the one sender a name of under 8 letters is made by. `flags =
"isPrivileged"`: that flag is put on the account's code row (`setcode.setFlags`, sent as
`setcode`). `bills = "yes"`: Transact is told that this account is the billing service
(`transact.setBillingService`, sent as `transact`). `fuel` has all three. A fourth key,
`package = "<Name>"`, says that the account's service is also made into a package for a boot
(`tools/package.sh`); a boot that is given the package needs none of the three acts. A fifth,
`page = "<folder of the pinned psibase tree>"`, only with `package`: the account's page
(`<source>/ui`) was copied from that folder, and `package.sh` compiles it in that folder's
place and packs it (see "The pages").

A table `[[site]]` names a site psinet holds a copy of and no service for: `account`, `source`
(psinet's folder), `package` (the base's package it takes the place of) and `place` (the folder
of the pinned psibase tree it was copied from). There is one, the dock: `home`, from `home/`,
the package `Home`, the place `packages/user/Home`. `tools/site-package.sh` reads it, and
`tools/set-folder.py` does; `accounts.sh`, `deploy-lines.sh` and `image.sh` do not.

Two accounts the formula named once are left to the base. `verify-k1`, the checker of
secp256k1 signatures: the chain has the checker from its boot, a claim names a checker by the
hash of its code, and code set on that account from here would be another checker than the
base's. And `perms`, the permissions app: the chain has its page from its boot (psibase's
package `Permissions` is in every package set of the pin), and psibase's app build makes no
folder of the app at this pin; see "What is not here yet".

### `tools/accounts.sh`: a folder for each account

`out/accounts/<account>/` is an app folder in psibase's own format
(`psibase/packages/user/Ipfs/APP.md`): the service's code under `server/`, the client plugin
under `client/`, the pages under `site/`, and `psibase.json`, which says which account each
code file is the code of. The folder is what the account gets, whole: a deploy sets the
account's code from it and makes it the account's site. Beside each folder, `<account>.from`
says what it was built from and gives the sha256 of each of its files. The script removes
nothing: the folder of the run before is moved to `out/accounts.before/`, with its `.from`,
and stays there until a person looks at it and removes it.

**An app of the psibase tree** (a folder with an `app.toml`) is built by psibase's own app
build, `psibase/rust/app-build`, from the copy of the pin under `out/src/`: `plan` reads the
description, `build` compiles its Rust services, `layout` makes the folder. The three programs
that takes (`app-build`, `cargo-psibase`, and the tester `psitest-rs`, which writes a service's
schema) are built once by cargo into `out/target/<pin>/`. At this pin that build compiles Rust
services only, and lays out pages only where they are a folder taken as it is (`[pages]
source`); it says so when an app needs more, and `accounts.sh` runs no build of pages itself.
`PSINET_RUN`, in the environment or in `local.env`, is put in front of the command that
compiles the services, which starts cargo itself: a machine with a queue for its builds names
the queue there, as `PSINET_CARGO` does for the three programs.

**An app of psinet's own tree** (today `fuel/`) is built by the same program, against the
pin's crates. Its pin is psinet's own commit: it is built only while git says the folder holds
no change that is not committed, from the commit's bytes, and its `.from` names that commit,
the folder's tree in it, and the pin of psibase. The folder names psibase's crates by their
paths in the submodule (`../psibase/...`), and the submodule is not built in (it holds no
`external/psio`, and psinet writes nothing under `psibase/`). So the build works in a copy,
`out/own/<pin>/<account>-<tree>/`, with the copy of the pin beside it under the name
`psibase`. A `Cargo.lock` in the folder is held to the locks of psibase's own services at the
pin (`tools/check-lock.sh`): no crate from outside that they do not name, with its checksum.
A build that leaves another lock in the copy than the committed one is refused.

**An app of its own repository** (a folder with a `pside.json`) is built by the SDK tool
`psidk`, from a copy of the pinned commit. The compilers and the SDK are files psinet never
builds: each is named in `psinet.lock` by its address and its sha256, `tools/fetch.sh`
downloads it to `out/fetched/`, checks it, and unpacks it into a folder of its own under
`out/`. The SDK is installed from the fetched packs with no network. The tool is another
party's program: it is run with the network closed and its writes held to its own folders
under `out/` (on macOS by `sandbox-exec`; a machine with no such tool known here is refused),
and with the tool's own limits (`--sandbox`: by its help 8 GiB of memory, 2 GiB of scratch and
600 seconds of processor time) and three jobs at most.

**The Dev Store is built this way**, by PsiSDK 0.2 (the release tagged `v0.2.0-preview`),
which holds the SDK its lock (`pside.lock`) names, profile `pside-units`. The release
candidates named here before are no longer listed by their publisher, and this release
refuses a lock of the older form: the Dev Store is pinned at a commit whose lock is of the
new form. Its folder holds the service `server/devstore.wasm` and the query
service `server/devstore-query.wasm`, each with its `.schema.json` beside it; the client
plugin `client/client-plugin.wasm`; the pages under `site/`; `profile.json`; and a copy of the
project's sources under `source/`, which the tool adds. Its `psibase.json` gives the first
code file to the account and the second to the account's sub-account `+1`. The build takes
about 4.1 GiB of memory at its peak (the tool's own figure, of one run): under a limit of
4 GiB the tool stopped it half way.

### `tools/deploy-lines.sh` and `tools/run-lines.sh`: the deploy, as lines

A line is a program and its arguments, with spaces between them and nothing else. The lines
are made from the formula, never written by hand, and run by a runner with no logic in it: it
shows a line, runs it as it stands (no shell reads it), and stops at the first that fails.

Today a line calls the `psibase` tool of the pin's cache, and an account takes two lines (three
if it is new), because that tool deploys in two commands:

```
<psibase> files upload out/accounts/devstore --sender devstore --api <node> --proxy unix:<socket>
<psibase> files deploy out/accounts/devstore --sender devstore --api <node> --proxy unix:<socket>
```

`files upload` sends the folder into the account's files; `files deploy` is the deploy, one
transaction, which sets the code and the site together. Run again, both say that nothing
changed. Who (`--sender`) and where (`--api`, `--proxy`) are on every line. No key is on a
line: on a test chain booted without a key nothing signs, and the lines do not yet say who
signs on a chain where something does.

An account whose folder holds a service of its own takes one line more, after its deploy:

```
<psibase> push out/deploy.actions/devstore.set-schema.json --api <node> --proxy unix:<socket>
```

**The deploy registers no schema** (<https://github.com/gofractally/psibase/issues/3537>), and
without one the `psibase` tool cannot pack the arguments of an action of the service: "no
schema is registered for devstore". The line sends `packages.setSchema`, as the account, with
the schema the folder holds beside the service's code. The action is a file, because a line
holds no quote; `deploy-lines.sh` writes it from the folder when it makes the lines. The line
goes when the deploy registers the schema itself.

**Three acts are not the account's own**, and the formula says where each is due (`new =
"accounts"`, `flags`, `bills`). Each is a line that pushes one action from a file, as the
schema's does:

```
<psibase> push out/deploy.actions/fuel.new-account.json ...  accounts.newAccount, as accounts
<psibase> push out/deploy.actions/fuel.set-flags.json ...    setcode.setFlags, as setcode
<psibase> push out/deploy.actions/fuel.bills.json ...        transact.setBillingService, as transact
```

The first comes before the upload, the second after the deploy, the third last, when the code,
its flag and its schema are there. **They are sent as the accounts `accounts`, `setcode` and
`transact`. That works only on a test chain whose accounts are anybody's.** On a network with
keys they are the producers' acts, and these lines do not do them.

`deploy-lines.sh <account>...` makes the lines of those accounts only. An account gets lines
only when its folder is there and its `.from` says it was built at the pin the formula gives
the account now: a folder left from the pin before is refused, and no line is written. The
lines of the run before are moved aside when a run begins (`out/deploy.lines.before`), so
after a refusal `run-lines.sh` finds no file to run.

## The billing service as the account `fuel`

psibase's billing service is the account `vserver` (its package VirtualServer). psinet's is
the account `fuel`: the same service, copied into `fuel/` with the account's name turned (the
service macro, the three address helpers, the names of the events' tables). `fuel/FROM.md`
names the commit it was copied from and lists every change, a line each. Its client plugin
(with three calls of psinet's own beside it, below), its terminal view, its store listing,
its site's settings and its page with the page's tests are brought across from the source the
same way: `fuel/ui` holds 50 of the 52 files of the source's page. The page is compiled and is
in the package (see "The pages", below). Two files of the page (a walk that takes a chain and a
browser, and a paper of a run), the source's older plugin and the service's tests stand in
psibase (`packages/system/VirtualServer`: `ui/e2e/page.mjs`, `ui/DEMO.md`, `plugin`,
`service/src/tests`) and are not here yet. `fuel/FROM.md` says what bringing each across
takes. Nothing of `fuel/` follows the pin by itself.

It is billed through Transact's two calls, as any billing service is: Transact reads who
bills from one row (`transact.getBillingService`), calls that account's `startTransaction`
before the first authority check and its `endTransaction` after the last action, and tells it
there what the transaction used.

```sh
sh tools/accounts.sh fuel          # out/accounts/fuel/: the service and its schema
sh tools/image.sh start c255-dev   # a chain from an image made WITHOUT fuel: vserver bills
sh tools/demo-fuel.sh              # both stages, shown; the chain is left running
```
(`demo-fuel.sh a` and `demo-fuel.sh b` run one stage.)

**Stage A of the demo** (run 28 Dec 2026, on the chain from the image `c255-dev`): Transact
answered `vserver`; the six lines of `fuel` ran; Transact answered `fuel`; and the record of
the next transaction held `fuel::startTransaction` as its third call, before the first
authority check, the transaction's two actions, and `fuel::endTransaction` after them, with no
call of `vserver` in it. The `psibase` tool reads both calls' arguments by the schema the
lines registered, so the record says them in words: who pays, the transaction's bytes, the
block; the run time in nanoseconds, the bytes each action stored, the services that ran. The
same check, run on a transaction sent before the change, refuses it (that record names
`vserver`): the script shows that first. The record of a run is a folder,
`out/demo/fuel-<day>-<time>/`: `record.txt`, which the script prints, and every
transaction's record beside it.

**Stage B** (run the same day, on the same chain after stage A): the network's token is made
by the account `psi`, billing is switched on, and an account pays with fuel. `psi` is the
boot's account: on `auth-delg`, owned by `root`, with no code and no key. On this test chain
the tool sends as `psi`, as `fuel` and as the producer because the accounts are anybody's; on
a network with keys these are the producers' acts, and the script does none of them there.

`psi` creates the token named `psi` (`tokens.createNamed`: 4 decimal places, at most
21,000,000,000.0000, taking back, freezing and cancelling given up from the start,
`may_proxy` 0; `init_billing` takes only such a token). It was token 1. `psi` issues half to
itself and sends it to the producer; the other half stays unissued. A transfer into an
account's balance waits, held under its sender, until the receiver takes it, unless the
receiver has said that deposits land: `tokens.canReceive` answered "waits", so the producer
accepted the token and said so (`tokens.accept`, `tokens.setState 1`), `canReceive` answered
"lands", and the half landed: the producer had 105000000000000 of 210000000000000. (Tried by
hand the same day on another chain: the producer's `accept` alone does not make it land. A
transfer sent then waited in an escrow of kind 1 that `psi` holds for the producer, tagged
with the transfer's number, and the producer took it with a transfer of its own.)

`fuel` is told the token and that the fees go to `psi` (`fuel.init_billing`, sent by `fuel`).
An account is made, and fuel is bought for it with one `tokens.transfer` by the producer into
what `fuel` holds for it (an escrow of `fuel`'s kind 31): 1,000.0000 of the token; the same
for `fuel`, for the producer and for `psi`. Then the switch, last (`fuel.enable_billing`),
and one transaction of the account between two readings of its fuel (`fuel.get_resources`,
which an account may ask only for itself, so a reading is the first action of a transaction
of its own). In the run the account had 10000000 before and 9996810 after: 3190 taken. The
record of its transaction shows what `fuel::endTransaction` was given (111 bytes as sent, its
run time, 117 bytes stored by its second action), and `fuel`'s own prices for those figures,
asked in the next transaction, came to 111 + 1 + 3078 = 3190. The same check, run on two
transactions sent before the switch, refuses them (billing off, nothing taken); and the check
of the token, run on its row before anything was issued, refuses that. After the switch a
transaction that an account with no fuel pays for is refused ("accounts has insufficient
resource balance", for a `psibase create`), and `fuel` owed `psi` 418 in fees where it owed
nothing before (`fuel.get_fees_owed`, asked by `psi`). When `psi` had it pay
(`fuel.pay_fees`), `fuel` owed it nothing and held 418 for it (an escrow of `fuel`'s kind 33).
**From stage B on every sender on that chain needs fuel**, so start a chain from the image
again for anything else.

**Who needs fuel before the switch.** The run's last list names who paid for each of its
transactions: the payer Transact told the billing service at the transaction's start, read
from every record kept. `psibase create` was paid by `accounts`. Of the six lines of a
deploy, the one that makes the account was paid by `accounts`; the upload (four
transactions), the deploy and the schema by the app's own account; the flag by `setcode`. The
line that tells Transact who bills is sent as `transact`, and its record holds no billing
call. So after the switch an ordinary deploy needs fuel for `accounts`, when the account is
new, and for the app's own account; the special acts need it for `setcode` too. A sign-up by
invite was not run: the sign-up service is not open on this chain. (psibase's boot script
says that one sends as `signupsvc`; read there, not tried.)

The service's first compile took 115 seconds (one crate with psibase's library, through a
queue that allows three compiler jobs). The chain keeps `vserver`: its code and its rows stay,
and Transact no longer calls it. Two services of the base name `vserver` in their own code and
still ask it, not `fuel`: `credential` and the query service of `ipfs` (read in the pin's
sources, not tried here).

An image made with no account named now takes `fuel` too, so its chain would be billed by
`fuel` from the image on; no such image has been made. `c255-dev` was made before, of
`brotli-svc` and `devstore`.

### `fuel` from the boot: the package, and psinet's set folder

The lines above change a chain that runs, and three of them are sent as system accounts. A
boot needs none of them when it is given `fuel` as a package: the service with its flag and
its postinstall inside (the action that tells Transact who bills), installed with the set's
other packages under the boot's own authority.

```sh
sh tools/accounts.sh fuel                    # out/accounts/fuel/
sh tools/package.sh fuel                     # out/packages/Fuel.psi: plugin, view, then the package
python3 -I tools/set-folder.py out/cache/<pin>/share/psibase/packages    # out/set/
sh tools/boot.sh --with out/cache/<pin>/share/psibase/packages/AuthAny.psi --set-folder ProdDefault
sh tools/demo-fuel.sh c                      # stage C: who bills, with no line sent
```

`Fuel` names psibase's `VirtualServer` among the packages it needs, so it is installed after
it and its postinstall is the later of the two: the chain is billed by `fuel`, and `vserver`
is installed and not called.

`tools/set-folder.py <folder of the base's packages>` makes **psinet's set folder**,
`out/set/share/psibase/packages/`: a node reads its packages from one folder, the admin page
shows that folder's `index.json` when a chain is created and preselects the set named
`ProdDefault`. The folder holds a copy of every package the base's `ProdDefault` needs (56 at
this pin), every package of the node's own (21, scope `local`: a node installs those from the
same folder), `Fuel.psi`, and a `ProdDefault.psi` made by the tool: only a `meta.json`, as the
base's is, that needs the base's 45 packages and `Fuel`, and names the account `psi`. The
index is written anew, each entry as psibase's `make_package_index.sh` writes one; the 77
entries of the copies came out byte for byte the base's own. The base's folder is only read.
That psinet's set takes the base's name is a choice made for psinet: the admin page knows the
sets by fixed names. `set-folder.py check` holds the folder to its index, and `boot.sh
--set-folder` asks it first. (Those counts are of the pins before. At the pin of today the
folder also holds psinet's own `Home.psi` where the base's stood, so 55 are copied for the
set, not 56: see "The pages". No chain was booted from that folder.)

**Stage C of the demo** (run 28 Dec 2026, each on a chain of its own): booted by the name
`ProdDefault` from psinet's set folder, Transact answered `fuel` before anything was sent;
`fuel` and `vserver` both had their code rows, both flagged; a transaction's record passed
stage A's check, with no call of `vserver`; and the account `psi` was there on the auth
service `auth-delg`, owned by `root`, with no code. Booted by the same name from the base's
own folder, Transact answered `vserver` and the stage did not hold. The same two answers came
from `DevDefault` with and without `--with out/packages/Fuel.psi`. The account `psi` does not
tell the two folders apart: psibase's package `ReservedNames`, which the base's `ProdDefault`,
`DevDefault` and `PrivDefault` need, lists `psi` too, and the chain from the base's folder
had the same account.

**Stage B on that chain** (`sh tools/demo-fuel.sh b`, run the same day on the chain booted by
the name `ProdDefault` from psinet's set folder, after stage C): it held, with the figures of
the run above. So a chain booted from the set folder needs no line for `fuel`, and then the
acts of stage B in their order: the token by `psi`, half to the producer, `init_billing`,
fuel bought, the switch.

**At the pin before today's** (psibase 8c1d08e9fd, run 28 Dec 2026): the set folder was made from
the Linux packages of that commit and the `Fuel` package that carries the client plugin (79
packages again: 56, 21, `Fuel`, `ProdDefault`); a chain was booted by the name `ProdDefault`
from it, twice that day (the second time with the `Fuel` package as `package.sh` made it
then: with the plugin of psinet's three calls alone, before the copy told below); each time
stage C held on it, and then stage B, with the figures above (10000000 before, 9996810 after,
418 in fees). The service's code is the same bytes as at the pin before.

### `fuel`'s client plugin, and the terminal

`fuel/client-plugin/` is the module a client loads from
`https://fuel.<network>/client/client-plugin.wasm`. It is a copy of psibase's own billing
plugin (`packages/system/VirtualServer/client-plugin` at the pin), with the account's name
turned from `vserver` to `fuel` and nothing else of the source changed: `fuel/FROM.md` lists
every file and every line that differs. So it has that plugin's calls: the user's fuel, the
statement kept on the device, the prices, the disk, the live queries, the auto-fill setting
kept on the device with no transaction (`set_auto_fill`, `auto_fill`), and `top_up(tx)`,
which a client asks before it has a transaction signed and which, where a refill is due, has
the wallet's plugin add the transfer and then adds the service's own `refresh_res`.

Beside the copy are psinet's own three calls, which were the whole plugin before:
`init_billing(fee_receiver, token)` and `enable_billing()`, each one action of `fuel` in a
transaction of its own, sent by whoever is signed in, for the app's own view only (in a
terminal, `psicl call fuel <method>` asks as that view); and `billing()`, a read of where
billing stands, for the same view, signed in. The service takes the two acts from the account
`fuel` alone, so they come to something only for whoever is signed in as `fuel`.

**What ran of it: its tests, with the host played.** 46 of them, for this machine's own
target: the source's 40 (the rule of a refill, the device's setting, the live queries, the
schema files, and the page's ten queries with the bytes kept beside the page, which this
plugin answers as the source's did), psinet's 3 of its own calls, and psinet's 3 of
`top_up`: a refill is asked of `tokens` for the client's transaction with what is missing and
the memo psibase's browser host signs a refill by, `refresh_res` is added to the same
transaction after the wallet said what it added, nothing is added where none is due or for
any asker but the client, and the module names its interfaces `fuel` and `fuel.events`. The
wallet is played in them. **No chain was run with the copy**: see "It has a `top_up`", below,
for why a refill does not come to anything on a chain of this pin.

It reaches a chain in the package: `tools/package.sh fuel` builds it with the pin's
`cargo-psibase module` (psibase's command for a module that is not a service), puts it where
the service crate's `data` line takes the account's site from, and refuses the package unless
it then holds `site/fuel/client/client-plugin.wasm.br`. The terminal view (`fuel/cli-view`,
the source's too: the module a terminal loads from `/cli/cli.wasm`, which asks this plugin) is
built the same way after it and put beside it, and the package is refused unless it holds
`site/fuel/cli/cli.wasm.br`. Neither is a part named in `fuel/app.toml` (psibase's app build
refuses an app that names a client plugin at this pin), so the folder a deploy takes holds
none.

**The package since the copy** (made 28 Dec 2026, three times, at three commits that differ
in nothing a module or the package is made of, each in a copy of `fuel/` in a folder of
another name): each time the plugin was the same 914411 bytes and the view the same 277023
bytes (one sha256 each), and the package the same 748371 bytes (one sha256). Neither
module holds the name `vserver`, or a folder of the machine that built it. The package holds
the service with its schema, the two modules, the site's `_csp` and the listing's three files
(`site/fuel/listing/`), and no page: the page went into the package at the next pin (see "The
pages"). The set folder was made again
with it (79 packages: 56, 21, `Fuel`, `ProdDefault`) and `set-folder.py check` held it. **No
chain was booted from that set**, and nothing was asked of a chain that has these modules.

**The two paragraphs that follow tell runs of 28 Dec 2026 made with the plugin as it was
before the copy**, psinet's three calls alone, and the sizes given there are that module's.
(In those runs `billing()` answered anybody; it was put under the guard afterwards.)

**No folder of the machine that built it is named in it.** A client plugin is sent to every
client that asks for it. Built by plain cargo, this one held the builder's home folder by
name in nine places (the path of a source file, for the message of a failure): seven under
the copy it was built in, two under cargo's home. Built by `cargo-psibase module` it holds
none: a file of psibase's reads `psio-0.1.0/src/...`, one of cargo's home
`/cargo/registry/...`. And it was the same 256828 bytes (one sha256) built in the copy and
in a second copy, in a folder of another name and length, on this machine. `package.sh`
refuses a module that holds the name of the home folder, of psinet's folder, of cargo's home
or of the copy: with the plugin built by plain cargo instead (a planted fault) it refused,
"holds, in 9 places, the name of the home folder on this machine", and packed nothing.

**Asked of that chain** (the second one booted from the set folder at the pin of today,
through its port, with `curl` and the developer authority the boot signs the host's
certificate with): `https://fuel.<host>:<port>/client/client-plugin.wasm` answered a visitor
401, "sign-in required" (on the first chain of that day psibase's own `vserver` plugin and a
name that is no file got the same from a visitor). With the token `psibase login prod` gives,
and `Accept-Encoding: br`: status 200, `application/wasm`, `Content-Encoding: br`, 69327
bytes, which are the bytes the package holds for it; inflated they are the 256828 bytes of
the module `package.sh` built (one sha256), and no name of the builder's home folder is in
what was sent. Without `Accept-Encoding: br` the node answers 406
and says why: a file stored compressed is sent only that way. The plugin's one query, sent
the same way, was answered as its test expects
(`{"data":{"getBillingConfig":{"enabled":true,"token":1,"feeReceiver":"psi"}}}`). None of the
plugin's methods was run: that takes a client.

**It has a `top_up` since the copy, and a terminal on psinet still names no fuel app.** Before
a transaction is signed `psicl` asks the client plugin of one app, `top_up(tx)`, what to put
in front of it to keep the payer's fuel up; the app is the one `PSICL_FUEL_APP` names,
`vserver` when the variable is not set, nobody when it is empty (read in
`rust/psicl/src/driver.rs` and `rust/psibase_broker/src/broker.rs` of the pin). Filling a
user's fuel is a transfer, a transfer is added by the wallet's plugin, and at this pin that
plugin answers `refuel` and `first_fuel` to the app `vserver` and no other (read in
`packages/user/Tokens/client-plugin/src/plugin.rs` of the pin). So on a chain of this pin
`fuel`'s `top_up` would ask the wallet and be refused, and the transaction would go on as it
was; and asking `vserver` on a chain it does not bill would be asking the wrong service:
**set `PSICL_FUEL_APP=` (empty) for every `psicl` on psinet** until the wallet takes a refill
from the service the chain names. No `psicl` was run here.

## The pages: `fuel`'s, and psinet's own dock

A page of psibase is a member of one yarn project, the whole psibase tree: it is compiled
where it stands in that tree, with the project's packages. psinet compiles its two pages in a
tree of its own, `out/pages/<pin>/`, each in the place of the folder it was copied from, so
that every path and the project's lock hold. Nothing is fetched and nothing is installed.

```sh
sh tools/page-tree.sh --yarn-from <a psibase tree> --psio-js-from <PSIO's JavaScript, built>
sh tools/page-tree.sh check
sh tools/accounts.sh fuel
sh tools/package.sh fuel                 # fuel/ui compiled, and packed in out/packages/Fuel.psi
python3 -I tools/test-fuel-package.py    # the package, held to what a chain needs of it
sh tools/site-package.sh home            # home/ui compiled: out/packages/Home.psi
python3 -I tools/set-folder.py <folder of the base's packages>    # out/set/, with both
python3 -I tools/set-folder.py check
```

All of what follows was run on 28 Dec 2026 at the pin of today, psibase 6674213528. **No chain
was started with any of it**: that `fuel`'s page opens at its address, that the dock shows an
account's fuel, and that the store lists `fuel` are not shown yet.

**`tools/page-tree.sh` makes the tree**: a copy of the copy of the pin, and in it what
psibase's page build (`web-apps.cmake` at the pin) has before it compiles a page. The
project's packages (`.caches/yarn` and `.yarn`, which git ignores) are copied from a psibase
tree on the machine that has them, only when that tree's `yarn.lock` and `.pnp.cjs` are the
pin's, byte for byte. PSIO's JavaScript as built (`dist`, `tools`) is copied from a folder
that holds it, only when the sources beside it are those of the pin's `external/psio/js`; the
six files of its run time go where the pin's build puts them. Of the common library's built
folder a page's build reads one file, `dist/preferences.js` (`packages/vite.shared.ts` at the
pin; the rest it compiles from the library's source), and the tool takes that file out of the
pin's own package `CommonApi` in the cache. The tool refuses a tree or a folder that is not
so, and removes nothing. Tried on the pin's own pages, unchanged, compiled in that tree: the
billing page came to 6 files and the dock to 24, each the bytes the base's packages
`VirtualServer` and `Home` hold for it.

**`fuel`'s page.** `tools/package.sh fuel` puts the committed `fuel/ui` in the place the
formula's key `page` names (`packages/system/VirtualServer/ui`; the folder that stood there is
moved aside to `out/pages.before/`), refuses unless the page's name in the yarn project is the
pin's for that place, prepares the page's queries against the schema of `fuel`'s own client
plugin, and runs `yarn build` with the network off, through `PSINET_RUN`. It refuses a page
that holds a folder of the machine by name, and a package that lacks `index.html`,
`_immutable.txt` or a file that list names. The package came to 975544 bytes, twice, at two
commits (one sha256): 18 members, the page being `site/fuel/index.html`, `_immutable.txt` and
four files under `assets/`, laid out as the base's package holds its page. The six built files
hold the bytes `vserver` nowhere (a search of each, in any case of letters) and no folder of
the machine. The page's tests (65, in 4 files) ran in the same tree, and went red on a planted
fault: `fuel/FROM.md`, "Its tests".

**The store's listing.** The package lists its app itself: its postinstall and its postboot
each send `appstore.listIfReady` as `fuel` with the folder of its listing, and it names
`AppStore` among the packages it needs (psibase's `packages/user/AppStore/STORE.md`, "A
package that lists itself"). `tools/test-fuel-package.py` holds a package to that, to the
listing's files, the two modules and the page, with no chain; of the package made before the
line it said what was wrong, and of this one "all held". Read, not run: the base's store lists
`vserver` by its own scripts, so while the package `VirtualServer` is in the set the store
would hold two cards of the name "Resources"; and `fuel` is not among the apps the store adds
to a new account's list (that list is the store's own act, `appstore.setPreAdded`).

**psinet's own dock.** `home/` is psibase's `packages/user/Home` at the pin with two changes
of psinet's own laid on it (`home/FROM.md` lists them and every file they touch): the row of
an account's fuel, whose app the dock asks the chain for (Transact's `billingService`), and
the wallet's row under it, which names the account `tokens`. `tools/site-package.sh home`
compiles `home/ui` in the place of the base's (`[[site]]` in the formula) and makes a package
of the base's name: it refuses unless the copy's client plugin, site settings and postinstall
are the pin's, takes those and the package's `meta.json` from the base's own package in the
cache, and packs with the pin's own two tools (`cargo-psibase compress-site`, `pack_psi.py`).
Asked for the pin's own dock instead (`--as-the-pin`) it gave the base's `Home.psi` byte for
byte. psinet's came to 318993 bytes, twice (one sha256): 31 members, 19 of them the base's
bytes, 12 differing (`_immutable.txt`, three documents, the worker and seven files under
`assets/`). The dock's
unit suite ran in the tree: 2697 passed and 10 skipped with the first change, 2702 and 10 with
both; one planted fault turned one test red. Its walks (`home/ui/e2e/`) take a chain and a
browser and were not run; the second change turns one of them (`live.mjs`).

**The set with both.** `set-folder.py` takes `Home.psi` in the place of the base's: only where
it says of itself (`meta.json`) exactly what the base's says, so that no other package of the
set changes; the base's file is not copied, and the index names psinet's where the base's
stood. As run: 79 packages (76 copied: 55 that the base's `ProdDefault` needs and 21 of the
node's own, their 76 entries byte for byte the base's; `Fuel`; `Home`; `ProdDefault`), and
`set-folder.py check` held it.

## An image, for tests

### `tools/image.sh`: an image of a test chain, and a chain started from one

```sh
sh tools/image.sh make c255-dev DevDefault
sh tools/image.sh start c255-dev
sh tools/boot.sh stop
```

**An image is for tests and benchmarks.** It is the state of a chain at one block, in one
file, with the key that signs the chain's blocks beside it, in `out/images/<name>/`. Every
chain started from one image has the same chain id and the same blocks up to the image's
block, and whoever has the folder has the key. **A real network is never started from a test
image.**

`make <name> <set> [<account>...]` boots a new test chain from the pin's cache with a block key
made for the image, runs the deploy lines of the accounts named (of every account of the
formula when none is named), has the chain sign its state at a block after the last line,
stops the node, cuts the image with the pin's own program (`psinode-rs-create-snapshot`), and
removes the chain. It prints the chain id, the image's block, the file's length and sha256,
and the code each account runs; `out/images/<name>/IMAGE` keeps the same. An image is never
made over: a second `make` of the same name is refused.

`start <name>` makes a new database from the image with the pin's own program
(`psinode-rs-load-snapshot`) and starts the cache's node on it with the image's key: a test
node, on the host and the port of `boot.sh` and in the same folder, so there is still one
chain at a time, and `boot.sh stop` removes it. It prints the chain id and the head, as the
loading program says them and as the running chain answers, and the code of each account,
each held against the image's note. It waits for the first block after the image's and says
after how many seconds it was there. Then it puts on the node what is a node's own (below).
An image is started only with the cache of the pin it was made at.

**The key** is made by the cache's `psibase` tool into `out/images/<name>/block.key`, a file
only its owner can read. It is never printed and it is on no command line: the chain is
booted with its public half, read from the file, and the node reads the private half from its
own config file, which `image.sh` writes for it. psibase's boot script gives a node its block
key on the command line, so the chain of an image is started by `image.sh` itself, with the
same options otherwise. The key signs blocks and nothing else: the producer's account has no
key, as on every chain of `boot.sh`, so the deploy lines run as they are.

**The node of `start` does not wait before it signs.** It is given
`--skip-consensus-record-wait` on its command line, as psibase's own script for a chain from
an image gives it (`psibase/rust/node/psinode/live/image_pages_live.py`). The wait is
psibase's guard for a producer whose record of what it signed was lost, against signing
twice: a node that has a producer's name and no such record signs nothing for 5 to 10
minutes, and by then whatever the name signed before is decided or given up. An image
carries no such record, so without the option every chain started from one stands still that
long. **The option is right here and nowhere else.** A chain just made from a test image has
no other node, and its key lies in a file beside the image: nothing is guarded by the wait. A
real network's start from an image is not this script, and the script gives the option to no
other node (the node `make` boots a chain on does not get it).

**The node's own things are in no image**: what the sign-up service is set to, the rule that
sends a visitor to sign in, and the way in for the node's admin. `start` puts them on its
node as psibase's boot script puts them on a node after a boot
(`psibase/tools/page-load/boot-chain.sh`), by the same calls in the same order: a one-time
password for the admin page, which the node is given in its environment when it starts; the
sign-up service, installed on the node; the number of the network's token, in a file beside
the chain; sign-up opened by psibase's own script (`psibase/tools/signup/open-signup.sh`);
and the rule that sends a visitor to sign in. The one-time password is made by `image.sh`
and kept in the chain's folder, in a file only its owner can read
(`out/chain/psinet-first/admin-enroll-password.txt`); it is printed nowhere and goes with the
folder. For this `start` needs bash and python3, as psibase's script does.

What a chain started from an image is, as run on 28 Dec 2026 at psibase c255d855f1 with the
three commands above (an image of `DevDefault` with the two accounts of the formula: 26900001
bytes, of block 62; `make` took 87 seconds, `start` 6). Every answer was held against a
chain of `boot.sh DevDefault` from the same cache, on which the same deploy lines had been
run:

- **It makes blocks at once.** The first block after the image's was seen 3.0 seconds after
  `start` began (the head read every 0.1 second; 2.1 and 2.7 seconds in two starts at the
  pin before); the head then moved a block a second. The node's log says:
  "--skip-consensus-record-wait was given: it signs without waiting, on its operator's word
  that it has signed nothing that is still undecided". An action sent as the producer's
  account answered "Ok" in 2 seconds, and a query read its row back.
- **A transaction is billed in two calls.** `transact`, asked which service bills
  (`getBillingService`), answers `vserver`, the service of the package `VirtualServer`, which
  `DevDefault` carries. The record of one transaction that made an account (`psibase create
  ... --trace json`) holds 25 calls, the same on both chains, among them these in this
  order: `vserver::startTransaction` before the first check of an authority, then the
  transaction's own actions, `cpu-limit::getCpuTime`, `vserver::endTransaction` and
  `events::saveMerkle`.
- **It has its pages.** The snapshot file of this pin carries the bytes of the file store's
  replicated chunks (the loading program said: 511 chunks, 13457172 bytes).
- **To a visitor it is a chain of `boot.sh`.** Eleven addresses were asked of both chains in
  three ways (through the port with nothing that says who asks; over the node's socket; over
  the socket as the node itself), and every answer was the same on both: the status, the
  number of bytes and the kind. A visitor gets 401, "sign-in required", for the pages of
  `accounts`, `ipfs`, `perms` and the Dev Store (its page and its script), and for
  `producers` and `brotli-svc`, which have no page; and 200 for Home's page (3507 bytes),
  the supervisor's (786), `common-lib.js` of `common-api` (86448) and the page of `x-admin`
  (580). Asked as the node itself, the pages that are 401 to a visitor are there: those of
  `accounts` (887 bytes), `ipfs` (534), `perms` (201) and the Dev Store (513, and its script
  296920). The sign-up service answers a visitor with the provider `dev` and the inviting
  account `signupsvc`, and the admin page says that no passkey is enrolled and that a
  one-time password is waiting: both as on the chain of `boot.sh`.
- **Sign-up is not open, on either chain.** psibase's script asks the chain's service
  `genesis` for the network's token, and no package set of this pin has that service: the
  script stops there, on a chain of `boot.sh` as on a chain from an image. By then it has
  set the provider and made the inviting account, so the sign-up service names both and says
  `"open":false`; the file that is to hold the token's number is empty. `start` says so and
  goes on, as psibase's boot script does. (The sign-up service itself is on a node of this
  pin from its start: psibase's tool, asked to install it, said "Nothing to install." on
  both chains.)
- **It signs a state every 60 seconds.** psibase has no request for one signed state, only an
  interval, and the image is of a block where the interval is set. In this run the node's log
  showed a signed state at blocks 111 and 171, a minute apart.
- **What is not as on a chain of `boot.sh`:** the chain's folder has no `boot.log` (psibase's
  boot script keeps the output of its boot there), and the files `start` writes in it can be
  read by their owner only. Not tried on either chain: the admin's way in with the one-time
  password, a sign-in, and anything else that takes a browser.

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
nothing only when the tree is byte for byte what the manifest was written for. A part taken
out is moved aside, to `out/cache.before/`, and stays there until a person removes it.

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
3. In `psibase.lock`: `[pin] commit`. In `formula.toml`: the `pin` of each account whose
   source is under `psibase/`.
4. One commit: `git add psibase psibase.lock formula.toml`.
5. `sh tools/build.sh` fills the cache of the new commit. The caches of older commits stay under
   `out/` until somebody removes them.

**The pin today is psibase 6674213528** (28 Dec 2026). The package set the cache takes was
built from that commit and says so in its `BUILT-FROM`; `build.sh` takes a set only when that
commit is the pin (`sh tools/build.sh packages --packages-from <the set>`: 94 packages). The
five programs of that cache were built on the machine this was run on, from the copy of the
pin (`sh tools/build.sh programs`). NO CHAIN WAS STARTED AT THIS PIN: what was run at it is
the three lock checks of `fuel`, its plugin's 46 tests and its view's 19, and what "The pages"
tells: the two pages compiled, their tests, the two packages, the set and its check. Nothing
under `packages/system/VirtualServer` differs between this pin and the one before, so `fuel/`
took no change (`fuel/FROM.md`, "The pin now"). Nor does `rust/psicl` or the wallet's plugin
(`packages/user/Tokens/client-plugin`), so what this file says of `top_up` and
`PSICL_FUEL_APP` was read at the pin before and stands; `rust/psibase_broker` does differ
(two files), and was not read again for it. Of the accounts only `fuel` was built at this pin
(`sh tools/accounts.sh fuel`): `deploy-lines.sh`, run with no account named, refused the
folder `out/accounts/brotli-svc` of the pin before and wrote no line; `sh tools/accounts.sh`
builds it again.

**The pin before, psibase 8c1d08e9fd** (28 Dec 2026): the node and the tool of its cache were
taken from a build made on the same machine at that commit (`--programs-from`); it held no
terminal client and no image programs, so no image of that pin was made. What this file says
of images, and of stages A and B of the demo on a chain from one, was run at the pin before
that, c255d855f1.

## What is not here yet

- **No test of a whole network.** One node is booted and asked three questions. Nothing starts
  several nodes, and nothing tests the apps together.
- **No deploy to a real network.** The cache is what a deployment would carry to a machine;
  nothing here carries it or starts a node that is not a test node. The deploy lines are for a
  test chain booted without a key: they name no signer.
- **The base is still a package set.** A boot takes a package set of psibase; the accounts of
  the formula are deployed on top of it. The base's own accounts are not built folder by
  folder, and nothing gives an account the auth service it is to keep.
- **A service in C++ is not built here.** `accounts.sh` calls `app-build build`, which
  compiles Rust services only: of an app whose `app.toml` describes a service in C++ (as
  `packages/system/VerifyK1` does at this pin) it says "this command compiles Rust services
  only so far, and the app has [service] besides. Nothing was run". psibase's command for
  such a service is `app-build build-cpp`, which needs a WASI SDK, Boost and the outside
  libraries' archives on the machine; `accounts.sh` does not call it. No account of the
  formula needs it today.
- **The schema of a deployed service is registered by a line of its own.** psibase's deploy
  registers none (<https://github.com/gofractally/psibase/issues/3537>), so
  `deploy-lines.sh` adds a line that sends `packages.setSchema`. At psibase c255d855f1 the
  seven lines of the two accounts ran on a chain booted with `DevDefault`, and again when
  the image was made. The Dev Store's account was made, and its folder (32 files, with the
  query service `+1`, the client plugin and the `source/` folder the SDK adds) was uploaded
  and deployed in one transaction; on the chain started from the image its page and its
  query service answered, the action `publish` ran, and the query read the row back. Not
  tried: the client plugin in a browser, and anything signed with a key (the test chain is
  booted without one).
- **One tool for each kind of app.** The SDK tool builds a project that has a `pside.json`.
  Given the folder of an app of the psibase tree it refuses: "Missing pside.json". So the
  apps of the psibase tree are built by psibase's app build and the Dev Store by the SDK:
  no app here has been built both ways, and nothing compares what the two tools make.
- **A file the lock names can go away.** Twice a release `psinet.lock` named was taken down by
  its publisher within a few hours, so a lock can name a file that can no longer be fetched (a
  file already in `out/fetched/` is still checked and used).
- **An image starts one chain at a time, on one machine.** Two chains from one image at once
  are not started yet: `image.sh start` uses the one chain folder and the one port. A chain
  started from an image signs a state every 60 seconds, which is psibase's to change, and
  sign-up is open on no chain of this pin, booted or started from an image: see "An image,
  for tests". Not tried on a chain from an image: the admin's way in with the one-time
  password, a sign-in, and anything else that takes a browser. Images were made and started
  on macOS (Apple silicon) only.
- **The pages of an app of the psibase tree are not built here.** psibase's app build lays out
  pages only where they are a folder taken as it is. Of the permissions app, whose description
  names one file a bundler starts from (`[pages] entry`), it says: "the toolkit is what bundles
  pages: this command runs no bundler ... Nothing was written", and `accounts.sh` makes no
  folder. That is why `perms` is not in the formula. No app of the formula has pages of that
  kind: `brotli-svc` has none, and the SDK builds the Dev Store's itself. The two pages psinet
  holds copies of (`fuel`'s and the dock's) are compiled another way, by psibase's own page
  build in a tree made for it, and go into packages, not into `out/accounts/`: see "The
  pages". A folder a deploy takes for `fuel` (`out/accounts/fuel/`) holds no page.
- **The page tree is made from what a machine already has.** `page-tree.sh` copies the yarn
  project's packages and PSIO's built JavaScript from folders somebody built before, after
  holding each to the pin; on a machine with neither, psibase's own build makes them
  (`yarn` and the PSIO build of `web-apps.cmake`, which fetch), and no tool of psinet runs
  that.
- **Nothing of the pages was seen on a chain.** `fuel`'s page, the dock with its two changes,
  and the store's card for `fuel` are packed and checked as files; no chain was booted from
  the set that holds them, and no browser opened them.
- **A folder is built again on every run.** Nothing yet names what went in (the commit, the
  tools) so that a folder that is still good is kept.
- **The SDK is run on macOS only**: the network is closed for it by `sandbox-exec`. The lock
  names the tool for Linux too; `accounts.sh` refuses to run it there until it knows a tool
  that closes the network on that machine.
- **Most parts of `network.toml` have no source.** The list says where each part is today.
  Nothing reads the list yet; `formula.toml` is the list the tools read.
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
- **`psicl` does one read.** The boot asks the chain one question through it. The vault module
  it wants beside it for keys and sign-in (`vault.wasm`) is not built here.
- **No pin of the compilers.** The Rust compiler is the one the tree names; the other tools are
  whatever the machine has. `psinet.lock` names only the SDK: its tool, and the packs the Dev
  Store is built with.

# psinet

psinet defines one chain. `formula.toml` selects what runs alongside the platform
pinned in `psibase.lock`. The node admin page, local Playground and test images
use the same verified `ProdDefault` from `out/set/share/psibase/packages/`.
Change the committed formula and pins to change the chain. A different network
can maintain its own branch or fork. Local addresses and producer credentials
are host settings.

```sh
git clone https://github.com/gofractally/psinet.git
cd psinet
python3 -I tools/playground.py run
```

Open [Home](https://home.devchain.localhost:8793/) or
[Coinopoly](https://home.devchain.localhost:8793/@oply/). See
[Playground](PLAYGROUND.md) for prerequisites, choosing a port, build caching
and verification. This command creates a disposable loopback node with test
billing, guest access and open development sign-up. Anyone who can reach the
unsigned producer can act as that producer. Use test identities and assets only.

The node, consensus rules and platform services come from
[psibase](https://github.com/gofractally/psibase). The network pins [Home](https://github.com/gofractally/home/tree/psinet)
under `home/` and [Invite](https://github.com/gofractally/invite/tree/psinet)
under `apps/invite/`. Both submodules follow the `psinet` branch. The
recorded commits in Git and `formula.toml` select the build. The network
owns `fuel/`. An application change can reuse the verified platform cache.

For Home's upstream review procedure and browser tests, see
[Home provenance](home/FROM.md). The package build checks the upstream
Home and CommonApi tree IDs whenever rebuilding the page.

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
| `apps/` | Standalone applications at their pinned commits |
| `tools/playground.py` | Build, test and assemble psinet, then boot and verify a local node |
| `fuel/` | the billing service as the account `fuel`: psibase's own, copied, the name turned |
| `home/` | [Home](https://github.com/gofractally/home/tree/psinet) submodule, the network dock |
| `apps/invite/` | [Invite](https://github.com/gofractally/invite/tree/psinet) submodule, service, query, listing and client |
| `psibase.lock` | the pin; later also the sha256 of each file of an official package set |
| `formula.toml` | the accounts of the network, in order: account, source, pin, special acts |
| `psinet.lock` | the files psinet fetches and never builds, each with its sha256 |
| `network.toml` | the parts list of a psinet chain: each part and where it comes from |
| `tools/build.sh` | builds what a boot needs into a cache: the pin's, or the edited tree's |
| `tools/boot.sh` | boots psinet from the checked set, or stops and removes the test chain |
| `tools/prepare-boot.sh` | Builds and tests the local boot client in `tools/local-boot.rs` against the pinned Rust library |
| `tools/check-outputs.sh` | holds a cache folder to its own manifest |
| `tools/accounts.sh` | builds each account of the formula into `out/accounts/<account>/` |
| `tools/closed-linux.py` | runs one program on Linux with no network and with writes held to the folders named |
| `tools/deploy-lines.sh` | generates standalone diagnostic deployment commands |
| `tools/run-lines.sh` | runs a file of lines: shows each, runs it, stops at the first failure |
| `tools/fetch.sh` | fetches the files of `psinet.lock` and checks each before it is used |
| `tools/image.sh` | makes an image of a test chain, and starts a chain from an image |
| `tools/check-lock.sh` | holds a `Cargo.lock` within others: no outside crate they do not name |
| `tools/package.sh` | makes an account of psinet's own tree into a package, for a boot: its service and, where it has them, its client plugin, its terminal view and its page; where the service has tests it runs them first, and a package with a failing test is not put in place |
| `tools/limit.py` | runs one command with a limit on its time, and ends all it started when the limit is passed (`tools/test-limit.py` tries it) |
| `tools/set-folder.py` | combines platform, network and tested SDK app packages into one checked index |
| `tools/prepare-pages.sh` | prepares or reuses the pinned Yarn and PSIO build inputs for Home and Fuel |
| `tools/page-tree.sh` | makes the tree psinet's pages are compiled in: a copy of the pin with what psibase's page build has first, nothing fetched |
| `tools/site-package.sh` | Build the Home page against the platform pin and pack it with the base package's other members. |
| `tools/test-fuel-package.py` | holds the package `Fuel` to what a chain needs of it, without a chain: the listing action, the page, the modules |
| `tools/demo-fuel.sh` | checks billing on a fresh unsigned test chain (stage C) |
| `tools/fuel.sh` | gives an account fuel on a test chain, from the first producer's treasury |
| `tools/test-safe-remove.sh` | tries the one removal the scripts have, on made-up folders |
| `out/` | not tracked: the caches, copies, build folders, accounts, images and the chain |

## Build and verify in stages

```sh
python3 -I tools/playground.py build
python3 -I tools/set-folder.py check
python3 -I tools/playground.py start
python3 -I tools/playground.py verify
```

`build` fetches the required submodules, checks dependencies and tests the SDK
apps even when it can reuse their packages. `start` requires a fresh chain
directory and verifies the running network. Use `verify` to repeat just those
checks. `sh tools/boot.sh stop` **deletes the test chain and its data**.
Run these commands from the checkout root. The worktree must be clean.

### `tools/build.sh`: the cache

The cache is one folder for each pinned commit, laid out as psibase's own build directory is:

```
out/cache/<pinned commit>/
    rust/rust-node-target/release/psinoder    the node program
    rust/release/psibase                        the psibase command-line tool
    rust/release/psicl                          the terminal client
    rust/rust-node-target/release/psinoder-create-snapshot
    rust/rust-node-target/release/psinoder-load-snapshot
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

**The programs.** A normal build prepares five programs. A minimal imported build needs the first two.

- `psinoder`, the node program: it runs a chain and serves it.
- `psibase`, the command-line tool: it boots a chain and installs packages on it.
- `psicl`, the terminal client: a person's sign-in, keys and apps against a running chain.
  It asks the chain which app bills (Transact's `billingService`), so on psinet it is `fuel`
  with no setting.
- `psinoder-create-snapshot` and `psinoder-load-snapshot`, the two image programs, of the
  node's own package: one writes the newest signed state of a stopped node's database to a
  file, the other makes a database from such a file.

They are built with cargo from the copy, with the lock files of the tree. That was run on
macOS (Apple silicon) and Linux (x86-64 and ARM64). It needs git, tar, and cargo with the compiler the tree names as its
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
zstd, `wasm-opt` of binaryen 133 or newer, and WASI SDK 29 (selected by Playground from `psinet.lock`, or set `WASI_SDK_PREFIX` for a manual build; on
Linux psibase's build fetches one itself). `build.sh` looks for the tools first and names each
one that is missing. It also downloads the sources of the wasm libraries and the npm packages
the pages need. This build has run on macOS (Apple silicon) and Linux (x86-64 and ARM64).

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
<folder>/BUILT-FROM                 first line: the commit the set was built from; a line `tree <id>` may follow
```

The set is refused when `BUILT-FROM` is neither the pin nor a commit with the pin's tree (a merge that changed no file): nothing of two trees is ever mixed. The tree of a commit
`psibase/` holds is read from git; for a join made where the set was built and pushed nowhere, it is the one the set's `tree` line gives. Every
file that is taken must have the sha256 that `SHA256SUMS` gives, and each package the one that
`index.json` gives. Only `index.json`, the packages it names and `config.in` are copied. The
manifest then says that the part was taken, not built here.

A machine reusing compiled programs can take the two a boot cannot do without
from a build somebody made on the same machine:

```sh
sh tools/build.sh programs --programs-from <folder> <commit>
```

`<folder>` holds `psinoder` and `psibase`, laid out as a cache is or in `bin/`; `<commit>`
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
sh tools/boot.sh
```

The low-level boot command uses the verified psinet set produced by `build`.
It reads programs from the base cache and checks the pin, platform manifest,
app receipts, gitlinks and generated index before launch. It starts with the
billing provider selected and enrollment closed. To initialize the test token,
enable charges and open development sign-up at boot, use `sh tools/boot.sh --signup`
instead. The higher-level Playground command also enables guest browsing
and verifies the network.

Boot fixes the IDs and expiration of every transaction up front. The full
PsiDE package can take longer to store than the stock CLI's two-minute window.
For the verified local set, `boot.sh` and `image.sh make` call the pinned
Rust library with 180 seconds plus 4 seconds per MiB of packages, rounded
up and capped at one day. Only the boot transactions use this window.
The node, transaction order and consensus rules are unchanged.

Run `sh tools/prepare-boot.sh` to prepare the local client ahead of time.
The first launch does this automatically. It uses the pinned Rust toolchain,
Cargo.lock and PSIO, and caches the executable under `out/target/<pin>/`.
The stock CLI handles the remaining steps. To check boot progress without
reading the admin password, run
`tail -f out/chain/psinet-first/boot.log` during a local `boot.sh` run.

An unsigned localhost producer needs `AuthAny.psi`. The script passes this one
file from the checked platform cache directly to the boot command. It never
appears in the psinet package index. Set `BOOT_KEY` to a producer account key
file to test a keyed producer without AuthAny. Development sign-up is refused
in this mode. Both paths run a test node. Production operators should use
the verified set with their own producer keys and their own onboarding policy.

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

`PSINET_HOST` is `<name>.localhost` or `<name>.lvh.me`; the boot, the playground and the boot
client refuse any other. The second form is for a browser engine that keeps every
`<app>.<name>.localhost` apart as a site of its own (Playwright's WebKit does: what the vault's
window stores does not reach Home). `lvh.me` is a public name whose every sub-name answers
127.0.0.1; the tools themselves reach the node by its socket or by 127.0.0.1 and ask no name
server. A chain under it wants a certificate authority of its own, named by `PSIBASE_CA`.
`python3 -I tools/playground.py start` turns the node's sign-in rule off, so that a visitor is
let in, and makes its checks as a visitor; with `PSINET_SIGN_IN=required` it puts the rule on
again after those checks (`verify`, run later on such a chain, needs the rule off).

**Platform diagnostics.** `sh tools/boot.sh --base Minimal` boots the bare
pinned platform. `sh tools/boot.sh --edited Minimal` uses an explicitly edited
cache. These commands are for testing the platform in isolation. Neither
builds a psinet set. The default boot accepts no extra app arguments.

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

`formula.toml` is the network definition. It defines the following inputs.

| Table | Role |
|---|---|
| `[[native]]` | Build [PsinetInvite](apps/invite/README.md) from the exact `psinet` branch commit in the gitlink. |
| `[[base]]` | Add a package of the base that its own set does not need (Relay), as the pin makes it. |
| `[[site]]` | Build Psinet Home. Keep the base package metadata. |
| `[[page]]` | Build the public [Www site](www/FROM.md) from Psinet sources and the pinned page kit. |
| `[[account]]` | Build Fuel and the sixteen SDK applications, including their provider dependencies. |
| `[store]` | Select featured apps among the accounts listed at boot. |
| `[[catalog.account]]` | Allow explicit trial builds outside the boot set. |

The SDK apps are Dev Store, AI, Civility, Veil, Contacts, Chat, Coinopoly,
Exchange (`@ex`), Forum, Teams (`@teams`), Git, GitHub, PsiDE, Activity,
Bitcoin Relay and Ethereum Relay. The `[store]` entry
selects Chat and PsiDE as featured apps from the listings installed at boot.
Home ships the Psinet mark for first paint. The same mark and the network
profile in Home are published through Files and Branding during boot.
Psinet also selects www for the bare domain. The public landing page links to
apps through Home. Both pages use the same artwork and initial display name.
[Home's catalog](home/ui/src/app-catalog.json) supplies names before Store
cards arrive and the order of a new grid. The set builder uses the Tokens
name in the listing documents and the two Store seed scripts, preserving
the original wallet icon and service code.
The set adds the Shared Accounts listing icon and the Civility and Veil
browser helpers to copies of the platform packages. The build checks for
collisions and leaves the pinned base cache untouched.
The base already supplies BrotliSvc. Keep its Relay. `network.toml` is a
planning document. Only the formula drives package selection.

To change an app, commit the change in that repository. Update its gitlink
and the matching `pin` in `formula.toml` together in psinet. The tools check
both against the source tree. For Home and Fuel, edit the network-owned source
and commit it here. Review [Home](home/FROM.md) and [Fuel](fuel/FROM.md) when
moving the platform pin so upstream fixes carry forward deliberately.

Each SDK package includes the full app commit in its version. The package
receipt binds the source, formula entry, packaging tools and tested bytes.
`out/set/FROM` records the base index, Home and Fuel source trees, SDK
packages and final index hash. `python3 -I tools/set-folder.py check` rejects
a changed recipe, mismatched gitlink, stale receipt, changed package or
incomplete dependency closure. Run `python3 -I tools/playground.py build`
after a source change.

To supply the packages to a node, use the complete directory
`out/set/share/psibase/packages/`. Its `index.json` includes the node-local
packages. The generated `ProdDefault.psi` names the network dependencies
and applies the App Store choices at boot. There is no separate app install
sequence. The local test provider, test token issuance and sign-up grants are
outside this package set.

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
that takes (`app-build`, `cargo-psibase`, and the tester `psitestr`, which writes a service's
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

**An app of its own repository** (a folder with `app.toml` and `pside.lock`) is built by the SDK tool
`psidk`, from a copy of the pinned commit. The compilers and the SDK are files psinet never
builds: each is named in `psinet.lock` by its address and its sha256, `tools/fetch.sh`
downloads it to `out/fetched/`, checks it, and unpacks it into a folder of its own under
`out/`. The SDK is installed from the fetched packs with no network. The tool is another
party's program: it is run with the network closed and its writes held to its own folders
under `out/` (on macOS by `sandbox-exec`; on Linux by `tools/closed-linux.py`, which needs
Linux 6.2 or newer with Landlock and no added privileges; any other machine is refused),
and with the tool's own limits (`--sandbox`: by its help 8 GiB of memory, 2 GiB of scratch and
600 seconds of processor time) and three jobs at most.

**The Dev Store is built this way** with the PsiSDK selected by `psinet.lock`. Its `pside.lock`
selects the `pside-units` profile. Each app’s SDK hash and handle must match its
profile in the pinned SDK. The Dev Store folder holds `server/devstore.wasm` and
`server/devstore-query.wasm`, each with its `.schema.json` beside it. It also contains
`client/client-plugin.wasm`, the pages under `site/`, `profile.json` and a copy of the
project’s sources under `source/`. Its `psibase.json` gives the first
code file to the account and the second to the account's sub-account `+1`. The build takes
about 4.1 GiB of memory at its peak (the tool's own figure, of one run): under a limit of
4 GiB the tool stopped it half way.

### Standalone deployment diagnostics

The following tools are for inspecting individual unsigned development updates.
They are outside the chain build and snapshot paths. For the complete compressed
releases use the package set. See [storage and restoration](PLAYGROUND.md#what-gets-stored).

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

psibase's billing service was the account `vserver` (its package VirtualServer), which left
psibase's tree on 1 Jan 2027: a chain of the base names no billing service. psinet's is
the account `fuel`: the same service, copied into `fuel/` with the account's name turned (the
service macro, the three address helpers, the names of the events' tables). `fuel/FROM.md`
names the commit it was copied from and lists every change, a line each. Its client plugin
(with three calls of psinet's own beside it, below), its terminal view, its store listing,
its site's settings and its page with the page's tests are brought across from the source the
same way: `fuel/ui` holds 50 of the 52 files of the source's page. The page is compiled and is
in the package (see "The pages", below). The service's own tests (`fuel/service/src/tests`,
with the test service `fuel/test-storage`) came across on 1 Jan 2027: `tools/package.sh fuel`
runs them on test chains of the pin's packages each time it makes the package, and a package
whose service has a failing test is not put in place. Two files of the page (a walk that
takes a chain and a browser, and a paper of a run) and the source's older plugin stood in
psibase (`packages/system/VirtualServer`: `ui/e2e/page.mjs`, `ui/DEMO.md`, `plugin`; the last
commit that holds them is `ec444a025a`) and are not here yet. `fuel/FROM.md` says what
bringing each across takes.

It is billed through Transact's two calls, as any billing service is: Transact reads who
bills from one row (`transact.getBillingService`), calls that account's `startTransaction`
before the first authority check and its `endTransaction` after the last action, and tells it
there what the transaction used.

`Fuel` is the one billing service of the set: its postinstall action selects
`@fuel` in Transact. The generated set uses the base App Store's default apps
in the same order, with `fuel` after them.
Playground verifies the selected billing account, its token and fee receiver,
the default app list and the version of the active Fuel listing.

On a fresh local chain `tools/signup.sh` creates the test PSI token. It sets
the icon in the initial mint transaction, with the same Files handle already
stored for the network logo at boot. Repeating setup leaves existing PSI
metadata alone. The script funds
accounts, initializes billing and enables it before opening the development
provider. `python3 -I tools/playground.py run` does this automatically. To check
the selection before enabling charges, use a separate clean checkout and
run these commands.

```sh
python3 -I tools/playground.py build
sh tools/boot.sh
sh tools/demo-fuel.sh c
sh tools/signup.sh --dev-provider
```

### Earlier billing measurements

The following measurements document the older manual switch and the cost of
each transaction. Current test images already include Fuel. They do not require
a manual switch or these diagnostic deployment steps.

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
**From stage B on every sender on that chain needs fuel.**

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

### `fuel`'s client plugin, and the terminal

`fuel/client-plugin/` is the module a client loads from
`https://fuel.<network>/client/client-plugin.wasm`. It is a copy of what was psibase's own
billing plugin (`packages/system/VirtualServer/client-plugin`, last in psibase at commit
`ec444a025a`: its billing app left its tree on 1 Jan 2027), with the account's name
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
any asker but the client, and the module names its interfaces `fuel` and `fuel.events`.
These tests use a simulated wallet. They do not prove automatic refilling against live Tokens.

It reaches a chain in the package: `tools/package.sh fuel` builds it with the pin's
`cargo-psibase module` (psibase's command for a module that is not a service), puts it where
the service crate's `data` line takes the account's site from, and refuses the package unless
it then holds `site/fuel/client/client-plugin.wasm.br`. The terminal view (`fuel/cli-view`,
the source's too: the module a terminal loads from `/cli/cli.wasm`, which asks this plugin) is
built the same way after it and put beside it, and the package is refused unless it holds
`site/fuel/cli/cli.wasm.br`. Neither is a part named in `fuel/app.toml` (psibase's app build
refuses an app that names a client plugin at this pin), so the folder a deploy takes holds
none.

**Automatic refill in a terminal.** At the current pin the Tokens plugin
checks the billing service selected by Transact before accepting `refuel`
or `first_fuel`, and the terminal client asks the chain the same thing
(one read of Transact's `billingService`, `rust/psicl/src/driver.rs` of
the pin, "WHO BILLS ON THIS NETWORK"): it has no setting for the app and
no default name. Read in the pin's source, not run here. The live package
checks verify the plugin bytes, billing configuration and sign-up grant.
A signed client refill needs a separate end-to-end test.

## The pages: `fuel`'s, and psinet's own dock

Home and Fuel build inside a separate copy of the pinned Yarn workspace,
`out/pages/<pin>/`. A cache miss during `tools/playground.py build` invokes
`tools/prepare-pages.sh`. It reuses the base workspace and PSIO query
compiler when available. Otherwise it prepares the pinned source, uses
`yarn install --immutable` and builds PSIO JavaScript with `npm ci` and
`npm run build`. This initial preparation may need network access.

For an offline seed of the same pin, after preparing the platform cache,
use a trusted, complete page tree. The copy must include `external/psio`.

```sh
sh tools/prepare-pages.sh --from /path/to/out/pages/<pin>
sh tools/page-tree.sh check
python3 -I tools/playground.py build
python3 -I tools/set-folder.py check
```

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

**`fuel`'s page.** `tools/package.sh fuel` compiles the committed `fuel/ui` at the place the
formula's key `page` names (`packages/system/Fuel/ui`): a folder of Psinet's own naming in
Psibase's yarn project, which the pin does not hold. `tools/page-member.py` does it in a private
copy of the page tree: the page is added to the project under its own name with the network
off, and the rest of the project's lock must stay the pin's, byte for byte, so a page that
needs a package the pin's project does not hold is refused. Then the page's queries are prepared against the schema of `fuel`'s own client
plugin, and `yarn build` and the page's own tests run, through `PSINET_RUN`. It refuses a page
that holds a folder of the machine by name, and a package that lacks `index.html`,
`_immutable.txt` or a file that list names. No folder of Psibase's billing service is built
from: until 31 Dec 2026 the page was compiled in the place of that service's own page, and it
came out the same six files at its own place. On 28 Dec 2026 the package came to 975544 bytes,
twice, at two commits (one sha256): 18 members, the page being `site/fuel/index.html`,
`_immutable.txt` and four files under `assets/`, laid out as the base's package holds its
page. The six built files hold the bytes `vserver` nowhere (a search of each, in any case of
letters) and no folder of the machine. The page's tests (65, in 4 files) run with every build
of the page, and went red on a planted fault: `fuel/FROM.md`, "Its tests".

**Store listing.** The Fuel package lists itself with `appstore.listIfReady`.
`tools/test-fuel-package.py` checks the actions, listing files, modules and page.
The network sets the Fuel defaults after package initialization.

**Home.** Run `git submodule update --init home apps/invite` to review both
signup components. Develop shared Home code on the `psibase` branch and
network changes on `psinet` in the Home repository. Move each submodule
and its formula pin together after reviewing the change. Build from the
recorded commits, without `--remote`.
`tools/site-package.sh home` builds the page and takes the other package
members from the pinned Home package. The set builder checks that this
replacement retains the base package metadata. The dock asks Transact which
app bills the account, then asks that app for its balance. For the upstream
revision and network-owned features see [Home provenance](home/FROM.md).

**Everything below Home is the base's.** The Supervisor, its host frame and
broker, the page library under `/common/`, the client plugin library every
app links, and every other package of Psibase in the set are the pin's own
bytes: the set builder holds each to the sha256 in the base's index and
changes none. What Psinet needs there is asked of Psibase, never patched in
here.

When upgrading Psibase, review the Home and CommonApi changes against the
Git trees recorded in `home/upstream.trees`. Run the
[Playground checks](PLAYGROUND.md#home-checks) on a fresh node before
publishing the new pins.

### Updating the name and logo

For the next boot, edit [network-brand.json](home/ui/src/network-brand.json)
and the artwork in Home, then build the set. The account-style network name
identifies the chain. A live display change keeps that name.

On an existing network with the site listener installed, generate an action
file from the built Home package. Review the three actions together and use
the network’s ordinary authorization for `@branding` to submit them as a
single transaction.

```sh
python3 -I tools/set-folder.py branding-update out/packages/Home.psi > out/branding-update.json
```

If the logo itself changes, append the existing PSI token number to that
command. Verify that number against Fuel and the token named psi issued by
`@psi`. This adds an issuer-authorized `tokens.setIcon` action for the same
content ID. It requires `@psi` to authorize that action. Omitting the number
leaves the token unchanged.

The three branding actions update the logo, profile and Sites copy of the logo. Home verifies
the content IDs before drawing the new identity. A Home that is open read
the identity when it started: it shows a new one at its next load. (The base's Supervisor tells a page nothing of a changed
site, and Psinet changes nothing below Home.) The static www page and installed
PWA assets update when their packages are rebuilt and published.

For a local trial, this checks www, its redirect, signing guide and app links.
Set `PSINET_HOST` to the local hostname and `PLAYWRIGHT_CORE` to the directory
with Playwright installed.

```sh
node tools/test-landing.mjs "$PSINET_PORT"
```

## An image, for tests

### `tools/image.sh`: an image of a test chain, and a chain started from one

```sh
python3 -I tools/playground.py build
sh tools/image.sh make trial
sh tools/image.sh start trial
sh tools/boot.sh stop
```

**An image is for tests and benchmarks.** It is the state of a chain at one block, in one
file, with the key that signs the chain's blocks beside it, in `out/images/<name>/`. Every
chain started from one image has the same chain id and the same blocks up to the image's
block, and whoever has the folder has the key. **A real network is never started from a test
image.**

`make <name>` boots the verified psinet `ProdDefault` on loopback with a fresh
block-signing key. The test producer account is unsigned and gets the same
local AuthAny package as Playground. The script sets the signed snapshot
interval to 60 seconds, waits for a signed state, stops the node and uses
`psinoder-create-snapshot` to save the image. It removes that temporary
chain. The receipt `out/images/<name>/IMAGE` records the pin, full package
index hash, snapshot hash, chain ID, block and account code hashes.
The tool refuses to overwrite an existing image.

`start <name>` makes a new database from the image with the pin's own program
(`psinoder-load-snapshot`) and starts the cache's node on it with the image's key: a test
node, on the host and the port of `boot.sh` and in the same folder, so there is still one
chain at a time, and `boot.sh stop` removes it. It prints the chain id and the head, as the
loading program says them and as the running chain answers, and the code of each account,
each held against the image's note. It waits for the first block after the image's and says
after how many seconds it was there. Then it puts on the node what is a node's own (below).
The pin and package index must match. Make a fresh image after a package change.

**The key** is made by the cache's `psibase` tool into `out/images/<name>/block.key`, a file
only its owner can read. It is never printed and it is on no command line: the chain is
booted with its public half, read from the file, and the node reads the private half from its
own config file, which `image.sh` writes for it. psibase's boot script gives a node its block
key on the command line, so the chain of an image is started by `image.sh` itself, with the
same options otherwise. The key signs blocks and nothing else: the producer's account has no
key. As with any unsigned test producer, anyone with access can act as the producer.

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

**Node-local setup runs on restore.** The image includes replicated Files
chunks. Each restore installs XSignup locally and creates a one-time admin
enrollment password under `out/chain/psinet-first/`. It initializes the test
token and Fuel through `tools/signup.sh --dev-provider`, then requires
visitors to sign in. Playground's optional guest browsing is a local host
setting. The image cannot be used to distribute production credentials.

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
boots psinet using the pinned platform and the verified network set. It uses the boot script of the copy that was built (the edit may be in it),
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
6. Run `python3 -I tools/playground.py build` and boot a fresh test chain.
   Check both the app interfaces and the live services before distributing
   the new package set.

## What is not here yet

- The live verifier exercises one node. It does not simulate a multi-producer
  network or an upgrade of an existing database. A test image is local to one
  machine and one chain at a time.
- The SDK launcher selects the executable `psinet.lock` names for this
  machine: macOS on Apple silicon, Linux on x86-64 or ARM64. `accounts.sh`
  refuses any other machine, and a machine the locked release names no
  program for (the release named today has none for Linux on ARM64). It
  requires the macOS network sandbox, or Landlock with seccomp on Linux
  (`tools/closed-linux.py`). With the release named today the Linux path
  has not been run, and outputs built on macOS and on Linux have not been
  compared byte for byte.
- The platform cache verifies a manifest. The current `psibase.lock` does
  not record an official set of output hashes. Use a trusted base build and
  review the provenance of imported artifacts. `psinet.lock` fixes the
  downloaded SDK and packs, not every compiler on the build machine.
- The platform app builder handles Rust services and static page folders.
  The SDK builds its own apps' pages. Home and Fuel use the pinned
  platform's page toolchain. A raw `out/accounts/fuel/` folder contains
  neither the page nor its client modules. Use the complete package.
- The Playground verifier checks stored and served bytes, service code,
  selected queries, billing and listings. It does not provision external
  models or test interactive sign-in and wallet operations. `psicl` can
  read the key checkers without the separate Vault module required for
  signed transactions.
- A catalog entry is a build candidate. Its dependencies and live behavior
  still need review before inclusion in `ProdDefault`. See
  [coverage](PLAYGROUND.md#coverage).

## Invite review build

Run `git submodule update --init apps/invite` to review the selected revision.
The native build uses the pinned platform's Cargo tools and the prepared page tree.
`python3 -I tools/invite.py` checks the formula, commit and working tree, builds
the app and writes the package and receipt to `out/packages`. The sponsor
page is served at `/@invite/` in Home.

This branch is for integration. The stock pin here cannot complete signup by signed
invitation. Accounts must support approved child setup, Home and Vault must support
the enrollment and activation rounds, and WWW needs the host's signed invitation
endpoint. Do not advertise live enrollment until both routes have passed on a
fresh chain. See [the application notes](apps/invite/README.md).

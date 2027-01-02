# Where `fuel/` comes from

`fuel/` is psibase's billing app (`packages/system/VirtualServer`), brought
across a folder at a time with the account's name turned from `vserver` to
`fuel`: its service (`service/src`) with the service's own tests
(`service/src/tests`, and the test service they boot, `test-storage`), its
client plugin (`client-plugin`), its terminal view (`cli-view`), its store
listing (`listing`), its site's settings (`site-settings`) and the source
of its page (`ui`). The service is told first; "The service's tests", "The
client plugin", "The terminal view, the listing, the site's settings" and
"The page's source", below, tell the others the same way; "What stands in
the source and is not here yet" says where the rest is and what bringing it
across takes.

PSIBASE HOLDS THE SOURCE NO LONGER. Its billing app left its tree on 1 Jan
2027 (the merge `5f8b65d269`); the last commit that holds
`packages/system/VirtualServer` is
`ec444a025ad2cbe4fb9c604d5e065b4a14fa9457`, that merge's first parent. So
from the pin of that day on, "the source" below is psibase AT THAT COMMIT
and not at the pin, and a command below that reads
`psibase/packages/system/VirtualServer/...` reads a copy of it taken from
psibase's history, from the top of psinet:

    mkdir <an empty folder>
    git -C psibase archive ec444a025a packages/system/VirtualServer \
        rust/psibase/src/services/virtual_server.rs | tar -x -C <that folder>

with `<that folder>/` where the command says `psibase/`. `fuel/` is now
the one place this service is kept and changed.

- **Copied from:** `packages/system/VirtualServer/service/src` of psibase
  at commit `c255d855f15b2c345da4afbfe7f49a38ade9e2f8` (psinet's pin when
  the copy was made, 28 Dec 2026).
- **The pin since:** `8c1d08e9fdf2a0924dd9e20c8519f0a117854064`. Between
  the two commits `packages/system/VirtualServer` differs in three files of
  `service/src/tests` (`chain.rs`, `credit.rs`, `helpers.rs`: the tests,
  which were not copied then) and in nothing else: not the service's other
  sources, not its `Cargo.toml`, not its client plugin. psibase's lock for
  the service (`packages/system/Cargo.lock`) does not differ either. So
  nothing was brought over, and the copy is the source of the pin as much
  as of the commit above.
- **The pin after it:** `667421352818a4148d87aa33d0eacd1963769065` (28
  Dec 2026). Between `8c1d08e9fd` and it NOTHING under
  `packages/system/VirtualServer` differs: not a file of `service`,
  `client-plugin`, `cli-view`, `listing`, `site-settings`, `ui` or
  `plugin` (`git -C psibase diff --stat 8c1d08e9fd 6674213528 --
  packages/system/VirtualServer` prints nothing). psibase's two locks for
  its services, the crates the copies link (`rust/psibase`,
  `rust/psibase_client_plugin`, `rust/psibase_service`,
  `rust/psibase_macros`), `rust/cargo-psibase` and `external` do not
  differ either. So nothing was brought across for that move, and every
  copy told below is the source of that pin as much as of the commit its
  own section names. Run again at that pin: the three lock checks, the
  plugin's 46 tests and the view's 19.
- **The pin after that:** `3f0691345a70c0dfea9d2e252b7057494af45a6a` (31
  Dec 2026, night): psibase's sixteenth set, the one by which an account's
  owner can be changed. Between `2e8418d0f8` and it
  `packages/system/VirtualServer` does not differ in any file, and the
  library's billing records (`rust/psibase/src/services/virtual_server.rs`)
  do not differ either. So nothing was brought across for that move.
- **The pin of 1 Jan, later that morning:** `0e388c6b8025f6ed0c75dc99e4758736409d22fb` (1 Jan
  2027). Between `7a689e2a41` and it the crates the
  copies link differ in the comments of two files of `rust/psibase` and in
  nothing else (`src/services/accounts.rs`, `http_server.rs`: they say that
  the address of a frozen account answers nothing);
  `rust/psibase_client_plugin`, `rust/psibase_service`,
  `rust/psibase_macros`, `rust/cargo-psibase` and the library's file of the
  billing account do not differ. So nothing was changed here for that move.
  From this pin on the name psibase holds back for a network's billing
  service is `fuel`, this account's own name (it was `vserver`): the
  pin's `ReservedNames` package names `fuel` and its look-alikes, and
  this package makes `fuel` itself.
- **The pin now:** `125e17e9f81b8bee077803a07cf0e9411ae2bd72` (1 Jan
  2027, evening). Between `0e388c6b80` and it `rust/psibase_client_plugin`,
  `rust/psibase_service`, `rust/psibase_macros` and `rust/cargo-psibase`
  do not differ in any file. `rust/psibase` differs in three: the source
  of the terminal tool left the library's folder for its own
  (`src/main.rs`, now `rust/psibase-cli/src/main.rs`, the same bytes),
  the description of Credentials is gone (`src/services/credentials.rs`:
  the pin has no such package), and one test names another file. The
  library's file of the billing account does not differ. So nothing was
  changed here for that move.
- **The pin of 1 Jan, morning:** `7a689e2a4130aceeccf7840d09f354aae29df476` (1 Jan
  2027): psibase WITHOUT its billing app. No package, no build
  file and no list of that tree names `VirtualServer`; the store's default
  apps are `tokens`, `ipfs`, `appstore`, `profiles` (they ended with
  `vserver`), and a chain of the base alone names no billing service.
  Between `0f5315366f` and the last commit that holds the source
  (`ec444a025a`) `packages/system/VirtualServer` does not differ in any
  file and the library's billing records do not differ either (`git -C
  psibase diff --stat 0f5315366f ec444a025a --
  packages/system/VirtualServer
  rust/psibase/src/services/virtual_server.rs` prints nothing). So nothing
  was brought across, and every copy told below is the source as it last
  stood. What the move changed here:
  - the library's file of the billing account
    (`rust/psibase/src/services/virtual_server.rs`) stays, with `Wrapper`,
    `Fuel`, the kinds, `res_sub_tag` and `Billed`; it lost its three
    address helpers (`fuel_address`, `fees_address`,
    `commission_address`: fuel never took them, its own are in
    `service/src/fuel.rs`) and its schema test, and six of its comments
    were written again (they named the helpers or the app's folder). The two lines of psinet that name the
    module (`interface/src/lib.rs`, its last `pub use`, and the invite
    query service's `virtual_server::Wrapper::call_to`) compile as they
    stood;
  - of the crates the copies link, `rust/psibase` changed in five files
    (`services/accounts.rs`, `services/transact.rs`, the file above, two
    tests), `rust/psibase_client_plugin` in two (the terminal's list of
    apps is without `vserver`), `rust/psibase_service` in one (a
    comment); `rust/psibase_macros`, `rust/cargo-psibase`,
    `rust/psibase_plugin` and `external` do not differ;
  - `service/Cargo.toml` names the package `VirtualServer` no longer:
    there is none to install before this one, and `Fuel` is the one
    package of the set whose postinstall names a billing service;
  - psibase's own locks for the plugin and the view went with the app.
    The two locks here are the bytes they were, and `tools/package.sh`
    holds each within the locks psibase still has ("Its lock", below);
  - `tools/set-folder.py` adds `fuel` to the store's default apps and
    takes no `vserver` out (there is none), and `network.toml` names
    `fuel/` as the billing part.
- **The pin of 1 Jan, early:** `0f5315366fc7b22b6aaced275c73e9e60f050105` (1 Jan
  2027): psibase with its http service mended (a service's query schema
  is read by the node's own request and a failed read is not kept) and
  with a hash as a type that has its own text form. Between `3f0691345a`
  and it `packages/system/VirtualServer` does not differ in any file, and
  the library's billing records
  (`rust/psibase/src/services/virtual_server.rs`) do not differ either
  (`git -C psibase diff --stat 3f0691345a 0f5315366f --
  packages/system/VirtualServer
  rust/psibase/src/services/virtual_server.rs` prints nothing). Of the
  crates the copies link, `rust/psibase` changed in twenty source files
  (the hash type and what names it); `rust/psibase_client_plugin`,
  `rust/psibase_service`, `rust/psibase_macros`, `rust/cargo-psibase` and
  `external` do not differ. So nothing was brought across for this move,
  and every copy told below is the source of this pin as much as of the
  commit its own section names.
- **The pin of 31 Dec, evening:** `2e8418d0f8bdb51256d812856be14fe6941314d1` (31 Dec
  2026, evening), the commit psibase's head takes next.
  (It is `098b91cb3b`, the set as it was tested, joined with the head of
  that hour: the join adds four lines to one list psibase's own checks
  read, `tools/client-state/allow/Accounts.txt`, and nothing else.)
  Between
  `63bfd99c43` and it `packages/system/VirtualServer` differs in four
  files (`git -C psibase diff --stat 63bfd99c43 2e8418d0f8 --
  packages/system/VirtualServer`). Two are copied and were brought
  across: the client plugin's `src/lib.rs` (one line: the export's
  contract is 6, the plugin library's step to paged table reads), and
  the test host the plugin's tests play (`tests/live_host/mod.rs`: it
  answers `table_scan`, from the rows it keeps, where it answered
  `table_range`), which is the source's file with the three names
  turned. Two were not copied: the plugin's `README.md` and one of the
  service's tests. The service's own source and the three locks do not
  differ. One of psinet's own tests had been left behind by the move
  before this one and is mended here: `tests/top_up.rs` compared a
  transaction's method with its text, and a method is a number since
  that move (`method!("refresh_res")`). Run at this pin: the three lock
  checks (each holds), the plugin's 47 tests and the view's 19 (all
  pass).
- **The pin of 31 Dec, morning:** `63bfd99c43c6d39d95de3b43d87fa74569378be5` (31 Dec
  2026), psibase's head then. Between `da4c197db4` and it
  `packages/system/VirtualServer` differs in five files (`git -C psibase
  diff --stat da4c197db4 63bfd99c43 -- packages/system/VirtualServer`).
  Three are copied and were brought across: the client plugin's
  `src/lib.rs`, now on the plugin library's numbered interface (a
  transaction's method is a number, `method!("buy_disk")`; a
  transaction's id comes as 32 bytes and the plugin gives it to its view
  as hex, `id_text`; the export's contract is 4), and the locks of the
  plugin and of the terminal view (one package more in each,
  `psibase_names`). Two were not copied: the plugin's `README.md` and one
  of the service's tests. The service's own source does not differ.
  The service's lock (`Cargo.lock`) was made again from the pin's: one
  entry differs, what `psibase_names` depends on.
  psinet's own two acts (`src/setup.rs`, "psinet's own three calls"
  below) were written to the same interface: `method!("init_billing")`,
  `method!("enable_billing")`, and the id through the source's
  `id_text`.
- **The pin of 30 Dec:** `da4c197db42a27cc68e88536cc6e766a7aad9a1f` (30 Dec
  2026). Between `6ee5b23105` and it `packages/system/VirtualServer`
  differs in two files (`git -C psibase diff --stat 6ee5b23105 da4c197db4
  -- packages/system/VirtualServer`): one that is copied,
  `service/src/tables/user_settings.rs`, where a comment names the node
  program by its new name, `psinoder`; and one that is not, `ui/DEMO.md`.
  The comment was brought across; the service's code is the same.
- **The pin of 29 Dec:** `6ee5b2310563b0068f1a139cd0c7900dbaed85e9` (29 Dec
  2026). Its VirtualServer service is Set 18's (`git -C psibase diff --stat
  7c5cb13a14 6ee5b23105 -- packages/system/VirtualServer/service` prints
  nothing), so a reserve pays for a transaction's bytes there as it does
  here. Nothing was brought across for this move.
- **Set 18:** `7c5cb13a14bc1841c935dbe57b0d503233a7c828` (28 Dec
  2026). Between `6674213528` and it `packages/system/VirtualServer`
  differs in five files (`git -C psibase diff --stat 6674213528
  7c5cb13a14 -- packages/system/VirtualServer`): two that are copied,
  `service/src/lib.rs` and `service/src/tx_cache/balance_cache.rs`; and
  three that were not, two of the service's tests (`tests/chain.rs`,
  `tests/credit.rs`) and its C++ header. Nothing of `client-plugin`,
  `cli-view`, `listing`, `site-settings` or `ui` differs, nor of
  `rust/psibase_service`, `rust/psibase_macros`, `rust/cargo-psibase`,
  `rust/app-build` or `external`. What does differ beside the service:
  psibase's two locks for its services (one line more in the one, 35 in
  the other), `rust/psibase` (a file for the service `invite`, new, and
  its line in `services/mod.rs`) and `rust/psibase_client_plugin` (one
  app more in its list). Run again at this pin: the three lock checks
  (each lock of the copies within psibase's own at the pin), the
  plugin's 46 tests and the view's 19.
- **Brought across for this move, one commit of the source:** psibase's
  `231f3989aa960e941042826dda448b4b39b0152a` ("Billing: a reserve pays for
  the bytes of the transaction billed to it"), which the pin holds: the
  whole of what differs in `lib.rs` between the two pins is that
  commit's change to it. WHY: with the charge as the copy had it, the
  size of a transaction was charged to the payer's own fuel whatever
  reserve the transaction was billed to; a transaction a credential
  signs is billed to a reserve of `cred-sys`, which holds no fuel of its
  own, so on a chain `fuel` bills it was refused at its end ("cred-sys
  has insufficient resource balance") and no invite could be used. WHAT
  WAS TAKEN: that commit's change to two files, applied to the copy as
  the commit has it (its patch for the two, by `git apply`):
  - `lib.rs`, `endTransaction`: the size is charged where the time and
    the disk are, `bill_rate_limited(Net, user, sub.clone(), ...)` where
    it was `None`, and the comment above the charge is that commit's;
  - `tx_cache/balance_cache.rs`: its head comment. The file is that
    commit's byte for byte.

  The commit's other two files are tests of the service
  (`tests/credit.rs`, `tests/chain.rs`); the tests were not copied then.
  They are here since 1 Jan 2027, as the source last had them ("The
  service's tests", below), with the two tests that commit changed
  (`a_named_reserve_has_a_credit_of_its_own`,
  `a_named_reserve_leaves_no_row_when_it_is_used_up`). The commit adds 13
  lines to `lib.rs` above the one place the table below names after them
  (1647-1648 of the pin's file, which were 1634-1635); the other lines of
  the table stand where they stood.
- **Not copied with the service:** `service/cpp`. The service's tests
  (`src/tests`) were not copied with it either; they came across on 1 Jan
  2027 and have a section of their own, "The service's tests". The
  package's other folders are told below.

To compare the copy with its source, from the top of psinet, with the
source taken from psibase's history as the top of this file says:

    diff -r psibase/packages/system/VirtualServer/service/src fuel/service/src

It prints the changes listed below, for the folder `tests` the changes
listed in "The service's tests", and `Only in fuel/service/src` for the
files that are psinet's own.

## Every change in the sources

Line numbers are the source's (psibase's file at `ec444a025a`).

| file | lines | change |
|---|---|---|
| `lib.rs` | 277 | the service macro: `name = "vserver"` is `name = "fuel"` |
| `lib.rs` | 1647-1648 | no change any more: `#[cfg(test)] mod tests;` was gone while the tests were not copied, and is back with them, the file's last two lines as in the source |
| `lib.rs` | 66, 510, 692 | comments: the escrow `vserver.<account>.fuel` is `fuel.<account>.fuel` |
| `lib.rs` | 517, 693 | comments: the library's `fees_address` and `fuel_address` are named as this crate's own (`crate::fuel::...`) |
| `fuel.rs` | 19-22, after 16 | the import from `psibase::services::virtual_server` is gone: `res_sub_tag` and the four kinds are taken from this folder's own crate (`fuel_interface`; "The records: a crate of this folder's own", below), in a line above psibase's. `commission_address`, `fees_address` and `fuel_address` are taken from nowhere: the next row |
| `fuel.rs` | after 24 | NEW, 34 lines: this crate's own `fuel_address`, `fees_address`, `commission_address`. The library's bodies, with `crate::Wrapper::SERVICE` (the account `fuel`) as the trustee where the library has its own `SERVICE` (`vserver`). Same kinds, same tag |
| `fuel.rs` | 4, 5, 13 | comments: `vserver.<...>` is `fuel.<...>` |
| `events.rs` | 16, 96, 131, 134 | a record, a constant or `res_sub_tag` is named from this folder's own crate: `psibase::services::virtual_server` is `fuel_interface` (in a comment too). Where the name stood inside a block of psibase's services, or under another line of psibase's, it is a line of its own above them ("after") |
| `figures.rs` | 100 | the same |
| `lib.rs` | 74, 299-302, after 289 | the same |
| `roll.rs` | 167 | the same |
| `rpc.rs` | 19, after 12, 628, 992, 1045 | the same |
| `tables.rs` | 425, 672, 694 | the same |
| `tables/candles.rs` | 23 | the same |
| `tables/capacity_limit_pricing.rs` | 39, after 37 | the same |
| `tables/credit.rs` | 6, 9 | the same |
| `tables/disk.rs` | 35 | the same |
| `tx_cache/balance_cache.rs` | 64, after 62 | the same |
| `lib.rs`, `history.rs` | new | Indexed reads for Fuel. Page by event id, joining the emitting block start where the response needs block context. |
| `rpc.rs` | billing and block histories | Read typed events and the nested `DiskRecord`. Both account queries check authorization before the read and reject a row for a different account. |
| `tables/candles.rs` | closed bars | Read a typed event id and `Candle` from the selected Fuel history. |

The pinned `events+1.sqlQuery` only answers I-JSON. Fuel reads those bytes
directly into typed rows with PSIO at that boundary. The service no longer
depends directly on `serde_json` or `serde-aux`, or uses the platform
`EventQuery` path that materializes untyped values. Both dependencies
remain in the platform's own dependency graph. The PSSZ events and tables
and the client query fields are unchanged.

## The records: a crate of this folder's own

`interface/` (the crate `fuel-interface`) holds what the account `fuel`
writes for others to read: the records `Billed`, `Summary`, `Candle`,
`DiskAccount`, `DiskIndex`, `DiskParams`, `DiskRecord` and `StorageCost`,
the constants `BILLING_HISTORY`, `BILLING_QUIET`, `UI_EVENT_BILLED`,
`UI_EVENT_SUMMARY`, `CANDLE_INTERVALS`, `CANDLE_MOST`, `DISK_PRICE_BYTES`
and `SURGE_FLOOR`, three kinds of escrow (`KIND_RESERVE`, `KIND_FEES`,
`KIND_COMMISSION`) and `res_sub_tag`, which makes a reserve's tag from its
name. The service is built on it (`service/Cargo.toml`) and names nothing
of `psibase::services::virtual_server` itself. These were taken from that
module, which is psibase's file of the account `vserver`: the file goes
with psibase's own billing app (gofractally/psibase#3698), and what fuel
writes is fuel's to say.

- **Copied from:** lines 811 to 1546 of
  `rust/psibase/src/services/virtual_server.rs` of psibase at the pin
  `3f0691345a70c0dfea9d2e252b7057494af45a6a` (the file is the same bytes
  at `0f5315366f` and at `ec444a025a`; at the pin now it is shorter, and
  of these lines one comment differs, the one above the billing event's
  bytes, which there says the client plugin "is not of this tree"). To
  compare, from the top of psinet, with `psibase/` at that pin:

      diff <(sed -n '811,1546p' psibase/rust/psibase/src/services/virtual_server.rs) \
          <(sed -n '14,$p' fuel/interface/src/lib.rs)

  It prints what is listed here and nothing else:
  - `crate::` is `psibase::`: the library's own crate, named from outside
    it. (One line that this makes longer than 100 columns, that of
    `KIND_COMMISSION`, is broken in two);
  - in comments, the escrows `vserver.<...>` are `fuel.<...>`, and the
    client plugin's folder is `../client-plugin`;
  - NOT COPIED: `net_storage_cost` and the four lines of the curve's test
    that call it (nothing of fuel uses it); `Fuel` and `KIND_FUEL` (below);
  - the test of a reserve's tag is without its module and without its
    last lines, which are about the address (`fuel_address`: the
    service's own, `service/src/fuel.rs`), and it and the curve's test
    stand at the end;
  - above them, the one line that takes `Fuel` and `KIND_FUEL` from the
    library.
- **Still the library's:** `Fuel` (what `get_resources` answers) and
  `KIND_FUEL` (the kind an account's fuel is held under). Others than
  fuel ask for the one and pay into the other, and they ask whichever
  account bills: the crate's last `pub use` takes both from
  `psibase::services::virtual_server`, and it is the only line of this
  folder's code that names that module.
- **Not taken, as before:** that module's `SERVICE`, its `Wrapper`, and
  its three address helpers (which the library itself dropped on 1 Jan
  2027). `SERVICE` inside the service and
  `crate::Wrapper::SERVICE` are the macro's, and follow the name in
  `lib.rs`.
- **Its tests:** four, for this machine's own target, in a copy that has
  the copy of the pin beside it under the name `psibase` (as
  `tools/accounts.sh` lays one out): `cargo test --locked --offline -p
  fuel-interface --target <this machine's>`. The bytes of the billing
  event (201) and of the per-block event (96), which the client plugin's
  tests hold too; the three numbers of the node's curve against the
  node's own function; a reserve's tag. NO TOOL OF PSINET RUNS THEM YET:
  they run by hand, as the service's own tests do ("The service's tests",
  below; that run is of the crate `fuel` alone and does not run these
  four).

## The service's tests

`service/src/tests` is the source's folder of that name, all 28 files: the
tests (155 of them, in 23 files), what serves them (`helpers.rs`,
`query.rs`, `utils.rs`), the list of the files (`mod.rs`) and a kept
schema (`schema_before.graphql`). 110 of the tests boot a chain with the
package on it; 45 run without one (the service's arithmetic, and the
schema it publishes held to the kept one). `test-storage/` is the test
service the tests of storage billing boot beside Fuel. Both came across
on 1 Jan 2027, the day psibase's tree let its billing app go. Psibase's
list of what its tree no longer tests
(`tools/basesdk/untested-in-the-base.txt` of the pin) says of several
things "owed where the billing service lives": "What they do not show",
below, says what of those these tests pay.

- **Copied from:** `packages/system/VirtualServer/service/src/tests` and
  `packages/system/VirtualServer/test-storage` of psibase at `ec444a025a`,
  the last commit that holds them.

To compare the tests with their source, from the top of psinet, with the
source taken from psibase's history as the top of this file says:

    diff -r psibase/packages/system/VirtualServer/service/src/tests fuel/service/src/tests

It prints the changes listed below and nothing else.

### Every file of the copy

| files | what they are |
|---|---|
| `mod.rs`, `adjuster.rs`, `billed_balance.rs`, `curve_math.rs`, `query.rs`, `utils.rs`, `schema_before.graphql` | the source's, byte for byte |
| the other 21 files of `service/src/tests` | the source's, with the lines below |
| `test-storage/src/lib.rs` | the source's `test-storage/service/src/lib.rs`, byte for byte |
| `test-storage/Cargo.toml` | psinet's own: "The test service", below |

### Every change in the copied files

Line numbers are the source's (psibase's file at `ec444a025a`). The names
were turned by rule and the files then put through the compiler's own
formatter (`rustfmt`, as every file of the source is): where a turned line
became short enough to stand on fewer lines, or a `use` line belongs
elsewhere in the order the formatter keeps, the table says so.

| file | lines | change | why |
|---|---|---|---|
| 19 files (all but the seven above, `helpers.rs` and `roll.rs`) | every line that reads `#[psibase::test_case(packages("VirtualServer", ...` or `(packages("VirtualServer"))`: 110 lines, the head of each test that boots a chain | the package `"VirtualServer"` is `"Fuel"` | the package's name. The other packages a test names (`StagedTx`, `TestStorage`) are as the source names them |
| `adjuster_inside.rs` | 43, after 41 | a record or a constant is named from this folder's own crate: `psibase::services::virtual_server` is `fuel_interface`. Where that moves a `use` line, it is a line of its own at its new place ("after") | "The records: a crate of this folder's own", above |
| `chain.rs` | 55, 744, 802 | the same | |
| `commission.rs` | 22-24, after 19 | the same, for `DiskParams`, `BILLING_HISTORY`, `BILLING_QUIET` | |
| `credit.rs` | 20, after 17 | the same, for `BILLING_HISTORY`, `BILLING_QUIET` | |
| `disk.rs` | 30, after 28 | the same | |
| `disk_market.rs` | 20, after 17 | the same | |
| `disk_queries.rs` | 10-12 | the same; the three lines are one | |
| `helpers.rs` | 507, 643-646, 649, 653 | the same; the four lines 643-646 are one | |
| `price_sums.rs` | 45, after 43 | the same | |
| `roll.rs` | 41 | the same | |
| `storage.rs` | 22, 563 | the same | |
| `chain.rs` | 3-7, after 10 | `fuel_address`, `fees_address` and `commission_address`, the addresses of the escrows, are taken from this service's own module (`crate::fuel::...`) where the source took them from the library (`psibase::services::virtual_server`). In `chain.rs` the five lines 3-7 are one, without the library's module | the library dropped the three on 1 Jan 2027, and its were of the account `vserver`; the service's own are in `service/src/fuel.rs` ("Every change in the sources") |
| `commission.rs` | 22-24, after 18 | the same, for `commission_address`, `fuel_address` | |
| `credit.rs` | 20, after 15 | the same, for `fuel_address` | |
| `differential.rs` | 153, after 148 | the same | |
| `disk.rs` | 294 | the same | |
| `disk_market.rs` | 485-489 | the same; the five lines are two | |
| `helpers.rs` | 6, before 1 | the same | |
| `call_limits.rs` | 410 | a call of the billing service is looked for in a trace under `"fuel::"` where the source has `"vserver::"` | the account's name |
| `trace_size.rs` | 82 | the billing service's own transfers are looked for in a trace under `"fuel "` where the source has `"vserver "` | the account's name |
| `chain.rs` | 1075-1080, 1102-1109, 1132, 1298-1299 | PSINET'S OWN, 1 below: where the count of what the chain holds starts. One `static` and four comments | the base's boot names no billing service |
| `call_limits.rs` | after 331 | PSINET'S OWN, 2 below: `#[ignore = "..."]` on `a_write_costs_no_call_depth` | the test loads a file no build of psinet makes |
| `published.rs` | 132 | PSINET'S OWN, 3 below: `use psibase::ServiceWrapper;` is gone | nothing in the function uses it, and psinet's builds take no warning |

**Left as the source has it, though it names the source:**

- `vserver`, a variable inside one test (`chain.rs` 687, 688): a name
  inside the test, not the account's.
- `VSERVER_MEASURE` (`measure.rs` 7, 129; `disk_queries.rs` 698),
  `VSERVER_BASELINE_WASM` and `VSERVER_BASELINE_REQUIRED`
  (`differential.rs`): variables a run may set. No run of psinet sets
  one.
- `tools/vserver-baseline.sh` (`differential.rs` 14, 161, 169): a script
  of psibase's tree as it was, which psinet does not have, and the commit
  of psibase it builds (`BASELINE_COMMIT`).
- Comments that speak of psibase's surroundings: the paper of its design
  book (`services/virtual-server.md`: `commission.rs` 2, `disk.rs` 2) and
  that paper's requirement numbers (`VS-R...`, in six files); psibase's
  issues by number.

### The test service

`test-storage/` is the account `t-storage` and its package `TestStorage`:
six actions, five that write, replace and remove rows of a size a test
names, in the objective database and in the write-only one, and one that
fails. 73 of the tests name it. NO BOOT OF PSINET INSTALLS IT, no set of
packages holds it and `formula.toml` does not name it: it is packed by
the run of the tests and only there.

The source has it as four files in two crates: the service
(`test-storage/service`, the crate `t-storage`) and a crate that is only
the package (`test-storage`, the crate `test-storage-pkg`, whose
`src/lib.rs` is one empty line). Here it is two files in one crate, as
fuel's own service is: the pin's packing tool takes a crate that names a
package and no `services` as its own service. `Cargo.toml` is psinet's own
text: the source service's four dependencies with what the source's
workspace gave them written out, without `psibase-system-workspace-hack`;
the source package's name and its two dependencies (`Accounts`,
`Transact`). The crate is a member of fuel's workspace, and the service's
crate names it among its dev-dependencies and nowhere else, so a build of
the service or of `Fuel.psi` does not take it.

The service's dev-dependencies (`service/Cargo.toml`) are the source's,
with these differences: its two package crates (`virtual-server-pkg`,
which made the run pack the billing package, and `test-storage-pkg`) are
not named, since here the tested crate is the package and `t-storage` is
its own; `pem` and `p256` are not taken, since no test uses them;
`serde_json` is added, with the line of the source's workspace, since the
source's service had it among its own dependencies and fuel's no longer
does ("Every change in the sources"). `tools/check-rust-services.py`
refuses `serde_json` among a service's dependencies and not among its
dev-dependencies; it passes.

### What is psinet's own

1. **Where the count of what the chain holds starts** (`chain.rs`). Tests
   of `chain.rs`, `disk.rs` and `storage.rs` hold the service's count of
   the bytes the chain stores to a scan of every row, TO THE BYTE
   (`check_disk_invariant`, called at 15 places). Code is the one
   kind of row the node counts larger than it is stored, so the check
   allows for each row of code stored since the count started. The source
   took "since the chain was booted": there the billing package was part
   of the tester's boot (the package `TestDefault` of psibase's
   `CMakeLists.txt` named `VirtualServer`), and its count started with
   the chain. AT THE PIN THE BASE'S BOOT NAMES NO BILLING SERVICE (the
   same package, and its comment says so), so on a test chain Fuel is
   installed after the boot, and its count starts in its own postinstall
   (`transact.setBillingService`, which calls `startBilling`), when the
   code of Fuel and of every package it needs is stored already and is
   counted by its length. The start the check reads (`CODE_ROWS_AT_BOOT`)
   is therefore a test chain WITH Fuel INSTALLED. No assertion was
   changed, and the figures hold to the byte again. As the source had it,
   the first such test to run failed (a failure stops the run, so the
   others were not seen): scanned and allowed for stood 8,172,161 bytes
   above the count, which is the allowance taken for code the count had
   already as plain bytes. THIS IS ABOUT TEST CHAINS ONLY, and it was not
   looked at on a chain psinet boots, where Fuel is among the packages of
   the boot.
2. **One test is marked ignored** (`call_limits.rs`,
   `a_write_costs_no_call_depth`): it loads `Nest.wasm`, a test service
   psibase's own build makes from its tree's tests and leaves at the top
   of its build folder; no build of psinet makes it, so the test fails at
   the read of the file, before it tests anything. The mark says so. The
   test reads the file at `<the tester's data folder>/../../Nest.wasm`.
   IT IS OWED.
3. **One unused import is gone** (`published.rs` 132).

### How they are run

By the pin's `cargo-psibase test`, which the head of each chain test
(`#[psibase::test_case(packages(...))]`) is written for. It does three
things:

1. packs the tested crate's package and every package among its
   dependencies, those of its tests too: `Fuel.psi` and `TestStorage.psi`,
   with an index of the two, under `<target>/wasm32-wasip1/release/packages`;
2. builds the crate's tests as one module for `wasm32-wasip1`;
3. runs the module in the pin's tester (`psitestr`). For each chain test
   the tester boots a chain from the pin's packages (`TestDefault`, from
   the `packages` folder of the tester's data folder) and installs what
   the test names, Fuel and TestStorage from the index of 1.

In a copy that has the copy of the pin beside it under the name `psibase`
(as `tools/accounts.sh` lays one out), from `fuel/service`:

    CARGO_PSIBASE_PSITEST=<the pin's psitestr> \
    CARGO_PSIBASE_PSIBASE=<the pin's psibase> \
    PSIBASE_DATADIR=<the folder that holds the pin's packages/> \
        cargo-psibase --target-dir <a target folder> -p fuel test

(`PSIBASE_DATADIR` may be left out where the tester stands in a folder
`bin` beside `share/psibase`.) The two folders the package takes the page
and the modules from must be there, `../ui/dist` and
`../client-plugin/dist`; they may be empty, since no test asks the site
for a file, and the package the tests boot is then without them. One word
more runs the tests whose names hold it (`... test storage::`).

A TEST THAT FAILS STOPS THE RUN: the tests are one module, a failure is a
trap, and the tester says nothing of the tests after it. To learn of each
test, each is run alone: `psitestr <the module> --nocapture --exact <its
name>`, with the two variables `cargo-psibase test` sets
(`CARGO_PSIBASE_PACKAGE_PATH`, the index; `CARGO_PSIBASE_CODE_STORE`);
`cargo-psibase test --no-run` builds and says where the module and the
index are (`<target>/wasm32-wasip1/release/packages/fuel-tests.json`).

A TEST MAY NOT END. Some tests send transactions until what was charged
has added up to an amount (`commission.rs`, `accrue`); where the service
does not make the charge the test goes on, and the tester grows (8 GB
after two minutes, in the run told below). A run needs a limit of time,
and the tool gives none: `tools/limit.py` does, and `tools/package.sh`
runs the tests through it.

`tools/package.sh fuel` RUNS THEM, each time it makes the package (so
whenever `fuel/` or the pin changed): after it has packed `Fuel.psi` and
before it puts the package in place. It has what the run needs already
(the copy `tools/accounts.sh fuel` made, with the page and the modules
built in it; the pin's `cargo-psibase`, `psitestr` and `psibase`) and
gives the tester the pin's packages (`out/cache/<pin>/share/psibase`,
which `tools/build.sh` makes). The tests have a target folder of their
own (`out/target/<pin>/service-tests`): the run packs `Fuel.psi` anew
there, and the package put in place is the one packed before, not that
one. The run has a limit of time (`tools/limit.py`: 1800 s, or
`PSINET_SERVICE_TESTS_SECONDS`), which ends the tester with the command
when it is passed. A PACKAGE WHOSE SERVICE HAS A FAILING TEST IS NOT PUT
IN PLACE, so no build of psinet boots a chain with it; all the run said
is kept in `out/target/<pin>/service-tests/fuel.log`, and the note beside
the package (`out/packages/Fuel.from`, the line `service-tests`) says how
many passed.

### As run on 1 Jan 2027

On one machine (macOS), at the pin `7a689e2a41`, with the pin's
`cargo-psibase`, `psitestr` and packages, in a copy made new in an empty
folder, a compiler warning refused (`CARGO_BUILD_WARNINGS=deny`), the two
folders of the page and the modules empty. The module holds 158 tests:
the 155 of this folder and three the service's own source had already
(`rpc.rs`, `history_tests`), which no tool of psinet runs either.

- ONE RUN OF THE WHOLE MODULE: 157 passed, 0 failed, 1 ignored (2 above).
  Five minutes from nothing: the two packages packed in 1 min 36 s, the
  tests built in 1 min 22 s, run in 107 s (in 69 s at an hour when the
  machine did less, and built in under half a minute where the folder
  was built before). The lock was left as committed.
- ONCE MORE WITH WHAT A BUILD OF PSINET HAS, the module as built above:
  the tester such a build makes
  (`out/target/<pin>/rust-node/release/psitestr`, which has no packages
  beside it) and its folder of the pin's packages
  (`out/cache/<pin>/share/psibase`, given as `PSIBASE_DATADIR`). 157
  passed, 0 failed, 1 ignored, in 70 s.
- EACH TEST IN A RUN OF ITS OWN, before the mark of 2 was made: 157
  passed and the one of 2 failed, at its file.
- The service's own module and `Fuel.psi`, built as `tools/accounts.sh`
  and `tools/package.sh` build them (the page and the modules left out),
  are BYTE FOR BYTE what they were before the tests came: the same
  `fuel.wasm`, the same ten members of the package.

SEEN TO FAIL, in a copy with one line of the service changed and nothing
else: the line of `endTransaction` that charges a transaction's bytes to
whoever pays (`bill_rate_limited(Net, ...)`; the top of this file tells of
it under Set 18) taken out. The first 45 tests were run, each alone. 40
passed, and the ignored one was not run. Three failed:
`a_named_reserve_leaves_no_row_when_it_is_used_up` ("1344 taken, a
record 1343, a unit of CPU 1, 1 tries short"), `metering`, and
`a_commission_accrues_only_for_a_payer_with_an_inviter`. One did not
end, `a_refill_at_settlement_and_at_a_transactions_start_pays_the_commission`,
and was stopped after two minutes; the test after it was going the same
way when the run was stopped, and the other 112 were not run against
that copy.

### What they do not show

- `a_write_costs_no_call_depth` is not run (2 above).
- `the_service_does_what_it_did_before_its_reads_were_removed`
  (`differential.rs`) PASSES BY DOING NOTHING: it compares this service
  with an older build of the source's, which it is given by
  `VSERVER_BASELINE_WASM`, and no run of psinet gives one. The source says
  so of itself (its head: "IT RUNS NOWHERE, AND IS NOT COUNTED AS A
  TEST"): the older build is from before the calls `transact` makes of a
  billing service now, and cannot run under it.
- The long timing of `measure.rs` and the long history of
  `disk_queries.rs` run only under `VSERVER_MEASURE`.
- These are the billing app's OWN tests. Of what psibase's list says is
  owed where the billing service lives, they pay NONE in full: those are
  tests of other services on a chain that bills (Credentials, MultiAuth),
  and comparisons of a caller's own statement of this service with the
  service (the sign-up service's header, the library's wrapper at
  `rust/psibase/src/services/virtual_server.rs`). What these tests do
  touch of them: a reserve pays for all of its transaction, the bytes too
  (`chain.rs`, `credit.rs`: the tests of a named reserve), on Fuel's side
  and without a credential; three of the four calls sign-up asks are made
  here through the service's own wrapper, and `get_resources` is read as
  the library's record `Fuel` (`chain.rs` 55). The one test of the list
  that was this app's, the producers setting the call limits with billing
  on (`call_limits.rs`), runs here again, with Fuel as the service that
  bills, and holds the two numbers the base's floors were chosen from
  (call depth 3; 10 names counted). That list says it is owed in the
  base, with no billing service or a stand-in; this run does not pay
  that.

## Files that are psinet's own

| file | what |
|---|---|
| `app.toml` | the description psibase's app build reads: the account `fuel`, one service |
| `Cargo.toml` | the workspace: three members (`service`, `interface`, and `test-storage`, which is for the service's tests only), and the release profile of `psibase/packages/system/Cargo.toml` |
| `interface/Cargo.toml`, `interface/src/lib.rs` | the crate `fuel-interface`: "The records: a crate of this folder's own", above |
| `service/Cargo.toml` | the crate `fuel`. The dependencies of the source's `Cargo.toml` with what its workspace gave them written out; without `psibase-system-workspace-hack`, `serde_json` and `serde-aux`. Its dev-dependencies are the source's that a test uses, as "The service's tests" lists them (`serde_json` is among them: the tests read JSON, the service does not). And what makes it a package (`[package.metadata.psibase]`): the name `Fuel`, the flag, `server`, three postinstall entries (the source's one, which tells Transact who bills, with `fuel` in it; psinet's `proofLimit`, "Psinet proof memory" below; and the store's `listIfReady`, which the postboot entry repeats), and the source package's dependencies without `Host` (it is there for the source's `plugins` line) and with `AppStore` added, for the listing: no package of the source is in the set any more, so none is named to come before this one; and the site, kept in Files as the source's is (`site-store`), which is one file, the client plugin (`data`) |
| `service/src/proof_memory.rs` | psinet's own file among the service's sources: the memory a proof may take. "Psinet proof memory", at the end |
| `client-plugin/Cargo.toml`, `Cargo.lock`, `src/setup.rs`, `tests/top_up.rs` | psinet's own files of the client plugin, which is otherwise a copy. See "The client plugin" |
| `cli-view/Cargo.toml`, `Cargo.lock` | psinet's own files of the terminal view, which is otherwise a copy. See "The terminal view, the listing, the site's settings" |
| `test-storage/Cargo.toml` | the crate `t-storage`, a test service and its package (`TestStorage`) in one: "The service's tests" |
| `Cargo.lock` | see below |
| `rust-toolchain.toml` | the compiler: the channel and targets of `psibase/packages/rust-toolchain.toml` |
| `.cargo/config.toml` | a copy of `psibase/packages/.cargo/config.toml` (the target) |

## The lock

`Cargo.lock` was made from psibase's own lock for the source service,
`psibase/packages/system/Cargo.lock`, while psibase held the service (at
the pin now that lock is without the billing app's own crates, and this
one still holds within it: 381 of 381): that file was put beside
this workspace and cargo, with the network off (`cargo --offline
metadata`), left in it what this one crate needs. It holds 381 crates from
the registry, each with the name, version and checksum that lock gives it,
and 13 by path (this crate, `fuel-interface`, the test service `t-storage`
and ten of psibase's). To check, from the top of psinet:

    sh tools/check-lock.sh fuel/Cargo.lock psibase/packages/system/Cargo.lock

The service's tests added no crate from outside: what they need
(`serde_json`, `rand`) the lock held already, for psibase's own crates.
Cargo, with the network off, added the three lines to the entry of `fuel`
and the entry of `t-storage`, 13 lines, when it first built the tests.

## The client plugin

`client-plugin/` is the module a client loads from
`https://fuel.<network>/client/client-plugin.wasm`. It is a copy of
psibase's billing plugin, with the account's name turned, and three calls
of psinet's own beside it.

- **Copied from:** `packages/system/VirtualServer/client-plugin` of psibase
  at commit `8c1d08e9fdf2a0924dd9e20c8519f0a117854064` (psinet's pin when
  the copy was made, 28 Dec 2026).
- **Not copied:** that folder's `README.md`.

To compare the copy with its source, from the top of psinet:

    diff -r psibase/packages/system/VirtualServer/client-plugin fuel/client-plugin

It prints the changes listed below, the two files that differ as a whole
(`Cargo.toml`, `Cargo.lock`), `Only in` the source for the file not
copied, and `Only in` the copy for `src/setup.rs` and `tests/top_up.rs`.

### Every file of the copy

| file | what it is |
|---|---|
| `src/lib.rs` | the source's, with the lines below |
| `src/disk.rs` | the source's, byte for byte |
| `src/live.rs` | the source's, byte for byte |
| `schema.bin`, `schema.graphql` | the source's, byte for byte: the schema of the live queries, which names no account. `tests/schema.rs` holds both to what this crate answers by |
| `tests/live.rs`, `tests/live_host/mod.rs`, `tests/schema.rs` | the source's, with the lines below |
| `tests/page_queries.rs` | the source's, byte for byte: it reads the page's queries and the kept answers by the same paths here (`../ui/src/queries`, `../ui/src/fixtures`) |
| `src/setup.rs` | psinet's own: `init_billing`, `enable_billing`, `billing`, and their three tests |
| `tests/top_up.rs` | psinet's own: what `top_up` asks of whom, and under which name the module publishes its calls |
| `Cargo.toml` | psinet's own text; the dependencies are the source's six and its one for the tests, with the paths as they are from this folder. The crate is `fuel-client-plugin` (the source's: `vserver-client-plugin`) |
| `Cargo.lock` | see "Its lock" |

### Every change in the copied files

Line numbers are the source's (psibase's file) at `ec444a025a` (the same numbers as at `0f5315366f`, at `3f0691345a`, at `2e8418d0f8` and at `63bfd99c43`: the folder does not differ from the first three, and from the fourth in one line that was changed in place).

| file | lines | change | why |
|---|---|---|---|
| `src/lib.rs` | 57 | `SERVICE`: `"vserver"` is `"fuel"` | the account's name |
| `src/lib.rs` | 390 | the interface: `Api = "vserver"` is `Api = "fuel"` | the name the module publishes its calls under |
| `src/lib.rs` | 507 | the events: `"vserver.events"` is `"fuel.events"` | the same, for its events |
| `src/lib.rs` | 1, 5 | comments: `vserver` is `fuel` | the account's name |
| `src/lib.rs` | 951 | the wallet's schema file, which the query of the fuel escrow is prepared against when the crate is built: `../../../user/Tokens/client-plugin/api/schema.bin` is `../../psibase/packages/user/Tokens/client-plugin/api/schema.bin` | where that file is from this folder |
| `src/lib.rs` | after 55 | NEW, 2 lines: `pub mod setup;` and its comment | psinet's own calls |
| `src/lib.rs` | after 500 | NEW, 14 lines: `init_billing`, `enable_billing`, `billing` in the interface | psinet's own calls |
| `src/lib.rs` | after 1580 (a diff may say 1579: the lines end as the call before them does) | NEW, 13 lines: the three, each handed to `src/setup.rs` | psinet's own calls |
| `tests/live.rs` | 404, 405 | the callers `"vserver"` and `"vserver/view"` are `"fuel"` and `"fuel/view"` | the account's name |
| `tests/live.rs` | 460, 491, 502 | `vserver_client_plugin` is `fuel_client_plugin` | the crate's name |
| `tests/live_host/mod.rs` | 16, 17 | `VIEW` and `APP`: `"vserver/view"`, `"vserver"` are `"fuel/view"`, `"fuel"` | the account's name |
| `tests/live_host/mod.rs` | 14, 212, 237 | `vserver_client_plugin` is `fuel_client_plugin` | the crate's name |
| `tests/schema.rs` | 15, 74 | `vserver_client_plugin` is `fuel_client_plugin` | the crate's name |

The public call names are unchanged. Psinet displays Fuel in the card title and plugin messages.

**Left as the source has it, though it names the source:**

- `Vserver`, the type the calls are answered by (`src/lib.rs` 1108, 1110,
  1588; `src/live.rs` 51, 248): a type's name inside the crate, not the
  account's.
- Comments that speak of the source's own surroundings, true of psibase's
  file and not of this one: `src/lib.rs` 59-63 and 1693-1695 say that a
  test of psibase's browser host reads those lines (it reads psibase's);
  1734-1736 name the test of psibase's library the event's bytes are from.

### What the copy brings

Every call of the source's plugin: `login` (the host's word of who is
signed in; psinet's plugin had one that did nothing), and the 21 it did
not have: `live`, `read_again`, `fuel`, `card`, `statement`, `prices`,
`fill`, `auto_fill`, `set_auto_fill`, `disk_cost`, `overview`, `bars`,
`params`, `holding`, `quote`, `history`, `own_bars`, `keep_history`,
`reserve`, `give_back`, `top_up`; its three events
(`disk_changed`, `billed`, `network`); and its two tables on the device
(`Charge`, `AutoFill`). Above all:

- `top_up(tx)`, which the client asks before it has a transaction signed:
  where billing is on, auto-fill is on on this device and the fuel is below
  the chosen part of its level, the wallet's plugin is asked to add the
  transfer of what is missing (`tokens.refuel`, with the memo
  `REFILL_MEMO`), and then this service's own `refresh_res` is added.
- `set_auto_fill` and `auto_fill`: the setting kept on the device, with no
  transaction.

### psinet's own three calls

`init_billing(fee_receiver, token)`, `enable_billing()` and `billing()`
(`src/setup.rs`) were this plugin before the copy was made, and are kept:
each of the first two is one action of the service in a transaction of its
own, sent by the account that is signed in; `billing()` reads the service's
`getBillingConfig`. All three are for the app's own view, signed in, under
the crate's one guard (`own_view`, the source's). The service takes the two
acts from the account `fuel` alone; that rule is written in the service
and nowhere in the plugin.

The source has the same three in its older plugin, which is not here
("What stands in the source and is not here yet"): `init-billing`,
`enable-billing` and `get-billing-config` (`plugin/src/lib.rs` of the pin,
60, 88 and 327), the two acts taken from the app `config` alone. psinet's
three are not a copy of those.

### The refill on a chain at this pin

The refill is the wallet's transfer, and the wallet's plugin answers
`refuel` and `first_fuel` to one app only: the service the chain names
as billing. It names no account itself: it asks the chain at each call
(`packages/user/Tokens/client-plugin/src/plugin.rs` of the pin, 852-881
`billing_app_only`; `refuel` 5748-5752, `first_fuel` 5796-5804; the
words, 838-850: "fuel is refilled by the service that bills on this
network only"). At the pins
before, that plugin named `vserver` and refused `fuel`; at this pin, on
a chain Transact says `fuel` bills, `fuel` is the app it answers. READ,
not run: no chain was run with this plugin's refill, and no browser
opened it.

The terminal client asked `top_up` of the app `PSICL_FUEL_APP` named at
that pin, `vserver` where the variable was not set. AT THE PIN NOW IT HAS
NO SUCH SETTING (and had none at `0f5315366f`): it asks the chain who
bills, one read of Transact's `billingService`, and tells the broker the
answer (`rust/psicl/src/driver.rs` of the pin, "WHO BILLS ON THIS
NETWORK" and `Msg::WhoBills`), as the browser's host does
(`rust/psibase_broker/src/broker.rs`, `who_bills`). Read, not run.
Neither is psinet's to change.

### Its lock

`Cargo.lock` was made from the source plugin's own lock
(`psibase/packages/system/VirtualServer/client-plugin/Cargo.lock`, while
psibase held it), put beside this crate, with cargo off the network
(`cargo --offline metadata`). It is that lock with one entry changed: the
crate's own, which is `fuel-client-plugin` 0.1.0 where the source's is
`vserver-client-plugin` 0.29.0, with the same dependencies. 15 crates from
the registry, each with the name, version and checksum the source's lock
gives it, and 8 by path (this crate and seven of psibase's). To check
against the source, from the top of psinet (the source from psibase's
history, as the top of this file says):

    sh tools/check-lock.sh fuel/client-plugin/Cargo.lock \
        psibase/packages/system/VirtualServer/client-plugin/Cargo.lock

AT THE PIN NOW psibase has no lock of a package's client plugin or view:
the only ones were this app's. The two locks here were NOT made again
(made again from the locks of psibase's services they would name older
crates: `serde` 1.0.228 for 1.0.229, `syn` 2 for 3, and so on). They are
the bytes they were, and `tools/package.sh` holds each, when it builds the
module, within every lock psibase still has for code of this kind: the two
locks of its services, `rust/Cargo.lock`, a package's own plugin or view
lock where there is one, and the locks of the plugins and views its own
tests build (`rust/*/tests/*/Cargo.lock`). Every outside crate of both is
in one of those (15 of 15, 44 of 44).

### Its tests

For this machine's own target, in a copy of the crate that has the copy of
the pin beside it under the name `psibase` (as `tools/package.sh` builds
it). 47 tests:

- in `src/lib.rs` and `src/disk.rs`, the source's 27: the rule of a refill
  (`refill`: below the threshold, never without auto-fill), the device's
  setting and its row's bytes, a setting refused in words, the reading of
  the service's events and answers;
- in `src/setup.rs`, psinet's 3: the packed arguments of the two acts as a
  psinet chain took them, the reading of the service's answer, and the
  guard of `billing()`;
- `tests/live.rs`, the source's 9: the live queries, with the host played;
- `tests/schema.rs`, the source's 3: the schema files are what the crate
  answers by;
- `tests/page_queries.rs`, the source's 1: each of the page's ten queries
  (`ui/src/queries`) is prepared against the crate's schema, and the bytes
  of five requests and of five answers of a played session are the files
  kept beside the page (`ui/src/fixtures`), byte for byte. The files are
  the source's, written by its plugin: this crate answers the page with
  the same bytes;
- `tests/top_up.rs`, psinet's 4, with the source's test host: a refill is
  asked of `tokens` for the client's transaction, the token and what is
  missing, with the memo written out in the test as psibase's browser host
  holds it, and `refresh_res` is added to the same transaction only after
  the wallet said what it added; where the host names no transaction of
  the caller's, nothing is added and the call is refused; nothing is
  added where no refill is due,
  where the wallet added nothing, or for any asker but the client; and the
  module's own schema names its interfaces `fuel` and `fuel.events`. The
  wallet is played: these tests do not show that a wallet takes the refill
  from this app.

### Where it is built and how it reaches a chain

`tools/package.sh fuel` builds it in the copy `tools/accounts.sh fuel` made
and packs it into `Fuel.psi` as the account's site (`service/Cargo.toml`:
`site-store`, `data`). It is NOT a part named in `app.toml`: psibase's app
build compiles no client plugin at the pin and refuses an app that names
one, so the folder a deploy takes holds no plugin.

## The terminal view, the listing, the site's settings

Brought across from `packages/system/VirtualServer` of psibase at commit
`8c1d08e9fdf2a0924dd9e20c8519f0a117854064` (psinet's pin, 28 Dec 2026).

| file | what it is |
|---|---|
| `cli-view/src/lib.rs` | the source's, with one line changed (below) |
| `cli-view/Cargo.toml` | psinet's own text; the dependencies are the source's four, with the paths as they are from this folder. The crate is `fuel-cli-view` (the source's: `vserver-cli-view`) |
| `cli-view/Cargo.lock` | made from the source view's own lock (`cargo --offline metadata`): that lock with one entry changed, the crate's own (`fuel-cli-view` 0.1.0 where the source's is `vserver-cli-view` 0.29.0). 44 crates from the registry, 5 by path. `sh tools/check-lock.sh fuel/cli-view/Cargo.lock psibase/packages/system/VirtualServer/cli-view/Cargo.lock` |
| `listing/profile.json`, `listing/appstore/listing.md`, `listing/appstore/img/icon.svg` | the source's, byte for byte: they name no account |
| `site-settings/_csp` | the source's, byte for byte: it names no account |

| file | lines | change | why |
|---|---|---|---|
| `cli-view/src/lib.rs` | 1 | comment: `vserver`'s `/cli/cli.wasm` is `fuel`'s | the account's name |

Nothing else of the three folders differs. The view asks its own app's
plugin and names no account in its code; it compiles the plugin's
`src/disk.rs` as a module of its own (`#[path]`, the same path here as in
the source), so the view's tests run that file's 16 tests again beside its
own 3.

**How they reach a chain:** in the package, as the source's lines have it
(`service/Cargo.toml`, `data`): `tools/package.sh fuel` builds the view as
it builds the plugin and puts it beside it (`/cli/cli.wasm`); the site's
settings are files of the site (`/_csp`); the listing rides in a folder of
its own (`/listing`).

**The listing, and how the store comes to list the app.** On psibase's
chain the store's own package lists the source's account: its install
scripts send, as `vserver`, `appstore.listIfReady` with the folder
`/site/listing` (`packages/user/AppStore/service/Cargo.toml` of the pin,
63 and 69), because the store's package needs VirtualServer and so
VirtualServer's cannot name the store. Nothing needs `Fuel`, so `fuel`
lists itself, as psibase's own apps do (`packages/user/AppStore/STORE.md`
of the pin, "A package that lists itself"): `service/Cargo.toml` sends
that action as `fuel` in its postinstall and in its postboot, with the
folder `/site/listing` and the words of `listing/profile.json`, and names
`AppStore` among what the package needs. This is psinet's own; no file of
psibase changes for it.

`python3 -I tools/test-fuel-package.py` holds the package to it without a
chain: one such action in each script, sent as `fuel`, its three words
those of `listing/profile.json`, the listing's three files in the package,
`AppStore` named. It said WRONG three times of the package made at the
commit before, and held the package made with these lines. NOT SHOWN: that
the store of a chain then lists `fuel`. No chain was run.

Psinet's boot replaces the original `vserver` default with `fuel` and
unlists the old service. The card, terminal title, page, postinstall and
postboot actions all use **Fuel**. The standalone page's header and
favicon share the pump artwork at `/listing/appstore/img/icon.svg` with
the App Store. Inside Home, the page leaves the visible header to Home.

## The page's source

`ui/` is the source of the Fuel page: what each resource costs, the
network's disk, the account's own fuel and disk, the auto-fill setting. It
is a view of the client plugin and asks nothing else. Brought across from
`packages/system/VirtualServer/ui` of psibase at commit
`8c1d08e9fdf2a0924dd9e20c8519f0a117854064` (psinet's pin, 28 Dec 2026): 43
of that folder's 52 files. Seven more were brought across the same day
from the same folder at the pin after it
(`667421352818a4148d87aa33d0eacd1963769065`, where the folder does not
differ): the page's tests and what serves them. 50 of the 52.

**`tools/package.sh fuel` COMPILES IT AND PACKS IT IN `Fuel.psi`** as the
account's site, what `fuel.<network>/` serves: "How the page is built",
below. What tests of psinet hold of these files: the ten queries and the
ten kept files, by `client-plugin/tests/page_queries.rs`, and the page's
own tests ("Its tests", below).

| files | what they are |
|---|---|
| `index.html`, `package.json`, `src/components/get.tsx`, `src/lib/auto-fill.ts` | the source's, each with one line changed (below) |
| the other 39: `eslint.config.mjs`, `vite.config.mts`, the three `tsconfig` files; in `src`: `main.tsx`, `app.tsx`, `page.css`, `charts.css`, `vite-env.d.ts`, `components/` (3 more), `hooks/` (2), `lib/` (4 more), `queries/` (10), `fixtures/` (10) | the source's, byte for byte |
| the tests: `src/lib/live.test.ts`, `src/live-page.test.tsx`, and `src/test/fake-plugin.ts`, which serves them | the source's, with the lines below |
| the tests: `src/app.test.tsx`, `src/lib/words.test.ts`, and what serves them: `src/test/fake-queries.ts`, `vitest.config.mts` | the source's, byte for byte |

| file | line | change | why |
|---|---|---|---|
| `index.html` | 3 | comment: `at vserver.<network>` is `at fuel.<network>` | the account's name |
| `package.json` | 2 | the page's name in psibase's yarn project: `@psinet/fuel-ui` where the source's is `@psibase/vserver-ui` | the page is compiled as a member of that project under a name and at a place of psinet's own (`packages/system/Fuel/ui`; `formula.toml`, `page`), so that no folder of psibase's billing service and no line of the pin's lock is the page's ("How the page is built", 5) |
| `src/components/get.tsx` | 32 | comment: in the dock `/@vserver/#get` is `/@fuel/#get` | the account's name |
| `src/lib/auto-fill.ts` | 69 | the auto-fill setting is opened with `app: "fuel"` where the source's says `app: "vserver"` | the app a setting on the device is kept and sealed under is the page's own account |
| `src/lib/live.test.ts` | 33 | the played plugin's state says `service: "fuel"` where the source's says `service: "vserver"` | the account's name |
| `src/live-page.test.tsx` | 92, 94 | the played failure and the words expected of the page: `the client plugin of fuel could not be loaded` where the source's names `vserver` | the account's name |
| `src/test/fake-plugin.ts` | 237 | the played plugin's state says `service: "fuel"` | the account's name |

Nothing else differs.

**Left as the source has it:**

- Five files name that project's folders by path, three levels up:
  `package.json` (its build script), `vite.config.mts`,
  `tsconfig.app.json`, `tsconfig.node.json`, `eslint.config.mjs`. The
  paths are right where the folder lies three levels deep in that
  project, which is where it is compiled (`packages/system/Fuel/ui`),
  and not from `fuel/ui`.
- `src/app.tsx` 2: a comment names the paper of psibase's design book that
  draws the page (`services/virtual-server-ui.md`).

**Not brought, 2 files:** the run of the page in a browser against a chain
(`e2e/page.mjs`; it names the account on 7 lines: 1, 50, 53, 97, 104, 136,
366), which takes a chain and a browser, and `DEMO.md`, a paper of a run
on a chain of psibase's.

### Its tests

The source's four files, 65 tests (vitest): the page's words
(`src/lib/words.test.ts`, 6), the readers of the plugin's answers held to
the bytes kept beside the page (`src/lib/live.test.ts`, 3: they read the
page's prepared queries, `src/generated`), the page on the played plugin's
live answers (`src/live-page.test.tsx`, 5), and what each press becomes as
a call of the plugin (`src/app.test.tsx`, 51). The plugin is played
(`src/test/fake-plugin.ts`): no browser, no node, no chain.

They are run where the page is compiled, by the tool that compiles it:
`tools/package.sh fuel` runs the page's own `yarn test` after its
`yarn build`, in the private copy of the page tree
(`tools/page-member.py`), the page's queries prepared into
`src/generated` against `fuel/client-plugin/schema.bin`
(`packages/prepare-page-queries.mjs` of the pin, with PSIO's compiler of
the tree), the network off for yarn (`YARN_ENABLE_NETWORK=0`). A page
with a failing test is not packed. Run so on 31 Dec 2026, at the page's
own place: 65 passed. Run by hand on 28 Dec 2026, then in the place of
the pin's own page: 65 passed, and seen to
fail: with one word of the page changed (`src/lib/words.ts` 16, `GB`
written `GiB`) 3 tests failed, one of `src/lib/words.test.ts` and two of
`src/app.test.tsx` (`expected '8.8 GiB' to be '8.8 GB'`); with the word
back, 65 passed.

### How the page is built

psibase's own build of a page (`web-apps.cmake` of the pin) does six
things. What stands for each here, with NOTHING FETCHED AND NOTHING
INSTALLED:

1. The packages of psibase's yarn project (`yarn` at psibase's top, 53-56;
   the project's lock names 1179 packages from outside). HERE: not
   installed. The two folders yarn keeps them in (`.caches/yarn`, `.yarn`)
   are copied into the page tree from a tree of psibase on the same
   machine, taken only while that tree's `yarn.lock` and `.pnp.cjs` are
   byte for byte the pin's (`tools/page-tree.sh`).
2. PSIO's JavaScript, built (`npm ci`, `npm run build` in a copy of
   `external/psio/js`, 156-195): the compiler of a page's queries and the
   run time a page ships. HERE: not built. The built folder is copied from
   one on the same machine, taken only while the sources beside it are
   file for file the pin's `external/psio/js` (`tools/page-tree.sh`).
3. psibase's common library for pages, built (`yarn build` in its folder,
   104-105). HERE: not built. A page's build compiles the library from its
   source and reads one file of the built folder, `dist/preferences.js`;
   that file is taken from the pin's own package `CommonApi`
   (`tools/page-tree.sh`).
4. The page's queries prepared from `ui/src/queries` into
   `ui/src/generated` (`packages/prepare-page-queries.mjs`; 391-399). HERE:
   `tools/package.sh` runs that script of the pin, against
   `fuel/client-plugin/schema.bin` and `schema.graphql`.
5. `yarn build` in the page's folder (116, 140-144): `tsc -b --noEmit`, the
   lint and `vite build`, which leave `ui/dist`. HERE: `tools/package.sh`
   runs it, with the network off for yarn, AT A PLACE OF PSINET'S OWN in
   a private copy of the page tree (`formula.toml`, `page`:
   `packages/system/Fuel/ui`; `tools/page-member.py`). The place is three
   folders deep, so the five files' paths hold. The pin's project does
   not list it: the page is added as a member under its own name with
   the network off, and the rest of the project's lock must come out
   byte for byte the pin's, so a page that needs a package the pin's
   project does not already hold is refused. Until 31 Dec 2026 the page
   was compiled in the place of the source's own page
   (`packages/system/VirtualServer/ui`), under the source's name; no
   folder of psibase's billing service is built from now.
6. The source's line `{ src = "../ui/dist", dst = "/" }` in the `data` of
   `service/Cargo.toml`. HERE: the same line; `tools/package.sh` puts what
   the build left in the copy it packs in.

**As run on 28 Dec 2026, on one machine.** The page built is 6 files:
`index.html`, `_immutable.txt` and four under `assets/`, each named by its
content. Two of the four have the name and the bytes the pin's own package
carries for the source's page (the vendor file and `preferences`). The
other two differ as the copy does: the page's own code (the one line of
`src/lib/auto-fill.ts`), and the style file, which lacks one class,
`.running`: a word of the two files not brought (`DEMO.md`,
`e2e/page.mjs`), which the page's own files do not hold. The pin's own
page, unchanged, built in the same tree the same way, gave 6 files, each
byte for byte the file the pin's package carries. THE BUILT PAGE HOLDS THE
BYTES `vserver` NOWHERE (each of the 6 files searched, in any case of
letters), and no folder of the machine that built it (`tools/package.sh`
refuses one). `Fuel.psi` then holds 18 members: the 6 of the page beside
the service's three, the two modules, `_csp`, the listing's three, the
description and the two scripts.

**As run on 31 Dec 2026, at the page's own place**
(`packages/system/Fuel/ui`, the yarn project of pin 3f0691345a): 6 files
again, each under the name the package before carried for it (a file is
named by its content), so the page did not change with its place. The
bytes `vserver` are in none of them.

## What stands in the source and is not here yet

Each is in `packages/system/VirtualServer` of psibase at `ec444a025a`, and
since 1 Jan 2027 in no tree psibase keeps: what is not brought across is
kept by its history alone. The page's walk (the first row) is the one that
tests what runs here; the service's tests, which were the other, came
across on 1 Jan 2027 ("The service's tests").

| the source's | what it is | what bringing it across takes |
|---|---|---|
| 2 files of `ui/`: `e2e/page.mjs`, `DEMO.md` | "The page's source", above, names them | a chain and a browser for `e2e/page.mjs`, and its seven lines turned; `DEMO.md` is a copy |
| `plugin/` (8 files) | the older plugin, a component (`virtual-server:plugin`), built by `cargo component` in psibase's workspace of system packages and named in the source package's `plugins` line | its crate as a member of this workspace (it links the service's crate), bound against three interface files by their paths in psibase (Host's types and accounts, the wallet's older plugin); the workspace's lock made again with its crates; `plugins` and the dependency `Host` in `service/Cargo.toml`, for which the pin's `cargo-psibase package` runs `cargo component`; and a build of it that keeps the builder's folders out of the component, which `tools/package.sh` asks of every module it packs (the one in psibase's own package of the pin, as psinet takes it, holds 13 paths under its builder's home folder). Its callers at that commit (the older plugins of Config and Explorer) ask for it by the source's name, `virtual-server:plugin`; turned to `fuel`'s, nothing asks for it. None of this was tried |
| `client-plugin/README.md`, `INTERFACE.md`, `DECISIONS-FOR-REVIEW.md` | the source's own papers | a copy; they speak of psibase's surroundings (its other packages by path, its issues) |
| `service/cpp` (3 files) | the service's C++ header (`include/services/system/VirtualServer.hpp`, the calls and records as C++ callers write them) and a test of one case that holds the header to the service's schema (`test/VirtualServer-test.cpp`, `CHECK_SCHEMA`) | the header with the names turned, and a C++ build for its test as the invite service has one (`tools/invite-services.sh`), with a chain that has Fuel's package. The C++ callers of this service do not take this header: each states what it asks in a header of its own (psinet's invite service, `invite/include/services/user/InviteAsksBilling.hpp`; psibase's sign-up service, `XSignupAsksBilling.hpp` of the pin). NO RUN OF PSINET HOLDS EITHER OF THOSE TO THE SERVICE: the service's tests compare neither, and of the invite service's test cases the build runs one, which boots no billing package |

## Where it is built

Not here. `service/Cargo.toml` names psibase's crates by their paths in
the submodule (`../../psibase/...`), and the submodule holds no
`external/psio`. `tools/accounts.sh fuel` builds it in a copy, with the
copy of the pin beside it under the name `psibase`; its top says how.

## When the pin moves

There is no source to follow any more: psibase's tree holds none, and
what is here is changed here. What a move of the pin still asks:
- the crates the copies link (`rust/psibase`, `rust/psibase_client_plugin`,
  `rust/psibase_service`, `rust/psibase_macros`) may have changed: build
  the service, the plugin and the view on the new pin and run their tests;
- the service's tests run on a chain the new pin's tester boots from the
  new pin's packages: run them with the new pin's `cargo-psibase`, tester
  and packages ("The service's tests", "How they are run"). What the base
  boots, in what order a test's packages are installed and what a
  transaction costs are the pin's, and several tests hold figures to the
  byte: a test that fails after a move is read before it is changed;
- the library's file of the billing account
  (`rust/psibase/src/services/virtual_server.rs`) is psibase's to change or
  drop: `interface/src/lib.rs` takes `Fuel` and `KIND_FUEL` from it, and
  the invite query service takes its `Wrapper`. If it goes, those two
  come here;
- the locks: the service's within `packages/system/Cargo.lock` of the new
  pin (`tools/accounts.sh` refuses otherwise), the plugin's and the view's
  within the locks `tools/package.sh` names. Where one no longer holds,
  make it again from the new pin's locks and say so here;
- the page is compiled in a tree of the pin: make the page tree of the new
  pin (`tools/page-tree.sh`), from a tree and a folder that are the new
  pin's, and run the page's tests there.

## Psinet proof memory

Psinet grants each proof instance 32 WebAssembly pages (2 MiB). The same
limits apply to first authentication. The node's ceilings, execution count,
stack and ordinary transaction limits stay unchanged. This is a maximum,
not a reservation.

The pinned Transact writes the platform defaults in finishBoot after every
package script. Its final unbilled endTransaction calls the selected Fuel
service. Only that path checks for the default proof row at boot. A normal
charged transaction does no extra configuration reads. On upgrade, Fuel's
own postinstall action applies the same policy to an existing default row.
It accepts no parameters and only Fuel can authorize it. Both paths preserve
custom limits. The proofPages query reads the effective row.

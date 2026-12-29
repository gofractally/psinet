# Where `fuel/` comes from

`fuel/service/src` is a copy of psibase's billing service, with the
account's name turned from `vserver` to `fuel`.

- **Copied from:** `packages/system/VirtualServer/service/src` of psibase
  at commit `c255d855f15b2c345da4afbfe7f49a38ade9e2f8` (psinet's pin when
  the copy was made, 28 Dec 2026).
- **The pin since:** `8c1d08e9fdf2a0924dd9e20c8519f0a117854064`. Between
  the two commits `packages/system/VirtualServer` differs in three files of
  `service/src/tests` (`chain.rs`, `credit.rs`, `helpers.rs`: the tests,
  which are not copied) and in nothing else: not the service's other
  sources, not its `Cargo.toml`, not its client plugin. psibase's lock for
  the service (`packages/system/Cargo.lock`) does not differ either. So
  nothing was brought over, and the copy is the source of the pin as much
  as of the commit above.
- **Not copied:** `src/tests` (the service's tests), `service/cpp`, and the
  rest of the package: its pages (`ui`), its client plugin, its terminal
  view, its listing, its test service.

To compare the copy with its source, from the top of psinet, with
`psibase/` at either commit:

    diff -r psibase/packages/system/VirtualServer/service/src fuel/service/src

It prints the changes listed below and `Only in ...: tests`, nothing else.

## Every change in the sources

Line numbers are the source's (psibase's file).

| file | lines | change |
|---|---|---|
| `lib.rs` | 277 | the service macro: `name = "vserver"` is `name = "fuel"` |
| `lib.rs` | 1634-1635 | `#[cfg(test)] mod tests;` is gone: the tests were not copied |
| `lib.rs` | 66, 510, 692 | comments: the escrow `vserver.<account>.fuel` is `fuel.<account>.fuel` |
| `lib.rs` | 517, 693 | comments: the library's `fees_address` and `fuel_address` are named as this crate's own (`crate::fuel::...`) |
| `fuel.rs` | 20-21 | the import from `psibase::services::virtual_server` no longer takes `commission_address`, `fees_address`, `fuel_address`; it takes `res_sub_tag` and the four kinds |
| `fuel.rs` | after 24 | NEW, 34 lines: this crate's own `fuel_address`, `fees_address`, `commission_address`. The library's bodies, with `crate::Wrapper::SERVICE` (the account `fuel`) as the trustee where the library has its own `SERVICE` (`vserver`). Same kinds, same tag |
| `fuel.rs` | 4, 5, 13 | comments: `vserver.<...>` is `fuel.<...>` |
| `rpc.rs` | 659 | the events' table: `"history.vserver.billed"` is `"history.fuel.billed"` |
| `rpc.rs` | 1208 | the same name, in the query of an account's billed records |
| `rpc.rs` | 1228 | `"history.vserver.block_summary"` is `"history.fuel.block_summary"` |
| `tables/candles.rs` | 213 | `"history.vserver.{event}"` is `"history.fuel.{event}"` |

Every other file of `service/src` is the source's, byte for byte.

## What still comes from psibase's library

`psibase::services::virtual_server` (rust/psibase/src/services/virtual_server.rs)
names the account `vserver`. This crate takes from it only what does not:

- plain records and their constants: `Billed`, `Summary`, `Candle`,
  `DiskAccount`, `DiskIndex`, `DiskParams`, `DiskRecord`, `Fuel`,
  `StorageCost`, `BILLING_HISTORY`, `BILLING_QUIET`, `UI_EVENT_BILLED`,
  `UI_EVENT_SUMMARY`, `CANDLE_INTERVALS`, `CANDLE_MOST`, `DISK_PRICE_BYTES`,
  `SURGE_FLOOR`;
- the four kinds of escrow, which are numbers: `KIND_FUEL`,
  `KIND_RESERVE`, `KIND_FEES`, `KIND_COMMISSION`;
- `res_sub_tag`, which makes a reserve's tag from its name and names no
  account.

It does not take that module's `SERVICE`, its `Wrapper`, or its three
address helpers. `SERVICE` inside the service and `crate::Wrapper::SERVICE`
are the macro's, and follow the name in `lib.rs`.

## Files that are psinet's own

| file | what |
|---|---|
| `app.toml` | the description psibase's app build reads: the account `fuel`, one service |
| `Cargo.toml` | the workspace: one member, and the release profile of `psibase/packages/system/Cargo.toml` |
| `service/Cargo.toml` | the crate `fuel`. The dependencies of the source's `Cargo.toml` with what its workspace gave them written out; without `psibase-system-workspace-hack` and without the dev-dependencies. And what makes it a package (`[package.metadata.psibase]`): the name `Fuel`, the flag, `server`, the one postinstall entry of the source with `fuel` in it, and the source package's dependencies without `Host` (it is there for the source's `plugins` line) and with `VirtualServer` added, so that this package is installed after the source's and its postinstall is the later one; and the site, kept in Files as the source's is (`site-store`), which is one file, the client plugin (`data`) |
| `client-plugin/` | the app's client plugin: psinet's own, not a copy. See "The client plugin" |
| `Cargo.lock` | see below |
| `rust-toolchain.toml` | the compiler: the channel and targets of `psibase/packages/rust-toolchain.toml` |
| `.cargo/config.toml` | a copy of `psibase/packages/.cargo/config.toml` (the target) |

## The lock

`Cargo.lock` was made from psibase's own lock for the source service,
`psibase/packages/system/Cargo.lock` at the pin: that file was put beside
this workspace and cargo, with the network off (`cargo --offline
metadata`), left in it what this one crate needs. It holds 381 crates from
the registry, each with the name, version and checksum that lock gives it,
and 11 by path (this crate and ten of psibase's). To check, from the top
of psinet:

    sh tools/check-lock.sh fuel/Cargo.lock psibase/packages/system/Cargo.lock

## The client plugin

`client-plugin/` is psinet's own: a crate of one source file, modelled on
psibase's own client plugins and copied from none. It is the module a
client loads from `https://fuel.<network>/client/client-plugin.wasm`.

- **What it does:** `init_billing(fee_receiver, token)` and
  `enable_billing()`, each one action of the service in a transaction of
  its own, sent by the account that is signed in, for the app's own view
  only (the guard is the one of psibase's billing plugin, `own_view`); and
  `billing()`, a read of the service's `getBillingConfig`, under the same
  guard: anybody but the signed-in own view is refused before the service
  is asked. The service takes the two acts from the account `fuel` alone;
  that rule is written in the service and nowhere in the plugin.
- **What it leaves out** of psibase's billing plugin
  (`packages/system/VirtualServer/client-plugin`, 4,659 lines at the pin):
  everything else. No fuel shown, no statement, no prices, no disk, no
  live query, no table on the device, and no `top_up`: `src/lib.rs` says
  why a `top_up` cannot be had from here at the pin.
- **How it is laid out:** as that plugin is. A workspace of its own with a
  lock of its own, for `wasm32-unknown-unknown`, with the release profile
  of that plugin's `Cargo.toml`. Its dependencies are three of that
  plugin's six (`psio`, `psibase_client_plugin`, `serde_json`).
- **Its lock:** made from that plugin's own lock
  (`psibase/packages/system/VirtualServer/client-plugin/Cargo.lock` at the
  pin), put beside this crate, with cargo off the network (`cargo --offline
  metadata`), which left in it what this crate needs: 14 crates from the
  registry, each with the name, version and checksum that lock gives it,
  and 4 by path (this crate and three of psibase's). To check, from the top
  of psinet:

      sh tools/check-lock.sh fuel/client-plugin/Cargo.lock \
          psibase/packages/system/VirtualServer/client-plugin/Cargo.lock

- **Its three tests** hold the packed arguments of the two acts to the
  bytes a psinet chain took for them (from a record of
  `tools/demo-fuel.sh`), the reading of the service's answer to the names
  its schema gives, and the guard of `billing()`: with the host played
  (psibase's own `rt::testing`) the signed-in own view is answered after
  one query of the service; nobody signed in, another app's view and
  another app's plugin are refused with no query made.
- **Where it is built and how it reaches a chain:** `tools/package.sh fuel`
  builds it in the copy `tools/accounts.sh fuel` made and packs it into
  `Fuel.psi` as the account's site (`service/Cargo.toml`: `site-store`,
  `data`). It is NOT a part named in `app.toml`: psibase's app build
  compiles no client plugin at the pin and refuses an app that names one,
  so the folder a deploy takes holds no plugin.

## Where it is built

Not here. `service/Cargo.toml` names psibase's crates by their paths in
the submodule (`../../psibase/...`), and the submodule holds no
`external/psio`. `tools/accounts.sh fuel` builds it in a copy, with the
copy of the pin beside it under the name `psibase`; its top says how.

## When the pin moves

The copy does not follow. Compare the source at the new pin with the
source at the commit above (`git -C psibase diff <that commit> <new pin> --
packages/system/VirtualServer/service/src`), bring the changes over, make
the lock again from the new pin's lock, and write the new commit here.
The client plugin copies nothing, but it is built against the pin's
`psibase_client_plugin` and `psio`: hold its lock to the new pin's
(`tools/check-lock.sh`, as above) and run its tests.

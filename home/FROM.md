# Where `home/` comes from

`home/` is psibase's dock (`packages/user/Home`: the package `Home`, the
account `home`): the one page that carries the account and the apps and
runs each app's page in a frame. psinet holds a copy of its own so that
what the dock shows of psinet's apps (the app that bills, the wallet)
stands in psinet's tree: psibase's dock names neither, and what a
network wants its dock to show of its own apps is the network's to hold.

- **Copied from:** `packages/user/Home` of psibase at commit
  `667421352818a4148d87aa33d0eacd1963769065` (psinet's pin when the copy
  was made, 28 Dec 2026): the whole folder, 291 files, each at the same
  path under `home/`, byte for byte, the one file that may be run
  (`ui/downloads/publish.sh`) with its mode.
- **Not copied:** nothing of that folder.
- **psinet's own file here:** this one.

To compare the copy with its source, from the top of psinet, with
`psibase/` at that commit:

    diff -r psibase/packages/user/Home home

It prints `Only in home: FROM.md` and the files listed under "psinet's
own changes", nothing else.

## psinet's own changes

Each was written as a patch against psibase at the commit above and laid
here with git's own patch tool (`git apply`), every hunk at the same path
under `home/`. Each patch also changed one comment line of psibase's root
`CMakeLists.txt` (a line number of `ui/src/asks.ts`); psinet holds no copy
of that file, so that hunk is not here. Both patches apply to the commit
above whole, and with that hunk left out give the same files of the dock.

### 1. Home: the fuel row returns, its app named by the chain

The dock's bar shows the account's fuel as a thin line under its name
again, and the account's panel has its fuel row. NO BILLING SERVICE IS
NAMED IN THE DOCK'S LIVE CODE: which app bills is the chain's word,
Transact's read `billingService`, asked by the dock at its own host
(`POST /proxy/transact/graphql`) for the account signed in
(`ui/src/billing.ts`).

- An app: its client plugin is asked for the fuel (the dock's hook
  `fuel(app)`), whether the store lists the app or not (`ui/src/asks.ts`,
  `dockMayAsk`, `bills`). The row is a link to that app's page
  (`/@<the app>/#get`) where the dock lists the app; elsewhere the same row
  and nothing to press.
- None: nobody bills. No fuel row, and no app is asked.
- Not read (the request fails, or the answer is an error or another
  shape): that is not "nobody". No row is drawn and the chain is asked
  again at the next event that opens the account's figures. Nothing asks
  on a clock.

On psinet's chain the chain's word is `fuel`, so the dock asks `fuel`'s
plugin; nothing here names it. The query the dock sends that plugin is
prepared against the schema of psibase's billing plugin
(`ui/src/queries/vserver/fuel.graphql`; `ui/pql-prepared.vite.ts` and the
build line of `ui/package.json` name
`../../../system/VirtualServer/client-plugin/schema.bin`): `vserver` there
is the name of a folder of schemas, not an account that is asked.
`fuel/client-plugin/schema.bin` is that file byte for byte (`fuel/FROM.md`).
The mock pages' sample data keeps a sample name for the billing app
(`billing: "vserver"`): no built dock holds the mock.

29 files, all under `ui/`; lines added and removed:

| file | + | - |
|---|---|---|
| `src/billing.ts` (new) | 106 | 0 |
| `src/billing.test.ts` (new) | 179 | 0 |
| `src/queries/vserver/fuel.graphql` (new) | 1 | 0 |
| `src/main.ts` | 219 | 33 |
| `src/hooks-live.ts`, `src/hooks-live.test.ts` | 40, 130 | 3, 7 |
| `src/hooks.ts`, `src/hooks-dummy.ts`, `src/hooks-dummy.test.ts` | 7, 7, 12 | 3, 2, 10 |
| `src/asks.ts`, `src/asks.test.ts` | 5, 6 | 2, 3 |
| `src/arrive.ts`, `src/arrive.test.ts` | 10, 4 | 6, 3 |
| `src/desk.ts`, `src/desk.test.ts` | 13, 19 | 0, 1 |
| `src/background-core.ts`, `src/background.tsx`, `src/background-view.test.ts` | 1, 4, 12 | 1, 3, 8 |
| `src/signed.tsx`, `src/signed-view.test.ts` | 1, 1 | 1, 1 |
| `src/carry.ts`, `src/roles-core.ts`, `src/prepared.ts` | 8, 2, 2 | 7, 1, 0 |
| `src/dock.css` | 11 | 3 |
| `src/account-menu-mock.ts`, `src/launcher-mock.tsx` | 11, 9 | 1, 2 |
| `package.json`, `pql-prepared.vite.ts` | 1, 1 | 1, 0 |
| `e2e/live.mjs` | 43 | 18 |

865 lines added, 120 removed.

`e2e/live.mjs` is a walk of the dock in a browser against a chain; the
patch turns its step for a lost network to what the dock shows now. THE
WALK WAS NOT RUN, by whoever wrote the patch or here.

### 2. Home: the wallet row returns under the account's fuel

The account's panel shows the account's balance of the system token
again, as one row that opens the wallet. THIS CHANGE NAMES AN APP:
`ui/src/asks.ts`, `WALLET_APP = "tokens"`. The row stands only where the
dock lists that app. The token is the one the billing app's fuel names,
so the amount is read once the fuel is: one live query of the wallet's
client plugin (`ui/src/queries/tokens/money.graphql`, prepared against
`../../Tokens/client-plugin/api/schema.bin`, which `ui/pql-prepared.vite.ts`
and the build line of `ui/package.json` name), open as long as the fuel's
is. Where the chain names no app that bills, that app says the network
does not bill, or the fuel is not read, the row stands with no amount in
it. Where the wallet's plugin does not answer, its place says so and
offers "Try again".

`ui/src/hooks-live.ts` reads an answer for several members at once again
(`ofMine`, `ofAll` take a list): the amount and the token's name are two
members of one answer.

14 files, all under `ui/`; lines added and removed:

| file | + | - |
|---|---|---|
| `src/queries/tokens/money.graphql` (new) | 1 | 0 |
| `src/main.ts` | 93 | 30 |
| `src/hooks-live.ts`, `src/hooks-live.test.ts` | 40, 98 | 20, 25 |
| `src/hooks.ts`, `src/hooks-dummy.ts`, `src/hooks-dummy.test.ts` | 5, 5, 3 | 1, 2, 0 |
| `src/asks.ts`, `src/arrive.ts`, `src/carry.ts`, `src/prepared.ts` | 3, 3, 8, 2 | 1, 2, 7, 0 |
| `src/account-menu-mock.ts` | 5 | 2 |
| `package.json`, `pql-prepared.vite.ts` | 1, 1 | 1, 0 |

268 lines added, 91 removed.

## When the pin moves

The copy does not follow. Compare the source at the new pin with the
source at the commit above:

    git -C psibase diff 6674213528 <new pin> -- packages/user/Home

Bring each change across to the same path under `home/` (a change to a
line psinet changed is laid by hand, and the tables above brought up to
it), write the new commit here, and run the dock's tests again.

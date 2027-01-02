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
- **Set 18:** `7c5cb13a14bc1841c935dbe57b0d503233a7c828` (28 Dec
  2026). Between the two commits NOTHING under `packages/user/Home`
  differs (`git -C psibase diff --stat 6674213528 7c5cb13a14 --
  packages/user/Home` prints nothing), nor under `packages/user/CommonApi`,
  whose library the page is compiled with. So nothing was brought across
  for this move, and the copy is the source of this pin as much as of the
  commit above.
- **The pin of 29 Dec:** `6ee5b2310563b0068f1a139cd0c7900dbaed85e9` (29 Dec
  2026). Home, CommonApi and Supervisor are unchanged from `7bcb9f233a`,
  the pin before. Between Set 18 and that pin Home is unchanged too, and
  CommonApi removed its token coin
  recipe and exports. The Psinet dock uses none of those exports. The
  Supervisor patch now uses the adjacent fingerprint and standing exports
  as context.
- **The pin of 30 Dec:** `da4c197db42a27cc68e88536cc6e766a7aad9a1f` (30 Dec
  2026). Home and CommonApi are unchanged from `6ee5b23105` (`git -C
  psibase diff --stat 6ee5b23105 da4c197db4 -- packages/user/Home
  packages/user/CommonApi` prints nothing). Supervisor changed: the host
  frame now makes the transaction, with a new module
  `/transaction-maker.wasm` that the pin builds and
  `tools/site-package.sh` keeps from the base package. No file the three
  Supervisor patches touch changed under `packages/user/Supervisor`; in
  `rust/psibase_client_plugin` one did, `src/host.rs`, in comments only.
  All three patches apply to this pin.
- **The pin of 31 Dec, morning:** `63bfd99c43c6d39d95de3b43d87fa74569378be5` (31 Dec
  2026), psibase's head then. Between `da4c197db4` and it CommonApi is
  unchanged and `packages/user/Home` differs in twelve files (`git -C
  psibase diff --stat da4c197db4 63bfd99c43 -- packages/user/Home
  packages/user/CommonApi`). All twelve were brought across. Nine are the
  pin's own bytes here, as they were the earlier pin's: `README.md`; two
  browser walks, `ui/e2e/address-reload.mjs` and
  `ui/e2e/visitor-asks-faults.mjs`; the walks' background app (its
  plugin's `src/lib.rs`, on the plugin library's numbered methods, and
  the locks of its plugin and service) and the lock of the role-keys
  plugin; `ui/src/roles-core.test.ts`; and a new test,
  `ui/src/roles-read-moves.test.ts`. Three carry psinet's changes, and
  the pin's change was joined to each: `ui/package.json`,
  `ui/src/main.ts` and `ui/src/roles-core.ts`. Supervisor changed in 119
  files and `rust/psibase_client_plugin` in 14, among them files the
  three Supervisor patches touch: the three were made again on this
  pin, and `supervisor/upstream.trees` and `supervisor/broker.trees` name
  the trees they now apply to.
- **The pin of 31 Dec, evening:** `2e8418d0f8bdb51256d812856be14fe6941314d1` (31 Dec
  2026, evening): psibase's eleventh set, which holds the plugin
  library's step to contracts 5 and 6.
  (It is `098b91cb3b`, the set as it was tested, joined with the head of
  that hour: the join adds four lines to one list psibase's own checks
  read, `tools/client-state/allow/Accounts.txt`, and nothing else.)
  Between `63bfd99c43` and it
  `packages/user/Home` differs in 21 files (`git -C psibase diff --stat
  63bfd99c43 2e8418d0f8 -- packages/user/Home`). All 21 were brought
  across. Twelve are the pin's own bytes here: seven new files (the
  pulse a sent transaction leaves in the dock: `ui/src/sent-pulse.ts`,
  `ui/src/sent-heard.ts`, their tests and mock, two browser walks) and
  five that were the earlier pin's bytes (`README.md`, three files of
  `ui/e2e`, `ui/src/carry-live.test.ts`). Nine carry psinet's changes
  and the pin's change was joined to each: `ui/index.html`,
  `ui/src/arrive.ts`, `ui/src/carry.ts`, `ui/src/dock.css`,
  `ui/src/launcher-mock.tsx`, three tests, and `ui/src/main.ts`, the
  one file where both had changed the same lines. There the pin moved
  the sentences about a key that another passkey made into
  `ui/src/arrive.ts` and reworded them; psinet's `ui/src/billing.ts`
  (`keyWords`) no longer holds a copy of those sentences: it takes the
  pin's and adds what pays. CommonApi changed in seven files (its
  service, its test, and five of the shared page library); the dock is
  compiled with that library as the pin has it. Supervisor and the
  plugin library
  changed widely; the three Supervisor patches were made again on this
  pin and are smaller for it (`supervisor/upstream.trees`,
  `supervisor/broker.trees`): the plugin library is the pin's but for
  one line, and psinet's reader for the older table layout is gone,
  because the pin's table store empties that layout when it opens.
- **The pin of 31 Dec, night:** `3f0691345a70c0dfea9d2e252b7057494af45a6a` (31 Dec
  2026, night): psibase's sixteenth set, the one by which an account's
  owner can be changed (the accounts service and the service library
  changed; no contract of the plugin library moved). Between
  `2e8418d0f8` and it `packages/user/Home` differs in four files (`git
  -C psibase diff --stat 2e8418d0f8 3f0691345a -- packages/user/Home`):
  `ui/src/arrive.ts`, `ui/src/carry.ts` and their two tests, which say
  in a sentence of its own that a key's Remove was refused and its row
  could not be read. All four carry psinet's changes, and the pin's
  change was joined to each with no line in conflict. CommonApi changed
  in one file (the page library's `messaging/client-plugin.ts`: that
  answer's new word) and Supervisor in eight (the same work, in its
  host). Two of the three Supervisor patches were made again on this
  pin (`sites.patch`, `host.patch`; `supervisor/upstream.trees` names
  the trees); `broker.patch` is the same bytes, because nothing it
  applies to changed.
- **The pin of 1 Jan, early:** `0f5315366fc7b22b6aaced275c73e9e60f050105` (1 Jan
  2027): psibase with its http service mended (a service's query schema
  is read by the node's own request, and a failed read is not kept), and
  with a dock that reads an account's auth service through the Accounts
  client plugin and shows the signed-in person's own picture and display
  name. Between `3f0691345a` and it `packages/user/Home` differs in 22
  files (`git -C psibase diff --stat 3f0691345a 0f5315366f --
  packages/user/Home`). Six are the pin's bytes here, because psinet had
  not changed them (`ui/e2e/roles-x.mjs`, `ui/src/add-field.ts`,
  `roles-hooks.ts`, `watch.ts` and the two tests). Four are new files of
  the pin (`ui/src/own-picture.ts`, its test, and the two query texts
  `queries/accounts/auth-services.graphql` and
  `queries/profiles/profile.graphql`). Three were joined with no line in
  conflict (`ui/pql-prepared.vite.ts`, `ui/src/dock.css`,
  `hooks-dummy.test.ts`). Nine were joined by hand, each where psinet and
  the pin had both added to one list: `ui/package.json` (the schemas the
  build waits for: psinet's Tokens and Fuel, the pin's Accounts),
  `ui/src/asks.ts` and its test (psinet's dock already asked Accounts,
  for pictures; the app is named once, and the list says both uses),
  `hooks.ts`, `hooks-dummy.ts`, `hooks-live.ts`, `prepared.ts` (psinet's
  hooks and queries beside the pin's two new ones), `hooks-live.test.ts`
  (psinet's tests of the figures beside the pin's of the profile and the
  auth services; the pin's count of what the dock does with Accounts is,
  here, one live query and two calls) and `main.ts` (section 4, below).
  CommonApi does not differ. Supervisor changed in nine files; one of the
  three Supervisor patches was made again on this pin (`host.patch`;
  `supervisor/upstream.trees` names the trees); `sites.patch` and
  `broker.patch` are the same bytes. The Accounts client plugin changed
  too, and psinet's changes to it were joined to it in the accounts
  repository (`formula.toml`, `[[client]]`, `since`).
- **The pin of 1 Jan, morning:** `7a689e2a4130aceeccf7840d09f354aae29df476` (1 Jan
  2027): psibase without its billing app (`fuel/FROM.md`), with
  a dock that reads the network's brand by a prepared query and account
  names by numbers, and with "this call only reads" held by the broker
  and not by the page host. Between `0f5315366f` and it
  `packages/user/Home` differs in 23 files (`git -C psibase diff --stat
  0f5315366f 7a689e2a41 -- packages/user/Home`). Four are the pin's bytes
  here, because psinet had not changed them (`ui/src/own-picture.ts`, its
  test, `intro-link.test.ts`, `roles-hooks.ts`). Six are new files of the
  pin (`ui/src/brand-query.ts`, `brand-read.test.ts`, `intro-names.ts`,
  its test, and the two query texts
  `queries/accounts/account-names.graphql` and
  `queries/branding/network-profile.graphql`). Six were joined with no
  line in conflict (`ui/pql-prepared.vite.ts`, `ui/src/asks.test.ts`,
  `desk.test.ts`, `hooks-dummy.test.ts`, `hooks.ts`, `prepared.ts`).
  Seven were joined by hand:
  - `ui/package.json`: the schemas the build waits for are psinet's
    (Tokens, Fuel) and the pin's new one (Branding);
  - `ui/src/asks.ts`: psinet's list of what the dock may ask, with the
    pin's; and THE VISITOR'S ADDRESS FOR THE BRAND is now
    `/proxy/branding/pql` (it was `/proxy/branding/graphql`), with its
    test;
  - `ui/src/brand.ts`: psinet's dock reads the brand for a visitor too,
    and drops an answer that a later sign-in or sign-out has overtaken;
    the pin's dock reads it only for a signed-in person, by the prepared
    query `networkProfile` posted to Branding's `/pql`. Here both hold:
    psinet's rule of who is asked and which answer is kept, and the
    pin's request and reader (`brand-query.ts`), for the visitor as for
    the person. The pin's new test (`brand-read.test.ts`) was changed in
    its two visitor cases to say so: a visitor's read is one request to
    `/proxy/branding/pql`, and only "not known yet" asks nothing;
  - `ui/src/hooks-dummy.ts`, `hooks-live.ts`, `hooks-live.test.ts`:
    psinet's hooks and prepared queries beside the pin's new one
    (`accountNames`); the pin's count of what the dock does with
    Accounts is, here, two live queries and two calls;
  - `ui/src/main.ts`: the pin's `introNames` beside psinet's own imports.
  CommonApi changed in two files (the page library's
  `messaging/client-plugin.ts` and its frame test) and Supervisor in 56.
  All three Supervisor patches were made again on this pin
  (`supervisor/upstream.trees` and `broker.trees` name the trees). The
  patches met the pin in 19 places of seven files. What that settled:
  the pin's broker marks a call that may only read, and psinet's two
  calls that the host used to mark itself (a peer's callback, and the
  word that shared state changed) are now marked in the broker
  (`wasm.rs`: `only_reads_for(request, OnlyReads::Dock)`), with a test
  that fails without the mark (`live-wasm.test.ts`, "a background
  callback only reads"); a packed call said to only read, or on a channel
  that shows a stored action, is refused at the host, because the
  broker's entry for a packed call carries neither mark
  (`host-packed.test.ts`). The broker patch now changes one file of the
  pin's tests too (`rust/psibase_broker/tests/live-plugin/src/lib.rs`:
  the callback that test calls).
- **The pin of 1 Jan, later that morning:** `0e388c6b8025f6ed0c75dc99e4758736409d22fb` (1 Jan
  2027):
  psibase whose vault pages read an account's record by a prepared
  query, where the address of a frozen account answers nothing, where a
  session the key store sets gets its line in the record, without
  Branding's older plugin, and with `fuel` as the name held back for a
  network's billing service.
  Between `7a689e2a41` and it `packages/user/Home` differs in 17 files
  (`git -C psibase diff --stat 7a689e2a41 0e388c6b80 --
  packages/user/Home`), and all but one of them for one reason: psibase's
  walks and mock pages stopped giving an account fuel and stopped naming
  a billing account, because a chain of the base bills nobody. Eight
  follow the pin here: three as the pin's bytes (`ui/e2e/launcher.mjs`,
  `secret-vault-page.mjs`, `with-proxy.mjs`; the second is the one with
  another reason: it no longer reads an account's record at `/graphql`)
  and five joined to psinet's own
  changes with no line in conflict (`ui/e2e/launcher-mock.mjs`,
  `open-apps-mock.mjs`, `ui/src/arrive.test.ts`, `hooks-dummy.ts`,
  `launcher-mock.tsx`: the mock pages' lists of apps, and a test's
  example app). NINE DO NOT FOLLOW THE PIN, because a psinet chain bills
  and an account a walk makes cannot act there without fuel:
  - seven walks stay as psinet had them (`ui/e2e/arrive.mjs`,
    `chain-tool.mjs`, `home.mjs`, `live.mjs`, `roles.mjs`, `roles-x.mjs`,
    `settings.mjs`): all the pin changed in them is to take out the steps
    that give an account fuel and the checks of the fuel line;
  - `ui/e2e/figures.mjs`, the walk of the fuel figures, left the pin and
    stays here;
  - `ui/src/main.ts` keeps psinet's line of a comment (the pin's names no
    billing page).
  OWED: those walks still name the base's old billing account
  (`vserver`; psinet's is `fuel`), and none of them has been run on a
  psinet chain. Three of the seven (`arrive.mjs`, `chain-tool.mjs`,
  `settings.mjs`) were the pin's bytes until this move and are psinet's
  own files from it on. CommonApi does not differ. Supervisor changed in
  41 files; two of the three Supervisor patches were made again
  on this pin (`sites.patch`, `host.patch`; `supervisor/upstream.trees`
  and `broker.trees` name the trees), and `broker.patch` is the same
  bytes. The patches met the pin in no place.
- **The pin now:** `125e17e9f81b8bee077803a07cf0e9411ae2bd72` (1 Jan
  2027, evening): psibase where a chain takes a transaction from a
  browser only from the Supervisor's own pages, so that an app's page
  sends through Home, and without its Credentials package.
  FROM THIS PIN ON PSINET CHANGES NOTHING BELOW HOME: the three
  Supervisor patches are gone, and the Supervisor, CommonApi, Accounts
  and Tokens of a psinet chain are the base's own packages, byte for
  byte.
  Between `0e388c6b80` and it `packages/user/Home` differs in 13 files
  (`git -C psibase diff --stat 0e388c6b80 125e17e9f8 --
  packages/user/Home`), and all 13 follow the pin here. Nine are the
  pin's bytes: `README.md`, `ui/src/intro-link.test.ts`,
  `ui/src/intro-wire.ts`, and six new files (`ui/e2e/independent.mjs`,
  `ui/src/proved-send.ts` with its test and its style sheet,
  `ui/src/worker-updates.ts` with its test). Four carry psinet's changes
  and the pin's change was joined to each: `ui/src/main.ts`,
  `ui/src/peer.ts` and `ui/src/pwa.ts` with no line in conflict, and
  `ui/src/peer.test.ts`, where both had added a group of tests at the
  end of the file: both groups are kept, psinet's first.
  CommonApi differs in five files (the page library's `dock.ts`,
  `rpc.ts` and three tests). psinet holds no copy of CommonApi: the page
  is compiled with the pin's.
  TWO THINGS OF THE DOCK CHANGED WITH THE PATCHES GONE. The dock no
  longer opens a channel to be told of a changed site (`dock-sites`):
  only the patched Supervisor answered it, so a dock that is open shows
  a new network identity at its next load. And the account's badge
  shows a profile photo without a ring around it where Accounts draws
  none (`ui/src/avatar.ts`): the base's Accounts draws no picture of an
  account, so the badge without a photo is the letter.
- **Not copied:** nothing of that folder.
- **psinet's own file here:** this one.
- **Why here:** psibase gives the base's dock, and a network may put its
  own in its place. Home is where a network adds what its dock shows of
  its own apps; the supervisor keeps what keeps a dock honest, and nothing
  of the supervisor is copied or changed here.

To compare the copy with its source, from the top of psinet, with
`psibase/` at that commit:

    diff -r psibase/packages/user/Home home

The tables below record the first two patches. Later changes are described separately.

## psinet's own changes

Each of the first two changes was written as a patch against psibase at the commit above and laid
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
for the account signed in (`ui/src/billing.ts`). The read is one
prepared query (`ui/src/queries/transact/who-bills.graphql`, compiled
when the page is built against the schema Transact publishes,
`packages/system/Transact/schema.bin` of the pin) and is POSTed as its
bytes at `/proxy/transact/pql`: the dock sends no text of a query for
it. The answer names the app by its account's number, and the dock
spells the name from the number. `ui/src/billing.test.ts` holds the request and both answers to the
bytes of the base's own vector
(`packages/system/Transact/test/vectors/transact-pql.json`).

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
plugin; no account is named in what asks. The query the dock sends that
plugin is prepared against the schema of PSINET'S OWN billing plugin
(`ui/src/queries/fuel/fuel.graphql`; `ui/pql-prepared.vite.ts` and the
build line of `ui/package.json` name
`../../../system/Fuel/client-plugin/schema.bin`): `fuel` there is the name
of a folder of schemas. `tools/site-package.sh` lays that file in the page
tree for the dock's build as psinet's commit holds it
(`fuel/client-plugin/schema.bin`), writes its name in the package's note
(`billing-schema`), and `tools/playground.py` builds the dock again when
it changes. Until 31 Dec 2026 the dock's build read the schema of
psibase's own billing plugin
(`packages/system/VirtualServer/client-plugin/schema.bin` of the pin, the
same bytes then): the dock is built from no file of psibase's billing
service now.
The mock pages' sample data keeps a sample name for the billing app
(`billing: "vserver"`): no built dock holds the mock.

29 files, all under `ui/`; lines added and removed:

| file | + | - |
|---|---|---|
| `src/billing.ts` (new) | 106 | 0 |
| `src/billing.test.ts` (new) | 179 | 0 |
| `src/queries/fuel/fuel.graphql` (new) | 1 | 0 |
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

### 3. Adding an app from the Store

The public App Store record and the personal Home launcher are separate.
Home watches the current listing through the Store plugin while the owner
is viewing it. A confirmed addition can put that app on Home. The owner can
allow one addition or remember the choice in Home's private settings.
Settings → Apps revokes future additions. Visiting an existing listing
does not restore removed apps. This permission grants no authority to
sign, change a public record or open arbitrary pages.

### 4. Account images

Home asks Accounts for `pictures` through its dock hooks, or `rings` for
a photo. Requests are batched by size. The recipe, parts and MIT notice
live in `apps/accounts/rust/accounts-client-plugin`. Only the signed-in
account’s own versioned Profiles path is accepted. A separate photo image
sits on the blank metal disc, centred at the diameter Accounts supplies
in hundredths of a percent. A failed photo falls back to the robot.
Tokens uses the same ring for an issuer’s registered artwork.

Since the pin of 1 Jan 2027 the base's dock also draws the signed-in
person's picture: their profile's picture in place of the letter
(`ui/src/own-picture.ts`, `mark`) and their display name at the head of
the account menu (`head`). Psinet's dock already draws that person's
photo, in the account's ring, so it takes the display name and not the
picture: `ui/src/main.ts` here has no `myMark`, and the bar's button and
the menu's head draw the ring as before. For the signed-in account two
live queries of Profiles are open: the base's `profile(account)`, for the
name, and psinet's `me` (`queries/profiles/portrait.graphql`), for the
photo's path.

### 5. Account menu: Sign out stays in sight

The fuel row and the wallet row make psinet's account menu taller than the
base's. The panel is as tall as
the window lets it be and scrolls (`.panel`, `ui/src/dock.css`), so in a
short window, or with a second account, the last row, Sign out, was below
the fold: measured on 1 Jan 2027 with one account, the menu fills a window
800 high exactly, and at 700 Sign out's box was at 735 to 771. Sign out is
now the menu's foot (`position: sticky`): the rows above scroll under it.

2 files, both under `ui/`; lines added and removed:

| file | + | - |
|---|---|---|
| `src/dock.css` | 3 | 0 |
| `e2e/psinet-account.mjs` | 22 | 0 |

The base's dock has the same panel rule and no such foot at the pin.

### 6. The roles walks take psinet's fuel script

psibase's two walks of roles (`ui/e2e/roles.mjs`, `ui/e2e/roles-x.mjs`)
give each account they make fuel with a script, and took psibase's own
where none was named (`tools/apps-demo/fuel.sh`). That script gives under
psibase's billing account. A psinet chain is billed by the account `fuel`,
and on one psibase's script is refused (`no such escrow, and the trustee
does not offer one`; tried on 1 Jan 2027 at the pin `0f5315366f`): the
account stays without fuel. Here the two walks name no script of their
own: `ROLES_FUEL` is required, and on psinet it is `tools/fuel.sh` of this
tree, which takes the same arguments and gives under `fuel`. Nothing of
`home/` names psibase's script after this.

2 files, both under `ui/`; lines added and removed:

| file | + | - |
|---|---|---|
| `e2e/roles.mjs` | 2 | 3 |
| `e2e/roles-x.mjs` | 2 | 3 |

Neither walk has been run on a psinet chain yet: they are run inside
psibase's tree, where the other packages' walk helpers they import are.

## Its tests

The dock's own unit suite (`ui/src/**/*.test.ts`, vitest; the source's
files, with the tests the two changes bring). It is run where the page is
compiled: in the page tree (`tools/page-tree.sh`), with `home/` in the
place of the pin's `packages/user/Home`, by the page's own `yarn test`,
the network off for yarn (`YARN_ENABLE_NETWORK=0`). The suite prepares the
dock's queries itself (`ui/pql-prepared.vite.ts`, from PSIO's source in the
tree). Run so on 28 Dec 2026, on one machine:

| the copy | test files | tests |
|---|---|---|
| with the first change | 72 passed, 1 skipped | 2697 passed, 10 skipped |
| with both | 72 passed, 1 skipped | 2702 passed, 10 skipped |

Those are the counts the session that wrote the patches gave for them.
And seen to fail: with one word of `ui/src/billing.ts` 18 changed (the
read's name, `billingService`, misspelt) 1 test of `ui/src/billing.test.ts`
failed and 2701 passed; with the word back, 2702.

With launcher permissions and account pictures, 2,736 unit tests pass
and 10 are skipped. For the two integration checks use a disposable
signup-enabled local chain. Both create test accounts and require
Chromium, playwright-core and a local development CA. See the comments
at the top of each script.

    node home/ui/e2e/psinet-account.mjs <port>
    node home/ui/e2e/psinet-store.mjs <port>

The first one's last step holds change 5: in a window 640 high the menu
scrolls, and Sign out is the element at its own middle, inside the window.

## How it is built and reaches a chain

`sh tools/site-package.sh home` makes `out/packages/Home.psi`
(`formula.toml`, the table `[[site]]`). psibase makes its `Home` package
in its CMake build, which psinet does not run. The tool compiles one part,
the page: `home/` as psinet's commit holds it is put in the place of the
pin's `packages/user/Home` inside the page tree, and the page's own `yarn
build` runs there with the network off for yarn. Every other part of the
package is the pin's own package's (`out/cache/<pin>/.../Home.psi`): what
it says of itself (`meta.json`), its install script, the four files of
`site-settings` and the client plugin. So the tool refuses while
`client-plugin/`, `site-settings/` or `postinstall.json` differ from the
pin's here: a change there needs a tool that builds that part. The site is
compressed by the pin's `cargo-psibase compress-site` and the file written
by the pin's `pack_psi.py`, as psibase's own rule does it.

As run on 28 Dec 2026, on one machine:

- `sh tools/site-package.sh home --as-the-pin` (the tool's own test: the
  same steps on the pin's own folder) gave the base's `Home.psi` byte for
  byte: one sha256, 31 members.
- `sh tools/site-package.sh home`: 31 members, as the base's package has.
  19 are the base's bytes: the 7 taken from it, and 12 the build left the
  same (the icons, the manifest, the files of code the changes do not
  reach). 12 differ, as the changes make them: `index.html`, `ways.html`,
  `opener.html`, `sw.js`, `_immutable.txt`, and seven under `assets/`
  (the dock's code, its style, its prepared queries, and four more files
  of code; each is named by its content).
- The built dock holds no folder of the machine that built it (the tool
  refuses one). It holds the bytes `vserver` in ONE place: a line of
  psibase's own list of app names (`rust/psibase_client_plugin/apps.txt`
  of the pin, `vserver | Resources | ...`), which the pin's own dock
  carries too and which only names an app an account has. No code of the
  built dock asks an app by that name.

**In psinet's set** (`tools/set-folder.py`) this package stands in the
place of the base's `Home.psi`: the base's file is not copied, psinet's is
at its place in the index, and it is taken only while its `meta.json` is
the base's byte for byte. Nothing else of the set changes.

The Playground build prepares the pinned page tree on demand using
`tools/prepare-pages.sh`. It verifies the Home package against the base
before assembling the single psinet set.

## When the pin moves

`upstream.trees` records the two reviewed upstream source trees. A change
to either stops packaging. Unrelated changes in psibase need no update
to this file. Compare the previously reviewed pin with the new one.

    git -C psibase diff 63bfd99c43 HEAD -- packages/user/Home packages/user/CommonApi

Apply relevant fixes under `home/`, retain the network-specific behavior,
and record the new reviewed commit here. After review, refresh the tree
IDs using the exact submodule checkout.

    git -C psibase ls-tree HEAD packages/user/Home packages/user/CommonApi > home/upstream.trees

Prepare the new pin, run `sh tools/site-package.sh home --as-the-pin`,
then run Home's tests and rebuild the psinet package from committed source.

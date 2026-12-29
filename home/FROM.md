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

None yet: the folder is the source's.

## When the pin moves

The copy does not follow. Compare the source at the new pin with the
source at the commit above:

    git -C psibase diff 6674213528 <new pin> -- packages/user/Home

Bring each change across to the same path under `home/` (a change to a
line psinet changed is laid by hand, and the tables above brought up to
it), write the new commit here, and run the dock's tests again.

#!/bin/sh
# Holds one Cargo.lock within others.
#
#   tools/check-lock.sh <lock> <lock it must be within>...
#
# Every entry of <lock> that came from outside (it has a `source` line: a
# registry, a git repository) must be an entry of one of the other locks,
# with the same name, version, source and checksum. So nothing is built
# into an app of psinet's own that the pinned psibase tree does not name
# and pin for its own services. An entry with no `source` is a crate named
# by its path (the app's own, and psibase's): those are counted and not
# judged here; the paths are in the app's Cargo.toml.
#
# Exit status 0 when it holds; 1, with a line for each entry that is in no
# other lock, when it does not. Nothing is written.
set -u
refuse() { echo "check-lock: REFUSED: $*" >&2; exit 1; }
[ $# -ge 2 ] || refuse "usage: check-lock.sh <lock> <lock it must be within>..."
for file in "$@"; do
    [ -f "$file" ] || refuse "there is no $file"
done
lock=$1
shift
awk '
    function entry() {
        if (name == "") return
        id = name " " version " " source " " checksum
        if (current == first) {
            if (source == "") by_path++
            else mine[++count] = id
        } else known[id] = 1
        name = version = source = checksum = ""
    }
    function value(line) { sub(/^[a-z]+ = "/, "", line); sub(/"$/, "", line); return line }
    FNR == 1 { entry(); current = FILENAME }
    /^\[\[package\]\]$/ { entry(); next }
    /^name = "/ { name = value($0) }
    /^version = "/ { version = value($0) }
    /^source = "/ { source = value($0) }
    /^checksum = "/ { checksum = value($0) }
    END {
        entry()
        bad = 0
        for (i = 1; i <= count; i++) if (!(mine[i] in known)) {
            print "check-lock: in no lock it must be within: " mine[i]
            bad++
        }
        print "check-lock: " count " entries from outside, " bad \
            " of them in no lock it must be within; " by_path " crates by path"
        exit bad > 0
    }' first="$lock" "$@" "$lock" || exit 1

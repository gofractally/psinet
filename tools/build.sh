#!/bin/sh
# Builds what a boot needs from psibase into a cache.
#
#   tools/build.sh                            the pin: both parts
#   tools/build.sh page-sources [local-psio]  only the pin and its PSIO checkout
#   tools/build.sh programs                   the programs only
#   tools/build.sh packages                   the packages only
#   tools/build.sh --packages-from <folder>   the packages are TAKEN from a
#                                             set built elsewhere (below)
#   tools/build.sh programs --programs-from <folder> <commit>
#                                             the programs are TAKEN from a
#                                             build made elsewhere for this
#                                             kind of machine (below)
#   tools/build.sh --edited [programs | packages] [--packages-from-pin]
#                                             psibase/ AS IT STANDS (below)
#   tools/build.sh [--edited] --target <name> one target of psibase's build,
#                                             and nothing into the cache
#
# A cache is one folder, laid out as psibase's own build directory is (which
# is where psibase's boot script looks):
#
#   out/cache/<pinned commit>/         or   out/cache/edited/
#       rust/rust-node-target/release/psinoder    the node program
#       rust/release/psibase                        the `psibase` tool
#       rust/release/psicl                          the terminal client
#       rust/rust-node-target/release/psinoder-create-snapshot
#       rust/rust-node-target/release/psinoder-load-snapshot
#                                                   the two image programs
#       share/psibase/packages/index.json           the package index, and
#       share/psibase/packages/*.psi                each package it names
#       share/psibase/config.in                     read by the node
#       MANIFEST                                    what the cache is of, what
#                                                   built each part, a sha256
#                                                   of each file
#
# THE PIN. The pin is `[pin] commit` of psibase.lock, and psibase/ has to be
# at it. A part the manifest records is not built again; with both parts
# there the command does nothing and says so. A cache that holds some of the
# programs gets the others.
#
# NOTHING IS WRITTEN IN psibase/. The build runs on a copy of the pinned
# commit, out/src/<commit>/, made with `git archive`: the files of the commit
# and nothing else. An edit made in place in psibase/ is therefore not in the
# pin's cache, and the copy is no checkout that anybody could commit in.
# Cargo's target folders are out/target/<commit>/ and the CMake build
# directory is out/build/<commit>/: beside the copy, not inside it.
#
# THE EDITED TREE (--edited). psibase/ as it stands is built: its tracked
# files as they are on disk and the files git neither tracks nor ignores,
# at whatever commit psibase/ is. They are copied to out/src/edited/ (a list
# from git, then rsync by content, keeping each file's time, so that the
# next build after a small edit is a short one), and what an earlier copy
# took and the tree no longer has is removed from the copy. Nothing is
# written in psibase/ or its git folder. There is ONE such cache,
# out/cache/edited/, with folders of its own (out/target/edited/,
# out/build/edited/): never a pin's folder. Its manifest says first that it
# is EDITED, then the commit psibase/ was at, the pin, and each file that
# differs from that commit with its sha256.
# The edited cache is of one state of the tree. A run that finds the tree
# changed builds the parts it was asked for again and takes every other part
# built from the tree OUT of the cache. It does nothing only when the tree
# is byte for byte what the manifest was written for.
# A part taken out is not removed: its folder is moved aside, to
# out/cache.before/<cache>.<folder>.<time>.<number of the run>, and stays
# there until a person looks at it and removes it.
# --packages-from-pin takes the packages of the pin's cache unchanged, for an
# edit that is in the programs alone; the manifest then says that the
# packages are the pin's, and so does tools/boot.sh at every boot.
# Not built with the tree: an edit inside a git tree that lies in psibase/
# (a submodule of psibase is fetched at the commit the tree records).
#
# THE PROGRAMS are built with cargo, with the lock files of the tree
# (--locked):
#   psinoder   the node program: the package psinode of the workspace
#                rust/node, as psibase installs it (without the feature
#                psinode/crash-points, by which psibase's own tests make a
#                node fail at a chosen place)
#   psibase      the command-line tool that boots a chain and installs
#                packages, of the workspace rust/
#   psicl        the terminal client, of the same workspace
#   psinoder-create-snapshot, psinoder-load-snapshot
#                the two image programs, of the node's own package (psinode):
#                one writes the newest signed state of a chain's database to
#                a file, the other makes a database from such a file
#                (tools/image.sh). A boot needs neither.
# Both workspaces name the crate psio by a path inside the tree,
# external/psio, which git does not carry: psibase's CMake fetches it there
# at the commit cmake/PsibaseDependencies.cmake names. The same is done here,
# into the copy, from the repository and at the commit that file names.
#
# THE PACKAGES are the wasm services and the pages, built by psibase's own
# build (CMake) in the copy: the target `package-index`, which is index.json
# and every package it names. That build needs many tools; they are looked
# for before anything is started, and each one missing is named.
# This was run on macOS (Apple silicon) and Linux (x86-64 and ARM64).
# psibase's build starts builds of its own (cargo, make, ninja, yarn):
# PSINET_JOBS bounds the outer one only; CMAKE_BUILD_PARALLEL_LEVEL and
# CARGO_BUILD_JOBS, read by psibase's build and by cargo, bound most of the
# inner ones.
#
# A machine without those tools TAKES the packages of the pin instead:
# --packages-from <folder>, a package set built elsewhere FROM THE SAME
# FILES. The folder holds
#   share/psibase/packages/     index.json and the packages
#   share/psibase/config.in
#   SHA256SUMS                  made where the set was built (sha256sum)
#   BUILT-FROM                  first line: the commit the set was built from;
#                               a line `tree <id>` may follow: that commit's tree
# The set is refused unless BUILT-FROM is the pin, or a commit whose TREE is
# the pin's (git's id of every file: a merge that changed nothing, as when a
# tested line is joined with the branch), and every file that is taken has
# the sha256 the list gives. Where psibase/ has that commit its tree is read
# from git; where it does not (the join was made on the machine that built
# the set and pushed nowhere) the tree is the one the `tree` line gives. Both
# are the set's own word for what it was built from, as the first line is.
# Nothing of two trees is ever mixed.
# What is taken: index.json, the packages it names, config.in. The manifest
# records that the part was taken, not built here.
#
# A MACHINE THAT IS NOT TO COMPILE THE PROGRAMS takes them from a build
# somebody made for the same kind of machine, on this one or on another:
# --programs-from <folder> <commit>. The folder is laid out as a cache is
# (rust/rust-node-target/release/psinoder, rust/release/psibase, ...) or
# holds the programs in bin/; <commit> is the commit of psibase the caller
# says that build was made at. The two a boot cannot do without,
# psinoder and psibase, must be there. EACH OF THE OTHER THREE (the
# terminal client and the two image programs) IS TAKEN WHERE THE FOLDER
# HAS IT; one it lacks is named, `build.sh programs` builds it later, and
# until then a boot does not ask its third question (no terminal client)
# or no image is made (an image program lacking).
# WHAT A PROGRAM WAS BUILT FROM, AND WHERE, CANNOT BE READ OFF IT: the
# commit is the caller's word, and the manifest says so. Where the folder
# has notes of its own they are held to: a BUILT-FROM that does not name
# the commit, or a SHA256SUMS that gives a program another sha256, refuses
# the folder. What else is checked is what git can say: the commit is the
# pin, or one the pin descends from since which no file under rust/
# changed, nor external/, nor the file that names the commit of
# external/psio. (A change under rust/psicl/, the terminal client's own
# sources, refuses only where the terminal client is taken.) Each file of
# the pin that differs from that commit is named; whether a program reads
# one of those outside rust/ when it is built is the caller's to look
# into. The copy of the pin (out/src/<commit>/) is made all the same:
# tools/accounts.sh builds from it.
#
# PSINET_CARGO names the cargo command for the programs. The default is
# `cargo +<channel>`, with the channel the tree names as its compiler of
# record (packages/rust-toolchain.toml). To keep cargo off the network:
# PSINET_CARGO="cargo +<channel> --offline".
# A MACHINE'S OWN SETTING: where the environment does not set PSINET_CARGO, the
# line `PSINET_CARGO=<command>` of the file local.env at the top of psinet is
# read (the file is not tracked, and no other line of it is read). A machine
# whose builds must go through a queue of its own names the queue there once,
# and no call of this script can then start cargo outside it.
# PSINET_JOBS, when set, is how many jobs the build of the packages runs.
# PSINET_CMAKE_ARGS, when set, is added to the command that configures
# psibase's build (for example a compiler launcher).
set -u
# (git is asked many questions of psibase/ below: none of them may write
# there, not even the index's record of file times)
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
# --- safe_remove: begin ------------------------------------------------------
# THE ONLY REMOVAL IN THIS SCRIPT. The same text, line for line, is in every
# script of tools/ that removes anything (psinet's scripts read no file of
# shell text, so each holds its own); tools/test-safe-remove.sh tries it and
# holds the scripts to that.
#   safe_remove folder <path> <last name>    a folder and all that is in it
#   safe_remove file <path> <last name>      one plain file
# It removes only what lies below out/ of the psinet this script is part of.
# The path must be whole (from /, no ".." in it), must not be a link, must
# be of the kind said and have the last name said; and the path the system
# resolves it to must be the path as it was given (so no link is on the
# way) and must begin with $safe_remove_below/. That is the folder out/
# beside this script's own folder, worked out when the script started and
# then fixed (readonly): no argument, no setting of the caller and no later
# line can name another. Anything else is refused: status 1, and nothing is
# removed.
safe_remove_below=$(CDPATH= cd "$(dirname "$0")/.." && pwd -P)/out
readonly safe_remove_below
safe_remove_refused() {
    echo "safe_remove: REFUSED, nothing removed: $*" >&2
    return 1
}
safe_remove() {
    safe_remove_kind=${1:-}
    safe_remove_path=${2:-}
    safe_remove_last=${3:-}
    case $safe_remove_below in
        /?*/out) ;;
        *) safe_remove_refused "this script does not know where psinet's out/ is" ||
            return 1 ;;
    esac
    [ -f "${safe_remove_below%/out}/psibase.lock" ] ||
        safe_remove_refused "${safe_remove_below%/out} is not the top of a psinet" ||
        return 1
    [ -n "$safe_remove_path" ] || safe_remove_refused "no path was given" || return 1
    [ -n "$safe_remove_last" ] ||
        safe_remove_refused "no last name was given for $safe_remove_path" || return 1
    case $safe_remove_path in
        /*) ;;
        *) safe_remove_refused "$safe_remove_path is not a path from /" || return 1 ;;
    esac
    case /$safe_remove_path/ in
        */../*) safe_remove_refused "$safe_remove_path holds '..'" || return 1 ;;
    esac
    [ ! -L "$safe_remove_path" ] ||
        safe_remove_refused "$safe_remove_path is a link" || return 1
    [ "$(basename "$safe_remove_path")" = "$safe_remove_last" ] ||
        safe_remove_refused "the last name of $safe_remove_path is not" \
            "$safe_remove_last" || return 1
    case $safe_remove_kind in
        folder)
            [ -d "$safe_remove_path" ] ||
                safe_remove_refused "$safe_remove_path is not a folder" || return 1
            safe_remove_is=$(CDPATH= cd "$safe_remove_path" 2> /dev/null && pwd -P) ||
                safe_remove_refused "$safe_remove_path could not be entered" || return 1 ;;
        file)
            [ -f "$safe_remove_path" ] ||
                safe_remove_refused "$safe_remove_path is not a plain file" || return 1
            safe_remove_is=$(CDPATH= cd "$(dirname "$safe_remove_path")" 2> /dev/null &&
                pwd -P) ||
                safe_remove_refused "the folder of $safe_remove_path could not be" \
                    "entered" || return 1
            safe_remove_is=$safe_remove_is/$safe_remove_last ;;
        *) safe_remove_refused "'$safe_remove_kind' is neither folder nor file" ||
            return 1 ;;
    esac
    case $safe_remove_is in
        "$safe_remove_below"/?*) ;;
        *) safe_remove_refused "$safe_remove_path is $safe_remove_is, which is not" \
            "below $safe_remove_below/" || return 1 ;;
    esac
    [ "$safe_remove_is" = "$safe_remove_path" ] ||
        safe_remove_refused "$safe_remove_path is $safe_remove_is when resolved: a" \
            "link is on the way, or the path is not written plainly" || return 1
    case $safe_remove_kind in
        folder) rm -r "$safe_remove_is" ;;
        file) rm "$safe_remove_is" ;;
    esac
}
# --- safe_remove: end --------------------------------------------------------
tree=$top/psibase
say() { echo "build: $*"; }
refuse() { echo "build: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
need() { have "$1" || refuse "the tool '$1' is not on PATH ($2)"; }
stopped="an earlier run was stopped. Remove it and run again"

usage="usage: build.sh [programs | packages] [--packages-from <folder>]
       build.sh programs --programs-from <folder> <commit>
       build.sh page-sources [local-psio]
       build.sh --edited [programs | packages] [--packages-from-pin]
       build.sh [--edited] --target <name>"
edited=0
do_programs=1
do_packages=1
set_from=
programs_from=
programs_at=
from_pin=0
one_target=
page_sources=0
local_psio=
if [ "${1:-}" = page-sources ]; then
    page_sources=1
    case $# in
        1) ;;
        2) local_psio=$(CDPATH= cd "$2" && pwd -P) || refuse "$usage"
           [ -e "$local_psio/.git" ] || refuse "$local_psio is not a local PSIO checkout" ;;
        *) refuse "$usage" ;;
    esac
    shift "$#"
fi
while [ $# -gt 0 ]; do
    case $1 in
        --edited) edited=1 ;;
        programs) do_packages=0 ;;
        packages) do_programs=0 ;;
        --packages-from)
            [ $# -ge 2 ] || refuse "$usage"
            set_from=$2
            shift ;;
        --packages-from-pin) from_pin=1 ;;
        --programs-from)
            [ $# -ge 3 ] || refuse "$usage"
            programs_from=$2
            programs_at=$3
            shift 2 ;;
        --target)
            [ $# -ge 2 ] || refuse "$usage"
            one_target=$2
            shift ;;
        *) refuse "$usage" ;;
    esac
    shift
done
[ "$do_programs" = 1 ] || [ "$do_packages" = 1 ] || refuse "$usage"
[ -z "$set_from" ] || [ "$do_packages" = 1 ] ||
    refuse "--packages-from is for the packages. $usage"
[ "$from_pin" = 0 ] || [ "$do_packages" = 1 ] ||
    refuse "--packages-from-pin is for the packages. $usage"
[ -z "$set_from" ] || [ "$edited" = 0 ] ||
    refuse "--packages-from takes a set built from the pin, for the pin's cache." \
        "With --edited: --packages-from-pin"
[ "$from_pin" = 0 ] || [ "$edited" = 1 ] || refuse "--packages-from-pin goes with --edited"
[ -z "$programs_from" ] || [ "$edited$do_programs$do_packages" = 010 ] ||
    refuse "--programs-from takes the programs alone, for the pin's cache. $usage"
if [ -n "$one_target" ]; then
    [ -z "$set_from$programs_from" ] && [ "$from_pin" = 0 ] &&
            [ "$do_programs$do_packages" = 11 ] ||
        refuse "--target builds one target and nothing else. $usage"
    do_programs=0
    do_packages=0
fi

# ---- the pin, and what is built -------------------------------------------

lock=$top/psibase.lock
[ -f "$lock" ] || refuse "no lock file at $lock"
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
[ ${#pin} -eq 40 ] || refuse "the pinned commit of $lock is not a whole commit name: $pin"
need git "it reads psibase/"
[ -e "$tree/.git" ] ||
    refuse "psibase/ is empty. First: git submodule update --init psibase"
at=$(git -C "$tree" rev-parse HEAD) || refuse "psibase/ is not a git tree"
toolchain_file=packages/rust-toolchain.toml
if [ "$edited" = 1 ]; then
    name=edited
    of="the EDITED tree"
    channel=$(awk -F'"' '$1 ~ /^channel/ { print $2; exit }' "$tree/$toolchain_file" \
        2> /dev/null)
else
    [ "$at" = "$pin" ] || refuse "psibase/ is at $at; psibase.lock pins $pin." \
        "Check the pin out there, or move the pin (README)." \
        "To build psibase/ as it stands: build.sh --edited"
    git -C "$tree" diff --quiet HEAD || say "note: psibase/ holds edits that are not in" \
        "the pin. They are NOT in the pin's cache. To build them: build.sh --edited"
    name=$pin
    of="the pinned sources"
    channel=$(git -C "$tree" show "$pin:$toolchain_file" 2> /dev/null |
        awk -F'"' '$1 ~ /^channel/ { print $2; exit }')
fi
cache=$top/out/cache/$name
src=$top/out/src/$name
target=$top/out/target/$name
build=$top/out/build/$name
manifest=$cache/MANIFEST
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) machine=macos-arm64 ;;
    Linux-x86_64) machine=linux-x86_64 ;;
    Linux-aarch64) machine=linux-arm64 ;;
    *) machine=$(uname -s)-$(uname -m) ;;
esac
today=$(date -u +%Y-%m-%d)
if have sha256sum; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi

# ---- the manifest ---------------------------------------------------------
#
# What the cache is of (a line `commit <c>`; for the edited tree more, see
# manifest_head), one line for each part that is in the cache (what built
# it), one for each file (`sha256 <hash>  <path>`). It is written again each
# time a part is finished: a part with no line is not in the cache.

state=
manifest_head() {
    if [ "$edited" = 1 ]; then
        echo "# The cache of an EDITED psibase tree. Written by psinet's tools/build.sh."
        echo "EDITED psibase/ as it stood: no commit is this. Each file that differs from" \
            "the commit below is a line 'differ'"
        echo "pin $pin"
        echo "$state"
    else
        echo "# The cache of one psibase commit. Written by psinet's tools/build.sh."
        echo "commit $pin"
    fi
}
part_line() { # <part>: what the manifest says built it, or nothing
    [ ! -f "$manifest" ] ||
        awk -v p="$1" '$1 == p { sub(/^[^ ]+ /, ""); print; exit }' "$manifest"
}
part_folder() { case $1 in programs) echo rust ;; packages) echo share ;; esac; }
part_sums() { # <part>: the manifest's sha256 lines of the part
    awk -v d="$(part_folder "$1")/" '$1 == "sha256" && index($3, d) == 1' "$manifest"
}
program_names="psinoder psibase psicl psinoder-create-snapshot psinoder-load-snapshot"
program_place() { # <program>: its place in the cache
    case $1 in
        psinoder*) echo "rust/rust-node-target/release/$1" ;;
        *) echo "rust/release/$1" ;;
    esac
}
part_files() { # <part>: the files of the part that are in the cache
    if [ "$1" = programs ]; then
        for n in $program_names; do
            [ ! -f "$cache/$(program_place "$n")" ] || program_place "$n"
        done
    else
        (cd "$cache" && find share -type f | LC_ALL=C sort)
    fi
}
write_manifest() { # (stdin: the lines after the head)
    mkdir -p "$cache" || refuse "could not make $cache"
    { manifest_head; cat; } > "$manifest.part" || refuse "could not write $manifest.part"
    mv "$manifest.part" "$manifest" || refuse "could not write $manifest"
}
record() { # <part> <what built it...>
    recorded=$1
    shift
    {
        for p in programs packages; do
            if [ "$p" = "$recorded" ]; then
                echo "$p $*"
            elif [ -f "$manifest" ]; then
                awk -v p="$p" '$1 == p' "$manifest"
            fi
        done
        for p in programs packages; do
            if [ "$p" = "$recorded" ]; then
                part_files "$p" | while read -r f; do echo "sha256 $(sum "$cache/$f")  $f"; done
            elif [ -f "$manifest" ]; then
                part_sums "$p"
            fi
        done
    } | write_manifest || exit 1
}
forget() { # <part>: out of the manifest, and its folder out of the cache (moved aside)
    d=$(part_folder "$1")
    case $d in
        rust | share) ;;
        *) refuse "'$1' is not a part of the cache: nothing is taken out" ;;
    esac
    [ ! -f "$manifest" ] || awk -v p="$1" -v d="$d/" '
        $1 == p || ($1 == "sha256" && index($3, d) == 1) { next }
        $1 == "programs" || $1 == "packages" || $1 == "sha256"' "$manifest" | write_manifest ||
        exit 1
    # SAFE: nothing is removed. The part's folder (rust or share, no other name)
    # is moved to out/cache.before/ under the cache's name, the time and the run.
    if [ -e "$cache/$d" ]; then
        part_before=$top/out/cache.before/$name.$d.$(date +%Y%m%d-%H%M%S).$$
        mkdir -p "$top/out/cache.before" || refuse "could not make out/cache.before"
        [ ! -e "$part_before" ] || refuse "$part_before is there already"
        mv "$cache/$d" "$part_before" || refuse "could not move $cache/$d to $part_before"
        say "moved $cache/$d aside: it is now $part_before"
    fi
}
programs_missing() { # the programs the cache does not hold, by the manifest
    for n in $program_names; do
        place=$(program_place "$n")
        [ -n "$(part_line programs)" ] && [ -f "$cache/$place" ] &&
            awk -v f="$place" '$1 == "sha256" && $3 == f { found = 1 }
                END { exit !found }' "$manifest" || printf '%s ' "$n"
    done
}
part_is_there() { # <part>: recorded, and every file the manifest lists for it is there
    if [ "$1" = programs ]; then
        [ -z "$(programs_missing)" ]
        return
    fi
    [ -n "$(part_line "$1")" ] || return 1
    part_sums "$1" | while read -r word hash f; do
        [ -f "$cache/$f" ] || refuse "the manifest lists $f, which is not in $cache." \
            "Remove that folder and build again"
    done || exit 1
}
fresh_folder() { # <part>: its folder of the cache must not be there half made
    d=$cache/$(part_folder "$1")
    [ ! -e "$d" ] || refuse "$d is there and the manifest does not record the $1: $stopped"
    [ ! -e "$d.part" ] || refuse "$d.part is there: $stopped"
}
packages_kind() { # of the edited cache: none, built (from the tree), pins, other-pins
    case $(part_line packages) in
        "") echo none ;;
        "THE PIN'S ($pin)"*)
            # (the pin's, while they are the files the pin's cache holds now)
            pins_manifest=$top/out/cache/$pin/MANIFEST
            if [ -f "$pins_manifest" ] && [ "$(part_sums packages)" = "$(awk '
                    $1 == "sha256" && index($3, "share/") == 1' "$pins_manifest")" ]; then
                echo pins
            else
                echo other-pins
            fi ;;
        "THE PIN'S"*) echo other-pins ;;
        *) echo built ;;
    esac
}

# ---- the copy of the pinned commit ----------------------------------------

copy_source() {
    [ "$edited" = 0 ] || return 0 # (the edited tree was copied when the run began)
    [ ! -d "$src" ] || return 0
    need tar "it unpacks the copy of the pinned commit"
    [ ! -e "$src.part" ] && [ ! -e "$src.tar" ] ||
        refuse "$src.part or $src.tar is there: $stopped"
    say "copying psibase $pin to out/src/ (git archive)"
    mkdir -p "$src.part" || refuse "could not make $src.part"
    git -C "$tree" archive --format=tar -o "$src.tar" "$pin" ||
        refuse "git archive of $pin failed"
    tar -x -f "$src.tar" -C "$src.part" || refuse "could not unpack $src.tar"
    # SAFE: the one archive this run wrote just above, out/src/<commit>.tar;
    # safe_remove takes a plain file of that name below this psinet's out/ only.
    safe_remove file "$src.tar" "$name.tar" || refuse "could not remove $src.tar"
    mv "$src.part" "$src" || refuse "could not make $src"
}

# ---- the copy of the edited tree ------------------------------------------
#
# out/src/edited.lists/ holds what git said of the tree: `copied` is what the
# copy holds of the tree after the last run, `state` the state of the tree
# that copy is of (tools/boot.sh holds the cache's manifest to it). What is
# in the copy and in no list was fetched or made there by a build, and is
# left alone.

gitlinks() { # "<commit> <path>" for each git tree the built tree records in itself
    if [ "$edited" = 1 ]; then
        git -C "$tree" ls-files -s -z | tr '\0' '\n' |
            awk -F'\t' '$1 ~ /^160000 / { split($1, a, " "); print a[2], $2 }'
    else
        git -C "$tree" ls-tree -r "$pin" | awk '$1 == "160000" { print $3, $4 }'
    fi
}
sync_edited() {
    need rsync "it copies psibase/ as it stands"
    lists=$top/out/src/edited.lists
    mkdir -p "$src" "$lists" || refuse "could not make $src"
    git -C "$tree" ls-files -co --exclude-standard -z > "$lists/all.z" ||
        refuse "git could not list the files of psibase/"
    # (the lists below are one name a line)
    [ "$(tr -d -c '\n' < "$lists/all.z" | wc -c)" -eq 0 ] ||
        refuse "a file name of psibase/ holds a line break: such a tree is not copied"
    tr '\0' '\n' < "$lists/all.z" | LC_ALL=C sort -u > "$lists/all"
    # Not copied: a tracked file that is gone from disk, and a git tree inside
    # the tree (git lists one as a folder).
    {
        git -C "$tree" ls-files -d -z | tr '\0' '\n'
        gitlinks | sed 's/^[^ ]* //'
        grep '/$' "$lists/all"
    } | LC_ALL=C sort -u > "$lists/not"
    LC_ALL=C comm -23 "$lists/all" "$lists/not" > "$lists/new"
    grep '/$' "$lists/all" | while IFS= read -r f; do
        say "note: psibase/$f is a git tree of its own: it is not copied, so not built"
    done
    gitlinks | while read -r commit path; do
        [ -e "$tree/$path/.git" ] || continue
        has=$(git -C "$tree/$path" rev-parse HEAD 2> /dev/null)
        [ "$has" = "$commit" ] || say "note: psibase/$path is checked out at $has; the" \
            "tree records $commit, and that is what is built"
    done
    # What an earlier copy took from the tree and the tree no longer has.
    # SAFE: one file of the copy at a time, named by the list this script wrote;
    # safe_remove takes a plain file below this psinet's out/, and no link.
    # (rmdir takes an empty folder only, and the name holds no ".." and no /
    # at its beginning, so it stays inside the copy.)
    if [ -f "$lists/copied" ]; then
        LC_ALL=C comm -23 "$lists/copied" "$lists/new" | while IFS= read -r f; do
            [ -n "$f" ] || continue
            case /$f/ in
                //* | */../*)
                    echo "build: REFUSED: '$f' is not the name of a file inside the copy" >&2
                    exit 1 ;;
            esac
            if [ -e "$src/$f" ] || [ -L "$src/$f" ]; then
                safe_remove file "$src/$f" "$(basename "$f")" || exit 1
            fi
            (cd "$src" && rmdir -p "$(dirname "$f")" 2> /dev/null)
        done || refuse "the copy holds what the tree no longer has, and it was not removed:" \
            "what was said above says which. Look at it, and remove it by hand"
    fi
    tr '\n' '\0' < "$lists/new" > "$lists/new.z"
    # -c: by content, so that the copy is the tree byte for byte whatever the
    # files' times say; -t: a file that is copied keeps its time.
    rsync -lptc --from0 --files-from="$lists/new.z" "$tree/" "$src/" ||
        refuse "rsync could not copy psibase/ to $src"
    mv "$lists/new" "$lists/copied" || refuse "could not write $lists/copied"

    # The state of the tree: the commit, the git trees it records, and each
    # file that differs from the commit, as the copy now has it.
    {
        git -C "$tree" diff --name-only -z --no-ext-diff --no-renames \
            --ignore-submodules=all HEAD
        git -C "$tree" ls-files -o --exclude-standard -z
    } | tr '\0' '\n' | grep -v '/$' | LC_ALL=C sort -u > "$lists/differ"
    differs=$(grep -c . "$lists/differ")
    state=$({
        echo "commit $at"
        echo "differs $differs"
        gitlinks | while read -r commit path; do echo "module $commit  $path"; done
        while IFS= read -r f; do
            [ -n "$f" ] || continue
            if [ -L "$src/$f" ]; then
                echo "differ link:$(readlink "$src/$f")  $f"
            elif [ -f "$src/$f" ]; then
                echo "differ $(sum "$src/$f")  $f"
            else
                echo "differ removed  $f"
            fi
        done < "$lists/differ"
    })
    echo "$state" > "$lists/state" || refuse "could not write $lists/state"
    say "EDITED: psibase/ as it stands, at $at; files that differ from that commit: $differs"
    sed -n '1,5p' "$lists/differ" | while IFS= read -r f; do say "    $f"; done
    [ "$differs" -le 5 ] || say "    ... (out/src/edited.lists/differ names them all)"
}
manifest_state() { # the state the manifest was written for
    [ ! -f "$manifest" ] || awk '$1 == "commit" || $1 == "differs" || $1 == "module" ||
        $1 == "differ"' "$manifest"
}

# ---- what git does not carry ----------------------------------------------

fetch_commit() { # <folder> <repository> <commit>: a clean checkout of the one commit
    [ -e "$1/.git" ] || git -c init.defaultBranch=main init -q "$1" ||
        refuse "could not make a git tree at $1"
    git -C "$1" fetch -q --depth 1 --no-tags "$2" "$3" &&
        git -C "$1" -c advice.detachedHead=false checkout -q --detach FETCH_HEAD ||
        refuse "could not fetch $3 from $2"
    has=$(git -C "$1" rev-parse HEAD)
    [ "$has" = "$3" ] || refuse "fetched $2 at $has, not at $3"
}
# A checkout made here earlier that is at another commit than is asked for
# now: only the edited tree can ask for another one. It is moved when it is
# clean, and refused when somebody changed it.
move_checkout() { # <folder> <repository> <commit> <what it is>
    [ "$edited" = 1 ] || refuse "$1 is not at $3, the commit the pin has for $4"
    [ -z "$(git -C "$1" status --porcelain)" ] ||
        refuse "$1 holds changes of its own, and the tree now has $4 at $3." \
            "Remove that folder and run again"
    say "fetching $4 $3 from $2 (the tree names another commit than before)"
    fetch_commit "$1" "$2" "$3"
}

# external/<name> of the copy, as the tree's CMake fetches it: from the
# repository and at the commit that cmake/PsibaseDependencies.cmake declares.
# It is left a clean checkout of that commit, which that CMake takes as it is.
fetch_external() { # <name>
    dir=$src/external/$1
    file=cmake/PsibaseDependencies.cmake
    declared=$(awk -v d="FetchContent_Declare($1" '
        $1 == d { on = 1; next }
        on && $1 == "GIT_REPOSITORY" { repo = $2 }
        on && $1 == "GIT_TAG" { tag = $2 }
        on && /\)[ \t]*$/ { print repo, tag; exit }' "$src/$file")
    repo=${declared% *}
    tag=${declared#* }
    case $repo in
        https://*) ;;
        *) refuse "$file of the tree declares no repository for $1" ;;
    esac
    case $tag in
        "" | *[!0-9a-f]*) refuse "$file of the tree declares no commit for $1" ;;
    esac
    if [ -e "$dir/.git" ]; then
        has=$(git -C "$dir" rev-parse HEAD) || refuse "$dir is not a git tree"
        [ "$has" = "$tag" ] || move_checkout "$dir" "$repo" "$tag" "$1"
        return 0
    fi
    [ ! -e "$dir" ] && [ ! -e "$dir.part" ] ||
        refuse "$dir or $dir.part is there and is no checkout: $stopped"
    # An offline page seed supplies objects only. The commit is still the pin's.
    [ -z "$local_psio" ] || repo=$local_psio
    say "fetching $1 $tag from $repo"
    fetch_commit "$dir.part" "$repo" "$tag"
    mv "$dir.part" "$dir" || refuse "could not make $dir"
}

# The git submodules of the tree (its build takes Catch2 and rapidjson from
# them). The copy has an empty folder for each, or none; it is filled from
# the repository .gitmodules names, at the commit the tree records.
fetch_submodules() {
    gitlinks | while read -r commit path; do
        dir=$src/$path
        key=$(git config -f "$src/.gitmodules" --get-regexp '^submodule\..*\.path$' |
            awk -v p="$path" '$2 == p { sub(/\.path$/, "", $1); print $1; exit }')
        url=$(git config -f "$src/.gitmodules" --get "$key.url") ||
            refuse ".gitmodules of the tree names no repository for $path"
        if [ -e "$dir/.git" ]; then
            [ "$(git -C "$dir" rev-parse -q --verify HEAD)" = "$commit" ] ||
                move_checkout "$dir" "$url" "$commit" "$path"
            continue
        fi
        say "fetching $path $commit from $url"
        fetch_commit "$dir" "$url" "$commit"
    done || exit 1
}

# ---- the programs ---------------------------------------------------------

build_program() { # <program>: cargo leaves it in the target folder; its path is said
    case $1 in
        psinoder*)
            (cd "$src" && $cargo build -r --locked --manifest-path rust/node/Cargo.toml \
                --target-dir "$target/rust-node" -p psinode --bin "$1") || return 1
            built=$target/rust-node/release/$1 ;;
        *)
            (cd "$src" && $cargo build -r --locked --manifest-path rust/Cargo.toml \
                --target-dir "$target/rust" --bin "$1") || return 1
            built=$target/rust/release/$1 ;;
    esac
}
programs() {
    if [ -n "$programs_from" ]; then
        programs_taken
        return 0
    fi
    missing=$(programs_missing)
    if [ -z "$missing" ]; then
        say "programs: in the cache ($(part_line programs))"
        return 0
    fi
    had=$(part_line programs)
    [ -z "$had" ] || say "programs: the cache holds some of them. To build: $missing"
    if [ -z "${PSINET_CARGO:-}" ] && [ -f "$top/local.env" ]; then
        PSINET_CARGO=$(awk 'index($0, "PSINET_CARGO=") == 1 {
            print substr($0, 14); exit }' "$top/local.env")
        [ -z "$PSINET_CARGO" ] || say "programs: cargo is '$PSINET_CARGO' (local.env)"
    fi
    cargo=${PSINET_CARGO:-cargo${channel:+ +$channel}}
    need "${cargo%% *}" "it builds the programs"
    version=$($cargo --version) ||
        refuse "'$cargo --version' failed: is that toolchain installed?"
    copy_source
    fetch_external psio
    for n in $missing; do
        say "programs: building $n with $cargo ($version)"
        build_program "$n" || refuse "the build of $n failed"
        [ -x "$built" ] || refuse "cargo left no $built"
        place=$cache/$(program_place "$n")
        mkdir -p "$(dirname "$place")" && cp "$built" "$place.part" &&
            mv "$place.part" "$place" || refuse "could not put $n in $cache"
    done
    how="built here ($machine, $today) from $of by: $cargo build -r --locked [$version]"
    if [ -n "$had" ]; then
        record programs "$had; THEN ${missing}$how"
    else
        record programs "$how"
    fi
    say "programs: built and put in the cache"
}

# The programs, TAKEN from a build made elsewhere at a commit the caller
# names: the two a boot needs, and each of the others the folder has. The
# top of this file says what is checked and what is the caller's word.
needed_names="psinoder psibase"
their_place() { # <program>: where the folder $from_dir has it, or nothing
    for their_one in "$(program_place "$1")" "bin/$1"; do
        if [ -f "$from_dir/$their_one" ] && [ -x "$from_dir/$their_one" ]; then
            echo "$their_one"
            return 0
        fi
    done
}
programs_taken() {
    if [ -n "$(part_line programs)" ]; then
        say "programs: in the cache ($(part_line programs))"
        say "programs: nothing was taken from $programs_from"
        return 0
    fi
    fresh_folder programs
    from_dir=$(cd "$programs_from" 2> /dev/null && pwd -P) || refuse "no folder at $programs_from"
    case $programs_at in
        "" | *[!0-9a-f]*) refuse "'$programs_at' is not a commit's whole name" ;;
    esac
    [ ${#programs_at} -eq 40 ] || refuse "'$programs_at' is not a commit's whole name"
    git -C "$tree" cat-file -e "$programs_at^{commit}" 2> /dev/null ||
        refuse "psibase/ has no commit $programs_at"
    differ=
    if [ "$programs_at" != "$pin" ]; then
        git -C "$tree" merge-base --is-ancestor "$programs_at" "$pin" ||
            refuse "$programs_at is not a commit the pin ($pin) descends from"
        differ=$(git -C "$tree" diff --name-only "$programs_at" "$pin") ||
            refuse "git did not compare $programs_at with the pin"
    fi
    for n in $needed_names; do
        [ -n "$(their_place "$n")" ] ||
            refuse "$from_dir holds no program $(program_place "$n") or bin/$n"
    done
    taken_names=
    left_names=
    for n in $program_names; do
        if [ -n "$(their_place "$n")" ]; then
            taken_names="$taken_names $n"
        else
            left_names="$left_names $n"
        fi
    done
    taken_names=${taken_names# }
    left_names=${left_names# }
    # (the terminal client's own sources count only where it is taken)
    case " $taken_names " in
        *" psicl "*) own_of_client=0 ;;
        *) own_of_client=1 ;;
    esac
    theirs=$(echo "$differ" | awk -v skip="$own_of_client" '
        skip == 1 && /^rust\/psicl\// { next }
        /^rust\// || /^external\// || $0 == "cmake/PsibaseDependencies.cmake"')
    if [ -n "$theirs" ]; then
        echo "$theirs" | sed 's/^/build:     /' >&2
        refuse "the pin differs from $programs_at in the files above: sources of the" \
            "programs, or what names them. Nothing was taken"
    fi
    noted=
    if [ -f "$from_dir/BUILT-FROM" ]; then
        grep -q -F "$programs_at" "$from_dir/BUILT-FROM" ||
            refuse "$from_dir/BUILT-FROM does not name $programs_at. Nothing was taken"
        noted="; the folder's own BUILT-FROM names that commit"
    fi
    # (every file is held to the list before one is copied)
    for n in $taken_names; do
        [ -f "$from_dir/SHA256SUMS" ] || break
        theirs=$(their_place "$n")
        want=$(listed "$from_dir/SHA256SUMS" "$theirs")
        [ -n "$want" ] && [ "$want" = "$(sum "$from_dir/$theirs")" ] ||
            refuse "$from_dir/$theirs is not the file the folder's SHA256SUMS lists" \
                "(it says '$want'). Nothing was taken"
    done
    for n in $taken_names; do
        theirs=$(their_place "$n")
        place=$(program_place "$n")
        mkdir -p "$(dirname "$cache/rust.part/${place#rust/}")" &&
            cp "$from_dir/$theirs" "$cache/rust.part/${place#rust/}" &&
            cmp -s "$from_dir/$theirs" "$cache/rust.part/${place#rust/}" ||
            refuse "could not copy $n to $cache/rust.part"
    done
    [ ! -f "$from_dir/SHA256SUMS" ] || noted="$noted; each file held to the folder's SHA256SUMS"
    mv "$cache/rust.part" "$cache/rust" || refuse "could not make $cache/rust"
    count=0
    [ -z "$differ" ] || {
        count=$(echo "$differ" | wc -l | tr -d ' ')
        say "programs: $count files of the pin differ from $programs_at, none of them a" \
            "source of the programs taken:"
        echo "$differ" | sed 's/^/build:     /'
    }
    none_under="none under rust/ or external/"
    [ "$own_of_client" = 0 ] || none_under="none under rust/ but the terminal client's"
    record programs "TAKEN, not built here: $taken_names, from $from_dir, a build for" \
        "$machine made, BY THE CALLER'S WORD, at $programs_at$noted; $count" \
        "files of the pin differ from that commit, $none_under"
    say "programs: taken from $from_dir and put in the cache: $taken_names"
    [ -z "$left_names" ] || say "programs: NOT IN THAT FOLDER, so not taken: $left_names." \
        "To build: sh tools/build.sh programs"
    copy_source
    fetch_external psio
}

# ---- the packages ---------------------------------------------------------

index_names() { # <index.json>: "<file> <sha256>" for each package it names
    awk '{ s = $0
        while (match(s, /"file":"[^"]*","sha256":"[0-9a-f]*"/)) {
            e = substr(s, RSTART, RLENGTH); s = substr(s, RSTART + RLENGTH)
            split(e, a, "\""); print a[4], a[8] } }' "$1"
}
check_index() { # <folder>: its index.json names packages, and nothing else
    names=$(index_names "$1/share/psibase/packages/index.json")
    [ -n "$names" ] || refuse "$1/share/psibase/packages/index.json names no package"
    echo "$names" | while read -r file hash; do
        case $file in
            */* | .* | "") exit 1 ;;
            *.psi) ;;
            *) exit 1 ;;
        esac
    done || refuse "index.json of $1 names a file that is no package"
}
set_files() { # <folder>: "<path> <sha256 index.json gives, or ->" for each file taken
    echo "share/psibase/config.in -"
    echo "share/psibase/packages/index.json -"
    index_names "$1/share/psibase/packages/index.json" | while read -r file hash; do
        echo "share/psibase/packages/$file $hash"
    done
}
put_set() { # <folder>: copies what is taken to $cache/share.part
    mkdir -p "$cache/share.part/psibase/packages" ||
        refuse "could not make $cache/share.part"
    set_files "$1" | while read -r path hash; do
        cp "$1/$path" "$cache/share.part/${path#share/}" || exit 1
    done || refuse "could not copy the set of $1 to $cache/share.part"
}
listed() { # <sums file> <path>: the sha256 the list gives for the path
    awk -v f="$2" '{ p = $2; sub(/^\*/, "", p); sub(/^\.\//, "", p)
        if (p == f) { print $1; exit } }' "$1"
}

packages_from() { # <folder>: a set built elsewhere from the same commit
    set_dir=$(cd "$1" 2> /dev/null && pwd -P) || refuse "no folder at $1"
    for f in BUILT-FROM SHA256SUMS share/psibase/config.in \
            share/psibase/packages/index.json; do
        [ -f "$set_dir/$f" ] || refuse "$set_dir has no $f. A set that is taken holds" \
            "share/psibase/packages, share/psibase/config.in, SHA256SUMS and BUILT-FROM" \
            "(one line: the commit it was built from)"
    done
    from=$(head -n 1 "$set_dir/BUILT-FROM" | tr -d ' \t\r')
    built_at="this commit"
    if [ "$from" != "$pin" ]; then
        case $from in ""|*[!0-9a-f]*) from_tree= ;;
            *) from_tree=$(git -C "$tree" rev-parse -q --verify "$from^{tree}" 2> /dev/null) ;;
        esac
        held="whose tree is this commit's"
        if [ -z "$from_tree" ]; then
            from_tree=$(awk '$1 == "tree" && NF == 2 { print $2; exit }' "$set_dir/BUILT-FROM")
            held="a commit psibase/ does not hold, whose tree the set gives as this commit's"
        fi
        [ ${#from} = 40 ] && [ -n "$from_tree" ] &&
            [ "$from_tree" = "$(git -C "$tree" rev-parse "$pin^{tree}")" ] ||
            refuse "the set of $set_dir says it was built from '$from';" \
                "the pin is $pin, and neither psibase/ nor the set's own tree line gives" \
                "that commit the pin's tree. Nothing of two trees is mixed: nothing was taken"
        built_at="$from, $held ($from_tree)"
    fi
    check_index "$set_dir"
    sums=$set_dir/SHA256SUMS
    bad=$(set_files "$set_dir" | while read -r path indexed; do
        if [ ! -f "$set_dir/$path" ]; then
            echo "MISSING   $path"
            continue
        fi
        want=$(listed "$sums" "$path")
        got=$(sum "$set_dir/$path")
        if [ -z "$want" ]; then
            echo "NOT LISTED   $path  (SHA256SUMS does not name it)"
        elif [ "$got" != "$want" ]; then
            echo "DIFFERS   $path  (SHA256SUMS says $want, the file has $got)"
        elif [ "$indexed" != - ] && [ "$indexed" != "$got" ]; then
            echo "DIFFERS   $path  (index.json says $indexed, the file has $got)"
        fi
    done)
    [ -z "$bad" ] || {
        echo "$bad" >&2
        refuse "the set of $set_dir is not what its own lists say. Nothing was taken"
    }
    put_set "$set_dir"
    set_files "$set_dir" | while read -r path indexed; do
        [ "$(sum "$cache/share.part/${path#share/}")" = "$(listed "$sums" "$path")" ] ||
            exit 1
    done || refuse "a copy in $cache/share.part is not the file SHA256SUMS lists." \
        "Remove that folder and run again"
    mv "$cache/share.part" "$cache/share" || refuse "could not make $cache/share"
    n=$(($(set_files "$set_dir" | wc -l) - 2))
    record packages "TAKEN, not built here: $n packages of a set built elsewhere from" \
        "$built_at, each file held to the set's own SHA256SUMS (sha256 $(sum "$sums"));" \
        "from $set_dir"
    say "packages: taken from $set_dir and put in the cache"
}

# The packages of the pin's cache, unchanged, into the edited cache: for an
# edit that is in the programs alone. Each file is held to the pin's manifest.
packages_from_pin() {
    pins=$top/out/cache/$pin
    [ -f "$pins/MANIFEST" ] || refuse "there is no cache of the pin ($pin) to take the" \
        "packages from. First: sh tools/build.sh"
    theirs=$(awk '$1 == "packages" { sub(/^[^ ]+ /, ""); print; exit }' "$pins/MANIFEST")
    [ -n "$theirs" ] || refuse "the cache of the pin holds no packages. First: sh tools/build.sh"
    mkdir -p "$cache/share.part" || refuse "could not make $cache/share.part"
    awk '$1 == "sha256" && index($3, "share/") == 1 { print $2, $3 }' "$pins/MANIFEST" |
        while read -r want path; do
            to=$cache/share.part/${path#share/}
            mkdir -p "$(dirname "$to")" && cp "$pins/$path" "$to" &&
                [ "$(sum "$to")" = "$want" ] || exit 1
        done || {
            # SAFE: share.part is the half-made folder this run made just above;
            # safe_remove takes only a real folder of that name below this out/.
            safe_remove folder "$cache/share.part" share.part
            refuse "a file of the pin's cache is not what its manifest says" \
                "(sh tools/check-outputs.sh names it). Nothing was taken"
        }
    mv "$cache/share.part" "$cache/share" || refuse "could not make $cache/share"
    record packages "THE PIN'S ($pin), not built from the edited tree: the edit is not in" \
        "them. Taken unchanged from the cache of the pin, which says of them: $theirs"
    say "packages: THE PIN'S, taken unchanged from the cache of $pin: the edit is not in them"
}

# What psibase's CMake files look for, or run by name, to build the packages
# (read at becb3265e6: CMakeLists.txt, web-apps.cmake, wasm/CMakeLists.txt,
# native/CMakeLists.txt, cmake/PsibaseDependencies.cmake). Libraries are not
# looked for here: CMake does that itself (Boost 1.72 or newer with
# program_options, among others) and says what it does not find.
check_package_tools() {
    missing=
    miss() { missing="$missing
  - $*"; }
    if have cmake; then
        v=$(cmake --version | awk 'NR == 1 { print $3 }')
        major=${v%%.*}
        minor=${v#*.}
        minor=${minor%%.*}
        [ "$major" -gt 3 ] || { [ "$major" -eq 3 ] && [ "$minor" -ge 20 ]; } ||
            miss "cmake 3.20 or newer: the one on PATH is $v"
    else
        miss "cmake, 3.20 or newer: psibase's build system"
    fi
    have make || miss "make: psibase's build runs it for the wasm libraries"
    have "${CXX:-c++}" ||
        miss "a C++ compiler (c++, or the one CXX names): CMake asks for one"
    have cargo || miss "cargo${channel:+ (the compiler of record is Rust $channel)}:" \
        "psibase's build runs it by that name"
    for t in bash python3 perl tar zstd; do
        have "$t" || miss "$t: psibase's build runs it"
    done
    if have node; then
        v=$(node --version)
        major=${v#v}
        major=${major%%.*}
        [ "$major" -le 24 ] || miss "node 24 or older first on PATH: the one there is" \
            "$v, which psibase's build refuses"
    else
        miss "node, 24 or older: the pages are built with it"
    fi
    have npm || miss "npm: psio's JavaScript is built with it"
    have yarn || miss "yarn: the pages are built with it"
    if have wasm-opt; then
        v=$(wasm-opt --version |
            awk '{ for (i = 1; i < NF; i++) if ($i == "version") { print $(i + 1); exit } }')
        [ "${v:-0}" -ge 133 ] 2> /dev/null || miss "wasm-opt of binaryen 133 or newer" \
            "first on PATH: the one there says version ${v:-unknown}"
    else
        miss "wasm-opt (binaryen 133 or newer): every service is passed through it"
    fi
    if [ -n "${WASI_SDK_PREFIX:-}" ]; then
        [ -x "$WASI_SDK_PREFIX/bin/clang" ] || miss "a wasi-sdk (29 or newer) at" \
            "WASI_SDK_PREFIX: $WASI_SDK_PREFIX has no bin/clang"
    elif [ "$(uname -s)" != Linux ]; then
        miss "WASI_SDK_PREFIX, naming the folder of a wasi-sdk 29 or newer:" \
            "only on Linux does psibase's build fetch one itself"
    fi
    [ -z "$missing" ] || {
        echo "build: this machine cannot build the packages. Missing:$missing" >&2
        if [ "$edited" = 1 ]; then
            echo "build: without them: 'build.sh --edited programs' builds the" >&2
            echo "build: programs alone, and 'build.sh --edited --packages-from-pin' takes" >&2
            echo "build: the pin's packages unchanged beside them (right for an edit that" >&2
            echo "build: is in the programs alone)." >&2
        else
            echo "build: without them: 'build.sh programs' builds the programs" >&2
            echo "build: alone, and 'build.sh --packages-from <folder>' takes a package" >&2
            echo "build: set that was built elsewhere from this commit." >&2
        fi
        refuse "nothing was built"
    }
}

# psibase's build of one target, in the copy and the build folder beside it.
cmake_build() { # <target>
    copy_source
    fetch_external psio
    fetch_submodules
    # psibase's build starts cargo by name, with the machine's default
    # compiler unless RUSTUP_TOOLCHAIN names one: it is told the tree's.
    [ -z "$channel" ] || export RUSTUP_TOOLCHAIN="${RUSTUP_TOOLCHAIN:-$channel}"
    rust=${RUSTUP_TOOLCHAIN:-default}
    generator=
    # (a build folder that is configured keeps the generator it has)
    [ -f "$build/CMakeCache.txt" ] || ! have ninja || generator="-G Ninja"
    say "packages: configuring psibase's build in out/build/$name (cmake)"
    cmake -S "$src" -B "$build" $generator -DCMAKE_BUILD_TYPE=Release \
        ${PSINET_CMAKE_ARGS:-} ||
        refuse "cmake could not configure psibase's build: its last lines say why"
    say "packages: building the target $1"
    cmake --build "$build" --target "$1" ${PSINET_JOBS:+--parallel "$PSINET_JOBS"} ||
        refuse "psibase's build of the target $1 failed"
}

packages_build() {
    cmake_build package-index
    [ -f "$build/share/psibase/config.in" ] &&
        [ -f "$build/share/psibase/packages/index.json" ] ||
        refuse "psibase's build left no config.in or no index.json in $build/share/psibase"
    check_index "$build"
    put_set "$build"
    mv "$cache/share.part" "$cache/share" || refuse "could not make $cache/share"
    n=$(($(set_files "$build" | wc -l) - 2))
    record packages "built here ($machine, $today) from $of: $n packages by psibase's own" \
        "build, target package-index [$(cmake --version | head -n 1), Rust $rust]"
    say "packages: built and put in the cache"
}

packages() {
    if part_is_there packages; then
        say "packages: in the cache ($(part_line packages))"
        [ -z "$set_from" ] || say "packages: nothing was taken from $set_from"
        return 0
    fi
    fresh_folder packages
    if [ -n "$set_from" ]; then
        packages_from "$set_from"
    elif [ "$from_pin" = 1 ]; then
        packages_from_pin
    else
        packages_build
    fi
}

# ---- the run --------------------------------------------------------------

if [ "$page_sources" = 1 ]; then
    copy_source
    fetch_external psio
    exit 0
fi

summary() {
    if [ "$edited" = 1 ]; then
        say "the cache of the EDITED tree: $cache"
    else
        say "the cache of $pin: $cache"
    fi
    whole=1
    for p in programs packages; do
        line=$(part_line "$p")
        lacks=$(programs_missing)
        if [ "$p" = programs ] && [ -n "$line" ] && [ -n "$lacks" ]; then
            line="LACKS ${lacks% }: $line"
            whole=0
        fi
        [ -n "$line" ] || whole=0
        say "  $p: ${line:-NOT THERE}"
    done
    if [ "$whole" = 0 ]; then
        say "the cache is NOT whole: a boot needs both parts, with the node and the tool" \
            "(without the terminal client it does not ask its third question); an image" \
            "needs all the programs"
    elif [ "$edited" = 1 ]; then
        say "the cache is whole. To boot a chain from it: sh tools/boot.sh --edited <set>"
    else
        say "the platform cache is whole. For psinet: python3 -I tools/playground.py build"
    fi
}

if [ "$edited" = 1 ]; then
    sync_edited
    stale=0
    [ "$(manifest_state)" = "$state" ] || stale=1
    if [ "$(packages_kind)" = other-pins ]; then
        forget packages
        say "packages: taken out of the edited cache: they are not what the pin's cache holds"
    fi
    # The packages part is of the kind that is asked for, or it is made again.
    kind=$(packages_kind)
    remake=0
    if [ "$do_packages" = 1 ]; then
        [ "$kind$from_pin" != pins0 ] && [ "$kind$from_pin" != built1 ] || remake=1
    fi
    if [ "$stale" = 0 ] && [ "$remake" = 0 ] && [ -z "$one_target" ] &&
            { [ "$do_programs" = 0 ] || part_is_there programs; } &&
            { [ "$do_packages" = 0 ] || part_is_there packages; }; then
        say "nothing to do: psibase/ is byte for byte what the edited cache was built from"
        summary
        exit 0
    fi
    # The tools first: nothing is taken out of the cache when a later step
    # would stop.
    if [ -n "$one_target" ] || { [ "$do_packages" = 1 ] && [ "$from_pin" = 0 ] &&
            { [ "$stale" = 1 ] || [ "$remake" = 1 ] || [ "$kind" = none ]; }; }; then
        check_package_tools
    fi
    if [ "$stale" = 1 ]; then
        for p in programs packages; do
            [ -n "$(part_line "$p")" ] || [ -e "$cache/$(part_folder "$p")" ] || continue
            # (the pin's packages are of no state of the tree: they stay)
            [ "$p$kind$remake" != packagespins0 ] || continue
            forget "$p"
            say "$p: taken out of the edited cache: of an earlier state of the tree"
        done
        # The manifest is of the tree as it is now, whatever is built below.
        { [ ! -f "$manifest" ] || awk '$1 == "programs" || $1 == "packages" ||
            $1 == "sha256"' "$manifest"; } | write_manifest || exit 1
    elif [ "$remake" = 1 ]; then
        forget packages
        say "packages: taken out of the edited cache: the other kind is asked for"
    fi
elif part_is_there programs && part_is_there packages && [ -z "$one_target" ]; then
    say "both parts are in the cache: nothing to do"
    summary
    exit 0
elif [ -n "$one_target" ] ||
        { [ "$do_packages" = 1 ] && [ -z "$set_from" ] && ! part_is_there packages; }; then
    # The tools first: nothing long is started when a later step would stop.
    check_package_tools
fi
if [ -n "$one_target" ]; then
    cmake_build "$one_target"
    say "the target $one_target is built in $build. Nothing was put in the cache"
    exit 0
fi
[ "$do_programs" = 0 ] || programs
[ "$do_packages" = 0 ] || packages
summary

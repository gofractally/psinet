#!/bin/sh
# Builds what a boot needs from the pinned psibase into the cache of the pin.
#
#   tools/build.sh
#
# The cache is one folder for each pinned commit, laid out as psibase's own
# build directory is (which is where psibase's boot script looks):
#
#   out/cache/<pinned commit>/
#       rust/rust-node-target/release/psinode-rs    the node program
#       rust/release/psibase                        the `psibase` tool
#       MANIFEST                                    the commit, what built
#                                                   each part, a sha256 list
#
# The pin is `[pin] commit` of psibase.lock, and the submodule psibase/ has
# to be at it. A part the manifest records is not built again.
#
# NOTHING IS WRITTEN IN psibase/. The build runs on a copy of the pinned
# commit, out/src/<commit>/, made with `git archive`: the files of the commit
# and nothing else. An edit made in place in psibase/ is therefore not built,
# and the copy is no checkout that anybody could commit in. Cargo's target
# folders are out/target/<commit>/, beside the copy and not inside it.
#
# THE PROGRAMS are built with cargo, with the two lock files of the pinned
# tree (--locked):
#   the node program   the package psinode of the workspace rust/node, as
#                      psibase installs it: without the feature
#                      psinode/crash-points, by which psibase's own tests
#                      make a node fail at a chosen place
#   the tool           the program psibase of the workspace rust/
# Both workspaces name the crate psio by a path inside the tree,
# external/psio, which git does not carry: psibase's CMake fetches it there
# at the commit cmake/PsibaseDependencies.cmake names. The same is done here,
# into the copy, from the repository and at the commit that file names.
#
# PSINET_CARGO names the cargo command. The default is `cargo +<channel>`,
# with the channel the pinned tree names as its compiler of record
# (packages/rust-toolchain.toml). To keep cargo off the network:
# PSINET_CARGO="cargo +<channel> --offline".
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
say() { echo "build: $*"; }
refuse() { echo "build: REFUSED: $*" >&2; exit 1; }
need() { command -v "$1" > /dev/null 2>&1 || refuse "the tool '$1' is not on PATH ($2)"; }

[ $# -eq 0 ] || refuse "usage: build.sh"

# ---- the pin --------------------------------------------------------------

lock=$top/psibase.lock
[ -f "$lock" ] || refuse "no lock file at $lock"
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
[ ${#pin} -eq 40 ] || refuse "the pinned commit of $lock is not a whole commit name: $pin"
need git "it reads the pinned commit"
[ -e "$top/psibase/.git" ] ||
    refuse "psibase/ is empty. First: git submodule update --init psibase"
at=$(git -C "$top/psibase" rev-parse HEAD) || refuse "psibase/ is not a git tree"
[ "$at" = "$pin" ] ||
    refuse "psibase/ is at $at; psibase.lock pins $pin. Check the pin out there, or move the pin (README)"
git -C "$top/psibase" diff --quiet HEAD ||
    say "note: psibase/ holds edits that are not in the pin. They are NOT built: the build is of the commit"

cache=$top/out/cache/$pin
src=$top/out/src/$pin
target=$top/out/target/$pin
manifest=$cache/MANIFEST
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) machine=macos-arm64 ;;
    Linux-x86_64) machine=linux-x86_64 ;;
    *) machine=$(uname -s)-$(uname -m) ;;
esac
if command -v sha256sum > /dev/null 2>&1; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi

# ---- the manifest ---------------------------------------------------------
#
# One line for the commit, one for each part that is in the cache (what built
# it), one for each file (`sha256 <hash>  <path>`). It is written again each
# time a part is finished: a part with no line is not in the cache.

part_line() { # <part>: what the manifest says built it, or nothing
    [ ! -f "$manifest" ] || awk -v p="$1" '$1 == p { sub(/^[^ ]+ /, ""); print; exit }' "$manifest"
}
part_folder() { case $1 in programs) echo rust ;; packages) echo share ;; esac; }
record() { # <part> <what built it>
    {
        echo "# The cache of one psibase commit. Written by psinet's tools/build.sh."
        echo "commit $pin"
        for p in programs packages; do
            if [ "$p" = "$1" ]; then
                echo "$p $2"
            elif [ -f "$manifest" ]; then
                awk -v p="$p" '$1 == p' "$manifest"
            fi
        done
        for p in programs packages; do
            if [ "$p" = "$1" ]; then
                (cd "$cache" && find "$(part_folder "$p")" -type f | LC_ALL=C sort) |
                    while read -r f; do echo "sha256 $(sum "$cache/$f")  $f"; done
            elif [ -f "$manifest" ]; then
                awk -v d="$(part_folder "$p")/" '$1 == "sha256" && index($3, d) == 1' "$manifest"
            fi
        done
    } > "$manifest.part" || refuse "could not write $manifest.part"
    mv "$manifest.part" "$manifest" || refuse "could not write $manifest"
}
part_is_there() { # <part>: recorded, and every file the manifest lists for it is there
    [ -n "$(part_line "$1")" ] || return 1
    awk -v d="$(part_folder "$1")/" '$1 == "sha256" && index($3, d) == 1 { print $3 }' "$manifest" |
        while read -r f; do
            [ -f "$cache/$f" ] ||
                refuse "the manifest lists $f, which is not in $cache. Remove that folder and build again"
        done || exit 1
}
fresh_folder() { # <part>: its folder of the cache must not be there half made
    d=$cache/$(part_folder "$1")
    [ ! -e "$d" ] ||
        refuse "$d is there and the manifest does not record the $1: an earlier run was stopped. Remove it and run again"
    [ ! -e "$d.part" ] ||
        refuse "$d.part is there: an earlier run was stopped. Remove it and run again"
}

# ---- the copy of the pinned commit ----------------------------------------

copy_source() {
    [ ! -d "$src" ] || return 0
    need tar "it unpacks the copy of the pinned commit"
    [ ! -e "$src.part" ] && [ ! -e "$src.tar" ] ||
        refuse "$src.part or $src.tar is there: an earlier run was stopped. Remove it and run again"
    say "copying psibase $pin to out/src/ (git archive)"
    mkdir -p "$src.part" || refuse "could not make $src.part"
    git -C "$top/psibase" archive --format=tar -o "$src.tar" "$pin" ||
        refuse "git archive of $pin failed"
    tar -x -f "$src.tar" -C "$src.part" || refuse "could not unpack $src.tar"
    rm "$src.tar"
    mv "$src.part" "$src" || refuse "could not make $src"
}

# external/<name> of the copy, as the pinned tree's CMake fetches it: from the
# repository and at the commit that cmake/PsibaseDependencies.cmake declares.
# It is left a clean checkout of that commit, which that CMake takes as it is.
fetch_external() { # <name>
    dir=$src/external/$1
    declared=$(awk -v d="FetchContent_Declare($1" '
        $1 == d { on = 1; next }
        on && $1 == "GIT_REPOSITORY" { repo = $2 }
        on && $1 == "GIT_TAG" { tag = $2 }
        on && /\)[ \t]*$/ { print repo, tag; exit }' "$src/cmake/PsibaseDependencies.cmake")
    repo=${declared% *}
    tag=${declared#* }
    case $repo in
        https://*) ;;
        *) refuse "cmake/PsibaseDependencies.cmake of the pin declares no repository for $1" ;;
    esac
    case $tag in
        "" | *[!0-9a-f]*) refuse "cmake/PsibaseDependencies.cmake of the pin declares no commit for $1" ;;
    esac
    if [ -e "$dir/.git" ]; then
        has=$(git -C "$dir" rev-parse HEAD) || refuse "$dir is not a git tree"
        [ "$has" = "$tag" ] || refuse "$dir is at $has; the pin declares $1 at $tag"
        return 0
    fi
    [ ! -e "$dir" ] && [ ! -e "$dir.part" ] ||
        refuse "$dir or $dir.part is there and is no checkout: an earlier run was stopped. Remove it and run again"
    say "fetching $1 $tag from $repo"
    git -c init.defaultBranch=main init -q "$dir.part" &&
        git -C "$dir.part" fetch -q --depth 1 --no-tags "$repo" "$tag" &&
        git -C "$dir.part" -c advice.detachedHead=false checkout -q --detach FETCH_HEAD ||
        refuse "could not fetch $1 $tag from $repo"
    has=$(git -C "$dir.part" rev-parse HEAD)
    [ "$has" = "$tag" ] || refuse "fetched $1 at $has, not at $tag"
    mv "$dir.part" "$dir" || refuse "could not make $dir"
}

# ---- the programs ---------------------------------------------------------

programs() {
    if part_is_there programs; then
        say "programs: in the cache ($(part_line programs))"
        return 0
    fi
    fresh_folder programs
    channel=$(git -C "$top/psibase" show "$pin:packages/rust-toolchain.toml" 2> /dev/null |
        awk -F'"' '$1 ~ /^channel/ { print $2; exit }')
    cargo=${PSINET_CARGO:-cargo${channel:+ +$channel}}
    need "${cargo%% *}" "it builds the node program and the psibase tool"
    version=$($cargo --version) || refuse "'$cargo --version' failed: is that toolchain installed?"
    copy_source
    fetch_external psio
    say "programs: building the node program with $cargo ($version)"
    (cd "$src" && $cargo build -r --locked --manifest-path rust/node/Cargo.toml \
        --target-dir "$target/rust-node" -p psinode --bin psinode-rs) ||
        refuse "the build of the node program failed"
    say "programs: building the psibase tool"
    (cd "$src" && $cargo build -r --locked --manifest-path rust/Cargo.toml \
        --target-dir "$target/rust" --bin psibase) ||
        refuse "the build of the psibase tool failed"
    node=$target/rust-node/release/psinode-rs
    tool=$target/rust/release/psibase
    [ -x "$node" ] && [ -x "$tool" ] || refuse "cargo left no $node or no $tool"
    part=$cache/rust.part
    mkdir -p "$part/rust-node-target/release" "$part/release" || refuse "could not make $part"
    cp "$node" "$part/rust-node-target/release/psinode-rs" &&
        cp "$tool" "$part/release/psibase" || refuse "could not copy the programs to $part"
    mv "$part" "$cache/rust" || refuse "could not make $cache/rust"
    record programs "built here ($machine, $(date -u +%Y-%m-%d)) from the pinned sources by: $cargo build -r --locked [$version]"
    say "programs: built and put in the cache"
}

programs
say "the cache of $pin: $cache"
say "  programs: $(part_line programs)"
say "  packages: not there. This script does not make them yet."

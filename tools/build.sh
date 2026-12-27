#!/bin/sh
# Builds what a boot needs from the pinned psibase into the cache of the pin.
#
#   tools/build.sh                            both parts
#   tools/build.sh programs                   the two programs only
#   tools/build.sh packages                   the packages only
#   tools/build.sh --packages-from <folder>   the packages are TAKEN from a
#                                             set built elsewhere (below)
#
# The cache is one folder for each pinned commit, laid out as psibase's own
# build directory is (which is where psibase's boot script looks):
#
#   out/cache/<pinned commit>/
#       rust/rust-node-target/release/psinode-rs    the node program
#       rust/release/psibase                        the `psibase` tool
#       share/psibase/packages/index.json           the package index, and
#       share/psibase/packages/*.psi                each package it names
#       share/psibase/config.in                     read by the node
#       MANIFEST                                    the commit, what built
#                                                   each part, a sha256 list
#
# The pin is `[pin] commit` of psibase.lock, and the submodule psibase/ has
# to be at it. A part the manifest records is not built again; with both
# parts there the command does nothing and says so.
#
# NOTHING IS WRITTEN IN psibase/. The build runs on a copy of the pinned
# commit, out/src/<commit>/, made with `git archive`: the files of the commit
# and nothing else. An edit made in place in psibase/ is therefore not built,
# and the copy is no checkout that anybody could commit in. Cargo's target
# folders are out/target/<commit>/ and the CMake build directory is
# out/build/<commit>/: beside the copy, not inside it.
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
# THE PACKAGES are the wasm services and the pages, built by psibase's own
# build (CMake) in the copy: the target `package-index`, which is index.json
# and every package it names. That build needs many tools; they are looked
# for before anything is started, and each one missing is named.
# THIS STEP WAS WRITTEN FROM A READING OF psibase's CMake files AND HAS NOT
# BEEN RUN: the first run of it on a machine with the tools is its test.
#
# A machine without those tools TAKES the packages instead:
# --packages-from <folder>, a package set built elsewhere FROM THE SAME
# COMMIT. The folder holds
#   share/psibase/packages/     index.json and the packages
#   share/psibase/config.in
#   SHA256SUMS                  made where the set was built (sha256sum)
#   BUILT-FROM                  one line: the commit the set was built from
# The set is refused unless BUILT-FROM is the pin (nothing of two commits is
# ever mixed) and every file that is taken has the sha256 the list gives.
# What is taken: index.json, the packages it names, config.in. The manifest
# records that the part was taken, not built here.
#
# PSINET_CARGO names the cargo command for the programs. The default is
# `cargo +<channel>`, with the channel the pinned tree names as its compiler
# of record (packages/rust-toolchain.toml). To keep cargo off the network:
# PSINET_CARGO="cargo +<channel> --offline".
# PSINET_JOBS, when set, is how many jobs the build of the packages runs.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
say() { echo "build: $*"; }
refuse() { echo "build: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
need() { have "$1" || refuse "the tool '$1' is not on PATH ($2)"; }
stopped="an earlier run was stopped. Remove it and run again"

usage="usage: build.sh [programs | packages] [--packages-from <folder>]"
do_programs=1
do_packages=1
set_from=
while [ $# -gt 0 ]; do
    case $1 in
        programs) do_packages=0 ;;
        packages) do_programs=0 ;;
        --packages-from)
            [ $# -ge 2 ] || refuse "$usage"
            set_from=$2
            shift ;;
        *) refuse "$usage" ;;
    esac
    shift
done
[ "$do_programs" = 1 ] || [ "$do_packages" = 1 ] || refuse "$usage"
[ -z "$set_from" ] || [ "$do_packages" = 1 ] ||
    refuse "--packages-from is for the packages. $usage"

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
[ "$at" = "$pin" ] || refuse "psibase/ is at $at; psibase.lock pins $pin." \
    "Check the pin out there, or move the pin (README)"
git -C "$top/psibase" diff --quiet HEAD || say "note: psibase/ holds edits that are not in" \
    "the pin. They are NOT built: the build is of the commit"

cache=$top/out/cache/$pin
src=$top/out/src/$pin
target=$top/out/target/$pin
manifest=$cache/MANIFEST
channel=$(git -C "$top/psibase" show "$pin:packages/rust-toolchain.toml" 2> /dev/null |
    awk -F'"' '$1 ~ /^channel/ { print $2; exit }')
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) machine=macos-arm64 ;;
    Linux-x86_64) machine=linux-x86_64 ;;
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
# One line for the commit, one for each part that is in the cache (what built
# it), one for each file (`sha256 <hash>  <path>`). It is written again each
# time a part is finished: a part with no line is not in the cache.

part_line() { # <part>: what the manifest says built it, or nothing
    [ ! -f "$manifest" ] ||
        awk -v p="$1" '$1 == p { sub(/^[^ ]+ /, ""); print; exit }' "$manifest"
}
part_folder() { case $1 in programs) echo rust ;; packages) echo share ;; esac; }
part_sums() { # <part>: the manifest's sha256 lines of the part
    awk -v d="$(part_folder "$1")/" '$1 == "sha256" && index($3, d) == 1' "$manifest"
}
record() { # <part> <what built it...>
    recorded=$1
    shift
    {
        echo "# The cache of one psibase commit. Written by psinet's tools/build.sh."
        echo "commit $pin"
        for p in programs packages; do
            if [ "$p" = "$recorded" ]; then
                echo "$p $*"
            elif [ -f "$manifest" ]; then
                awk -v p="$p" '$1 == p' "$manifest"
            fi
        done
        for p in programs packages; do
            if [ "$p" = "$recorded" ]; then
                (cd "$cache" && find "$(part_folder "$p")" -type f | LC_ALL=C sort) |
                    while read -r f; do echo "sha256 $(sum "$cache/$f")  $f"; done
            elif [ -f "$manifest" ]; then
                part_sums "$p"
            fi
        done
    } > "$manifest.part" || refuse "could not write $manifest.part"
    mv "$manifest.part" "$manifest" || refuse "could not write $manifest"
}
part_is_there() { # <part>: recorded, and every file the manifest lists for it is there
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

# ---- the copy of the pinned commit ----------------------------------------

copy_source() {
    [ ! -d "$src" ] || return 0
    need tar "it unpacks the copy of the pinned commit"
    [ ! -e "$src.part" ] && [ ! -e "$src.tar" ] ||
        refuse "$src.part or $src.tar is there: $stopped"
    say "copying psibase $pin to out/src/ (git archive)"
    mkdir -p "$src.part" || refuse "could not make $src.part"
    git -C "$top/psibase" archive --format=tar -o "$src.tar" "$pin" ||
        refuse "git archive of $pin failed"
    tar -x -f "$src.tar" -C "$src.part" || refuse "could not unpack $src.tar"
    rm "$src.tar"
    mv "$src.part" "$src" || refuse "could not make $src"
}

fetch_commit() { # <folder> <repository> <commit>: a clean checkout of the one commit
    git -c init.defaultBranch=main init -q "$1" &&
        git -C "$1" fetch -q --depth 1 --no-tags "$2" "$3" &&
        git -C "$1" -c advice.detachedHead=false checkout -q --detach FETCH_HEAD ||
        refuse "could not fetch $3 from $2"
    has=$(git -C "$1" rev-parse HEAD)
    [ "$has" = "$3" ] || refuse "fetched $2 at $has, not at $3"
}

# external/<name> of the copy, as the pinned tree's CMake fetches it: from the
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
        *) refuse "$file of the pin declares no repository for $1" ;;
    esac
    case $tag in
        "" | *[!0-9a-f]*) refuse "$file of the pin declares no commit for $1" ;;
    esac
    if [ -e "$dir/.git" ]; then
        has=$(git -C "$dir" rev-parse HEAD) || refuse "$dir is not a git tree"
        [ "$has" = "$tag" ] || refuse "$dir is at $has; the pin declares $1 at $tag"
        return 0
    fi
    [ ! -e "$dir" ] && [ ! -e "$dir.part" ] ||
        refuse "$dir or $dir.part is there and is no checkout: $stopped"
    say "fetching $1 $tag from $repo"
    fetch_commit "$dir.part" "$repo" "$tag"
    mv "$dir.part" "$dir" || refuse "could not make $dir"
}

# The git submodules of the pinned commit (its build takes Catch2 and
# rapidjson from them). `git archive` leaves an empty folder for each; it is
# filled from the repository .gitmodules names, at the commit the pin records.
fetch_submodules() {
    git -C "$top/psibase" ls-tree -r "$pin" | awk '$1 == "160000" { print $3, $4 }' |
        while read -r commit path; do
            dir=$src/$path
            if [ -e "$dir/.git" ] &&
                    [ "$(git -C "$dir" rev-parse -q --verify HEAD)" = "$commit" ]; then
                continue
            fi
            key=$(git config -f "$src/.gitmodules" --get-regexp '^submodule\..*\.path$' |
                awk -v p="$path" '$2 == p { sub(/\.path$/, "", $1); print $1; exit }')
            url=$(git config -f "$src/.gitmodules" --get "$key.url") ||
                refuse ".gitmodules of the pin names no repository for $path"
            say "fetching $path $commit from $url"
            fetch_commit "$dir" "$url" "$commit"
        done || exit 1
}

# ---- the programs ---------------------------------------------------------

programs() {
    if part_is_there programs; then
        say "programs: in the cache ($(part_line programs))"
        return 0
    fi
    fresh_folder programs
    cargo=${PSINET_CARGO:-cargo${channel:+ +$channel}}
    need "${cargo%% *}" "it builds the node program and the psibase tool"
    version=$($cargo --version) ||
        refuse "'$cargo --version' failed: is that toolchain installed?"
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
    mkdir -p "$part/rust-node-target/release" "$part/release" ||
        refuse "could not make $part"
    cp "$node" "$part/rust-node-target/release/psinode-rs" &&
        cp "$tool" "$part/release/psibase" || refuse "could not copy the programs to $part"
    mv "$part" "$cache/rust" || refuse "could not make $cache/rust"
    record programs "built here ($machine, $today) from the pinned sources by:" \
        "$cargo build -r --locked [$version]"
    say "programs: built and put in the cache"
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
    [ "$from" = "$pin" ] || refuse "the set of $set_dir says it was built from '$from';" \
        "the pin is $pin. Nothing of two commits is mixed: nothing was taken"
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
        "this commit, each file held to the set's own SHA256SUMS (sha256 $(sum "$sums"));" \
        "from $set_dir"
    say "packages: taken from $set_dir and put in the cache"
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
        echo "build: without them: 'build.sh programs' builds the two programs alone, and" >&2
        echo "build: 'build.sh --packages-from <folder>' takes a package set that was" >&2
        echo "build: built elsewhere from this commit." >&2
        refuse "nothing was built"
    }
}

packages_build() {
    copy_source
    fetch_external psio
    fetch_submodules
    build=$top/out/build/$pin
    # psibase's build starts cargo by name, with the machine's default
    # compiler unless RUSTUP_TOOLCHAIN names one: it is told the pinned tree's.
    [ -z "$channel" ] || export RUSTUP_TOOLCHAIN="${RUSTUP_TOOLCHAIN:-$channel}"
    rust=${RUSTUP_TOOLCHAIN:-default}
    generator=
    ! have ninja || generator="-G Ninja"
    say "packages: configuring psibase's build in out/build/ (cmake)"
    cmake -S "$src" -B "$build" $generator -DCMAKE_BUILD_TYPE=Release ||
        refuse "cmake could not configure psibase's build: its last lines say why"
    say "packages: building the target package-index"
    cmake --build "$build" --target package-index \
        ${PSINET_JOBS:+--parallel "$PSINET_JOBS"} ||
        refuse "psibase's build of the packages failed"
    [ -f "$build/share/psibase/config.in" ] &&
        [ -f "$build/share/psibase/packages/index.json" ] ||
        refuse "psibase's build left no config.in or no index.json in $build/share/psibase"
    check_index "$build"
    put_set "$build"
    mv "$cache/share.part" "$cache/share" || refuse "could not make $cache/share"
    n=$(($(set_files "$build" | wc -l) - 2))
    record packages "built here ($machine, $today): $n packages by psibase's own build," \
        "target package-index [$(cmake --version | head -n 1), Rust $rust]"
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
    else
        packages_build
    fi
}

# ---- the run --------------------------------------------------------------

summary() {
    say "the cache of $pin: $cache"
    whole=1
    for p in programs packages; do
        line=$(part_line "$p")
        [ -n "$line" ] || whole=0
        say "  $p: ${line:-NOT THERE}"
    done
    if [ "$whole" = 1 ]; then
        say "the cache is whole. To boot a chain from it: sh tools/boot.sh <set>"
    else
        say "the cache is NOT whole: a boot needs both parts"
    fi
}

if part_is_there programs && part_is_there packages; then
    say "both parts are in the cache: nothing to do"
    summary
    exit 0
fi
# The tools first: nothing long is started when a later step would stop.
if [ "$do_packages" = 1 ] && [ -z "$set_from" ] && ! part_is_there packages; then
    check_package_tools
fi
[ "$do_programs" = 0 ] || programs
[ "$do_packages" = 0 ] || packages
summary

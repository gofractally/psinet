#!/bin/sh
# Builds the accounts of formula.toml, each into a folder of its own:
# out/accounts/<account>/, the folder a deploy takes (psibase's format of an
# app folder: psibase/packages/user/Ipfs/APP.md).
#
#   tools/accounts.sh                every account of formula.toml, in order
#   tools/accounts.sh <account>...   those accounts, in the order of the formula
#
# THE FORMULA. A table `[[account]]` for each account: `account`, `source`
# (the folder its app is built from) and `pin` (the commit of the repository
# the source is in). Nothing of two commits is mixed: a source under
# psibase/ is built only while its pin, the pin of psibase.lock and the
# commit psibase/ is at are one commit; a source in a submodule of its own
# (apps/<name>) only while the submodule is at its pin, with no edit.
#
# AN APP OF THE PINNED psibase TREE (`source = "psibase/<folder>"`, a folder
# that holds an app.toml) is built by psibase's own app build, the program
# `app-build` of that tree (rust/app-build):
#   app-build plan <project>                       reads the description
#   app-build build <project> <built> <target> <cargo-psibase>
#                                                  compiles its Rust services
#   app-build layout <project> <built> <folder>    makes the folder
# What it is built from is the copy of the pin, out/src/<pin>/, which
# tools/build.sh makes: nothing is written in psibase/. The three programs
# this needs (app-build; cargo-psibase, which compiles a service; psitest-rs,
# the tester, which writes a service's schema) are built once by cargo from
# that copy into out/target/<pin>/, and used from there.
# AN APP'S PAGES are taken where their own build left them in the copy
# (`app-build layout` names the folder it looks in). Where they are not
# there, and the description names the pages' own build (`[pages] build`,
# run in `[pages] source`), that command is run here, in the copy, and no
# other: with the network closed (as the SDK tool below), and through
# PSINET_RUN where that is set. NOTHING IS MADE READY FOR IT. A page of
# psibase's yarn workspace needs, in the copy, the archives yarn.lock names
# (`yarn install --immutable` in the copy's root puts them in .caches/yarn:
# from the network, or from archives that are there already) and the
# workspace's libraries it uses, built (`yarn build` in
# packages/user/CommonApi/common/packages/common-lib). The description
# names neither, and this script does neither: without them the command
# fails, and what it said is shown.
# WHAT THIS SCRIPT DOES NOT DO, and app-build says so when it meets it:
# a part in C++, a client plugin and a terminal view are not compiled by
# `app-build build` at this pin.
#
# AN APP OF ITS OWN REPOSITORY (`source = "apps/<name>"`, a folder that
# holds a pside.json) is built by the SDK tool `psidk`, a file psinet never
# builds: psinet.lock names it and tools/fetch.sh fetches, checks and
# unpacks it. It is built from a copy of the pinned commit, out/src/<name>-
# <pin>/ (git archive): nothing is written in the submodule. The SDK is
# installed from the packs psinet.lock names (`psidk install --offline`,
# with `--sdk units`: the profile such a project's pside.lock names), never
# from the network, into out/sdk-work/, where its caches and scratch are
# too. The tool is another party's program, so it is run
#   - with the network closed and its writes held to out/sdk-work/ and the
#     folder it makes, by the machine's own tool for that (macOS:
#     sandbox-exec). A machine this script knows no such tool for is
#     refused: the SDK is not run there yet;
#   - with the tool's own limits: --sandbox (by its help: 8 GiB of memory,
#     2 GiB of scratch, 600 seconds of processor time), and three jobs at
#     most (-j 3). A lower memory limit of ours (--max-memory 4GiB) stopped
#     the Dev Store's build half way, so the tool's own figure is the one.
#     A build under these limits is a clean one each time: by the tool's
#     help, "Metering bypasses the project cache" (its log says "Cache
#     Clean build" and "disk disabled"). So this script names no folder for
#     the tool's compile cache (PSIDE_CACHE_DIR): nothing would be kept in
#     it. Measured on a Mac of 18 cores, 28 Dec 2026: the Dev Store, two
#     services, a client plugin and pages, 18 seconds each time, the 32
#     files the same bytes from one run to the next.
# Whether the project is one this SDK builds is the tool's to say: what it
# says is passed on, and nothing else is tried.
#
# The folder is made new each time: built as out/accounts/<account>.part,
# and put in place of the one before only when it is whole. Beside it,
# out/accounts/<account>.from says what it was built from and gives the
# sha256 of each file of the folder.
# THIS SCRIPT REMOVES NOTHING. The folder before is moved to
# out/accounts.before/<account>.<time>.<number of the run>, with its .from
# beside it, and stays there until a person looks at it and removes it. A
# script that removes a folder named by a variable removes whatever that
# variable has come to name.
#
# PSINET_CARGO, as in tools/build.sh, is the cargo command that builds the
# three programs. PSINET_RUN, when set, is put in front of the command that
# compiles an app's services (`app-build build ...`, which starts cargo
# itself): a machine whose builds go through a queue of its own names the
# queue there. Both are read from the environment, else from the line
# `NAME=<command>` of the file local.env at the top of psinet (not tracked).
# A machine that names PSINET_CARGO in local.env and no PSINET_RUN is
# refused: the services' compile would start cargo outside its queue.
set -u
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
formula=$top/formula.toml
lock=$top/psibase.lock
say() { echo "accounts: $*"; }
refuse() { echo "accounts: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
need() { have "$1" || refuse "the tool '$1' is not on PATH ($2)"; }
if have sha256sum; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi

[ -f "$formula" ] || refuse "there is no $formula"
need git "it reads the pins"
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
src=$top/out/src/$pin
target=$top/out/target/$pin
out=$top/out/accounts

# A setting: the environment's, else the line NAME=<value> of local.env.
in_file() { # <NAME>
    [ ! -f "$top/local.env" ] || awk -v n="$1=" 'index($0, n) == 1 {
        print substr($0, length(n) + 1); exit }' "$top/local.env"
}
cargo=${PSINET_CARGO:-$(in_file PSINET_CARGO)}
run=${PSINET_RUN:-$(in_file PSINET_RUN)}

# The tables of the formula, a line each: account, source, pin.
tables() {
    awk '
        function out() {
            if (seen) print (account == "" ? "-" : account), (source == "" ? "-" : source),
                (pin == "" ? "-" : pin)
            account = source = pin = ""
        }
        /^\[\[account\]\]/ { out(); seen = 1; next }
        /^\[/ { out(); seen = 0; next }
        seen && /^[a-z]+ *= *"/ {
            key = $1
            value = $0
            sub(/^[a-z]+ *= *"/, "", value)
            sub(/".*$/, "", value)
            if (key == "account") account = value
            if (key == "source") source = value
            if (key == "pin") pin = value
        }
        END { out() }' "$formula"
}

wanted() { # <account>: asked for on the command line, or nothing was asked for
    [ "$asked" = "" ] && return 0
    for one in $asked; do
        [ "$one" = "$1" ] && return 0
    done
    return 1
}

# ---- psibase's own app build ------------------------------------------------

psibase_is_the_pin() {
    [ -e "$top/psibase/.git" ] ||
        refuse "psibase/ is empty. First: git submodule update --init psibase"
    at=$(git -C "$top/psibase" rev-parse HEAD) || refuse "psibase/ is not a git tree"
    [ "$at" = "$pin" ] || refuse "psibase/ is at $at; psibase.lock pins $pin"
    [ -d "$src" ] || refuse "there is no copy of the pin (out/src/$pin)." \
        "First: sh tools/build.sh (it makes the copy and fetches what the tree names)"
}

app_build=$target/app-build/release/app-build
cargo_psibase=$target/rust/release/cargo-psibase
tester=$target/rust-node/release/psitest-rs
tools_ready=0
build_tools() { # the three programs, once: a program that is there is used
    [ "$tools_ready" = 0 ] || return 0
    if [ ! -x "$app_build" ] || [ ! -x "$cargo_psibase" ] || [ ! -x "$tester" ]; then
        if [ -z "$cargo" ]; then
            channel=$(git -C "$top/psibase" show "$pin:packages/rust-toolchain.toml" \
                2> /dev/null | awk -F'"' '$1 ~ /^channel/ { print $2; exit }')
            cargo=cargo${channel:+ +$channel}
        fi
        need "${cargo%% *}" "it builds the programs of the app build"
        say "cargo is '$cargo'"
    fi
    if [ ! -x "$app_build" ]; then
        say "building app-build (rust/app-build of the pin)"
        (cd "$src" && $cargo build -r --locked --manifest-path rust/app-build/Cargo.toml \
            --target-dir "$target/app-build") || refuse "app-build was not built"
    fi
    if [ ! -x "$cargo_psibase" ]; then
        say "building cargo-psibase (the workspace rust/ of the pin)"
        (cd "$src" && $cargo build -r --locked --manifest-path rust/Cargo.toml \
            --target-dir "$target/rust" --bin cargo-psibase) ||
            refuse "cargo-psibase was not built"
    fi
    if [ ! -x "$tester" ]; then
        say "building psitest-rs (the workspace rust/node of the pin)"
        (cd "$src" && $cargo build -r --locked --manifest-path rust/node/Cargo.toml \
            --target-dir "$target/rust-node" -p psitest --bin psitest-rs) ||
            refuse "psitest-rs was not built"
    fi
    for program in "$app_build" "$cargo_psibase" "$tester"; do
        [ -x "$program" ] || refuse "cargo ended well and $program is not there"
    done
    tools_ready=1
}

from_psibase() { # <account> <folder of the tree> <the folder to make>
    psibase_is_the_pin
    project=$src/$2
    [ -f "$project/app.toml" ] ||
        refuse "$1: psibase/$2 holds no app.toml at the pin: psibase's app build reads one"
    build_tools
    # What the description comes to. The manifest the build writes is the
    # last thing `plan` prints: it says the account, and whether there is code.
    plan=$("$app_build" plan "$project") || refuse "$1: app-build read no plan of psibase/$2"
    manifest=$(echo "$plan" | awk 'found { print } /^psibase.json, as the build writes it:$/ {
        found = 1 }')
    [ -n "$manifest" ] || refuse "$1: the plan of psibase/$2 holds no psibase.json"
    echo "$manifest" | grep -F -q "\"account\": \"$1\"" ||
        refuse "$1: the app.toml of psibase/$2 is not of the account $1. It says:" \
            "$(echo "$manifest" | grep -F '"account"')"
    built=$top/out/accounts.built/$1
    if echo "$manifest" | grep -F -q '"code": {'; then
        if [ -z "$run" ] && [ -n "$(in_file PSINET_CARGO)" ]; then
            refuse "local.env names PSINET_CARGO and no PSINET_RUN: the compile of" \
                "$1's services would start cargo outside this machine's queue"
        fi
        say "$1: compiling the services of psibase/$2${run:+ (through '$run')}"
        CARGO_PSIBASE_PSITEST=$tester $run "$app_build" build "$project" "$built" \
            "$target/services" "$cargo_psibase" ||
            refuse "$1: app-build did not build the services of psibase/$2"
    else
        say "$1: no code to compile (the description names no service)"
    fi
    # The pages: the plan says where they are built, by which command, and
    # where that leaves them. Pages that are there are taken as they are.
    pages_in=$(echo "$plan" | sed -n 's/^pages  *\(.*\)\/, built there by: .*$/\1/p')
    pages_by=$(echo "$plan" | sed -n 's/^pages  *.*\/, built there by: \(.*\)$/\1/p')
    pages_at=$(echo "$plan" | sed -n 's/^  *its output \(.*\)\/ becomes site\/$/\1/p')
    if [ -n "$pages_by" ] && [ -n "$pages_at" ] && [ ! -d "$project/$pages_at" ]; then
        say "$1: building the pages: \`$pages_by\` in psibase/$2/$pages_in/ of the copy" \
            "(network closed${run:+; through '$run'})"
        (cd "$project/$pages_in" && queue=$run && closed "$src" sh -c "$pages_by") ||
            refuse "$1: the pages' own build (\`$pages_by\`, in $pages_in/) did not end well." \
                "What it said is above${run:+, or in the log that '$run' names}. It is run" \
                "with the network closed, and nothing is made ready for it: see the top" \
                "of this file, AN APP'S PAGES"
    fi
    "$app_build" layout "$project" "$built" "$3" > /dev/null ||
        refuse "$1: app-build made no folder of psibase/$2"
    made="psibase's app-build (rust/app-build) of $pin"
}

# ---- the SDK ----------------------------------------------------------------

sdk_release=0.2.0-rc.6
sdk_name=psidk-$sdk_release
sdk_tool=$top/out/sdk/$sdk_name-macos-arm64/psidk
sdk_work=$top/out/sdk-work/$sdk_name
sdk_packs=$top/out/fetched/psisdk-packs-$sdk_release

# Runs another party's program with the network closed, and with no write
# under psinet's tree or the user's own folder but in out/sdk-work/ and in
# the folder named first. `queue`, where a caller sets it, is the command
# of the machine's build queue (PSINET_RUN): it is put in front.
queue=
closed() { # <folder it may write> <program> <arguments...>
    may_write=$1
    shift
    [ -x /usr/bin/sandbox-exec ] || refuse "this machine has no /usr/bin/sandbox-exec"
    $queue /usr/bin/sandbox-exec -D TOP="$top" -D HOME="$HOME" -D WORK="$top/out/sdk-work" \
        -D MADE="$may_write" -p '(version 1) (allow default) (deny network*)
            (deny file-write* (subpath (param "TOP")) (subpath (param "HOME")))
            (allow file-write* (subpath (param "WORK")) (subpath (param "MADE")))' "$@"
}

from_sdk() { # <account> <submodule> <its pin> <the folder to make>
    [ "$(uname -s) $(uname -m)" = "Darwin arm64" ] ||
        refuse "$1: the SDK is run on macOS (Apple silicon) only so far: this script knows" \
            "no tool that closes the network for it on $(uname -s) $(uname -m)"
    [ -e "$top/$2/.git" ] || refuse "$1: $2/ is empty. First: git submodule update --init $2"
    at=$(git -C "$top/$2" rev-parse HEAD) || refuse "$1: $2/ is not a git tree"
    [ "$at" = "$3" ] || refuse "$1: $2/ is at $at; formula.toml pins $3"
    [ -z "$(git -C "$top/$2" status --porcelain)" ] ||
        refuse "$1: $2/ holds edits or files that are not in the pin"
    [ -x "$sdk_tool" ] && [ -d "$sdk_packs" ] ||
        refuse "$1: the SDK is not fetched. First: sh tools/fetch.sh"
    need tar "it unpacks the copy of the pinned commit"
    copy=$top/out/src/$(basename "$2")-$3
    if [ ! -d "$copy" ]; then
        [ ! -e "$copy.part" ] || refuse "$copy.part is there: an earlier copy did not finish"
        mkdir -p "$copy.part" || refuse "could not make $copy.part"
        git -C "$top/$2" archive --format=tar "$3" | tar -x -f - -C "$copy.part" ||
            refuse "$1: could not copy $2 at $3 to $copy.part"
        mv "$copy.part" "$copy" || refuse "could not make $copy"
    fi
    grep -F -q "\"account\": \"$1\"" "$copy/psibase.json" 2> /dev/null ||
        refuse "$1: the psibase.json of $2 is not of the account $1"
    mkdir -p "$sdk_work/tmp" "$sdk_work/cache" || refuse "could not make $sdk_work"
    export TMPDIR="$sdk_work/tmp" WASM_TOOLKIT_CACHE_DIR="$sdk_work/cache"
    if [ ! -d "$sdk_work/sdk" ]; then
        say "$1: installing the SDK from the packs of out/fetched/ (no network)"
        closed "$sdk_work" "$sdk_tool" install --offline "$sdk_packs" --sdk units \
            --dest "$sdk_work/sdk" || refuse "$1: psidk did not install its SDK from $sdk_packs"
    fi
    say "$1: psidk build of $2 at $3 (network closed; --sandbox -j 3)"
    closed "$4" "$sdk_work/sdk/psidk" build "$copy" --out "$4" --sandbox -j 3 ||
        refuse "$1: psidk did not build $2 at $3. What it said is above;" \
            "nothing else is tried"
    made="the SDK tool $sdk_name (psinet.lock), network closed, --sandbox -j 3"
}

# ---- the accounts, in the order of the formula ------------------------------

asked="$*"
found=0
mkdir -p "$out" || refuse "could not make $out"
while read -r account source at_pin; do
    [ -n "$account" ] || continue
    wanted "$account" || continue
    found=$((found + 1))
    case $account in
        - | *[!a-z0-9-]*) refuse "formula.toml: '$account' is not an account's name" ;;
    esac
    case $source in
        *..* | /* | -) refuse "formula.toml: $account has no source that is a folder of psinet" ;;
    esac
    case $at_pin in
        - | *[!0-9a-f]*) refuse "formula.toml: $account has no pin that is a commit" ;;
    esac
    [ ${#at_pin} -eq 40 ] || refuse "formula.toml: the pin of $account is not a whole commit name"
    folder=$out/$account
    [ ! -e "$folder.part" ] ||
        refuse "$folder.part is there: an earlier build did not finish. Look at it," \
            "remove it, and run this again"
    case $source in
        psibase/*)
            [ "$at_pin" = "$pin" ] ||
                refuse "formula.toml pins $account at $at_pin; psibase.lock pins psibase at $pin"
            from_psibase "$account" "${source#psibase/}" "$folder.part" ;;
        apps/*)
            from_sdk "$account" "$source" "$at_pin" "$folder.part" ;;
        *) refuse "formula.toml: the source of $account is under neither psibase/ nor apps/" ;;
    esac
    [ -f "$folder.part/psibase.json" ] ||
        refuse "$account: the folder that was made holds no psibase.json"
    {
        echo "account $account"
        echo "source $source"
        echo "pin $at_pin"
        echo "made-by $made"
        (cd "$folder.part" && find . -type f | LC_ALL=C sort) | while read -r file; do
            echo "sha256 $(sum "$folder.part/$file")  ${file#./}"
        done
    } > "$folder.from.part" || refuse "could not write $folder.from.part"
    if [ -d "$folder" ]; then
        # Moved aside, never removed: see the top of this file.
        folder_before=$top/out/accounts.before/$account.$(date +%Y%m%d-%H%M%S).$$
        mkdir -p "$top/out/accounts.before" || refuse "could not make out/accounts.before"
        [ ! -e "$folder_before" ] || refuse "$folder_before is there already"
        mv "$folder" "$folder_before" ||
            refuse "could not move the folder before ($folder) to $folder_before"
        [ ! -f "$folder.from" ] || mv "$folder.from" "$folder_before.from" ||
            refuse "could not move $folder.from to $folder_before.from"
    fi
    mv "$folder.part" "$folder" && mv "$folder.from.part" "$folder.from" ||
        refuse "could not put $folder in place"
    say "$account: out/accounts/$account/ ($(grep -c '^sha256 ' "$folder.from") files," \
        "from $source at $at_pin)"
done << END_OF_TABLES
$(tables)
END_OF_TABLES
[ "$found" -gt 0 ] || refuse "formula.toml names no account${asked:+ called: $asked}"

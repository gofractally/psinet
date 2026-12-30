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
# (apps/<name>) only while the submodule is at its pin, with no edit; a
# folder of psinet's own tree (any other source) only as psinet's own
# commit holds it, and it has no pin in the formula.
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
# AN APP'S PAGES are laid out only where they are a folder taken as it is
# (`[pages] source`): `app-build layout` copies it. Pages that a bundler
# makes from one file (`[pages] entry`) that command does not lay out, and
# says so; no folder is made of such an app, and this script runs no build
# of pages itself.
# WHAT THIS SCRIPT DOES NOT DO, and app-build says so when it meets it:
# a part in C++, a client plugin and a terminal view are not compiled by
# `app-build build` at this pin.
#
# AN APP OF psinet's OWN TREE (`source = "<folder>"`, a folder of this
# repository that holds an app.toml; today: fuel/) is built by the same
# program, `app-build` of the pin, against the pin's crates. Three things
# are its own:
#   - ITS PIN IS psinet's OWN COMMIT. It is built only while git says the
#     folder holds no change that is not committed, and from the commit's
#     bytes (git archive), never from the working files. The note beside
#     the built folder names that commit, the folder's tree in it, and the
#     pin of psibase it was built against.
#   - WHERE IT IS BUILT. The folder names psibase's crates by their paths
#     in the submodule (../psibase/...). The submodule is not built in: it
#     holds no external/psio (a submodule of psibase's own, which psinet
#     never fills, as it writes nothing under psibase/). So the build works
#     in a copy: out/own/<pin>/<account>-<tree>/ holds the folder under its
#     own name and, beside it, the link `psibase` to the copy of the pin
#     (out/src/<pin>/, which holds external/psio). The same paths then
#     name the pin's crates, and nothing is written in psinet's tracked
#     folders or under psibase/.
#   - ITS OUTSIDE CRATES. Where the folder holds a Cargo.lock, every crate
#     in it that comes from outside must be one that a lock of psibase's
#     own services names at the pin, with the same checksum
#     (tools/check-lock.sh; packages/system/Cargo.lock and
#     packages/user/Cargo.lock). And the lock must hold for the folder's
#     Cargo.toml files: a build after which the copy's lock is no longer
#     the committed one is refused, and no folder is put in place.
#
# AN APP OF ITS OWN REPOSITORY (`source = "apps/<name>"`, a folder that
# holds a pside.json, or an app.toml beside a pside.lock, which names the
# app's account where the folder has no psibase.json) is built by the SDK
# tool `psidk`, a file psinet never
# builds: psinet.lock names it and tools/fetch.sh fetches, checks and
# unpacks it. It is built from a copy of the pinned commit, out/src/<name>-
# <pin>/ (git archive): nothing is written in the submodule. The SDK is
# installed from the packs psinet.lock names (`psidk install --offline`,
# with `--sdk all`: the units profile such a project's pside.lock names,
# and the C++ pack for a project that holds a service written in C++), never
# from the network, into out/sdk-work/, where its caches and scratch are
# too. The tool is another party's program, so it is run
#   - with the network closed and its writes held to out/sdk-work/ and the
#     folder it makes. macOS uses sandbox-exec. On Linux, Bubblewrap
#     exposes only sdk-work for writes and the caller moves the result.
#     Refuse the build if the required isolation is unavailable.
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
    # Catalog entries are explicit build checks and never enter the set.
    awk -v asked="$asked" '
        function out() {
            if (seen) print (account == "" ? "-" : account), (source == "" ? "-" : source),
                (pin == "" ? "-" : pin)
            account = source = pin = ""
        }
        $0 == "[[catalog.account]]" { out(); seen = (asked != ""); next }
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

# What an app of the pinned tree and an app of psinet's own tree share: the
# plan, the compile of the services, and the folder.
app_build_makes() { # <account> <project's folder> <what it is, in words> <the folder to make>
    build_tools
    # What the description comes to. The manifest the build writes is the
    # last thing `plan` prints: it says the account, and whether there is code.
    plan=$("$app_build" plan "$2") || refuse "$1: app-build read no plan of $3"
    manifest=$(echo "$plan" | awk 'found { print } /^psibase.json, as the build writes it:$/ {
        found = 1 }')
    [ -n "$manifest" ] || refuse "$1: the plan of $3 holds no psibase.json"
    echo "$manifest" | grep -F -q "\"account\": \"$1\"" ||
        refuse "$1: the app.toml of $3 is not of the account $1. It says:" \
            "$(echo "$manifest" | grep -F '"account"')"
    built=$top/out/accounts.built/$1
    if echo "$manifest" | grep -F -q '"code": {'; then
        if [ -z "$run" ] && [ -n "$(in_file PSINET_CARGO)" ]; then
            refuse "local.env names PSINET_CARGO and no PSINET_RUN: the compile of" \
                "$1's services would start cargo outside this machine's queue"
        fi
        say "$1: compiling the services of $3${run:+ (through '$run')}"
        CARGO_PSIBASE_PSITEST=$tester $run "$app_build" build "$2" "$built" \
            "$target/services" "$cargo_psibase" ||
            refuse "$1: app-build did not build the services of $3"
    else
        say "$1: no code to compile (the description names no service)"
    fi
    "$app_build" layout "$2" "$built" "$4" > /dev/null ||
        refuse "$1: app-build made no folder of $3"
}

from_psibase() { # <account> <folder of the tree> <the folder to make>
    psibase_is_the_pin
    [ -f "$src/$2/app.toml" ] ||
        refuse "$1: psibase/$2 holds no app.toml at the pin: psibase's app build reads one"
    app_build_makes "$1" "$src/$2" "psibase/$2" "$3"
    made="psibase's app-build (rust/app-build) of $pin"
}

# ---- a folder of psinet's own tree ------------------------------------------

from_own() { # <account> <folder of psinet> <the folder to make>
    psibase_is_the_pin
    need tar "it unpacks the copy of the committed folder"
    own_commit=$(git -C "$top" rev-parse --verify -q HEAD) ||
        refuse "$1: psinet's own tree has no commit: a folder of it is built as a commit holds it"
    own_tree=$(git -C "$top" rev-parse --verify -q "HEAD:$2") ||
        refuse "$1: psinet's commit $own_commit holds no folder $2"
    [ -z "$(git -C "$top" status --porcelain -- "$2")" ] ||
        refuse "$1: $2/ holds a change that is not committed (git status -- $2 says" \
            "which). A folder of psinet's own tree is built only as a commit holds it"
    git -C "$top" cat-file -e "$own_tree:app.toml" 2> /dev/null ||
        refuse "$1: $2/ holds no app.toml in psinet's commit: psibase's app build reads one"
    python3 -I "$here/check-rust-services.py" "$top/$2" || refuse "$1: service dependency check failed"
    staged=$top/out/own/$pin/$1-$own_tree
    if [ ! -d "$staged" ]; then
        [ ! -e "$staged.part" ] ||
            refuse "$staged.part is there: an earlier copy did not finish"
        mkdir -p "$staged.part/$2" || refuse "could not make $staged.part/$2"
        git -C "$top" archive --format=tar "$own_tree" | tar -x -f - -C "$staged.part/$2" ||
            refuse "$1: could not copy $2 as the commit holds it to $staged.part"
        ln -s "$src" "$staged.part/psibase" ||
            refuse "$1: could not make the link to the copy of the pin in $staged.part"
        mv "$staged.part" "$staged" || refuse "could not make $staged"
    fi
    if [ -f "$staged/$2/Cargo.lock" ]; then
        sh "$here/check-lock.sh" "$staged/$2/Cargo.lock" "$src/packages/system/Cargo.lock" \
            "$src/packages/user/Cargo.lock" ||
            refuse "$1: the Cargo.lock of $2 names a crate from outside that no lock of" \
                "psibase's own services names at the pin"
    fi
    app_build_makes "$1" "$staged/$2" "$2 (psinet's own, as $own_commit holds it)" "$3"
    if [ -f "$staged/$2/Cargo.lock" ]; then
        git -C "$top" cat-file blob "$own_tree:Cargo.lock" | cmp -s - "$staged/$2/Cargo.lock" ||
            refuse "$1: the build left another Cargo.lock in the copy than the committed" \
                "one ($staged/$2/Cargo.lock): the committed lock does not hold for the" \
                "folder's Cargo.toml files. No folder was put in place"
    fi
    made="psibase's app-build (rust/app-build) of $pin, of psinet's own folder $2"
}

# ---- the SDK ----------------------------------------------------------------

sdk_name=
select_sdk() {
    need python3 "it reads psinet.lock"
    sdk_release=$(python3 -I "$here/sdk-release.py" "$top/psinet.lock") ||
        refuse "cannot select a matching SDK from psinet.lock"
    sdk_name=psidk-$sdk_release
    case "$(uname -s) $(uname -m)" in
        "Darwin arm64") sdk_host=macos-arm64 ;;
        "Linux x86_64") sdk_host=linux-x86_64 ;;
        *) sdk_host=unsupported ;;
    esac
    sdk_tool=$top/out/sdk/$sdk_name-$sdk_host/psidk
    sdk_work=$top/out/sdk-work/$sdk_name
    sdk_packs=$top/out/fetched/psisdk-packs-$sdk_release
}

# Runs another party's program with the network closed, and with no write
# under psinet's tree or the user's own folder but in out/sdk-work/ and in
# the folder named first.
closed() { # <folder it may write> <program> <arguments...>
    may_write=$1
    shift
    if [ "$sdk_host" = linux-x86_64 ]; then
        sdk_cache=${PSIDK_DEPENDENCY_CACHE:-$top/out/sdk-work/dependency-cache}
        # Every namespace its own and a session of its own, so the program
        # can push no keystrokes into the caller's terminal. A closed
        # network does not close a socket FILE: an ssh agent, the session
        # bus or a container daemon answers whoever can reach its path. So
        # the host's /tmp, /run, /var/tmp and the user's own folder are
        # empty in here, with psinet's tree put back read-only and
        # out/sdk-work/ alone writable, and the three variables that name
        # such sockets are not passed.
        bwrap --unshare-all --die-with-parent --new-session \
            --ro-bind / / --proc /proc --dev /dev \
            --tmpfs /tmp --tmpfs /run --tmpfs /var/tmp --tmpfs "$HOME" \
            --ro-bind "$top" "$top" \
            --ro-bind-try "$sdk_cache" "$sdk_cache" \
            --bind "$top/out/sdk-work" "$top/out/sdk-work" \
            --unsetenv SSH_AUTH_SOCK --unsetenv DBUS_SESSION_BUS_ADDRESS \
            --unsetenv XDG_RUNTIME_DIR -- "$@"
        return $?
    fi
    [ -x /usr/bin/sandbox-exec ] || refuse "this machine has no /usr/bin/sandbox-exec"
    /usr/bin/sandbox-exec -D TOP="$top" -D HOME="$HOME" -D WORK="$top/out/sdk-work" \
        -D MADE="$may_write" -p '(version 1) (allow default) (deny network*)
            (deny file-write* (subpath (param "TOP")) (subpath (param "HOME")))
            (allow file-write* (subpath (param "WORK")) (subpath (param "MADE")))' "$@"
}

install_sdk() {
    [ -n "$sdk_name" ] || select_sdk
    case $sdk_host in
        linux-x86_64) need bwrap "Bubblewrap isolates SDK builds from the network" ;;
        unsupported) refuse "$1: no locked SDK for $(uname -s) $(uname -m)" ;;
    esac
    [ -x "$sdk_tool" ] && [ -d "$sdk_packs" ] ||
        refuse "$1: the SDK is not fetched. First: sh tools/fetch.sh"
    [ -f "$top/platform.lock" ] || refuse "$1: missing Psinet platform.lock"
    platform_id=$(sum "$top/platform.lock")
    export PSIDK_DEPENDENCY_CACHE="${PSIDK_DEPENDENCY_CACHE:-$top/out/sdk-work/dependency-cache}"
    export TMPDIR="$sdk_work/tmp" WASM_TOOLKIT_CACHE_DIR="$sdk_work/cache/$platform_id"
    mkdir -p "$TMPDIR" "$WASM_TOOLKIT_CACHE_DIR" || refuse "could not make $sdk_work"
    if [ ! -d "$sdk_work/sdk" ]; then
        say "$1: installing the SDK from the packs of out/fetched/ (no network)"
        closed "$sdk_work" "$sdk_tool" install --offline "$sdk_packs" --sdk all \
            --dest "$sdk_work/sdk" || refuse "$1: psidk did not install its SDK from $sdk_packs"
    fi
    [ -x "$sdk_work/sdk/psidk" ] && cmp -s "$sdk_work/sdk/psidk" "$sdk_tool" ||
        refuse "$1: installed SDK does not match the fetched executable"
}

from_sdk() { # <account> <submodule> <its pin> <the folder to make>
    [ -e "$top/$2/.git" ] || refuse "$1: $2/ is empty. First: git submodule update --init $2"
    at=$(git -C "$top/$2" rev-parse HEAD) || refuse "$1: $2/ is not a git tree"
    [ "$at" = "$3" ] || refuse "$1: $2/ is at $at; formula.toml pins $3"
    [ -z "$(git -C "$top/$2" status --porcelain)" ] ||
        refuse "$1: $2/ holds edits or files that are not in the pin"
    install_sdk "$1"
    need tar "it unpacks the copy of the pinned commit"
    copy=$top/out/src/$(basename "$2")-$3
    if [ -e "$copy" ]; then
        saved=$top/out/src.before/$(basename "$copy").$(date +%Y%m%d-%H%M%S).$$
        mkdir -p "$top/out/src.before" && [ ! -e "$saved" ] && mv "$copy" "$saved" ||
            refuse "could not put the previous copy of $2 aside"
    fi
    if [ ! -d "$copy" ]; then
        [ ! -e "$copy.part" ] || refuse "$copy.part is there: an earlier copy did not finish"
        mkdir -p "$copy.part" || refuse "could not make $copy.part"
        git -C "$top/$2" archive --format=tar "$3" | tar -x -f - -C "$copy.part" ||
            refuse "$1: could not copy $2 at $3 to $copy.part"
        mv "$copy.part" "$copy" || refuse "could not make $copy"
    fi
    # Whose app it is: the copy's psibase.json says, where it has one. A
    # project that has none names its account in its app.toml, on the line
    # `account = "<name>"` before the first table.
    if [ -f "$copy/psibase.json" ]; then
        grep -F -q "\"account\": \"$1\"" "$copy/psibase.json" ||
            refuse "$1: the psibase.json of $2 is not of the account $1"
    else
        named=$(awk '/^\[/ { exit }
            /^account *= *"/ { split($0, a, "\""); print a[2]; exit }' \
            "$copy/app.toml" 2> /dev/null)
        [ "$named" = "$1" ] ||
            refuse "$1: $2 holds no psibase.json, and its app.toml is not of the" \
                "account $1 (it names '${named:-no account}')"
    fi
    # Even a Cargo app with no provider imports needs the selected platform.
    # Only the tiny lock is staged. Rlibs stay in PSIDK_DEPENDENCY_CACHE.
    resolved="$sdk_work/resolved/$(basename "$2")-$3-$$"
    mkdir -p "$sdk_work/resolved" || refuse "could not create the staging area"
    closed "$sdk_work" python3 -I "$here/app-deps.py" "$copy" \
        --cache "$sdk_work/providers" --psidk "$sdk_work/sdk/psidk" --out "$resolved" \
        --platform-lock "$top/platform.lock" --platform-source "${PSINET_PLATFORM_SOURCE:-$sdk_work/providers}" ||
        refuse "$1: could not resolve pinned platform and app dependencies"
    copy=$resolved
    say "$1: psidk build of $2 at $3 (network closed; --sandbox -j 3)"
    sdk_dest=$4
    if [ "$sdk_host" = linux-x86_64 ]; then
        sdk_dest=$sdk_work/built-$1-$$
    fi
    closed "$sdk_dest" "$sdk_work/sdk/psidk" build "$copy" --out "$sdk_dest" --sandbox -j 3 ||
        refuse "$1: psidk did not build $2 at $3. What it said is above;" \
            "nothing else is tried"
    if [ "$sdk_dest" != "$4" ]; then
        mv "$sdk_dest" "$4" || refuse "$1: could not stage the SDK output"
    fi
    made="the SDK tool $sdk_name (psinet.lock), platform.lock sha256 $platform_id, network closed, --sandbox -j 3"
}

# ---- the accounts, in the order of the formula ------------------------------

if [ "$#" -eq 1 ] && [ "$1" = --install-sdk ]; then
    install_sdk "Playground"
    exit 0
fi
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
    case $source in
        psibase/* | apps/*)
            case $at_pin in
                - | *[!0-9a-f]*) refuse "formula.toml: $account has no pin that is a commit" ;;
            esac
            [ ${#at_pin} -eq 40 ] ||
                refuse "formula.toml: the pin of $account is not a whole commit name" ;;
        *)
            [ "$at_pin" = "-" ] ||
                refuse "formula.toml: $account is a folder of psinet's own tree and has a" \
                    "pin. Such a folder is built as psinet's own commit holds it: no pin" ;;
    esac
    folder=$out/$account
    noted_more=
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
        *)
            from_own "$account" "$source" "$folder.part"
            at_pin=$own_commit
            noted_more="tree $own_tree
against $pin" ;;
    esac
    [ -f "$folder.part/psibase.json" ] ||
        refuse "$account: the folder that was made holds no psibase.json"
    {
        echo "account $account"
        echo "source $source"
        echo "pin $at_pin"
        [ -z "$noted_more" ] || echo "$noted_more"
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

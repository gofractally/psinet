#!/bin/sh
# Makes the package of an account of psinet's own tree: a .psi file that a
# boot installs, beside the packages of psibase's set.
#
#   tools/package.sh <account>
#
# An account's app folder (out/accounts/<account>/) is what a DEPLOY takes:
# lines sent to a running chain. A package is what a BOOT takes: the same
# service, with what the install must do written inside it (the code row's
# flags, the actions of its postinstall), installed with the chain's other
# packages by whoever boots, under the boot's own authority. No line is
# sent by hand.
#
# WHICH ACCOUNTS. One whose table in formula.toml says `package = "<Name>"`
# and whose source is a folder of psinet's own tree. The package's name,
# its dependencies, the flags and the postinstall are in the service
# crate's Cargo.toml ([package.metadata.psibase]); the name there must be
# the formula's.
#
# HOW. By the pin's `cargo-psibase package`, the program psibase's own
# packages are made with, in the copy tools/accounts.sh built the account's
# folder in (out/own/<pin>/<account>-<tree>/, which has the copy of the
# pin beside it). So: FIRST `sh tools/accounts.sh <account>`. The package
# is made only while the note of that build names the tree psinet's commit
# holds for the folder now, with no change in it that is not committed,
# and the pin of psibase it was built against is the pin. Nothing is
# written in psinet's tracked folders or under psibase/.
#
# THE CLIENT PLUGIN. Where the account's folder holds one
# (<source>/client-plugin/, a crate with a workspace and a lock of its own,
# as psibase's own client plugins are), it is built first: by cargo, for
# wasm32-unknown-unknown, with the lock held (--locked), as psibase's build
# builds its own. Every outside crate of its lock must be one a lock of
# psibase's own names at the pin (tools/check-lock.sh: the two locks of
# psibase's services, and the lock of each client plugin there that has
# one). The module is put where the service crate's `data` line takes the
# site from, client-plugin/dist/client/client-plugin.wasm OF THE COPY, in a
# folder made new each run (one an earlier run left is moved aside), and
# cargo-psibase packs it, compressed, as the account's site. THE PACKAGE IS
# REFUSED unless it then holds site/<account>/client/client-plugin.wasm.br:
# a package of an app that has a client plugin, made without it, would
# install an app whose plugin no client can load.
#
# NO NAME OF THIS MACHINE'S FOLDERS IN THE MODULE. A compiler writes the
# full path of a source file into what it builds (for the message of a
# failure), and a client plugin is sent to every client that asks for it:
# built plainly it carries the builder's home folder, by name. So the
# compiler is told (--remap-path-prefix) to write /app for the copy,
# /psinet for psinet's folder, /cargo for cargo's home and /home for the
# home folder, and A MODULE THAT STILL HOLDS ONE OF THOSE FOLDERS' REAL
# NAMES IS REFUSED: nothing is packed. (A service has no such step here:
# cargo-psibase does the same for a service it builds.)
#
# WHAT IT LEAVES. out/packages/<Name>.psi, and beside it <Name>.from: what
# it was made of, the file's sha256, and the package's own description of
# itself (the meta.json inside it). The file before is moved to
# out/packages.before/ and stays there. THIS SCRIPT REMOVES NOTHING.
#
# A BOOT TAKES IT AS A FILE: `tools/boot.sh --with out/packages/<Name>.psi
# <set>`. psibase's `boot` reads a package file named on its command line
# as it reads a package of the set. IT IS IN NO INDEX: the folder a node's
# admin page reads its packages from has an index.json, and nothing here
# adds to one.
#
# PSINET_RUN, as in tools/accounts.sh, is put in front of the command that
# starts cargo: a machine whose builds go through a queue names it there.
# PSINET_CARGO, as in tools/build.sh, is the cargo command the client
# plugin is built with (the default: `cargo +<the pin's channel>`).
set -u
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
formula=$top/formula.toml
lock=$top/psibase.lock
say() { echo "package: $*"; }
refuse() { echo "package: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
need() { have "$1" || refuse "the tool '$1' is not on PATH ($2)"; }
if have sha256sum; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi

account=${1:?usage: package.sh <account>}
[ $# -eq 1 ] || refuse "usage: package.sh <account>"
case $account in
    - | *[!a-z0-9-]*) refuse "'$account' is not an account's name" ;;
esac
[ -f "$formula" ] || refuse "there is no $formula"
need git "it reads psinet's own commit"
need unzip "it reads the package's description of itself"
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
in_file() { # <NAME>: the line NAME=<value> of local.env
    [ ! -f "$top/local.env" ] || awk -v n="$1=" 'index($0, n) == 1 {
        print substr($0, length(n) + 1); exit }' "$top/local.env"
}
run=${PSINET_RUN:-$(in_file PSINET_RUN)}
cargo=${PSINET_CARGO:-$(in_file PSINET_CARGO)}
[ -n "$run" ] || [ -z "$(in_file PSINET_CARGO)" ] ||
    refuse "local.env names PSINET_CARGO and no PSINET_RUN: the packing would start" \
        "cargo outside this machine's queue"

# The account's table of the formula: its source and its package's name.
table=$(awk -v want="$account" '
    function out() { if (seen && account == want) print source, package }
    /^\[\[account\]\]/ { out(); seen = 1; account = source = package = "-"; next }
    /^\[/ { out(); seen = 0; next }
    seen && /^[a-z]+ *= *"/ {
        key = $1
        value = $0
        sub(/^[a-z]+ *= *"/, "", value)
        sub(/".*$/, "", value)
        if (key == "account") account = value
        if (key == "source") source = value
        if (key == "package") package = value
    }
    END { out() }' "$formula")
[ -n "$table" ] || refuse "formula.toml names no account called $account"
source=${table% *}
name=${table#* }
case $name in
    -) refuse "formula.toml names no package for $account (package = \"<Name>\")" ;;
    *[!A-Za-z0-9]*) refuse "formula.toml: '$name' is not a package's name" ;;
esac
case $source in
    psibase/* | apps/* | *..* | /* | -)
        refuse "$account is not built from a folder of psinet's own tree: its package is" \
            "psibase's, or its own repository's, to make" ;;
esac

# What tools/accounts.sh built must be what psinet's commit holds now.
note=$top/out/accounts/$account.from
[ -f "$note" ] || refuse "there is no out/accounts/$account.from." \
    "First: sh tools/accounts.sh $account"
built_at=$(awk '$1 == "pin" { print $2; exit }' "$note")
built_tree=$(awk '$1 == "tree" { print $2; exit }' "$note")
built_against=$(awk '$1 == "against" { print $2; exit }' "$note")
tree_now=$(git -C "$top" rev-parse --verify -q "HEAD:$source") ||
    refuse "psinet's commit holds no folder $source"
[ -z "$(git -C "$top" status --porcelain -- "$source")" ] ||
    refuse "$source/ holds a change that is not committed. Commit it, then:" \
        "sh tools/accounts.sh $account"
[ "$built_tree" = "$tree_now" ] && [ "$built_against" = "$pin" ] ||
    refuse "out/accounts/$account was built of the tree '$built_tree' against psibase" \
        "'$built_against'; psinet's commit holds $tree_now for $source now and the pin" \
        "is $pin. First: sh tools/accounts.sh $account"
staged=$top/out/own/$pin/$account-$tree_now
project=$staged/$source
[ -d "$project" ] || refuse "the copy that build was made in is not there ($staged)." \
    "First: sh tools/accounts.sh $account"

target=$top/out/target/$pin
app_build=$target/app-build/release/app-build
cargo_psibase=$target/rust/release/cargo-psibase
tester=$target/rust-node/release/psitest-rs
tool=$top/out/cache/$pin/rust/release/psibase
for program in "$app_build" "$cargo_psibase" "$tester" "$tool"; do
    [ -x "$program" ] || refuse "there is no $program." \
        "First: sh tools/build.sh, then sh tools/accounts.sh $account"
done

# The crate of the account's service and its folder, as the app build's
# plan says them ("service   Rust: the crate <name>, in <folder>/").
crate=$("$app_build" plan "$project" |
    sed -n 's/^service  *Rust: the crate \([^ ,]*\), in \([^ ]*\)\/$/\1 \2/p')
[ -n "$crate" ] || refuse "the app build's plan of $source names no Rust service"
folder=${crate#* }
crate=${crate% *}
grep -q "^package-name = \"$name\"$" "$project/$folder/Cargo.toml" ||
    refuse "$source/$folder/Cargo.toml does not name the package $name" \
        "(package-name = \"$name\" under [package.metadata.psibase])"

# The client plugin, where the folder holds one. The top of this file says
# what is done and why.
plugin=$project/client-plugin
site_file=
plugin_sum=
if [ -f "$plugin/Cargo.toml" ]; then
    src=$top/out/src/$pin
    [ -f "$plugin/Cargo.lock" ] ||
        refuse "$source/client-plugin holds no Cargo.lock: its outside crates are held by one"
    set -- "$src/packages/system/Cargo.lock" "$src/packages/user/Cargo.lock"
    for one in "$src"/packages/*/*/client-plugin/Cargo.lock; do
        [ ! -f "$one" ] || set -- "$@" "$one"
    done
    sh "$here/check-lock.sh" "$plugin/Cargo.lock" "$@" ||
        refuse "the Cargo.lock of $source/client-plugin names a crate from outside that no" \
            "lock of psibase's own names at the pin"
    module=$(sed -n 's/^name = "\([^"]*\)"$/\1/p' "$plugin/Cargo.toml" | head -n 1 | tr - _)
    [ -n "$module" ] || refuse "$source/client-plugin/Cargo.toml names no crate"
    if [ -z "$cargo" ]; then
        channel=$(git -C "$top/psibase" show "$pin:packages/rust-toolchain.toml" \
            2> /dev/null | awk -F'"' '$1 ~ /^channel/ { print $2; exit }')
        cargo=cargo${channel:+ +$channel}
    fi
    need "${cargo%% *}" "it builds the client plugin"
    # The folders whose names stay out of the module, and what is written
    # instead. rustc takes the LAST prefix that fits a path, so the widest
    # folder is named first.
    remap=
    hidden=
    hide() { # <folder> <the name written instead>
        case $1 in
            "" | /) return ;;
            *[!A-Za-z0-9/._+@-]*)
                refuse "the folder '$1' has a character in its name that a flag of the" \
                    "compiler cannot carry: the client plugin would be built with that" \
                    "folder's name in it" ;;
        esac
        remap="$remap --remap-path-prefix=$1=$2"
        hidden="$hidden $1=$2"
    }
    hide "${HOME:-}" /home
    hide "$top" /psinet
    hide "${CARGO_HOME:-${HOME:+$HOME/.cargo}}" /cargo
    hide "$staged" /app
    say "$account: building the client plugin ($source/client-plugin) with '$cargo'"
    # Cargo reads RUSTFLAGS in preference to the variable of the target, so
    # the flags go where it will read them; for this one command only (the
    # service's packing below is cargo-psibase's own affair).
    (cd "$plugin" || exit 1
        if [ -n "${RUSTFLAGS:-}" ]; then
            RUSTFLAGS="$RUSTFLAGS$remap"
            export RUSTFLAGS
        else
            of_target=${CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUSTFLAGS:-}
            CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUSTFLAGS="$of_target$remap"
            export CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUSTFLAGS
        fi
        $cargo build -r --locked --target wasm32-unknown-unknown \
            --target-dir "$target/plugins") ||
        refuse "the client plugin of $source was not built. What cargo said is above"
    built_plugin=$target/plugins/wasm32-unknown-unknown/release/$module.wasm
    [ -f "$built_plugin" ] || refuse "cargo ended well and $built_plugin is not there"
    for pair in $hidden; do
        real=${pair%=*}
        case $real in
            /home | /psinet | /cargo | /app) continue ;; # a name this tool writes itself
        esac
        places=$(LC_ALL=C grep -a -o -F -e "$real/" "$built_plugin" | wc -l | tr -d ' ')
        [ "$places" = 0 ] ||
            refuse "the client plugin that was built holds, in $places places, the real name" \
                "of the folder that was to be written ${pair##*=}: a module is sent to every" \
                "client that asks for it, and a builder's folders are not a client's to know." \
                "Nothing was packed"
    done
    git -C "$top" cat-file blob "$tree_now:client-plugin/Cargo.lock" |
        cmp -s - "$plugin/Cargo.lock" ||
        refuse "the build left another Cargo.lock in the copy than the committed one" \
            "($plugin/Cargo.lock). Nothing was packed"
    if [ -e "$plugin/dist" ]; then
        # Moved aside, never removed: what an earlier run put there is not
        # taken for what this run built.
        dist_before=$top/out/packages.before/$name.dist.$(date +%Y%m%d-%H%M%S).$$
        mkdir -p "$top/out/packages.before" || refuse "could not make out/packages.before"
        mv "$plugin/dist" "$dist_before" ||
            refuse "could not move the folder an earlier run left ($plugin/dist) aside"
    fi
    mkdir -p "$plugin/dist/client" &&
        cp "$built_plugin" "$plugin/dist/client/client-plugin.wasm" ||
        refuse "could not put the client plugin in $plugin/dist/client"
    plugin_sum=$(sum "$built_plugin")
    site_file=site/$account/client/client-plugin.wasm.br
    say "$account: the client plugin is $(wc -c < "$built_plugin" | tr -d ' ') bytes," \
        "sha256 $plugin_sum; it holds no name of this machine's folders (the copy," \
        "psinet's folder, cargo's home, the home folder)"
fi

say "$account: packing $name with the pin's cargo-psibase, in the copy of $source as" \
    "$built_at holds it${run:+ (through '$run')}"
(cd "$project/$folder" && CARGO_PSIBASE_PSITEST=$tester CARGO_PSIBASE_PSIBASE=$tool \
    $run "$cargo_psibase" package -p "$crate" --target-dir "$target/services") ||
    refuse "cargo-psibase did not pack $name. What it said is above"
if [ -f "$project/Cargo.lock" ]; then
    git -C "$top" cat-file blob "$tree_now:Cargo.lock" | cmp -s - "$project/Cargo.lock" ||
        refuse "the packing left another Cargo.lock in the copy than the committed one" \
            "($project/Cargo.lock). Nothing was put in place"
fi
packed=$target/services/wasm32-wasip1/release/packages/$name.psi
[ -f "$packed" ] || refuse "cargo-psibase ended well and $packed is not there"
meta=$(unzip -p "$packed" meta.json) || refuse "$packed holds no meta.json"
echo "$meta" | grep -q "\"name\":\"$name\"" ||
    refuse "the package that was made is not called $name. It says: $meta"
if [ -n "$site_file" ]; then
    unzip -Z1 "$packed" | grep -q -x -F "$site_file" ||
        refuse "the package that was made does not hold $site_file: the client plugin of" \
            "$source/client-plugin is not in it. Nothing was put in place"
fi

out=$top/out/packages
mkdir -p "$out" || refuse "could not make $out"
[ ! -e "$out/$name.psi.part" ] ||
    refuse "$out/$name.psi.part is there: an earlier run did not finish. Look at it," \
        "remove it, and run this again"
cp "$packed" "$out/$name.psi.part" || refuse "could not copy the package to $out"
{
    echo "package $name"
    echo "account $account"
    echo "source $source"
    echo "pin $built_at"
    echo "tree $tree_now"
    echo "against $pin"
    echo "made-by cargo-psibase package (rust/cargo-psibase) of $pin"
    echo "sha256 $(sum "$out/$name.psi.part")  $name.psi"
    [ -z "$site_file" ] ||
        echo "plugin $plugin_sum  $site_file (the sha256 of the module, not compressed)"
    echo "meta $meta"
} > "$out/$name.from.part" || refuse "could not write $out/$name.from.part"
if [ -e "$out/$name.psi" ]; then
    # Moved aside, never removed.
    before=$top/out/packages.before/$name.$(date +%Y%m%d-%H%M%S).$$
    mkdir -p "$top/out/packages.before" || refuse "could not make out/packages.before"
    mv "$out/$name.psi" "$before.psi" || refuse "could not move the package before aside"
    [ ! -f "$out/$name.from" ] || mv "$out/$name.from" "$before.from" ||
        refuse "could not move $out/$name.from aside"
fi
mv "$out/$name.psi.part" "$out/$name.psi" && mv "$out/$name.from.part" "$out/$name.from" ||
    refuse "could not put $out/$name.psi in place"
say "$account: out/packages/$name.psi ($(wc -c < "$out/$name.psi" | tr -d ' ') bytes," \
    "sha256 $(sum "$out/$name.psi"))"
say "what it says of itself: $meta"

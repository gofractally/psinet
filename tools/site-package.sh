#!/bin/sh
# Makes the package of a SITE psinet holds a copy of: a package of psibase
# that is a site and no service of its own tree (the dock, `Home`), with
# psinet's copy of its page compiled in the place of psibase's. The package
# keeps psibase's name, so in psinet's set it stands IN THE PLACE of the
# base's package (tools/set-folder.py) and nothing else of the set changes.
#
#   tools/site-package.sh <account>
#   tools/site-package.sh <account> --as-the-pin
#
# WHICH. A table `[[site]]` of formula.toml: the account, the folder of
# psinet's own tree that holds the copy (`source`), the package's name
# (`package`), and the folder of the pinned psibase tree the copy was made
# from (`place`).
#
# WHAT IS PSINET'S IN THE PACKAGE, AND WHAT IS THE BASE'S. psibase makes
# such a package in its CMake build, which psinet does not run. This tool
# builds the page (<source>/ui) and takes the original settings, plugin and metadata
# from the pin's own package in the cache (out/cache/<pin>/share/psibase/
# packages/<Name>.psi): its description of itself (meta.json), its install
# script, the site's settings, the client plugin. So it REFUSES a copy
# that changes what those parts are made from (<source>/client-plugin,
# <source>/site-settings, <source>/postinstall.json must be the pin's,
# file for file): a change there needs a tool that builds that part, and
# this is not it.
#
# Supervisor additionally compiles its broker and permits the local XIntro
# socket in the host frame. These changes live under supervisor/ alongside
# the page patch. The --as-the-pin path still reproduces the base package.
#
# HOW THE PAGE IS COMPILED. As tools/package.sh compiles an account's
# page: in the page tree (out/pages/<pin>/, tools/page-tree.sh), the copy
# put in the place of its source (what stands there is moved aside, never
# removed), by the page's own `yarn build`, WITH THE NETWORK OFF FOR YARN.
# The whole copy is put there, not the page alone: the page's build reads
# folders beside it. A built page that holds the name of the home folder,
# of psinet's folder or of the page tree is refused.
#
# THE DOCK AND THE BILLING APP. The dock's page prepares the queries it
# asks the billing app against that app's published schema. On psinet the
# billing app is psinet's own (fuel/), so its schema is laid in the page
# tree for the dock's build as psinet's commit holds it
# (fuel/client-plugin/schema.bin, at packages/system/Fuel/client-plugin/):
# the dock's page reads no file of psibase's billing service.
#
# HOW THE PACKAGE IS PUT TOGETHER. As psibase's own rule does it
# (libraries/psibase/sdk/pack_service.cmake of the pin, `SITE`): the site's
# files in one folder (the built page, the settings, the client plugin
# written back out of Brotli by node), compressed in place by the pin's
# `cargo-psibase compress-site`, and the file written by the pin's
# pack_psi.py, whose bytes depend only on the contents. THEN EVERY PART
# TAKEN FROM THE BASE'S PACKAGE MUST BE, IN WHAT WAS STAGED, THE BASE'S
# BYTES AGAIN (the settings as they are, the plugin compressed again): a
# compressor that is not the base's would show there, and nothing is put
# in place. And the package must hold the page's document, its
# _immutable.txt and every file the page's build left.
#
# --as-the-pin IS THE TEST OF THIS TOOL'S WAY: the same steps on the PIN'S
# OWN FOLDER instead of psinet's copy. What comes out must be the base's
# package byte for byte (one sha256); it says so, or it refuses and names
# the members that differ. Nothing is put in out/packages by it.
#
# NEEDS: the cache of the pin with its packages and the copy of the pin
# (`sh tools/build.sh`), the pin's cargo-psibase (`sh tools/accounts.sh`
# builds it), the page tree (`sh tools/page-tree.sh ...`), and node 22
# first on PATH.
#
# WHAT IT LEAVES. out/packages/<Name>.psi and <Name>.from: what it was
# made of, the file's sha256, the base's package it takes the place of,
# how many members are the base's bytes, and the package's description of
# itself. The file before is moved to out/packages.before/. What was
# staged stays under out/own/<pin>/. THIS SCRIPT REMOVES NOTHING.
#
# PSINET_RUN, as in tools/package.sh, is put in front of the command that
# builds the page.
set -u
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
formula=$top/formula.toml
lock=$top/psibase.lock
say() { echo "site-package: $*"; }
refuse() { echo "site-package: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
need() { have "$1" || refuse "the tool '$1' is not on PATH ($2)"; }
if have sha256sum; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi

usage="usage: site-package.sh <account> [--as-the-pin]"
account=${1:?$usage}
as_the_pin=
case ${2:-} in
    "") ;;
    --as-the-pin) as_the_pin=yes ;;
    *) refuse "$usage" ;;
esac
[ $# -le 2 ] || refuse "$usage"
case $account in
    - | *[!a-z0-9-]*) refuse "'$account' is not an account's name" ;;
esac
[ -f "$formula" ] || refuse "there is no $formula"
need git "it reads psinet's own commit"
need unzip "it reads the base's package"
need python3 "the pin's pack_psi.py writes the package"
need node "it writes the base's client plugin back out of Brotli"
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

# The site's table of the formula: its source, its package, its place.
table=$(awk -v want="$account" '
    function out() { if (seen && account == want) print source, package, place }
    /^\[\[site\]\]/ { out(); seen = 1; account = source = package = place = "-"; next }
    /^\[/ { out(); seen = 0; next }
    seen && /^[a-z]+ *= *"/ {
        key = $1
        value = $0
        sub(/^[a-z]+ *= *"/, "", value)
        sub(/".*$/, "", value)
        if (key == "account") account = value
        if (key == "source") source = value
        if (key == "package") package = value
        if (key == "place") place = value
    }
    END { out() }' "$formula")
[ -n "$table" ] || refuse "formula.toml names no site called $account ([[site]])"
place=${table##* }
table=${table% *}
source=${table% *}
name=${table#* }
case $name in
    - | *[!A-Za-z0-9]*) refuse "formula.toml: '$name' is not a package's name" ;;
esac
case $source in
    psibase/* | apps/* | *..* | /* | - | *[!A-Za-z0-9/_-]*)
        refuse "formula.toml: the source of $account is not a folder of psinet's own tree" ;;
esac
case $place in
    /* | *..* | - | *[!A-Za-z0-9/_-]*)
        refuse "formula.toml: '$place' is not a folder of psibase (place = \"packages/...\")" ;;
esac

src=$top/out/src/$pin
tree=$top/out/pages/$pin
base=$top/out/cache/$pin/share/psibase/packages/$name.psi
cargo_psibase=$top/out/target/$pin/rust/release/cargo-psibase
pack=$src/libraries/psibase/sdk/pack_psi.py
[ -f "$src/$place/ui/package.json" ] ||
    refuse "the copy of the pin holds no page at $place/ui ($src). First: sh tools/build.sh"
[ -f "$base" ] || refuse "the cache holds no $base. First: sh tools/build.sh"
[ -x "$cargo_psibase" ] || refuse "there is no $cargo_psibase. First: sh tools/accounts.sh"
[ -f "$pack" ] || refuse "the copy of the pin holds no $pack"
unzip -p "$base" meta.json | grep -q "\"name\":\"$name\"" ||
    refuse "$base does not say it is the package $name"
sh "$here/page-tree.sh" check > /dev/null 2>&1 ||
    refuse "there is no page tree of the pin that holds (sh tools/page-tree.sh check says" \
        "what is wrong). First: sh tools/page-tree.sh --yarn-from <tree> --psio-js-from <folder>"

if [ -n "$as_the_pin" ]; then
    tree_now=as-the-pin
else
    tree_now=$(git -C "$top" rev-parse --verify -q "HEAD:$source") ||
        refuse "psinet's commit holds no folder $source"
    [ -z "$(git -C "$top" status --porcelain -- "$source")" ] ||
        refuse "$source/ holds a change that is not committed. Commit it first"
    if [ "$source" = supervisor ]; then
        git -C "$top/psibase" ls-tree "$pin" packages/user/Supervisor packages/user/CommonApi |
            cmp -s - "$top/supervisor/upstream.trees" ||
            refuse "review Supervisor and CommonApi changes before applying the site watcher"
        git -C "$top/psibase" ls-tree "$pin" rust/psibase_broker rust/psibase_client_plugin rust/Cargo.lock |
            cmp -s - "$top/supervisor/broker.trees" ||
            refuse "review upstream broker changes before updating the browser runtime"
    else
        [ -f "$top/$source/ui/package.json" ] || refuse "$source holds no page (ui/package.json)"
        # Bring changes in the upstream dock and the shared library to the
        # maintainer's attention when the platform pin moves. Never overlay
        # upstream files on psinet's dock automatically.
        if [ "$source" = home ]; then
            git -C "$top/psibase" ls-tree "$pin" packages/user/Home packages/user/CommonApi |
                cmp -s - "$top/home/upstream.trees" ||
                refuse "upstream Home or CommonApi changed. Review the diff per home/FROM.md"
        fi
        page_name() { sed -n 's/^ *"name": *"\([^"]*\)",*$/\1/p' "$1" | head -n 1; }
        [ -n "$(page_name "$top/$source/ui/package.json")" ] &&
            [ "$(page_name "$top/$source/ui/package.json")" = "$(page_name "$src/$place/ui/package.json")" ] ||
            refuse "$source/ui/package.json does not name the page as the pin's does at $place/ui:" \
                "psibase's yarn project knows the page by that name, and its lock names it"
        # Every part this tool does not build must be the pin's, as the two
        # commits hold it: psibase's build leaves files in the copy of the pin.
        for part in client-plugin site-settings postinstall.json; do
            ours=$(git -C "$top" rev-parse --verify -q "HEAD:$source/$part")
            pins=$(git -C "$top/psibase" rev-parse --verify -q "$pin:$place/$part")
            [ "$ours" = "$pins" ] ||
                refuse "$source/$part is not the pin's $place/$part. This tool compiles the page" \
                    "and takes every other part of the package from the pin's own package: a" \
                    "change to $part needs a tool that builds it"
        done
    fi
fi

# ---- the page, compiled in the place of its source ----
stamp=$(date +%Y%m%d-%H%M%S).$$
aside=$top/out/pages.before/$pin
mkdir -p "$aside" "$top/out/packages.before" || refuse "could not make $aside"
[ ! -e "$tree/$place" ] || mv "$tree/$place" "$aside/$account.$stamp" ||
    refuse "could not move what stands at $tree/$place aside"
# Supervisor builds with its own request types in the page tree's common
# library. The pin's library is put back when that page is built or its
# build is refused, before any other application builds in this tree.
common_aside=
common_back() {
    [ -n "$common_aside" ] || return 0
    [ ! -d "$tree/$protocol" ] || mv "$tree/$protocol" "$aside/typed.$stamp" || return 1
    mv "$common_aside" "$tree/$protocol" || return 1
    common_aside=
}
refuse_page() {
    common_back || echo "site-package: the pin's common library is still at $common_aside" >&2
    refuse "$@"
}
if [ -n "$as_the_pin" ]; then
    cp -R "$src/$place" "$tree/$place" || refuse "could not put the pin's $place in the page tree"
elif [ "$source" = supervisor ]; then
    cp -R "$src/$place" "$tree/$place" || refuse "could not stage Supervisor"
    git -C "$top" apply --no-index --whitespace=error --directory="out/pages/$pin" \
        --include="out/pages/$pin/$place/ui/src/*" "$source/sites.patch" &&
        grep -q 'dock-sites' "$tree/$place/ui/src/host/frame.ts" ||
        refuse "the site watcher does not apply cleanly to the pinned Supervisor"
    # Build with the packed request types in this host, then restore the
    # common library before any other application builds in this tree.
    protocol=packages/user/CommonApi/common/packages/common-lib/src
    diff -rq "$src/$protocol" "$tree/$protocol" >/dev/null || refuse "unexpected shared protocol in page tree"
    mv "$tree/$protocol" "$aside/common.$stamp" || refuse "could not stage shared protocol"
    common_aside=$aside/common.$stamp
    cp -R "$src/$protocol" "$tree/$protocol" || refuse_page "could not stage shared types"
    git -C "$top" apply --no-index --whitespace=error --directory="out/pages/$pin" \
        "$source/host.patch" || refuse_page "the typed host does not apply after the site watcher"
else
    mkdir -p "$tree/$place" &&
        git -C "$top" archive "HEAD:$source" | tar -x -C "$tree/$place" ||
        refuse "could not put $source, as psinet's commit holds it, at $tree/$place"
    if [ "$source" = home ]; then
        billing=packages/system/Fuel/client-plugin
        [ ! -e "$tree/$billing" ] || mv "$tree/$billing" "$aside/fuel-schema.$stamp" ||
            refuse "could not move what stands at $tree/$billing aside"
        mkdir -p "$tree/$billing" &&
            git -C "$top" cat-file blob HEAD:fuel/client-plugin/schema.bin > "$tree/$billing/schema.bin" ||
            refuse "could not put fuel/client-plugin/schema.bin, as psinet's commit holds it, at $tree/$billing"
    fi
fi
what=$source/ui
[ -z "$as_the_pin" ] || what="the pin's own $place/ui"
say "$account: building the page ($what) in the place of $place/ui of the page tree, the" \
    "network off for yarn${run:+ (through '$run')}"
# The stand-alone query tool contains the word "inline". Keep its output
# outside Tailwind's scan, as the platform build does.
if [ "$account" = supervisor ]; then
    (cd "$tree/$place/ui" && YARN_ENABLE_NETWORK=0 YARN_ENABLE_TELEMETRY=0 $run yarn queries &&
        mv .tmp "$aside/queries.$stamp") || refuse_page "could not prepare Supervisor queries"
fi
(cd "$tree/$place/ui" && export YARN_ENABLE_NETWORK=0 YARN_ENABLE_TELEMETRY=0 && $run yarn build) ||
    refuse_page "the page was not built. What the build said is above"
common_back || refuse "could not put the pin's common library back in the page tree (it is at $common_aside)"
dist=$tree/$place/ui/dist
[ -f "$dist/index.html" ] && [ -f "$dist/_immutable.txt" ] ||
    refuse "the page's build ended well and $dist holds no index.html, or no _immutable.txt"
for pair in "the home folder=${HOME:-}" "psinet's folder=$top" "the page tree=$tree"; do
    real=${pair#*=}
    case $real in
        "" | /) continue ;;
    esac
    places=$(LC_ALL=C grep -r -a -o -F -e "$real/" "$dist" | wc -l | tr -d ' ')
    [ "$places" = 0 ] ||
        refuse "the page that was built holds, in $places places, the name of ${pair%%=*} on" \
            "this machine: a page is sent to everybody who opens it. Nothing was packed"
done
page_count=$(find "$dist" -type f | wc -l | tr -d ' ')
page_sum=$(sum "$dist/index.html")

# ---- the package, put together as the pin's own rule does it ----
staged=$top/out/own/$pin/$account-site-$tree_now
[ ! -e "$staged" ] || mv "$staged" "$top/out/packages.before/$name.staged.$stamp" ||
    refuse "could not move what an earlier run staged ($staged) aside"
site=$staged/package/site/$account
mkdir -p "$staged/base" "$site" || refuse "could not make $staged"
unzip -q "$base" -d "$staged/base" || refuse "$base could not be read"
cp "$staged/base/meta.json" "$staged/package/meta.json" || refuse "the base's package has no meta.json"
parts=meta.json
if [ -d "$staged/base/script" ]; then
    cp -R "$staged/base/script" "$staged/package/script" || refuse "could not stage the script"
    parts="$parts script"
fi
cp -R "$dist/." "$site/" || refuse "could not stage the built page"
settings=$tree/$place/site-settings
kept=
if [ -d "$settings" ]; then
    for file in "$settings"/* "$settings"/.[!.]*; do
        [ -f "$file" ] || continue
        cp "$file" "$site/$(basename "$file")" || refuse "could not stage $(basename "$file")"
        if [ "$account" = supervisor ] && [ -z "$as_the_pin" ] && [ "$(basename "$file")" = _csp-paths ]; then
            # Device sync opens the same-network introducer from the host frame.
            node -e '
                const fs = require("fs"), path = process.argv[1];
                const text = fs.readFileSync(path, "utf8"), old = JSON.parse(text)["/host.html"];
                const next = old.replace("wss://x-events.{{root}};", "wss://x-events.{{root}} wss://x-intro.{{root}};");
                if (old === next || !text.includes(old)) process.exit(1);
                fs.writeFileSync(path, text.replace(old, next));
            ' "$site/_csp-paths" || refuse "review the pinned host frame policy"
        else
            kept="$kept site/$account/$(basename "$file")"
        fi
    done
fi
plugin=site/$account/client/client-plugin.wasm
if [ "$account" = supervisor ]; then
    plugin=site/supervisor/supervisor.wasm
    [ -f "$staged/base/$plugin.br" ] || refuse "missing pinned broker"
fi
from_base() { # <member>: the base's own bytes of it are staged, if the base has it
    if [ -f "$staged/base/$1.br" ]; then
        mkdir -p "$(dirname "$staged/package/$1")" && node -e '
            const fs = require("fs"), zlib = require("zlib");
            fs.writeFileSync(process.argv[2], zlib.brotliDecompressSync(fs.readFileSync(process.argv[1])));
        ' "$staged/base/$1.br" "$staged/package/$1" ||
            refuse "node could not write the base's $1 back out of Brotli"
        kept="$kept $1.br"
    elif [ -f "$staged/base/$1" ]; then
        mkdir -p "$(dirname "$staged/package/$1")" && cp "$staged/base/$1" "$staged/package/$1" ||
            refuse "could not stage the base's $1"
        kept="$kept $1"
    else
        return 1
    fi
}
if [ "$account" = supervisor ] && [ -z "$as_the_pin" ]; then
    $run sh "$top/supervisor/build-broker.sh" "$pin" "$staged/package/$plugin" \
        "${PSINET_CARGO:-$(in_file PSINET_CARGO)}" || refuse "could not build the browser broker"
else
    from_base "$plugin" || :
fi
if [ "$account" = supervisor ]; then
    # The host frame fetches this module to make a transaction. The pin
    # builds it and no patch here touches it: the base's bytes are kept.
    from_base site/supervisor/transaction-maker.wasm || refuse "missing pinned transaction maker"
fi
"$cargo_psibase" compress-site "$site" || refuse "the pin's cargo-psibase did not compress the site"
# What was taken from the base's package is the base's bytes again.
kept_count=0
for member in meta.json $(cd "$staged/base" && find script -type f 2> /dev/null) $kept; do
    cmp -s "$staged/base/$member" "$staged/package/$member" ||
        refuse "$member, as staged, is not the bytes the base's package carries for it (a" \
            "setting compressed otherwise, or another compressor than the base's). Nothing" \
            "was put in place; what was staged is in $staged"
    kept_count=$((kept_count + 1))
done
made=$staged/$name.psi
python3 -I "$pack" "$made" "$staged/package" $parts site ||
    refuse "the pin's pack_psi.py did not write the package"
members=$(unzip -Z1 "$made") || refuse "$made could not be listed"
holds() { echo "$members" | grep -q -x -F -e "$1" -e "$1.br"; }
holds "site/$account/index.html" && holds "site/$account/_immutable.txt" ||
    refuse "the package that was made does not hold the page's document and _immutable.txt"
# Every file the build left is in the package. (Not: every file
# _immutable.txt names. The dock's own list names its worker under the
# name the bundler gave it, and the dock's build then writes that file as
# /sw.js: the pin's own package carries the list so, one name without a
# file.)
(cd "$dist" && find . -type f) | sed 's/^\.\///' > "$staged/built-files" ||
    refuse "the built page could not be listed"
while IFS= read -r one; do
    [ -z "$one" ] || holds "site/$account/$one" ||
        refuse "the package that was made does not hold site/$account/$one, which the" \
            "page's build left. Nothing was put in place"
done < "$staged/built-files"
# Member by member against the base's package: how much is the base's bytes.
mkdir -p "$staged/made" && unzip -q "$made" -d "$staged/made" || refuse "$made could not be read"
total=0 same=0 differing=
for member in $members; do
    total=$((total + 1))
    if cmp -s "$staged/base/$member" "$staged/made/$member"; then
        same=$((same + 1))
    else
        differing="$differing $member"
    fi
done
base_count=$(unzip -Z1 "$base" | wc -l | tr -d ' ')

if [ -n "$as_the_pin" ]; then
    [ "$(sum "$made")" = "$(sum "$base")" ] ||
        refuse "the package made of the PIN'S OWN folder is not the base's package" \
            "($same of $total members are its bytes; these differ or are not the base's:" \
            "$differing). This tool's way is not the pin's here; $made stays"
    say "$account: the package made of the pin's own $place is the base's $name.psi byte for" \
        "byte: sha256 $(sum "$made"), $total members"
    say "    (the page built here: $page_count files; nothing was put in out/packages)"
    exit 0
fi

out=$top/out/packages
mkdir -p "$out" || refuse "could not make $out"
meta=$(unzip -p "$made" meta.json) || refuse "$made holds no meta.json"
{
    echo "package $name"
    echo "account $account"
    echo "source $source"
    echo "tree $tree_now"
    echo "against $pin"
    [ "$source" != home ] || [ -n "$as_the_pin" ] ||
        echo "billing-schema $(git -C "$top" rev-parse HEAD:fuel/client-plugin/schema.bin)"
    echo "made-by yarn build in the page tree; cargo-psibase compress-site and pack_psi.py of $pin"
    echo "sha256 $(sum "$made")  $name.psi"
    echo "in-place-of the base's $name.psi, sha256 $(sum "$base") ($base_count members)"
    echo "page $page_sum  site/$account/index.html (the sha256 of the document, not compressed; $page_count files, compiled in the place of $place/ui)"
    echo "members $total; $same of them are the base's bytes ($kept_count taken from the base's package, the others built here the same)"
    echo "differing$differing"
    echo "meta $meta"
} > "$out/$name.from.part" || refuse "could not write $out/$name.from.part"
if [ -e "$out/$name.psi" ]; then
    # Moved aside, never removed.
    before=$top/out/packages.before/$name.$stamp
    mv "$out/$name.psi" "$before.psi" || refuse "could not move the package before aside"
    [ ! -f "$out/$name.from" ] || mv "$out/$name.from" "$before.from" ||
        refuse "could not move $out/$name.from aside"
fi
cp "$made" "$out/$name.psi" && mv "$out/$name.from.part" "$out/$name.from" ||
    refuse "could not put $out/$name.psi in place"
say "$account: out/packages/$name.psi ($(wc -c < "$out/$name.psi" | tr -d ' ') bytes," \
    "sha256 $(sum "$out/$name.psi")); it takes the place of the base's $name.psi"
say "    $total members, $same of them the base's bytes; the page is $page_count files, index.html" \
    "sha256 $page_sum"
say "what it says of itself: $meta"

#!/bin/sh
# Makes the tree psinet's pages are compiled in: a copy of the pinned
# psibase tree that has what psibase's own page build has before it
# compiles a page, WITH NOTHING FETCHED AND NOTHING INSTALLED.
#
#   tools/page-tree.sh --yarn-from <tree> --psio-js-from <folder>
#   tools/page-tree.sh check [<other page tree>]
#
# WHY A TREE. A page of psibase is a member of psibase's one yarn project:
# its files reach the project's shared settings three folders up, and the
# project's lock names the page by its folder. A page psinet holds a copy
# of (fuel/ui, home/ui) is therefore compiled IN THE PLACE of its source,
# inside a copy of the pin: tools/package.sh and tools/site-package.sh put
# it there. This tool makes that copy ready, once for a pin:
# out/pages/<pin>/.
#
# WHAT psibase's BUILD DOES FIRST (web-apps.cmake of the pin), and what
# stands for each here:
#
#   `yarn` at the top (the project's packages, from the network)
#       THE TWO FOLDERS yarn keeps them in, .caches/yarn and .yarn, are
#       COPIED from <tree>: any tree of psibase on this machine that has
#       them. Taken only while <tree>'s yarn.lock and .pnp.cjs are byte
#       for byte the pin's (sha256): then they are what `yarn` would
#       leave here.
#   PSIO's JavaScript built (`npm ci`, `npm run build` in a copy of
#   external/psio/js): the compiler of a page's queries and the run time
#   a page ships
#       COPIED from <folder>: a folder that holds that build (dist/,
#       tools/) beside the sources it was made from. Taken only while
#       those sources (src, tools, package.json, package-lock.json,
#       tsconfig.json) are, file for file, the pin's external/psio/js.
#       The run time's six files are then put where the yarn project's
#       member `psio` has them (packages/psio-pql-runtime/dist).
#   the common library built (`yarn build` in its folder)
#       A page's build compiles the library from its source; of the
#       built folder it reads ONE file, dist/preferences.js (packages/
#       vite.shared.ts, where a page's document names
#       /common/preferences.js). That file is TAKEN FROM THE PIN'S OWN
#       PACKAGE CommonApi in the cache (site/common-api/common/
#       preferences.js.br, written back out of Brotli by node): the file
#       psibase's build made at the pin. Nothing else of the built folder
#       is here, and nothing is compiled for it.
#
# Each page's own queries are prepared by the tool that builds the page,
# not here.
#
# NEEDS: the copy of the pin and the cache with its packages
# (`sh tools/build.sh`), and node on PATH (the version psibase's pages
# are built with: 22).
#
# WHAT IT LEAVES: out/pages/<pin>/, and in it .psinet/FROM, which says
# what each part was taken from, with the sums. A tree that is there
# already is not touched: the tool says so and stops. THIS SCRIPT REMOVES
# NOTHING. On a file system that can (APFS) the copies share their bytes
# with what they were copied from and take no room of their own.
#
# `check` reads the tree again: the two files of yarn against the pin,
# the note, and the three parts.
set -u
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
lock=$top/psibase.lock
say() { echo "page-tree: $*"; }
refuse() { echo "page-tree: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
need() { have "$1" || refuse "the tool '$1' is not on PATH ($2)"; }
if have sha256sum; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi
usage="usage: page-tree.sh --yarn-from <tree> --psio-js-from <folder>   |   check [<other page tree>]"

pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
copy=$top/out/src/$pin
tree=$top/out/pages/$pin
note=$tree/.psinet/FROM
common=packages/user/CommonApi/common/packages/common-lib
package=$top/out/cache/$pin/share/psibase/packages/CommonApi.psi
member=site/common-api/common/preferences.js.br
runtime="pql-runtime.js pql-runtime.js.map pql-runtime.d.ts pql-errors.js pql-errors.js.map pql-errors.d.ts"

# The copy of a folder: sharing its bytes where the file system can.
if [ "$(uname -s)" = Darwin ]; then
    copy_of() { cp -cR "$1" "$2"; }
else
    copy_of() { cp -R "$1" "$2"; }
fi

check() {
    [ -f "$note" ] || refuse "there is no page tree of the pin ($tree). First: $usage"
    wrong=0
    grep -qx "pin $pin" "$note" || refuse "$tree is not a page tree of $pin"
    for file in pql-prepare.js pql-runtime.js; do
        said=$(awk -v name="$file" '$1 == name { print $3 }' "$note")
        [ -n "$said" ] && [ "$(sum "$tree/.psinet/psio-js/dist/$file")" = "$said" ] ||
            refuse "$file differs from the prepared tree's record"
    done
    for file in yarn.lock .pnp.cjs; do
        [ "$(sum "$tree/$file")" = "$(sum "$copy/$file")" ] ||
            { say "WRONG: $file is not the pin's"; wrong=1; }
    done
    [ -d "$tree/.caches/yarn" ] && [ -d "$tree/.yarn" ] ||
        { say "WRONG: yarn's two folders are not both there"; wrong=1; }
    for file in dist/pql-prepare.js tools/pql-prepare.mjs; do
        [ -f "$tree/.psinet/psio-js/$file" ] ||
            { say "WRONG: .psinet/psio-js/$file is not there"; wrong=1; }
    done
    for file in $runtime; do
        cmp -s "$tree/.psinet/psio-js/dist/$file" "$tree/packages/psio-pql-runtime/dist/$file" ||
            { say "WRONG: packages/psio-pql-runtime/dist/$file is not the built one"; wrong=1; }
    done
    said=$(awk '$1 == "preferences" { print $3 }' "$note")
    [ -n "$said" ] && [ "$(sum "$tree/$common/dist/preferences.js")" = "$said" ] ||
        { say "WRONG: $common/dist/preferences.js is not the file the note names"; wrong=1; }
    [ "$wrong" = 0 ] || refuse "$tree is not what its note says"
    say "$tree: yarn's two files are the pin's; PSIO's JavaScript, the run time and"
    say "    preferences.js are there as the note says ($note)"
}

if [ "${1:-}" = check ]; then
    [ "$#" -le 2 ] || refuse "$usage"
    if [ "$#" = 2 ]; then
        tree=$(CDPATH= cd "$2" && pwd -P) || refuse "$usage"
        note=$tree/.psinet/FROM
    fi
    check
    exit 0
fi
yarn_from= psio_from=
while [ $# -gt 0 ]; do
    case $1 in
        --yarn-from) yarn_from=${2:-}; shift 2 || refuse "$usage" ;;
        --psio-js-from) psio_from=${2:-}; shift 2 || refuse "$usage" ;;
        *) refuse "$usage" ;;
    esac
done
[ -n "$yarn_from" ] && [ -n "$psio_from" ] || refuse "$usage"
need node "it writes one file of the pin's package back out of Brotli"
need unzip "it reads the pin's package CommonApi"
[ -d "$copy/packages" ] || refuse "there is no copy of the pin ($copy). First: sh tools/build.sh"
[ -f "$package" ] || refuse "the cache has no $package. First: sh tools/build.sh"
yarn_from=$(cd "$yarn_from" 2> /dev/null && pwd -P) || refuse "--yarn-from names no folder"
psio_from=$(cd "$psio_from" 2> /dev/null && pwd -P) || refuse "--psio-js-from names no folder"

# ---- everything is looked at first; nothing is written yet ----
for file in yarn.lock .pnp.cjs; do
    [ -f "$yarn_from/$file" ] || refuse "$yarn_from has no $file"
    [ "$(sum "$yarn_from/$file")" = "$(sum "$copy/$file")" ] ||
        refuse "$file of $yarn_from is not the pin's (sha256 $(sum "$yarn_from/$file");" \
            "the pin's is $(sum "$copy/$file")): its yarn folders are another project's"
done
[ -d "$yarn_from/.caches/yarn" ] && [ -d "$yarn_from/.yarn" ] ||
    refuse "$yarn_from does not hold both .caches/yarn and .yarn"
for file in dist/pql-prepare.js dist/pql-runtime.js tools/pql-prepare.mjs; do
    [ -f "$psio_from/$file" ] || refuse "$psio_from has no $file: it is not PSIO's JavaScript, built"
done
for part in src tools package.json package-lock.json tsconfig.json; do
    [ -e "$psio_from/$part" ] || refuse "$psio_from has no $part: the sources its build was" \
        "made from are not beside it, so it cannot be held to the pin's"
    diff -rq "$psio_from/$part" "$copy/external/psio/js/$part" > /dev/null 2>&1 ||
        refuse "$part of $psio_from is not the pin's external/psio/js/$part: that build is of" \
            "other sources"
done
for file in $runtime; do
    [ -f "$psio_from/dist/$file" ] || refuse "$psio_from/dist has no $file"
done
unzip -l "$package" "$member" > /dev/null 2>&1 || refuse "$package holds no $member"
[ ! -e "$tree" ] || refuse "there is a page tree of the pin already ($tree): it is not" \
    "touched. \`sh tools/page-tree.sh check\` reads it again; to make another, move it aside"

# ---- written: beside its place first, put there when it is whole ----
making=$top/out/pages/making.$pin.$(date +%Y%m%d-%H%M%S).$$
mkdir -p "$top/out/pages" || refuse "out/pages could not be made"
copy_of "$copy" "$making" || refuse "the copy of the pin could not be copied (what was written" \
    "stays in $making)"
# A local base build ran yarn in the source copy. Its folders came with it.
if [ "$yarn_from" != "$copy" ]; then
    for part in .caches .yarn; do
        [ ! -e "$making/$part" ] || refuse "the source already has $part; use --yarn-from $copy"
        copy_of "$yarn_from/$part" "$making/$part" || refuse "could not copy $part"
    done
fi
mkdir -p "$making/.psinet/psio-js" "$making/packages/psio-pql-runtime/dist" "$making/$common/dist" ||
    refuse "the tree's own folders could not be made"
copy_of "$psio_from/dist" "$making/.psinet/psio-js/dist" || refuse "PSIO's dist could not be copied"
copy_of "$psio_from/tools" "$making/.psinet/psio-js/tools" || refuse "PSIO's tools could not be copied"
for file in $runtime; do
    cp "$psio_from/dist/$file" "$making/packages/psio-pql-runtime/dist/$file" ||
        refuse "the run time's $file could not be copied"
done
unzip -p "$package" "$member" > "$making/.psinet/preferences.js.br" ||
    refuse "$member could not be read out of $package"
node -e '
    const fs = require("fs"), zlib = require("zlib");
    fs.writeFileSync(process.argv[2], zlib.brotliDecompressSync(fs.readFileSync(process.argv[1])));
' "$making/.psinet/preferences.js.br" "$making/$common/dist/preferences.js" ||
    refuse "node could not write preferences.js back out of Brotli"
[ -s "$making/$common/dist/preferences.js" ] || refuse "preferences.js came out empty"
{
    echo "pin $pin"
    echo "yarn $yarn_from"
    echo "yarn.lock sha256 $(sum "$making/yarn.lock")"
    echo ".pnp.cjs sha256 $(sum "$making/.pnp.cjs")"
    echo "yarn-archives $(find "$making/.caches/yarn" -type f | wc -l | tr -d ' ')"
    echo "psio-js $psio_from"
    echo "psio-js-sources as the pin's external/psio/js: src tools package.json package-lock.json tsconfig.json"
    echo "pql-prepare.js sha256 $(sum "$making/.psinet/psio-js/dist/pql-prepare.js")"
    echo "pql-runtime.js sha256 $(sum "$making/.psinet/psio-js/dist/pql-runtime.js")"
    echo "preferences sha256 $(sum "$making/$common/dist/preferences.js")"
    echo "preferences-from $package ($member, sha256 $(sum "$making/.psinet/preferences.js.br"))"
    echo "package CommonApi.psi sha256 $(sum "$package")"
} > "$making/.psinet/FROM"
mv "$making" "$tree" || refuse "the tree could not be put in its place (it stays in $making)"
say "made $tree"
sed 's/^/page-tree:     /' "$note"
check

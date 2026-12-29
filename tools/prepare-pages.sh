#!/bin/sh
# Prepare Home and Fuel's page tree once per pin, after tools/build.sh.
# A normal base build has already run both package managers. For an imported
# base, use the same inputs as web-apps.cmake, or seed offline from a trusted
# page tree of this pin: sh tools/prepare-pages.sh --from /path/to/out/pages/<pin>
set -eu
here=$(CDPATH= cd "$(dirname "$0")" && pwd -P)
top=$(CDPATH= cd "$here/.." && pwd -P)
fail() { echo "prepare-pages: $*" >&2; exit 1; }
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$top/psibase.lock")
case $pin in ""|*[!0-9a-f]*) fail "bad psibase.lock pin" ;; esac
[ "${#pin}" = 40 ] || fail "incomplete psibase.lock pin"
src=$top/out/src/$pin
tree=$top/out/pages/$pin
seed=
if [ "$#" != 0 ]; then
    [ "$#" = 2 ] && [ "$1" = --from ] || fail "usage: prepare-pages.sh [--from <page tree>]"
    seed=$(CDPATH= cd "$2" && pwd -P)
    grep -qx "pin $pin" "$seed/.psinet/FROM" || fail "the seed must be a prepared page tree of $pin"
fi
[ -f "$top/out/cache/$pin/share/psibase/packages/CommonApi.psi" ] || fail "run sh tools/build.sh first"
if [ -e "$tree" ]; then
    # A cache transfer may have brought only out/pages and out/cache.
    [ -d "$src/external/psio/.git" ] || sh "$here/build.sh" page-sources "$tree/external/psio"
    exec sh "$here/page-tree.sh" check
fi
sh "$here/build.sh" page-sources ${seed:+"$seed/external/psio"}
[ -z "$seed" ] || sh "$here/page-tree.sh" check "$seed"
# Never let yarn regenerate a different project in the base's place.
for file in yarn.lock .pnp.cjs; do
    git -C "$top/psibase" show "$pin:$file" | cmp -s - "$src/$file" || fail "$file differs from the pin"
done

yarn_tree=$src
if [ ! -d "$src/.caches/yarn" ] || [ ! -s "$src/.yarn/install-state.gz" ]; then
    if [ -n "$seed" ]; then
        yarn_tree=$seed
    else
        echo "prepare-pages: installing the pinned Yarn workspace"
        (cd "$src" && YARN_ENABLE_TELEMETRY=0 yarn install --immutable)
        git -C "$top/psibase" show "$pin:.pnp.cjs" | cmp -s - "$src/.pnp.cjs" ||
            fail "Yarn did not reproduce the pin's .pnp.cjs"
    fi
fi
js=$top/out/build/$pin/psio-js
if [ ! -f "$js/dist/pql-prepare.js" ]; then
    # npm ci must run in its own folder, outside the Yarn project.
    js=$(mktemp -d "$top/out/page-psio.XXXXXXXX")
    inputs=$src/external/psio/js
    [ -z "$seed" ] || inputs=$seed/external/psio/js
    for part in src tools package.json package-lock.json tsconfig.json; do
        cp -R "$inputs/$part" "$js/"
    done
    if [ -n "$seed" ]; then
        cp -R "$seed/.psinet/psio-js/dist" "$js/"
    else
        echo "prepare-pages: building the pinned PSIO query compiler"
        (cd "$js" && export npm_config_cache="${npm_config_cache:-$top/out/npm}" &&
            npm ci --no-audit --no-fund && npm run build)
    fi
fi
exec sh "$here/page-tree.sh" --yarn-from "$yarn_tree" --psio-js-from "$js"

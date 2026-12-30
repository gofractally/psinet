#!/bin/sh
# Makes the Home package (the account home) from PsinetHome, psinet's fork of
# the standalone Home repository.
#
#   tools/home-package.sh
#
# Home is built entirely from its own repository: the page (ui), the client
# plugin (client-plugin), the site settings (site-settings), the postinstall
# script (postinstall.json) and the package metadata (meta.json). Nothing is
# taken from psibase's base Home.psi. The package keeps psibase's name, so in
# psinet's set it stands in the place of the base's Home package.
#
# The page is compiled in the page tree (out/pages/<pin>) in the place named
# by formula.toml's [[site]] table (place = "packages/user/Home"), because
# its yarn build uses the pinned psibase yarn workspace and CommonApi. The
# client plugin is built by the pin's cargo-psibase module in psibase's
# packages/user workspace there.
#
# NEEDS: the cache of the pin and the copy of the pin (sh tools/build.sh),
# the pin's cargo-psibase (sh tools/accounts.sh), the page tree
# (sh tools/page-tree.sh ...), and node 22 first on PATH.
#
# WHAT IT LEAVES: out/packages/Home.psi and Home.from; what was staged stays
# under out/own/<pin>/. THIS SCRIPT REMOVES NOTHING.
set -u
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
formula=$top/formula.toml
lock=$top/psibase.lock
account=home
say() { echo "home-package: $*"; }
refuse() { echo "home-package: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
need() { have "$1" || refuse "the tool '$1' is not on PATH ($2)"; }
if have sha256sum; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi
in_file() { # <NAME>: the line NAME=<value> of local.env
    [ ! -f "$top/local.env" ] || awk -v n="$1=" 'index($0, n) == 1 {
        print substr($0, length(n) + 1); exit }' "$top/local.env"
}
run=${PSINET_RUN:-$(in_file PSINET_RUN)}
need git "it reads psinet's own commit"
need tar "it copies the fork's tracked files"
need python3 "the pin's pack_psi.py writes the package"
need node "it builds the page"
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac

# The site table for home: its source and the place its page is compiled in.
table=$(awk -v want="$account" '
    function out() { if (seen && account == want) print source, place }
    /^\[\[site\]\]/ { out(); seen = 1; account = source = place = "-"; next }
    /^\[/ { out(); seen = 0; next }
    seen && /^[a-z]+ *= *"/ {
        key = $1; value = $0
        sub(/^[a-z]+ *= *"/, "", value); sub(/".*$/, "", value)
        if (key == "account") account = value
        if (key == "source") source = value
        if (key == "place") place = value
    }
    END { out() }' "$formula")
[ -n "$table" ] || refuse "formula.toml names no site called $account ([[site]])"
place=${table##* }
source=${table% *}
case $source in
    psibase/* | apps/* | *..* | /* | - | *[!A-Za-z0-9/_-]*)
        refuse "formula.toml: the source of $account is not a folder of psinet's own tree" ;;
esac
case $place in
    /* | *..* | - | *[!A-Za-z0-9/_-]*)
        refuse "formula.toml: '$place' is not a folder of psibase (place = \"packages/...\")" ;;
esac

repo=$top/$source
tree=$top/out/pages/$pin
src=$top/out/src/$pin
name=Home
cargo_psibase=$top/out/target/$pin/rust/release/cargo-psibase
pack=$src/libraries/psibase/sdk/pack_psi.py
[ -d "$repo/.git" ] || [ -f "$repo/.git" ] ||
    refuse "$source is not a git checkout (expected the PsinetHome submodule)"
[ -f "$repo/meta.json" ] || refuse "$source holds no meta.json"
[ -f "$repo/ui/package.json" ] || refuse "$source holds no page (ui/package.json)"
[ -f "$repo/client-plugin/Cargo.toml" ] || refuse "$source holds no client plugin"
[ -f "$pack" ] || refuse "the copy of the pin holds no $pack"
[ -x "$cargo_psibase" ] || refuse "there is no $cargo_psibase. First: sh tools/accounts.sh"
sh "$here/page-tree.sh" check > /dev/null 2>&1 ||
    refuse "there is no page tree of the pin (sh tools/page-tree.sh check says why)." \
        "First: sh tools/page-tree.sh --yarn-from <tree> --psio-js-from <folder>"

tree_now=$(git -C "$top" rev-parse --verify -q "HEAD:$source") ||
    refuse "psinet's commit holds no folder $source"
[ "$(git -C "$repo" rev-parse HEAD)" = "$tree_now" ] ||
    refuse "$source/ is at another commit than psinet's gitlink holds. Commit the submodule first"
[ -z "$(git -C "$top" status --porcelain -- "$source")" ] ||
    refuse "$source/ holds a change that is not committed. Commit it first"

# ---- the page, compiled in the place of Home/ui in the page tree ----
stamp=$(date +%Y%m%d-%H%M%S).$$
aside=$top/out/pages.before/$pin
mkdir -p "$aside" "$top/out/packages.before" || refuse "could not make $aside"
[ ! -e "$tree/$place" ] || mv "$tree/$place" "$aside/Home.$stamp" ||
    refuse "could not move what stands at $tree/$place aside"
mkdir -p "$tree/$place" &&
    git -C "$repo" archive HEAD | tar -x -C "$tree/$place" ||
    refuse "could not put $source at $place in the page tree"
say "$account: building the page ($source/ui) in the place of $place/ui, the network off" \
    "for yarn${run:+ (through '$run')}"
(cd "$tree/$place/ui" && export YARN_ENABLE_NETWORK=0 YARN_ENABLE_TELEMETRY=0 && $run yarn build) ||
    refuse "the page was not built. What the build said is above"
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

# ---- the client plugin, built from the fork's source ----
say "$account: building the client plugin ($source/client-plugin) with the pin's cargo-psibase"
module_dir=$top/out/target/$pin/home-plugin
(cd "$tree/$place/client-plugin" && $run "$cargo_psibase" module \
    --manifest-path "$tree/$place/client-plugin/Cargo.toml" \
    --target wasm32-wasip1 --target-dir "$module_dir" -- --locked) ||
    refuse "the client plugin of $source was not built. What cargo-psibase said is above"
module=$module_dir/wasm32-wasip1/release/home_client_plugin.wasm
[ -f "$module" ] || refuse "cargo-psibase ended well and $module is not there"
for pair in "the home folder=${HOME:-}" "psinet's folder=$top" "the page tree=$tree" "the copy=$module_dir"; do
    real=${pair#*=}
    case $real in
        "" | /) continue ;;
    esac
    places=$(LC_ALL=C grep -a -o -F -e "$real/" "$module" | wc -l | tr -d ' ')
    [ "$places" = 0 ] ||
        refuse "the client plugin that was built holds, in $places places, the name of" \
            "${pair%%=*}" "on this machine. Nothing was packed"
done
say "$account: client plugin is $(wc -c < "$module" | tr -d ' ') bytes, sha256 $(sum "$module")"

# ---- the package, entirely from the fork ----
staged=$top/out/own/$pin/$account-$tree_now
[ ! -e "$staged" ] || mv "$staged" "$top/out/packages.before/$name.staged.$stamp" ||
    refuse "could not move what an earlier run staged ($staged) aside"
package=$staged/package
site=$package/site/$account
mkdir -p "$package/script" "$site/client" || refuse "could not make $staged"
cp "$repo/meta.json" "$package/meta.json" || refuse "could not stage meta.json"
cp "$repo/postinstall.json" "$package/script/postinstall.json" || refuse "could not stage postinstall.json"
cp -R "$dist/." "$site/" || refuse "could not stage the built page"
for file in "$repo"/site-settings/* "$repo"/site-settings/.[!.]*; do
    [ -f "$file" ] || continue
    cp "$file" "$site/$(basename "$file")" || refuse "could not stage $(basename "$file")"
done
cp "$module" "$site/client/client-plugin.wasm" || refuse "could not stage the client plugin"
"$cargo_psibase" compress-site "$site" || refuse "the pin's cargo-psibase did not compress the site"
made=$staged/$name.psi
python3 -I "$pack" "$made" "$package" meta.json script site ||
    refuse "the pin's pack_psi.py did not write the package"
members=$(unzip -Z1 "$made") || refuse "$made could not be listed"
holds() { echo "$members" | grep -q -x -F -e "$1" -e "$1.br"; }
holds "site/$account/index.html" && holds "site/$account/_immutable.txt" ||
    refuse "the package that was made does not hold the page's document and _immutable.txt"
holds "site/$account/client/client-plugin.wasm" ||
    refuse "the package that was made does not hold the client plugin"
(cd "$dist" && find . -type f) | sed 's/^\.\///' > "$staged/built-files" ||
    refuse "the built page could not be listed"
while IFS= read -r one; do
    [ -z "$one" ] || holds "site/$account/$one" ||
        refuse "the package does not hold site/$account/$one, which the page's build left"
done < "$staged/built-files"

out=$top/out/packages
mkdir -p "$out" || refuse "could not make $out"
meta=$(unzip -p "$made" meta.json) || refuse "$made holds no meta.json"
base=$top/out/cache/$pin/share/psibase/packages/$name.psi
base_count=$(unzip -Z1 "$base" 2>/dev/null | wc -l | tr -d ' ')
{
    echo "package $name"
    echo "account $account"
    echo "source $source"
    echo "tree $tree_now"
    echo "against $pin"
    echo "made-by yarn build in the page tree, cargo-psibase module and compress-site, and pack_psi.py of $pin; from PsinetHome"
    echo "sha256 $(sum "$made")  $name.psi"
    echo "in-place-of the base's $name.psi, sha256 $(sum "$base") ($base_count members)"
    echo "page $page_sum  site/$account/index.html (the sha256 of the document, not compressed; $page_count files, compiled in the place of $place/ui)"
    echo "meta $meta"
} > "$out/$name.from.part" || refuse "could not write $out/$name.from.part"
if [ -e "$out/$name.psi" ]; then
    before=$top/out/packages.before/$name.$stamp
    mv "$out/$name.psi" "$before.psi" || refuse "could not move the package before aside"
    [ ! -f "$out/$name.from" ] || mv "$out/$name.from" "$before.from" ||
        refuse "could not move $out/$name.from aside"
fi
cp "$made" "$out/$name.psi" && mv "$out/$name.from.part" "$out/$name.from" ||
    refuse "could not put $out/$name.psi in place"
say "$account: out/packages/$name.psi ($(wc -c < "$out/$name.psi" | tr -d ' ') bytes," \
    "sha256 $(sum "$out/$name.psi")); from PsinetHome $tree_now"
say "what it says of itself: $meta"

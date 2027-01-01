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
# as the client plugin of psibase's own billing service is), it is built
# first: for wasm32-unknown-unknown, with the lock held (--locked), by the
# pin's `cargo-psibase module`, the command psibase has for a module that
# is not a service. Every outside crate of its lock must be one a lock of
# psibase's own names at the pin (tools/check-lock.sh: the two locks of
# psibase's services, the lock of its own tools, rust/Cargo.lock, and the
# lock of each module of psibase's that has one of its own: a package's
# client plugin or view, and the plugins and views psibase's tests build,
# rust/*/tests/*). The module is put where the service crate's `data` line takes the
# site from, client-plugin/dist/client/client-plugin.wasm OF THE COPY, in a
# folder made new each run (one an earlier run left is moved aside), and
# cargo-psibase packs it, compressed, as the account's site. THE PACKAGE IS
# REFUSED unless it then holds site/<account>/client/client-plugin.wasm.br:
# a package of an app that has a client plugin, made without it, would
# install an app whose plugin no client can load.
#
# THE TERMINAL VIEW. Where the folder holds one beside the client plugin
# (<source>/cli-view/, again a crate with a workspace and a lock of its
# own, as the terminal view of psibase's billing service is), it is built
# the same way after the plugin and held to the same rules: the lock held,
# every outside crate of it one a lock of psibase's own names at the pin
# (the two locks of the services, and the lock of each terminal view there
# that has one). It is put beside the plugin, at
# client-plugin/dist/cli/cli.wasm of the copy, where psibase's own build
# puts its billing service's view, and THE PACKAGE IS REFUSED unless it
# then holds site/<account>/cli/cli.wasm.br.
#
# THE PAGE. Where the folder holds one (<source>/ui/package.json), it is
# compiled and packed as the account's site, beside the modules. The page
# is compiled as a member of psibase's one yarn project (its files reach
# the project's settings three folders up), AT A PLACE OF PSINET'S OWN: the
# formula names it, `page = "packages/<group>/<Name>/ui"`, a folder the
# pin's project does not hold, and the page has a name of its own in the
# project. tools/page-member.py does it, in a private copy of the page
# tree (out/pages/<pin>/, which tools/page-tree.sh makes: a copy of the pin
# with the project's packages, nothing fetched): the copy's ui/ is put at
# the place and added to the project with the network off, and the rest of
# the project's lock must stay the pin's, byte for byte. Nothing of the
# page is psibase's to keep: no folder of the pin is the page's place, and
# no line of the pin's lock names it. Where the page has queries
# (ui/src/queries) they are prepared against the account's own client
# plugin's schema (<source>/client-plugin/schema.bin) by the pin's
# packages/prepare-page-queries.mjs, into ui/src/generated; then the
# page's own `yarn build` and its own tests (`yarn test`) run there, WITH
# THE NETWORK OFF FOR YARN (YARN_ENABLE_NETWORK=0): a build that would
# fetch stops instead, and a page with a failing test is not packed. What
# the build leaves (dist/) is put in the copy the package is made in, where the
# service crate's `data` line takes it from (`{ src = "../ui/dist", dst =
# "/" }`). REFUSED: a page that needs a package the pin's project does not
# already hold; a built page with no index.html or no _immutable.txt; a
# built page that holds the name of the home folder, of psinet's folder,
# of the copy or of a page tree; and a package that does not hold the
# page's document and every file its _immutable.txt names. Node must be
# the version psibase's pages are built with (22), first on PATH for the
# command that builds.
#
# THE SERVICE'S OWN TESTS. Where the service's crate holds tests
# (<folder>/src/tests/mod.rs), the pin's `cargo-psibase test` builds them
# and the pin's tester runs them, each on a test chain that boots the
# pin's packages (out/cache/<pin>/share/psibase, PSIBASE_DATADIR) and this
# package, which that command packs again for itself from the same copy.
# They have a target folder of their own (out/target/<pin>/service-tests),
# so the package this script puts in place is the one packed above and not
# the tests' copy, and a limit on their time (tools/limit.py; 1800 s, or
# PSINET_SERVICE_TESTS_SECONDS), because the tester has none. What the run
# says is kept whole in out/target/<pin>/service-tests/<account>.log. A
# PACKAGE WHOSE SERVICE HAS A FAILING TEST, OR WHOSE TESTS DID NOT END, IS
# NOT PUT IN PLACE; and the note beside the package says how many passed.
#
# NO NAME OF THIS MACHINE'S FOLDERS IN THE MODULE. A compiler writes the
# full path of a source file into what it builds (for the message of a
# failure), and a client plugin is sent to every client that asks for it:
# built by plain cargo it carries the builder's home folder, by name.
# `cargo-psibase module` builds it as it builds a service: a file of a
# crate of psibase reads <crate>-<version>/src/..., one under cargo's home
# /cargo/registry/..., one of the plugin's own src/..., and the module's
# bytes do not hang on the folder the copy lies in. AND A MODULE THAT
# STILL HOLDS THE NAME OF THE HOME FOLDER, OF PSINET'S FOLDER, OF CARGO'S
# HOME OR OF THE COPY IS REFUSED: nothing is packed. The terminal view is
# held to the same.
#
# WHAT IT LEAVES. out/packages/<Name>.psi, and beside it <Name>.from: what
# it was made of, the file's sha256, and the package's own description of
# itself (the meta.json inside it). The file before is moved to
# out/packages.before/ and stays there. THIS SCRIPT REMOVES NOTHING.
#
# tools/set-folder.py adds this package to the verified ProdDefault.
# The node's admin page and tools/boot.sh consume that same index.
#
# PSINET_RUN, as in tools/accounts.sh, is put in front of each command that
# starts cargo (cargo-psibase, for the two modules and for the package)
# and of the command that builds the page: a machine whose builds go
# through a queue names it there.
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
[ -n "$run" ] || [ -z "$(in_file PSINET_CARGO)" ] ||
    refuse "local.env names PSINET_CARGO and no PSINET_RUN: the packing would start" \
        "cargo outside this machine's queue"

# The account's table of the formula: its source and its package's name.
table=$(awk -v want="$account" '
    function out() { if (seen && account == want) print source, package, page }
    /^\[\[account\]\]/ { out(); seen = 1; account = source = package = page = "-"; next }
    /^\[/ { out(); seen = 0; next }
    seen && /^[a-z]+ *= *"/ {
        key = $1
        value = $0
        sub(/^[a-z]+ *= *"/, "", value)
        sub(/".*$/, "", value)
        if (key == "account") account = value
        if (key == "source") source = value
        if (key == "package") package = value
        if (key == "page") page = value
    }
    END { out() }' "$formula")
[ -n "$table" ] || refuse "formula.toml names no account called $account"
page_place=${table##* }
table=${table% *}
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

python3 -I "$here/check-rust-services.py" "$top/$source" || refuse "$account: service dependency check failed"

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
tester=$target/rust-node/release/psitestr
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

# The client plugin and the terminal view, where the folder holds them. The
# top of this file says what is done and why.
src=$top/out/src/$pin
built_module=
module_of() { # <folder> <what it is>: builds it; $built_module is the file
    part=$1
    what=$2
    crate_dir=$project/$part
    [ -f "$crate_dir/Cargo.lock" ] ||
        refuse "$source/$part holds no Cargo.lock: its outside crates are held by one"
    set -- "$src/packages/system/Cargo.lock" "$src/packages/user/Cargo.lock" "$src/rust/Cargo.lock"
    for one in "$src"/packages/*/*/"$part"/Cargo.lock "$src"/rust/*/tests/*/Cargo.lock; do
        [ ! -f "$one" ] || set -- "$@" "$one"
    done
    sh "$here/check-lock.sh" "$crate_dir/Cargo.lock" "$@" ||
        refuse "the Cargo.lock of $source/$part names a crate from outside that no" \
            "lock of psibase's own names at the pin"
    module=$(sed -n 's/^name = "\([^"]*\)"$/\1/p' "$crate_dir/Cargo.toml" | head -n 1 | tr - _)
    [ -n "$module" ] || refuse "$source/$part/Cargo.toml names no crate"
    say "$account: building $what ($source/$part) with the pin's" \
        "cargo-psibase, as a module${run:+ (through '$run')}"
    (cd "$crate_dir" && $run "$cargo_psibase" --target-dir "$target/plugins" module \
        --target wasm32-unknown-unknown -- --locked) ||
        refuse "$what of $source was not built. What cargo-psibase said is above"
    built_module=$target/plugins/wasm32-unknown-unknown/release/$module.wasm
    [ -f "$built_module" ] || refuse "cargo-psibase ended well and $built_module is not there"
    # No name of a folder of this machine in the module: each is looked for
    # as bytes, with the / that follows it in a path.
    for pair in "the home folder=${HOME:-}" "psinet's folder=$top" \
        "cargo's home=${CARGO_HOME:-${HOME:+$HOME/.cargo}}" "the copy=$staged"; do
        real=${pair#*=}
        case $real in
            "" | / | /cargo) continue ;; # (/cargo is what cargo-psibase writes itself)
        esac
        places=$(LC_ALL=C grep -a -o -F -e "$real/" "$built_module" | wc -l | tr -d ' ')
        [ "$places" = 0 ] ||
            refuse "$what that was built holds, in $places places, the name of" \
                "${pair%%=*} on this machine: a module is sent to every client that asks for" \
                "it, and a builder's folders are not a client's to know. Nothing was packed"
    done
    git -C "$top" cat-file blob "$tree_now:$part/Cargo.lock" |
        cmp -s - "$crate_dir/Cargo.lock" ||
        refuse "the build left another Cargo.lock in the copy than the committed one" \
            "($crate_dir/Cargo.lock). Nothing was packed"
    say "$account: $what is $(wc -c < "$built_module" | tr -d ' ') bytes," \
        "sha256 $(sum "$built_module"); it holds no name of this machine's folders (the home" \
        "folder, psinet's folder, cargo's home, the copy)"
}
plugin=$project/client-plugin
site_file=
plugin_sum=
view_file=
view_sum=
[ -f "$plugin/Cargo.toml" ] || [ ! -f "$project/cli-view/Cargo.toml" ] ||
    refuse "$source holds a terminal view (cli-view/) and no client plugin: the view is put" \
        "in client-plugin/dist, where the service crate's data line takes the site from"
if [ -f "$plugin/Cargo.toml" ]; then
    module_of client-plugin "the client plugin"
    built_plugin=$built_module
    built_view=
    if [ -f "$project/cli-view/Cargo.toml" ]; then
        module_of cli-view "the terminal view"
        built_view=$built_module
    fi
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
    if [ -n "$built_view" ]; then
        mkdir -p "$plugin/dist/cli" && cp "$built_view" "$plugin/dist/cli/cli.wasm" ||
            refuse "could not put the terminal view in $plugin/dist/cli"
        view_sum=$(sum "$built_view")
        view_file=site/$account/cli/cli.wasm.br
    fi
fi

# The page, where the folder holds one. The top of this file says what is
# done and why.
page_file=
page_sum=
page_count=
if [ -f "$project/ui/package.json" ]; then
    case $page_place in
        -) refuse "$source holds a page (ui/) and formula.toml names no place for it in" \
            "psibase's yarn project (page = \"packages/<group>/<Name>/ui\" in the table of" \
            "$account)" ;;
    esac
    sh "$here/page-tree.sh" check > /dev/null 2>&1 ||
        refuse "there is no page tree of the pin that holds (sh tools/page-tree.sh check says" \
            "what is wrong). First: sh tools/page-tree.sh --yarn-from <tree> --psio-js-from <folder>"
    stamp=$(date +%Y%m%d-%H%M%S).$$
    mkdir -p "$top/out/packages.before" || refuse "could not make $top/out/packages.before"
    if [ -e "$project/ui/dist" ]; then
        # Moved aside, never removed: what an earlier run built is not taken
        # for what this run builds.
        mv "$project/ui/dist" "$top/out/packages.before/$name.ui-dist.$stamp" ||
            refuse "could not move the page an earlier run left ($project/ui/dist) aside"
    fi
    prepare=
    if [ -d "$project/ui/src/queries" ]; then
        [ -f "$project/client-plugin/schema.bin" ] ||
            refuse "$source/ui holds queries (src/queries) and $source/client-plugin holds no" \
                "schema.bin to prepare them against"
        prepare=yes
    fi
    say "$account: building the page ($source/ui) at $page_place of a private copy of the" \
        "page tree, the network off for yarn${run:+ (through '$run')}"
    python3 -I "$here/page-member.py" "$project/ui" "$page_place" "$project/ui/dist" \
        --needs index.html --needs _immutable.txt -- $run sh -c '
        set -e
        if [ -n "$2" ]; then
            set -- "$@" --schema "$1/schema.bin"
            [ ! -f "$1/schema.graphql" ] || set -- "$@" --sdl "$1/schema.graphql"
            shift 2
            node "$PAGE_TREE/packages/prepare-page-queries.mjs" \
                --tool "$PAGE_TREE/.psinet/psio-js/tools/pql-prepare.mjs" "$@" \
                --queries "$PWD/src/queries" --out "$PWD/src/generated" \
                --stamp "$PAGE_TREE/.psinet/page.queries.stamp"
        fi
        yarn build
        yarn test
    ' sh "$project/client-plugin" "$prepare" ||
        refuse "the page of $source was not built, or a test of it failed. What was said is above"
    # No name of a folder of this machine in the built page: each is looked
    # for as bytes, with the / that follows it in a path.
    for pair in "the home folder=${HOME:-}" "psinet's folder=$top" "the copy=$staged" \
        "a page tree=$top/out/pages"; do
        real=${pair#*=}
        case $real in
            "" | /) continue ;;
        esac
        places=$(LC_ALL=C grep -r -a -o -F -e "$real/" "$project/ui/dist" | wc -l | tr -d ' ')
        [ "$places" = 0 ] ||
            refuse "the page that was built holds, in $places places, the name of" \
                "${pair%%=*} on this machine: a page is sent to everybody who opens it." \
                "Nothing was packed"
    done
    page_count=$(find "$project/ui/dist" -type f | wc -l | tr -d ' ')
    page_sum=$(sum "$project/ui/dist/index.html")
    page_file=site/$account/index.html
    say "$account: the page is $page_count files; index.html sha256 $page_sum; it holds no" \
        "name of this machine's folders (the home folder, psinet's folder, the copy, a" \
        "page tree)"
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
if [ -n "$view_file" ]; then
    unzip -Z1 "$packed" | grep -q -x -F "$view_file" ||
        refuse "the package that was made does not hold $view_file: the terminal view of" \
            "$source/cli-view is not in it. Nothing was put in place"
fi

if [ -n "$page_file" ]; then
    members=$(unzip -Z1 "$packed") || refuse "$packed could not be listed"
    holds() { echo "$members" | grep -q -x -F -e "$1" -e "$1.br"; }
    holds "$page_file" && holds "site/$account/_immutable.txt" ||
        refuse "the package that was made does not hold $page_file and" \
            "site/$account/_immutable.txt: the page of $source/ui is not in it. Nothing was" \
            "put in place"
    while IFS= read -r one; do
        [ -z "$one" ] || holds "site/$account/$one" ||
            refuse "the package that was made does not hold site/$account/$one, which the" \
                "page's _immutable.txt names. Nothing was put in place"
    done < "$project/ui/dist/_immutable.txt"
fi

service_tests=
if [ -f "$project/$folder/src/tests/mod.rs" ]; then
    data=$top/out/cache/$pin/share/psibase
    [ -f "$data/packages/index.json" ] ||
        refuse "there is no $data/packages/index.json: the service's tests boot the pin's" \
            "packages. First: sh tools/build.sh"
    limit=${PSINET_SERVICE_TESTS_SECONDS:-1800}
    tests_log=$target/service-tests/$account.log
    mkdir -p "$target/service-tests" || refuse "could not make $target/service-tests"
    say "$account: the tests of the service ($source/$folder/src/tests), built by the pin's" \
        "cargo-psibase and run by the pin's tester on test chains of the pin's packages;" \
        "$limit s at most${run:+ (through '$run')}"
    (cd "$project/$folder" && PSIBASE_DATADIR=$data CARGO_PSIBASE_PSITEST=$tester \
        CARGO_PSIBASE_PSIBASE=$tool $run python3 -I "$here/limit.py" "$limit" \
        "$cargo_psibase" --target-dir "$target/service-tests" -p "$crate" test) \
        > "$tests_log" 2>&1
    code=$?
    results=$(grep -a '^test result: ' "$tests_log")
    if [ "$code" != 0 ] || [ -z "$results" ] || echo "$results" | grep -q -v '^test result: ok\. '; then
        grep -a -E '^test .* \.\.\. FAILED$|panicked at|^error|^limit: ' "$tests_log" | tail -n 40 >&2
        tail -n 15 "$tests_log" >&2
        refuse "a test of the service of $source failed, or the run did not end well (exit" \
            "$code). All it said: $tests_log. Nothing was put in place"
    fi
    if [ -f "$project/Cargo.lock" ]; then
        git -C "$top" cat-file blob "$tree_now:Cargo.lock" | cmp -s - "$project/Cargo.lock" ||
            refuse "the tests left another Cargo.lock in the copy than the committed one" \
                "($project/Cargo.lock). Nothing was put in place"
    fi
    service_tests=$(echo "$results" | sed -e 's/^test result: ok\. //' -e 's/; [0-9]* measured.*$//' |
        tr '\n' '|' | sed -e 's/|$//' -e 's/|/ | /g')
    say "$account: the service's tests: $service_tests"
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
    [ -z "$view_file" ] ||
        echo "view $view_sum  $view_file (the sha256 of the module, not compressed)"
    [ -z "$page_file" ] ||
        echo "page $page_sum  $page_file (the sha256 of the document, not compressed; $page_count files, compiled at $page_place of psibase's project)"
    [ -z "$service_tests" ] ||
        echo "service-tests $service_tests (cargo-psibase test of $pin, on the pin's packages)"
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

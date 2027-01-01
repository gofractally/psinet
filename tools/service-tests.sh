#!/bin/sh
# The chain tests of ONE Rust service crate of this tree (its `#[psibase::test_case]`
# tests): the crate is built as a package, its test module is built, and the module is run
# under the tester, each test on a chain of its own.
#
# It compiles the crate and nothing of Psibase: the two programs are named by the caller,
# and so is the package set the test chains are booted from.
#
# usage: sh tools/service-tests.sh <crate> <cargo-psibase> <tester> <packages> <target>
#                                  [test name]
#   <crate>          the crate's folder, e.g. invite/service: it has the crate's Cargo.toml
#                    and a Cargo.lock (the crate is a workspace of its own)
#   <cargo-psibase>  the program `cargo-psibase`, built from the Psibase this tree pins
#   <tester>         the program that runs a test module (`psitestr`), of the same pin
#   <packages>       the folder that has `packages/index.json` under it (what a Psibase
#                    build leaves as share/psibase): the packages of the pin. A test
#                    chain holds the default set of it and the crate's own package.
#   <target>         cargo's target folder for this crate: any folder outside the tree,
#                    or one the tree ignores. It is made if it is not there. One run at a
#                    time in one target folder.
#   [test name]      run only the tests whose name has this text in it
#
# The Psibase submodule (psibase/, with its external/psio) must be checked out at the
# pin: the crate names Psibase's crates by their paths in it.
#
# WHAT IT RUNS, in this order, and it stops at the first that fails:
#   1. cargo metadata --locked: stops here if cargo would write the crate's Cargo.lock
#      again (`cargo-psibase` hands cargo no --locked, so without this step a build could
#      change the lock and go on).
#   2. cargo-psibase test --no-run: builds the crate's package (its own index is written
#      beside it), then the crate's test module for wasm32-wasip1.
#   3. cargo-psibase test --run-only: the tester runs the module. A test chain finds a
#      package first among those step 2 built, then in <packages>.
#
# TO KNOW:
# - The tester runs the tests of a module one after another, in one process: there is no
#   number of test threads to set.
# - A module ends at its first failed test: the tests after it do not run, and no count
#   is printed. For the state of each test after a failure, run them by name.
# - Nothing is fetched by this script, but cargo may go to the network for a crate it
#   does not have. To forbid that: CARGO_NET_OFFLINE=true in the environment. How many
#   compilers run at once is cargo's to say too: CARGO_BUILD_JOBS.
# - A time limit is the caller's to set. On a signal (INT, TERM, ALRM) the step that is
#   running is ended with everything it started, and the script exits 142.
#
# Exit: 0 every test passed; 64 bad arguments; 66 something named is not there; 3 the
# lock; 5 the build; otherwise what the tester's run ended with.

if [ $# -lt 5 ] || [ $# -gt 6 ]; then
    sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//' >&2
    exit 64
fi
crate_dir=$1; cargo_psibase=$2; tester=$3; packages=$4; target=$5; filter=${6:-}

root=$(cd "$(dirname "$0")/.." && pwd) || exit 66
case "$crate_dir" in
    /*) ;;
    *) crate_dir=$root/$crate_dir ;;
esac
manifest=$crate_dir/Cargo.toml
[ -f "$manifest" ] || { echo "service-tests: no crate at $crate_dir" >&2; exit 66; }
[ -f "$crate_dir/Cargo.lock" ] \
    || { echo "service-tests: $crate_dir has no Cargo.lock" >&2; exit 66; }
[ -x "$cargo_psibase" ] || { echo "service-tests: no program $cargo_psibase" >&2; exit 66; }
[ -x "$tester" ] || { echo "service-tests: no program $tester" >&2; exit 66; }
[ -f "$packages/packages/index.json" ] \
    || { echo "service-tests: no packages/index.json under $packages" >&2; exit 66; }
[ -f "$root/psibase/external/psio/rust/psio/Cargo.toml" ] \
    || { echo "service-tests: psibase/ is not checked out with its external/psio" >&2; exit 66; }

# The crate's name, as cargo knows it: the first `name` of the manifest's [package].
crate=$(sed -n '/^\[package\]/,/^\[/s/^name *= *"\([^"]*\)".*/\1/p' "$manifest" | sed -n 1p)
[ -n "$crate" ] || { echo "service-tests: $manifest names no package" >&2; exit 66; }

mkdir -p "$target" || exit 66
target=$(cd "$target" && pwd) || exit 66
case "$target/" in
    "$root"/*)
        git -C "$root" check-ignore -q "$target" || {
            echo "service-tests: the target folder is inside the tree and not ignored" >&2
            exit 64
        } ;;
esac
packages=$(cd "$packages" && pwd) || exit 66

# Each step is a job with a process group of its own, so that a signal to this script
# ends the step and all it started (cargo-psibase, its cargo, their compilers).
set -m
child=""
stopped() {
    echo "=== signal: the step is ended"
    [ -n "$child" ] && kill -TERM -- "-$child" 2>/dev/null
    exit 142
}
trap stopped INT TERM ALRM
step() {
    echo "=== $(date '+%H:%M:%S') $*"
    "$@" &
    child=$!
    wait "$child"
    rc=$?
    child=""
    return $rc
}

export PSIBASE_DATADIR="$packages"
echo "=== service-tests: $crate ($crate_dir)"
echo "=== packages: $packages   target: $target   tests: ${filter:-all}"

# From the crate's folder: the toolchain file above it says which Rust builds it.
cd "$crate_dir" || exit 66
step sh -c 'exec cargo metadata --locked --format-version 1 --manifest-path "$1" > /dev/null' \
    sh "$manifest" \
    || { echo "=== RESULT the lock (cargo metadata --locked): rc=$?"; exit 3; }

# `test` writes the crate's index into this folder.
mkdir -p "$target/wasm32-wasip1/release/packages" || exit 66
step "$cargo_psibase" test --no-run --manifest-path "$manifest" -p "$crate" \
    --target-dir "$target" --psitest="$tester" \
    || { echo "=== RESULT the build: rc=$?"; exit 5; }

if [ -n "$filter" ]; then
    step "$cargo_psibase" test --run-only -p "$crate" --target-dir "$target" \
        --psitest="$tester" "$filter"
else
    step "$cargo_psibase" test --run-only -p "$crate" --target-dir "$target" \
        --psitest="$tester"
fi
rc=$?
echo "=== $(date '+%H:%M:%S') RESULT the tests: rc=$rc"
exit $rc

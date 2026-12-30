#!/bin/sh
# Build the InviteService package with the pinned wasm project and SDK.
# The prepared Psibase source tree is read-only. Build products are private
# to this pin. The caller owns the temporary output directory.
set -eu
fail() { echo "invite-services: $*" >&2; exit 1; }
[ "$#" = 4 ] || fail "usage: $0 <prepared-psibase> <build-dir> <out-dir> <cargo-psibase>"
top=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd -P)
src=$(CDPATH= cd -- "$1" && pwd -P)
mkdir -p "$2" "$3"
build=$(CDPATH= cd -- "$2" && pwd -P)
out=$(CDPATH= cd -- "$3" && pwd -P)
case $4 in /*) packer=$4 ;; *) packer=$PWD/$4 ;; esac
pin=$(awk -F'"' '/^commit = / {print $2; exit}' "$top/psibase.lock")
tester=${PSIBASE_TESTER_EXECUTABLE:-"$top/out/target/$pin/rust-node/release/psitest-rs"}
deps=${PSINET_WASM_DEPS:-"$top/out/build/$pin/wasm/deps"}
sdk=${WASI_SDK_PREFIX:?Set WASI_SDK_PREFIX to the SDK used for the platform wasm build}
[ -x "$packer" ] && [ -x "$tester" ] || fail "prepare cargo-psibase and psitest-rs with tools/accounts.sh fuel"
[ -f "$deps/lib/libCatch2.a" ] || fail "build the platform packages locally or set PSINET_WASM_DEPS to their wasm/deps directory"
[ -f "$src/external/psio/CMakeLists.txt" ] || fail "missing pinned psio source"
[ -f "$src/external/rapidjson/include/rapidjson/document.h" ] || fail "prepare the pinned rapidjson submodule"
[ -x "$sdk/bin/clang++" ] || fail "missing compiler under $sdk/bin"

# Use the same lock constraints and wasm target as the platform's Rust
# query services. The workspace in ../client-plugin supplies the shared API.
sh "$top/tools/check-lock.sh" "$top/invite/query-service/Cargo.lock" \
    "$src/packages/system/Producers/query-service/Cargo.lock"
stage=$(mktemp -d "$out/invite-service-src.XXXXXXXX")
ln -s "$src" "$stage/psibase"
mkdir -p "$stage/invite/query-service"
(
    cd "$top/invite"
    cp -R Cargo.toml Cargo.lock rust-toolchain.toml client-plugin cli-view "$stage/invite/"
    cd query-service
    cp -R Cargo.toml Cargo.lock src font "$stage/invite/query-service/"
)
target="$build/target"
query="$target/wasm32-wasip1/release/r-invite-pql"
(
    cd "$stage/invite/query-service"
    unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS
    export CC_wasm32_wasip1="$sdk/bin/clang" AR_wasm32_wasip1="$sdk/bin/llvm-ar"
    export CFLAGS_wasm32_wasip1="--sysroot=$sdk/share/wasi-sysroot"
    cargo metadata --locked --format-version 1 >/dev/null
    # cargo-psibase regenerates the schema and GraphQL files when it links.
    if [ -f "$query.wasm" ]; then mv "$query.wasm" "$stage/previous.wasm"; fi
    "$packer" build --manifest-path "$PWD/Cargo.toml" --target-dir "$target" --psitest "$tester"
    cmp Cargo.lock "$top/invite/query-service/Cargo.lock"
)

# The wasm project brings its own CMake targets, schemas and packaging
# rules. Copy only the prebuilt dependency inputs on a cold build. CMake
# writes generated headers alongside those inputs in its own directory.
if [ ! -d "$build/wasm/deps" ]; then
    mkdir -p "$build/wasm"
    cp -R "$deps" "$build/wasm/deps"
fi
version=$(sed -n 's/^set(PSIBASE_VERSION \([0-9][0-9.]*\))$/\1.0/p' "$src/CMakeLists.txt")
[ -n "$version" ] || fail "cannot determine the platform package version"
cmake -G Ninja -S "$src/wasm" -B "$build/wasm" \
    -DCMAKE_PROJECT_wasm_INCLUDE="$top/invite/CMakeLists.txt" \
    -DPSINET_INVITE_SOURCE="$top/invite" -DPSINET_PACKAGE_VERSION="$version" -DPSINET_QUERY="$query" \
    -DCMAKE_TOOLCHAIN_FILE="$src/wasm/toolchain.cmake" -DWASI_SDK_PREFIX="$sdk" \
    -DCMAKE_BUILD_TYPE=Release -DCMAKE_SYSROOT="$sdk/share/wasi-sysroot" \
    -DCMAKE_FIND_ROOT_PATH="$build/wasm/deps" -DCMAKE_PREFIX_PATH=/ \
    -DCMAKE_INSTALL_INCLUDEDIR=share/wasi-sysroot/include -DCMAKE_INSTALL_LIBDIR=share/wasi-sysroot/lib \
    -DPSIBASE_TESTER=rust -DPSIBASE_TESTER_EXECUTABLE="$tester" -DPSIBASE_BUILD_CPP_NODE=OFF \
    -DPSIBASE_PSIO_SOURCE_DIR="$src/external/psio" -DPSIBASE_CARGO_PSIBASE="$packer" \
    ${PSIBASE_WASM_DEPS_DIR:+-DPSIBASE_WASM_DEPS_DIR="$PSIBASE_WASM_DEPS_DIR"}
cmake --build "$build/wasm" --target InviteService Invite-test --parallel "${PSINET_JOBS:-4}"
# The fixed-biller regression needs no database or pre-existing packages.
PSIBASE_DATADIR="$stage" "$tester" "$build/Invite-test.wasm" 'Fuel and a reserve are addressed*'
for file in "$build/Invite.wasm" "$build/RInvite.wasm" "$query.wasm"; do
    for prefix in "$top" "$src" "$build" "$stage" "${HOME:-}"; do
        case $prefix in ""|/) continue ;; esac
        if LC_ALL=C grep -aqF "$prefix/" "$file"; then fail "build path embedded in $file"; fi
    done
done
cp "$build/InviteService.psi" "$out/"

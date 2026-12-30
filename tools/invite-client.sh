#!/bin/sh
# Build Invite's PSSZ client and terminal view against the prepared platform
# source. Both modules are served by Invite and packed by the site builder.
set -eu
[ "$#" = 3 ] || { echo "usage: $0 <prepared-psibase> <build-dir> <site-dir>" >&2; exit 2; }
top=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd -P)
src=$(CDPATH= cd -- "$1" && pwd -P)
mkdir -p "$2"
build=$(CDPATH= cd -- "$2" && pwd -P)
site=$3
pin=$(awk -F'"' '/^commit = / { print $2; exit }' "$top/psibase.lock")
packer=${CARGO_PSIBASE:-"$top/out/target/$pin/rust/release/cargo-psibase"}
[ -x "$packer" ] || { echo "invite: missing cargo-psibase at $packer" >&2; exit 1; }
case $packer in /*) ;; *) packer="$PWD/$packer" ;; esac
sh "$top/tools/check-lock.sh" "$top/invite/Cargo.lock" \
    "$src/packages/user/Cargo.lock" "$src/packages/system/Cargo.lock" "$src/rust/Cargo.lock"

# Keep all writes out of the checkout and the prepared platform sources.
stage=$(mktemp -d "${PSINET_INVITE_STAGE:-$build}/invite-client.XXXXXXXX")
ln -s "$src" "$stage/psibase"
mkdir "$stage/invite"
(
    cd "$top/invite"
    cp -R Cargo.toml Cargo.lock rust-toolchain.toml client-plugin cli-view "$stage/invite/"
)
target=$build/target
# The service builder can supply the freshly generated service/invite.json.
# Compare that contract with the Rust declarations before publishing a client.
if [ -n "${INVITE_SERVICE_METADATA:-}" ]; then
    case "$INVITE_SERVICE_METADATA" in
        /*) ;;
        *) INVITE_SERVICE_METADATA=$PWD/$INVITE_SERVICE_METADATA ;;
    esac
    export INVITE_SERVICE_METADATA
    (
        cd "$stage/invite"
        cargo test --locked --target-dir "$target" -p invite-client-plugin \
            --test service_schema -- --ignored
    )
fi
(
    cd "$stage/invite"
    # Psibase's CLIENT_PLUGIN_BUILD uses WASI for the service bindings.
    # Build the terminal separately so it only needs its host's RNG.
    if [ -n "${WASI_SDK_PREFIX:-}" ]; then
        export CC_wasm32_wasip1="$WASI_SDK_PREFIX/bin/clang"
        export AR_wasm32_wasip1="$WASI_SDK_PREFIX/bin/llvm-ar"
        export CFLAGS_wasm32_wasip1="--sysroot=$WASI_SDK_PREFIX/share/wasi-sysroot"
    fi
    "$packer" --target-dir "$target" module --target wasm32-wasip1 -- \
        --locked -p invite-client-plugin
    "$packer" --target-dir "$target" module --target wasm32-unknown-unknown -- \
        --locked -p invite-cli-view
)
plugin=$target/wasm32-wasip1/release/invite_client_plugin.wasm
view=$target/wasm32-unknown-unknown/release/invite_cli_view.wasm
for file in "$plugin" "$view"; do
    test -s "$file"
    for prefix in "$top" "$build" "$src" "${HOME:-}"; do
        case $prefix in ""|/) continue ;; esac
        if LC_ALL=C grep -aqF "$prefix/" "$file"; then
            echo "invite: build path embedded in $file" >&2
            exit 1
        fi
    done
done
mkdir -p "$site/client" "$site/cli"
cp "$plugin" "$site/client/client-plugin.wasm"
cp "$view" "$site/cli/cli.wasm"

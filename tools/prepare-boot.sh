#!/bin/sh
# Build only the local boot client, never a replacement node or package.
# Writes its path to stdout. The pin supplies the Rust sources, dependency
# graph and Cargo.lock, as for cargo-psibase. No change to the submodule.
set -eu
here=$(CDPATH= cd "$(dirname "$0")" && pwd -P)
top=$(CDPATH= cd "$here/.." && pwd -P)
fail() { echo "prepare-boot: $*" >&2; exit 1; }
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$top/psibase.lock")
[ "$pin" = "$(git -C "$top/psibase" rev-parse HEAD)" ] || fail "psibase is not at its pin"
target=$top/out/target/$pin
driver=$target/rust/release/examples/psinet_boot
stamp=$target/boot-built
identify() {
    echo "$pin"
    git hash-object "$here/local-boot.rs"
    git hash-object "$driver"
}
if [ -x "$driver" ] && [ -f "$stamp" ] && identify | cmp -s - "$stamp"; then
    echo "$driver"
    exit 0
fi
sh "$here/build.sh" page-sources >&2
psio=$top/out/src/$pin/external/psio
toolchain=$(git -C "$top/psibase" show "$pin:packages/rust-toolchain.toml" |
    awk -F'"' '$1 ~ /^channel/ {print $2;exit}')
[ -n "$toolchain" ] || fail "pin has no toolchain"
# Stage a separate copy with one extra example. Use the existing package
# and lock unchanged. Build only once per platform and client revision.
mkdir -p "$target"
stage=$(mktemp -d "$target/boot-source.XXXXXXXX")
git -C "$top/psibase" archive "$pin" | tar -xf - -C "$stage"
mkdir -p "$stage/external/psio" "$stage/rust/psibase/examples"
git -C "$psio" archive HEAD | tar -xf - -C "$stage/external/psio"
cp "$here/local-boot.rs" "$stage/rust/psibase/examples/psinet_boot.rs"
(
    cd "$stage"
    set -- --release --locked --manifest-path rust/Cargo.toml -p psibase \
        --example psinet_boot --target-dir "$target/rust"
    cargo "+$toolchain" build "$@"
    cargo "+$toolchain" test "$@"
) >&2
identify >"$stamp"
echo "$driver"

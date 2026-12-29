#!/bin/sh
# Build the Supervisor page's PSSZ broker from the same pinned source.
# Stage only this build's Rust changes. The base and the SDK stay untouched.
set -eu
here=$(CDPATH= cd "$(dirname "$0")" && pwd -P)
root=$(dirname "$here")
pin=$1
output=$2
target=$root/out/target/$pin
src=$root/out/src/$pin
work=$(mktemp -d "$target/host.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
cp -R "$src/rust" "$work/rust"
ln -s "$src/external" "$work/external"
cd "$work"
GIT_CEILING_DIRECTORIES=$target git apply --no-index --whitespace=error "$here/broker.patch"
# Respect the same Cargo override as tools/accounts.sh. Use the pinned
# compiler to build the browser module without an SDK or chain rebuild.
cargo=$3
if [ -z "$cargo" ]; then
    channel=$(awk -F'"' '$1 ~ /^channel/ { print $2; exit }' "$src/packages/rust-toolchain.toml")
    cargo=cargo${channel:+ +$channel}
fi
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$work=.$(printf '\037')--remap-path-prefix=$HOME=/home"
$cargo build --release --locked --manifest-path rust/Cargo.toml --target-dir "$target/broker" \
    --target wasm32-unknown-unknown -p psibase_broker
file=$target/broker/wasm32-unknown-unknown/release/psibase_broker.wasm
python3 -I - "$file" "$root" "$HOME" <<'PY'
import sys
from pathlib import Path
data = Path(sys.argv[1]).read_bytes()
if (not data.startswith(b"\0asm") or any(path.encode()+b"/" in data for path in sys.argv[2:])
        or not all(name in data for name in (b"page_call", b"shared_changed", b"table_reply"))):
    sys.exit("Unexpected broker build or a local path in the module")
PY
cp "$file" "$output"

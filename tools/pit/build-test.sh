#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
usage() {
    echo 'usage: sh tools/pit/build-test.sh [--rooms-source]' >&2
    exit 2
}
[ "$#" -le 1 ] || usage
case "${1-}" in
    "") transport="$PWD/apps/pit/ui/chat"; ext=ts ;;
    --rooms-source) transport="$PWD/apps/chat/side-channels"; ext=mjs ;;
    *) usage ;;
esac
echo "Bundling room transport from $transport"
pin=$(git rev-parse HEAD:psibase)
src=$PWD/out/src/$pin
out=$PWD/out/pit-test
mkdir -p "$out"
codec=$src/packages/user/Home/ui/src/intro-codec.ts
psio=$src/external/psio/js/src/types.ts
test -f "$codec" && test -f "$psio"
for target in node browser; do
    case "$target" in
        node) entry="$codec"; dest=codec.cjs ;;
        browser) entry=tools/pit/browser.ts; dest=browser.js ;;
    esac
    esbuild "$entry" --platform="$target" --bundle --outfile="$out/$dest" \
        --alias:pit-room-public="$transport/public.$ext" \
        --alias:pit-room-codec="$transport/codec.$ext" \
        --metafile="$out/$target.inputs.json" \
        --alias:home-intro-codec="$codec" --alias:psio-types="$psio"
done

# Fail if the test silently picked up the other implementation or mixed both.
python3 -I - "$out/browser.inputs.json" "$transport" "$ext" <<'PYTHON'
import json
from pathlib import Path
import sys

manifest, root, ext = sys.argv[1:]
expected = {Path(root).resolve() / f"{name}.{ext}" for name in ("codec", "work", "pull", "host", "webrtc", "public")}
with open(manifest) as f:
    inputs = {Path(name).resolve() for name in json.load(f)["inputs"]}
roots = {Path(name).resolve() for name in ("apps/pit/ui/chat", "apps/chat/side-channels")}
actual = {file for file in inputs if file.parent in roots}
if actual != expected:
    raise SystemExit(f"Unexpected room transport inputs: {sorted(map(str, actual ^ expected))}")
PYTHON

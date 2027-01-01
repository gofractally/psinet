#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
pin=$(git rev-parse HEAD:psibase)
src=${PSIBASE_ROOM_SOURCE:-"$PWD/out/src/$pin"}
common=${PSIBASE_ROOM_SDK:-"$src/packages/user/CommonApi/common/packages/common-lib/dist/common-lib.js"}
out=$PWD/out/pit-test
mkdir -p "$out"
test -f "$common" || { echo "Build the common SDK or set PSIBASE_ROOM_SDK to common-lib.js" >&2; exit 1; }
esbuild "$src/packages/user/Home/ui/src/intro-codec.ts" --platform=node --bundle --outfile="$out/codec.cjs"
esbuild tools/pit/home.ts --platform=browser --bundle --outfile="$out/home.js" \
    --alias:home-streams="$src/packages/user/Home/ui/src/service-streams.ts"
esbuild tools/pit/browser.ts --platform=browser --bundle --outfile="$out/browser.js" \
    --alias:@psibase/common-lib="$common" --metafile="$out/browser.inputs.json"

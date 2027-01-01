#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
pin=$(git rev-parse HEAD:psibase)
src=${PSIBASE_ROOM_SOURCE:-"$PWD/out/src/$pin"}
out=$PWD/out/pit-test
mkdir -p "$out"
esbuild tools/pit/codec.ts --platform=node --bundle --outfile="$out/codec.cjs" \
    --alias:home-intro-codec="$src/packages/user/Home/ui/src/intro-codec.ts" \
    --alias:account-resolver="$src/packages/shared-ui/lib/account-resolver.ts"
esbuild tools/pit/home.ts --platform=browser --bundle --outfile="$out/home.js" \
    --alias:home-streams="$src/packages/user/Home/ui/src/service-streams.ts"
esbuild tools/pit/browser.ts --platform=browser --bundle --outfile="$out/browser.js" \
    --metafile="$out/browser.inputs.json"

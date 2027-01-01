#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
pin=$(git rev-parse HEAD:psibase)
src=$PWD/out/src/$pin
out=$PWD/out/pit-test
mkdir -p "$out"
codec=$src/packages/user/Home/ui/src/intro-codec.ts
psio=$src/external/psio/js/src/types.ts
test -f "$codec" && test -f "$psio"
for target in node browser; do
    case "$target" in
        node) entry=apps/chat/side-channels/tests/codec.ts; dest=codec.cjs ;;
        browser) entry=tools/pit/browser.ts; dest=browser.js ;;
    esac
    esbuild "$entry" --platform="$target" --bundle --outfile="$out/$dest" \
        --alias:home-intro-codec="$codec" --alias:psio-types="$psio"
done

#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
src=${PSIBASE_ROOM_SOURCE:-}
if [ -z "$src" ]; then
    src=$(sed -n 's/^CMAKE_HOME_DIRECTORY:INTERNAL=//p' "${PSINET_XROOMS_BUILD:?set PSINET_XROOMS_BUILD}/CMakeCache.txt")
fi
test -f "$src/packages/user/Home/ui/src/service-streams.ts"
out=$PWD/out/pit-test
mkdir -p "$out"
esbuild tools/pit/codec.ts --platform=node --bundle --outfile="$out/codec.cjs" \
    --alias:home-intro-codec="$src/packages/user/Home/ui/src/intro-codec.ts" \
    --alias:account-resolver="$src/packages/shared-ui/lib/account-resolver.ts"
esbuild tools/pit/home.ts --platform=browser --bundle --outfile="$out/home.js" \
    --alias:home-streams="$src/packages/user/Home/ui/src/service-streams.ts"
rooms="$src/packages/user/CommonApi/common/packages/common-lib/src/rooms"
esbuild tools/pit/browser.ts --platform=browser --bundle --outfile="$out/browser.js" \
    --alias:inventory-wire="$rooms/inventory.mjs" --alias:room-codec="$rooms/codec.mjs" \
    --metafile="$out/browser.inputs.json"
# Mirror the SDK's relative PSIO mount without writing inside Chat.
mkdir -p "$out/chat/src/lib" "$out/chat/psio"
for file in portrait public-room view-wire view-schema; do
    cp "apps/chat/ui/src/lib/$file.ts" "$out/chat/src/lib/"
done
cp "$src"/external/psio/js/src/*.ts "$out/chat/psio/"
esbuild tools/pit/chat.ts --platform=browser --bundle --outfile="$out/chat.js" \
    --alias:inventory-wire="$rooms/inventory.mjs" --alias:room-codec="$rooms/codec.mjs" \
    --alias:chat-room="$out/chat/src/lib/public-room.ts"

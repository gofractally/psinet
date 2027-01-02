#!/bin/sh
# Fetch only the public review inputs into a new directory. No existing
# checkout, submodules, node configuration or local services are changed.
set -eu
if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    echo 'usage: sh fetch-xrooms.sh NEW_DIRECTORY' >&2
    exit 2
fi
mkdir -- "$1"
cd -- "$1"
export GIT_TERMINAL_PROMPT=0

fetch() {
    dir=$1 repo=$2 rev=$3
    git init -q "$dir"
    git -C "$dir" remote add origin "https://github.com/gofractally/$repo.git"
    git -C "$dir" fetch -q --no-tags --no-recurse-submodules --depth="${4:-1}" origin "$rev"
    git -C "$dir" checkout -q --detach FETCH_HEAD
    test "$(git -C "$dir" rev-parse HEAD)" = "$rev"
    printf '%-9s %s\n' "$dir" "$rev"
}

fetch chat chat 4cc772d1380386c778e80d71b454529dca1a0eaf
fetch pit exchange 884616a26da05e1210b5b4ce288211b134f1efa8
fetch psinet psinet 982d72a544c96e5c6299ce6f1fad0eb3e73a5ac9
fetch psibase psibase 622cba01770b8af6f44a0b8c1fe43519222c49f1
fetch psio psio 1bfcab53b6790cb61852403293948770614ce07d

pin=$(git -C psio rev-parse HEAD)
grep -qF "GIT_TAG $pin" psibase/cmake/PsibaseDependencies.cmake
grep -qF "$pin" psibase/libraries/psibase/kit.toml
grep -qF "$pin" psibase/tests/cmake/dependencies/CMakeLists.txt
grep -qF "$pin" psibase/tests/cmake/dependencies/README.md
test -s psio/js/src/pssz-reader.ts
test -s psio/js/src/test/validated-reader.test.ts
test -s psio/js/src/test/borrowed-bytes.test.ts
for app in chat pit; do
    pin=$(git -C "$app" rev-parse HEAD)
    test "$(git -C psinet rev-parse "HEAD:apps/$app")" = "$pin"
    grep -qF "$pin" psinet/formula.toml
done
for file in lib mesh graph wire; do
    test -s "psibase/packages/local/XRooms/src/$file.rs"
done
sdk=psibase/packages/user/CommonApi/common/packages/common-lib/src
for file in public host webrtc pull inventory inventory-id inventory-schema codec work transport; do
    test -s "$sdk/rooms/$file.ts"
done
test -s psibase/packages/local/XRooms/tests/inventory.rs
test -s "$sdk/../test/rooms-inventory-vectors.ts"
test -s "$sdk/../test/rooms-inventory-id.test.ts"
grep -qF 'inventory.validatedReader(' "$sdk/rooms/pull.ts"
test -s "$sdk/rooms.ts"
test -s "$sdk/rooms/wire.ts"
test -s psibase/packages/user/Home/ui/src/service-streams.ts
test -s psibase/packages/local/XPeers/test_channels.py
test -s psinet/home/ui/src/service-streams.ts
test -s psinet/tools/pit/three.py
test -s psinet/tools/pit/inventory.ts
test -s psinet/tools/pit/receive.ts
test -s chat/native/view-schema.rs
test -s chat/ui/src/lib/view-schema.ts
test -s pit/ui/rooms.ts
grep -q 'XIntro .*XRooms' psibase/CMakeLists.txt
echo 'Verified PSIO, XRooms, default services, SDK, Home, reflected inventory and Chat schemas, Pit and test drivers.'

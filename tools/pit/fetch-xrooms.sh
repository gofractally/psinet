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

fetch chat chat ae1786a0799a9864252364047c2da82b4ef9de9d
fetch pit exchange 884616a26da05e1210b5b4ce288211b134f1efa8
fetch psinet psinet 4cf4200940d55fccbfc4ff854cca1589ee838938
fetch psibase psibase c4afcd1485b1d3c3cc46c63e0565ef9c311184f1

for app in chat pit; do
    pin=$(git -C "$app" rev-parse HEAD)
    test "$(git -C psinet rev-parse "HEAD:apps/$app")" = "$pin"
    grep -qF "$pin" psinet/formula.toml
done
for file in lib mesh graph wire; do
    test -s "psibase/packages/local/XRooms/src/$file.rs"
done
sdk=psibase/packages/user/CommonApi/common/packages/common-lib/src
for file in public host webrtc pull codec work transport; do
    test -s "$sdk/rooms/$file.mjs"
done
test -s "$sdk/rooms.ts"
test -s "$sdk/rooms/wire.ts"
test -s psibase/packages/user/Home/ui/src/service-streams.ts
test -s psibase/packages/local/XPeers/test_channels.py
test -s psinet/home/ui/src/service-streams.ts
test -s psinet/tools/pit/three.py
test -s chat/native/view-schema.rs
test -s chat/ui/src/lib/view-schema.ts
test -s pit/ui/rooms.ts
grep -q 'XIntro .*XRooms' psibase/CMakeLists.txt
echo 'Verified XRooms, default services, SDK, Home, reflected Chat schema, Pit and test drivers.'

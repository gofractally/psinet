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

fetch chat chat a5ba25b52cea82ed60172329022459132e9747e7
fetch pit exchange 6ff947dd1b7256347d5e0febfae90d07f6753454
fetch psinet psinet 58067ffd3e63ff9e24ebd4c44bf7957f25ec9ee5 20
fetch psibase psibase 358cb423d6e47e5a6447d741191e11afffe65f61 2

test "$(git -C psinet rev-parse HEAD:apps/chat)" = "$(git -C chat rev-parse HEAD)"
test "$(git -C psinet rev-parse HEAD:apps/pit)" = "$(git -C pit rev-parse HEAD)"
for file in lib mesh graph wire; do
    test -s "chat/side-channels/discovery/rust/roomlink/src/$file.rs"
done
for file in public host webrtc pull codec work; do
    test -s "chat/side-channels/$file.mjs"
done
cmp chat/side-channels/discovery/rust/roomlink/src/wire.rs pit/rust/pit-client/src/discovery.rs
test -s psinet/home/ui/src/service-streams.ts
test -s psinet/tools/pit/three.py
test -s psibase/packages/local/XIntro/STREAMS.md
test -s psibase/packages/local/XPeers/CHANNELS.md
test -s psibase/packages/local/XPeers/test_channels.py
test -s psibase/packages/user/CommonApi/common/packages/common-lib/src/dock.ts
echo 'Verified RoomLink, transport, wire types, Home, node hooks and three-node driver.'

# The two Home implementations differ in peer.ts. Extract just their
# subscription changes, excluding unrelated node hooks from the older patch.
core_home=0304b6f03e2605ce9e15dbfc3c24bf6f6a4f553b
net_home=e406d8215ae01cda519441398a8da33b3061a263
git -C psibase fetch -q --no-tags --no-recurse-submodules --depth=2 origin "$core_home"
mkdir patches
patch_for() {
    git -C "$1" diff --no-ext-diff --no-textconv --binary --src-prefix=a/ --dst-prefix=b/ \
        "$2^" "$2" -- "$3" > "patches/$4.patch"
    test -s "patches/$4.patch"
}
patch_for psibase HEAD packages/local psibase-local
patch_for psibase "$core_home" packages/user/Home/ui/src psibase-home
patch_for psinet "$net_home" home/ui/src psinet-home
echo 'Extracted separate patches in patches/. No patches have been applied.'

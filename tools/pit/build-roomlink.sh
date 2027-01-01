#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
top=$(pwd -P)
at=$(git rev-parse HEAD:apps/chat)
test "$(git -C apps/chat rev-parse HEAD)" = "$at"
test -z "$(git -C apps/chat status --porcelain)"
sh tools/accounts.sh --install-sdk
release=$(python3 -I tools/sdk-release.py psinet.lock)
sdk="$top/out/sdk-work/psidk-$release/sdk/psidk"
export PSIDK_DEPENDENCY_CACHE="${PSIDK_DEPENDENCY_CACHE:-$top/out/sdk-work/dependency-cache}"
work=$(mktemp -d "$top/out/roomlink.XXXXXXXX")
mkdir "$work/source"
git -C apps/chat archive "$at:side-channels/discovery" | tar -x -C "$work/source"
python3 -I tools/app-deps.py "$work/source" --cache "$work/providers" --psidk "$sdk" \
  --out "$work/project" --platform-lock "$top/platform.lock" --tester-lock "$top/tester.lock"
"$sdk" build "$work/project" --out "$work/release" --sandbox -j 2
git -C apps/chat show "$at:side-channels/package.py" > "$work/package.py"
python3 -I "$work/package.py" "$work/release" "$work/repo"
printf '%s\n' "$at" > "$work/repo/chat.ref"
if [ -e out/roomlink ]; then mv out/roomlink "$work/previous"; fi
mv "$work/repo" out/roomlink
echo "Local service package in out/roomlink/ from Chat $at"

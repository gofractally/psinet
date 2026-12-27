#!/bin/sh
# Boots one test chain on this machine from a folder of built outputs, with
# psibase's own tools, and asks it one question.
#
#   tools/boot.sh <outputs> <tree> <set> [<package>...]
#   tools/boot.sh stop
#
#   <outputs>  the folder of built outputs, laid out as psibase's build
#              directory is. It is held to psibase.lock first
#              (tools/check-outputs.sh); a refused folder boots nothing.
#   <tree>     a psibase tree AT THE COMMIT THE LOCK'S HASHES ARE OF: its
#              boot script is the one run. The submodule psibase/ when that
#              commit is the pin; until then a copy under out/.
#   <set>      the package set the chain is booted with (Minimal, ...)
#   <package>  packages of the same folder installed after the boot, one
#              at a time. One that is refused is named, the others go on,
#              and the exit status is 1.
#
# NOTHING OF TWO COMMITS IS MIXED: the run is refused unless the tree's
# commit, the commit the lock's hashes are of, and the commit the folder's
# programs say they were built from (<outputs>/rust/BUILT-FROM, one line,
# written by whoever built them) are one commit.
#
# The chain: https://$PSINET_HOST:$PSINET_PORT (psinet-first.localhost,
# 8921), a TEST node, in out/chain/psinet-first. Everything the boot prints
# goes to out/boot.log, which holds the node's one-time admin password:
# it is not shown, and `stop` deletes it.
#
# `stop` stops that node by its process id and removes the chain's folder,
# the log and the two certificate files the boot made for the host name.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
host=${PSINET_HOST:-psinet-first.localhost}
port=${PSINET_PORT:-8921}
chain=$top/out/chain/psinet-first
log=$top/out/boot.log
ca=${PSIBASE_CA:-$HOME/.psibase-dev-ca}
say() { echo "boot: $*"; }
refuse() { echo "boot: REFUSED: $*" >&2; exit 1; }

if [ "${1:-}" = stop ]; then
    if [ -f "$chain/psinode.pid" ]; then
        pid=$(cat "$chain/psinode.pid")
        # Only a node that runs with this chain's folder is stopped.
        if ps -o command= -p "$pid" 2>/dev/null | grep -F -q "$chain"; then
            kill "$pid"
            n=0
            while kill -0 "$pid" 2>/dev/null && [ $n -lt 30 ]; do sleep 1; n=$((n + 1)); done
            kill -0 "$pid" 2>/dev/null && refuse "node $pid did not stop; nothing was removed"
            say "stopped node $pid"
        else
            say "no node of this chain runs as $pid"
        fi
    fi
    [ ! -d "$chain" ] || { rm -r "$chain" && say "removed $chain"; }
    [ ! -f "$log" ] || { rm "$log" && say "removed $log"; }
    for f in "$ca/$host.key" "$ca/$host.pem"; do
        [ ! -f "$f" ] || { rm "$f" && say "removed $f"; }
    done
    exit 0
fi

usage="usage: boot.sh <outputs> <tree> <set> [<package>...]   |   boot.sh stop"
outputs=$(cd "${1:?$usage}" && pwd -P) || exit 2
tree=$(cd "${2:?$usage}" && pwd -P) || exit 2
set_name=${3:?$usage}
shift 3

lock=$top/psibase.lock
built=$(awk '/^\[/ { t = ($0 == "[built]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
[ -n "$built" ] || refuse "$lock names no built commit"
at=$(git -C "$tree" rev-parse HEAD 2>/dev/null) || refuse "$tree is not a git tree"
[ "$at" = "$built" ] ||
    refuse "the tree $tree is at $at; the lock's hashes are of $built"
from=$(cat "$outputs/rust/BUILT-FROM" 2>/dev/null || true)
[ "$from" = "$built" ] ||
    refuse "the programs of $outputs say they were built from '$from', not $built"
script=$tree/tools/page-load/boot-chain.sh
[ -f "$script" ] || refuse "no boot script at $script"
git -C "$tree" diff --quiet HEAD -- tools/page-load tools/signup ||
    refuse "the boot scripts of $tree are not as that commit has them"
[ ! -e "$log" ] || refuse "$log is there: an earlier chain was not stopped (boot.sh stop)"

sh "$here/check-outputs.sh" "$outputs" "$lock" || refuse "the folder is not what the lock says"

mkdir -p "$top/out/chain" "$top/out/tmp"
say "booting $set_name on https://$host:$port (the output is in out/boot.log)"
if ! TMPDIR="$top/out/tmp" PSIBASE_HOST="$host" BOOT_PACKAGES="$set_name" \
        bash "$script" "$outputs" "$port" "$chain" > "$log" 2>&1; then
    refuse "the boot failed; out/boot.log says why. Then: boot.sh stop"
fi
pid=$(cat "$chain/psinode.pid")
tool() { "$outputs/rust/release/psibase" "$@" -a "http://$host/" --proxy "unix:$chain/socket"; }
failed=0
for package in "$@"; do
    if tool install --package-source "$outputs/share/psibase/packages" -y "$package" \
            >> "$log" 2>&1; then
        say "installed $package"
    else
        say "NOT INSTALLED: $package (out/boot.log says why)"
        failed=$((failed + 1))
    fi
done

# The one question, asked as the boot script itself asks it: as a visitor,
# through the port, of the node's sign-up service.
answer=$(curl -sS --max-time 20 --resolve "x-signup.$host:$port:127.0.0.1" \
    "https://x-signup.$host:$port/status" 2>&1) ||
    refuse "the chain did not answer: $answer. Then: boot.sh stop"
say "the chain answers: $answer"
say "node $pid, chain $chain. To stop and remove it: sh tools/boot.sh stop"
[ "$failed" -eq 0 ] || exit 1

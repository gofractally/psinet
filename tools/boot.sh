#!/bin/sh
# Boots one test chain on this machine from the cache of the pin, with
# psibase's own boot script, and asks it two questions.
#
#   tools/boot.sh <set> [<package>...]
#   tools/boot.sh stop
#
#   <set>      the package set the chain is booted with (Minimal, ...)
#   <package>  packages of the cache installed after the boot, one at a
#              time. One that is refused is named, the others go on, and
#              the exit status is 1.
#
# The cache is out/cache/<pinned commit>/, which tools/build.sh fills. The
# boot script is the pinned tree's own, psibase/tools/page-load/boot-chain.sh:
# it is read there and writes nothing there.
#
# NOTHING OF TWO COMMITS IS MIXED. The run is refused unless the pin of
# psibase.lock, the commit psibase/ is at and the commit of the cache's
# manifest are one commit; unless the cache holds both parts and every file
# is what the manifest says (tools/check-outputs.sh); and unless the boot
# scripts of psibase/ are as that commit has them.
#
# The chain: https://$PSINET_HOST:$PSINET_PORT (psinet-first.localhost,
# 8921), a TEST node, in out/chain/psinet-first. The certificate for the host
# name is made by psibase's script in out/chain/ and signed by the developer
# certificate authority of this machine ($PSIBASE_CA, ~/.psibase-dev-ca).
# BOOT_KEY and PSINODE_ARGS are passed on to psibase's script, which says
# what they are.
#
# Everything the boot prints goes to out/boot.log, which holds the node's
# one-time admin password: it is not shown, and `stop` deletes it.
#
# The two questions: does the chain's head move (asked twice over the node's
# own socket), and what does the node's sign-up service answer a visitor
# (asked through the port, as psibase's boot script asks it).
#
# `stop` stops that node by its process id and removes the chain's folder,
# the log and the two certificate files, each by its exact path.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
host=${PSINET_HOST:-psinet-first.localhost}
port=${PSINET_PORT:-8921}
chain=$top/out/chain/psinet-first
log=$top/out/boot.log
cert=$top/out/chain/tls-cert.pem
key=$top/out/chain/tls-key.pem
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
    for f in "$log" "$cert" "$key"; do
        [ ! -f "$f" ] || { rm "$f" && say "removed $f"; }
    done
    exit 0
fi

usage="usage: boot.sh <set> [<package>...]   |   boot.sh stop"
set_name=${1:?$usage}
shift

lock=$top/psibase.lock
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
[ -n "$pin" ] || refuse "$lock names no pinned commit"
tree=$top/psibase
[ -e "$tree/.git" ] || refuse "psibase/ is empty. First: git submodule update --init psibase"
at=$(git -C "$tree" rev-parse HEAD) || refuse "psibase/ is not a git tree"
[ "$at" = "$pin" ] || refuse "psibase/ is at $at; psibase.lock pins $pin"
cache=$top/out/cache/$pin
manifest=$cache/MANIFEST
[ -f "$manifest" ] || refuse "there is no cache of the pin ($pin). First: sh tools/build.sh"
from=$(awk '$1 == "commit" { print $2; exit }' "$manifest")
[ "$from" = "$pin" ] || refuse "the manifest of $cache says commit '$from', not the pin"
for part in programs packages; do
    awk -v p="$part" '$1 == p { found = 1 } END { exit !found }' "$manifest" ||
        refuse "the cache of the pin holds no $part. First: sh tools/build.sh"
done
script=$tree/tools/page-load/boot-chain.sh
[ -f "$script" ] || refuse "no boot script at $script"
git -C "$tree" diff --quiet HEAD -- tools/page-load tools/signup ||
    refuse "the boot scripts of psibase/ are not as the pin has them"
[ ! -e "$log" ] && [ ! -e "$cert" ] && [ ! -e "$key" ] ||
    refuse "$log or a certificate is there: an earlier chain was not stopped (boot.sh stop)"
[ -f "$ca/ca.pem" ] && [ -f "$ca/ca.key" ] ||
    refuse "no developer certificate authority in $ca (ca.pem, ca.key):" \
        "psibase's boot script signs the chain's certificate with it"

sh "$here/check-outputs.sh" "$cache" "$lock" || refuse "the cache is not what its manifest says"

mkdir -p "$top/out/chain" "$top/out/tmp"
say "booting $set_name on https://$host:$port (the output is in out/boot.log)"
# The node and what it reads are the cache's, whatever the caller's
# environment names.
unset PSINODE_BIN PSINODE_RS_PREFIX
if ! TMPDIR="$top/out/tmp" PSIBASE_HOST="$host" BOOT_PACKAGES="$set_name" \
        PSIBASE_CA="$ca" PSIBASE_TLS_CERT="$cert" PSIBASE_TLS_KEY="$key" \
        bash "$script" "$cache" "$port" "$chain" > "$log" 2>&1; then
    refuse "the boot failed; out/boot.log says why. Then: boot.sh stop"
fi
pid=$(cat "$chain/psinode.pid")
tool() { "$cache/rust/release/psibase" "$@" -a "http://$host/" --proxy "unix:$chain/socket"; }
failed=0
for package in "$@"; do
    if tool install --package-source "$cache/share/psibase/packages" -y "$package" \
            >> "$log" 2>&1; then
        say "installed $package"
    else
        say "NOT INSTALLED: $package (out/boot.log says why)"
        failed=$((failed + 1))
    fi
done

# The first question, over the node's own socket (plain http; the service is
# named by the host of the address): the head, asked twice. The answer is one
# packed record, not text: it is compared as hex digits.
head_now() {
    curl -sS -f --max-time 10 --unix-socket "$chain/socket" \
        "http://transact.$host/common/tapos/head" 2>> "$log" | od -An -tx1 | tr -d ' \n'
}
silent="the chain did not say where its head is (out/boot.log says why). Then: boot.sh stop"
first=$(head_now)
[ -n "$first" ] || refuse "$silent"
sleep 4
second=$(head_now)
[ -n "$second" ] || refuse "$silent"
[ "$first" != "$second" ] ||
    refuse "the chain's head did not move in 4 seconds. Then: boot.sh stop"
say "the chain's head moves"

# The second question, asked as the boot script itself asks it: as a visitor,
# through the port, of the node's sign-up service.
answer=$(curl -sS --max-time 20 --cacert "$ca/ca.pem" \
    --resolve "x-signup.$host:$port:127.0.0.1" "https://x-signup.$host:$port/status" 2>&1) ||
    refuse "the sign-up service did not answer through the port: $answer. Then: boot.sh stop"
say "the sign-up service answers: $answer"
say "node $pid, chain $chain. To stop and remove it: sh tools/boot.sh stop"
[ "$failed" -eq 0 ] || exit 1

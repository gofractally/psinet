#!/bin/sh
# Boots one test chain on this machine from a cache, with psibase's own boot
# script, and asks it three questions.
#
#   tools/boot.sh <set> [<package>...]            from the cache of the pin
#   tools/boot.sh --edited <set> [<package>...]   from the cache of the
#                                                 edited tree
#   tools/boot.sh --with <file> <set> ...         the set, and one package
#                                                 more IN THE BOOT
#   tools/boot.sh --set-folder <set> ...          from PSINET'S SET FOLDER
#   tools/boot.sh --set-folder --signup <set> ... the same, and SIGN-UP
#                                                 OPENED at the end
#   tools/boot.sh stop                            either kind
#
#   <set>      the package set the chain is booted with (Minimal, ...)
#   <file>     a package file of psinet's own (out/packages/<Name>.psi,
#              which tools/package.sh makes), booted with the set: psibase's
#              `boot` takes a package file named beside the set's name, and
#              installs it in its place among the set's packages (after
#              what it depends on). --with may be said more than once,
#              after --edited and before the set.
#   <package>  packages of the cache installed after the boot, one at a
#              time. One that is refused is named, the others go on, and
#              the exit status is 1.
#
# THE PIN. The cache is out/cache/<pinned commit>/, which tools/build.sh
# fills. The boot script is the pinned tree's own,
# psibase/tools/page-load/boot-chain.sh: it is read there and writes nothing
# there. NOTHING OF TWO COMMITS IS MIXED: the run is refused unless the pin
# of psibase.lock, the commit psibase/ is at and the commit of the cache's
# manifest are one commit; unless the cache holds both parts and every file
# is what the manifest says (tools/check-outputs.sh); and unless the boot
# scripts of psibase/ are as that commit has them.
#
# PSINET'S SET FOLDER (--set-folder, after --with and before the set). The
# packages are read from out/set/share/psibase/packages, which
# tools/set-folder.py makes, and from nowhere else: the set by its name
# (there it is psinet's ProdDefault), every package it needs, and the
# node's own packages. The programs are still the cache's. psibase's boot
# script takes one folder that holds both, so out/set gets a link `rust`
# to the cache's programs; the link stays. The folder is checked against
# its own index first (`set-folder.py check`). Not with --edited.
# A SET WITHOUT THE PACKAGE AuthAny (ProdDefault is one) is not booted here
# as it is: a boot with no key puts the producer's account on auth-any,
# and the boot fails with "unknown service account: auth-any". Given the
# package as a file (`--with <the cache's AuthAny.psi>`) it boots, as a
# test chain whose accounts are anybody's. (The other way is a key,
# BOOT_KEY, which psibase's script describes.)
#
# SIGN-UP OPENED (--signup, after --set-folder and before the set). psinet's
# chain is billed by `fuel`, which names no token at the boot, so psibase's
# boot script leaves sign-up closed there. With --signup the boot ends with
# psinet's own order, tools/signup.sh: the token psi, fuel for the accounts
# that send, billing switched on, and sign-up opened by psibase's own
# script with its development provider (`--dev-provider`: anybody who asks
# is given an account; for a chain on this machine). PSINET_SIGNUP, where
# it is set, is more arguments for that script, split at spaces (a
# provider's settings, the limits). ONE COMMAND THEN ENDS WITH SIGN-UP
# OPEN ON A TEST CHAIN. tools/signup.sh says every step.
#
# THE EDITED TREE (--edited). The cache is out/cache/edited/, which
# `tools/build.sh --edited` fills from psibase/ as it stood; it is used only
# when this is asked for. The boot script is the one of the copy that was
# built, out/src/edited/ (the edit may be in it). The run says that the
# chain is of an EDITED tree, how many files differ from the commit and the
# first of them, and, when the packages of that cache are the pin's, that
# the edit is not in them.
#
# The chain: https://$PSINET_HOST:$PSINET_PORT (psinet-first.localhost,
# 8921), a TEST node, in out/chain/psinet-first. There is one chain at a
# time, of either kind: a second boot is refused until `stop`. The
# certificate for the host name is made by psibase's script in out/chain/
# and signed by the developer certificate authority of this machine
# ($PSIBASE_CA, ~/.psibase-dev-ca). BOOT_KEY and PSINODE_ARGS are passed on
# to psibase's script, which says what they are.
#
# Everything the boot prints goes to out/boot.log, which holds the node's
# one-time admin password: it is not shown, and `stop` deletes it.
#
# The three questions: does the chain's head move (asked twice over the
# node's own socket); what does the node's sign-up service answer a visitor
# (asked through the port, as psibase's boot script asks it); and which key
# checkers does the chain name (asked through the cache's psicl, over the
# socket). A question that gets no answer makes the exit status 1.
# A cache whose programs were TAKEN from a build made elsewhere (`build.sh
# programs --programs-from`) holds the node and the tool, and the terminal
# client only where that build had it: the boot says where the programs
# are from, and, of a cache without psicl, that the third question IS NOT
# ASKED.
#
# `stop` stops that node by its process id and removes the chain's folder,
# the log, the two certificate files and the note of the chain's kind: each
# by its own name, through safe_remove (below). A finished test chain is
# removed, not kept: its folder can hold the key its node signed with.
set -u
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
# --- safe_remove: begin ------------------------------------------------------
# THE ONLY REMOVAL IN THIS SCRIPT. The same text, line for line, is in every
# script of tools/ that removes anything (psinet's scripts read no file of
# shell text, so each holds its own); tools/test-safe-remove.sh tries it and
# holds the scripts to that.
#   safe_remove folder <path> <last name>    a folder and all that is in it
#   safe_remove file <path> <last name>      one plain file
# It removes only what lies below out/ of the psinet this script is part of.
# The path must be whole (from /, no ".." in it), must not be a link, must
# be of the kind said and have the last name said; and the path the system
# resolves it to must be the path as it was given (so no link is on the
# way) and must begin with $safe_remove_below/. That is the folder out/
# beside this script's own folder, worked out when the script started and
# then fixed (readonly): no argument, no setting of the caller and no later
# line can name another. Anything else is refused: status 1, and nothing is
# removed.
safe_remove_below=$(CDPATH= cd "$(dirname "$0")/.." && pwd -P)/out
readonly safe_remove_below
safe_remove_refused() {
    echo "safe_remove: REFUSED, nothing removed: $*" >&2
    return 1
}
safe_remove() {
    safe_remove_kind=${1:-}
    safe_remove_path=${2:-}
    safe_remove_last=${3:-}
    case $safe_remove_below in
        /?*/out) ;;
        *) safe_remove_refused "this script does not know where psinet's out/ is" ||
            return 1 ;;
    esac
    [ -f "${safe_remove_below%/out}/psibase.lock" ] ||
        safe_remove_refused "${safe_remove_below%/out} is not the top of a psinet" ||
        return 1
    [ -n "$safe_remove_path" ] || safe_remove_refused "no path was given" || return 1
    [ -n "$safe_remove_last" ] ||
        safe_remove_refused "no last name was given for $safe_remove_path" || return 1
    case $safe_remove_path in
        /*) ;;
        *) safe_remove_refused "$safe_remove_path is not a path from /" || return 1 ;;
    esac
    case /$safe_remove_path/ in
        */../*) safe_remove_refused "$safe_remove_path holds '..'" || return 1 ;;
    esac
    [ ! -L "$safe_remove_path" ] ||
        safe_remove_refused "$safe_remove_path is a link" || return 1
    [ "$(basename "$safe_remove_path")" = "$safe_remove_last" ] ||
        safe_remove_refused "the last name of $safe_remove_path is not" \
            "$safe_remove_last" || return 1
    case $safe_remove_kind in
        folder)
            [ -d "$safe_remove_path" ] ||
                safe_remove_refused "$safe_remove_path is not a folder" || return 1
            safe_remove_is=$(CDPATH= cd "$safe_remove_path" 2> /dev/null && pwd -P) ||
                safe_remove_refused "$safe_remove_path could not be entered" || return 1 ;;
        file)
            [ -f "$safe_remove_path" ] ||
                safe_remove_refused "$safe_remove_path is not a plain file" || return 1
            safe_remove_is=$(CDPATH= cd "$(dirname "$safe_remove_path")" 2> /dev/null &&
                pwd -P) ||
                safe_remove_refused "the folder of $safe_remove_path could not be" \
                    "entered" || return 1
            safe_remove_is=$safe_remove_is/$safe_remove_last ;;
        *) safe_remove_refused "'$safe_remove_kind' is neither folder nor file" ||
            return 1 ;;
    esac
    case $safe_remove_is in
        "$safe_remove_below"/?*) ;;
        *) safe_remove_refused "$safe_remove_path is $safe_remove_is, which is not" \
            "below $safe_remove_below/" || return 1 ;;
    esac
    [ "$safe_remove_is" = "$safe_remove_path" ] ||
        safe_remove_refused "$safe_remove_path is $safe_remove_is when resolved: a" \
            "link is on the way, or the path is not written plainly" || return 1
    case $safe_remove_kind in
        folder) rm -r "$safe_remove_is" ;;
        file) rm "$safe_remove_is" ;;
    esac
}
# --- safe_remove: end --------------------------------------------------------
host=${PSINET_HOST:-psinet-first.localhost}
port=${PSINET_PORT:-8921}
chain=$top/out/chain/psinet-first
log=$top/out/boot.log
cert=$top/out/chain/tls-cert.pem
key=$top/out/chain/tls-key.pem
kind=$top/out/chain/kind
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
    # SAFE: the chain's folder is out/chain/psinet-first, named here in full.
    # safe_remove takes a real folder of that last name below this out/ only.
    not_removed=0
    { [ ! -e "$chain" ] && [ ! -L "$chain" ]; } ||
        { safe_remove folder "$chain" psinet-first && say "removed $chain"; } ||
        not_removed=$((not_removed + 1))
    # SAFE: four single files, each named here in full. safe_remove takes a
    # plain file of that last name below this psinet's out/, and nothing else.
    [ ! -e "$log" ] || { safe_remove file "$log" boot.log && say "removed $log"; } ||
        not_removed=$((not_removed + 1))
    [ ! -e "$cert" ] || { safe_remove file "$cert" tls-cert.pem && say "removed $cert"; } ||
        not_removed=$((not_removed + 1))
    [ ! -e "$key" ] || { safe_remove file "$key" tls-key.pem && say "removed $key"; } ||
        not_removed=$((not_removed + 1))
    [ ! -e "$kind" ] || { safe_remove file "$kind" kind && say "removed $kind"; } ||
        not_removed=$((not_removed + 1))
    [ "$not_removed" -eq 0 ] ||
        refuse "$not_removed of the chain's folder and files were not removed: what was" \
            "said above says which and why"
    exit 0
fi

usage="usage: boot.sh [--edited] [--with <file>]... [--set-folder [--signup]] <set>"
usage="$usage [<package>...]"
usage="$usage   |   boot.sh stop"
edited=0
if [ "${1:-}" = --edited ]; then
    edited=1
    shift
fi
# The package files booted with the set, each by its whole path. psibase's
# boot script hands its list on split at spaces, so a path with a space in
# it is refused here.
with_files=
while [ "${1:-}" = --with ]; do
    with_file=${2:?$usage}
    shift 2
    case $with_file in
        /*) ;;
        *) with_file=$PWD/$with_file ;;
    esac
    case $with_file in
        *[[:space:]]*) refuse "--with: the path '$with_file' has a space in it" ;;
        *.psi) ;;
        *) refuse "--with: '$with_file' is not a package file (.psi)" ;;
    esac
    [ -f "$with_file" ] || refuse "--with: there is no $with_file"
    with_files="$with_files $with_file"
done
own_set=0
if [ "${1:-}" = --set-folder ]; then
    own_set=1
    shift
    [ "$edited" = 0 ] || refuse "--set-folder is not for a chain of the edited tree"
fi
open_signup=0
if [ "${1:-}" = --signup ]; then
    open_signup=1
    shift
    [ "$own_set" = 1 ] || refuse "--signup goes with --set-folder, before it: on a chain of" \
        "psibase's own sets psibase's boot script opens sign-up itself"
fi
set_name=${1:?$usage}
shift
case $set_name in
    -*) refuse "$usage" ;;
esac

lock=$top/psibase.lock
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
tree=$top/psibase
if [ "$edited" = 1 ]; then
    cache=$top/out/cache/edited
    manifest=$cache/MANIFEST
    build="sh tools/build.sh --edited"
    [ -f "$manifest" ] ||
        refuse "there is no cache of the edited tree (out/cache/edited). First: $build"
    grep -q '^EDITED ' "$manifest" || refuse "$manifest does not say that it is of an edited tree"
    from=$(awk '$1 == "commit" { print $2; exit }' "$manifest")
    # The copy that was built holds the boot script. It must be the copy the
    # manifest was written for: a build that stopped early leaves a newer one.
    copy=$top/out/src/edited
    was=$(awk '$1 == "commit" || $1 == "differs" || $1 == "module" || $1 == "differ"' \
        "$manifest")
    [ -f "$copy.lists/state" ] && [ "$(cat "$copy.lists/state")" = "$was" ] ||
        refuse "out/src/edited is not the copy this cache was built from: a later" \
            "build did not finish. Run again: $build"
    script=$copy/tools/page-load/boot-chain.sh
else
    [ -e "$tree/.git" ] ||
        refuse "psibase/ is empty. First: git submodule update --init psibase"
    at=$(git -C "$tree" rev-parse HEAD) || refuse "psibase/ is not a git tree"
    [ "$at" = "$pin" ] || refuse "psibase/ is at $at; psibase.lock pins $pin." \
        "(A tree that is not the pin is built and booted with --edited)"
    cache=$top/out/cache/$pin
    manifest=$cache/MANIFEST
    build="sh tools/build.sh"
    [ -f "$manifest" ] || refuse "there is no cache of the pin ($pin). First: $build"
    ! grep -q '^EDITED ' "$manifest" || refuse "$manifest is of an edited tree, not of the pin"
    from=$(awk '$1 == "commit" { print $2; exit }' "$manifest")
    [ "$from" = "$pin" ] || refuse "the manifest of $cache says commit '$from', not the pin"
    script=$tree/tools/page-load/boot-chain.sh
    git -C "$tree" diff --quiet HEAD -- tools/page-load tools/signup ||
        refuse "the boot scripts of psibase/ are not as the pin has them." \
            "(A tree with edits is built and booted with --edited)"
fi
for part in programs packages; do
    awk -v p="$part" '$1 == p { found = 1 } END { exit !found }' "$manifest" ||
        refuse "the cache holds no $part. First: $build"
done
in_manifest() { # <program's place>: the manifest lists it
    awk -v f="$1" '$1 == "sha256" && $3 == f { found = 1 } END { exit !found }' "$manifest"
}
for program in rust/rust-node-target/release/psinode-rs rust/release/psibase; do
    in_manifest "$program" ||
        refuse "the cache lacks the program $program. First: $build programs"
done
programs_are=$(awk '$1 == "programs" { sub(/^[^ ]+ /, ""); print; exit }' "$manifest")
has_psicl=1
in_manifest rust/release/psicl || has_psicl=0
case $has_psicl$programs_are in
    1* | 0TAKEN*) ;;
    *) refuse "the cache lacks the program rust/release/psicl. First: $build programs" ;;
esac
[ -f "$script" ] || refuse "no boot script at $script"
if [ -e "$log" ] || [ -e "$cert" ] || [ -e "$key" ] || [ -e "$kind" ]; then
    up=$(cat "$kind" 2> /dev/null)
    refuse "a chain is up, or was not stopped${up:+ (it is of $up)}. First: boot.sh stop"
fi
[ -f "$ca/ca.pem" ] && [ -f "$ca/ca.key" ] ||
    refuse "no developer certificate authority in $ca (ca.pem, ca.key):" \
        "psibase's boot script signs the chain's certificate with it"

sh "$here/check-outputs.sh" "$cache" "$lock" || refuse "the cache is not what its manifest says"

# Where psibase's boot script finds the programs and the packages: the
# cache, or psinet's set folder with a link to the cache's programs.
install=$cache
if [ "$own_set" = 1 ]; then
    install=$top/out/set
    command -v python3 > /dev/null 2>&1 ||
        refuse "the tool 'python3' is not on PATH (it checks the set folder)"
    python3 -I "$here/set-folder.py" check || refuse "psinet's set folder is not fit to boot from"
    if [ -L "$install/rust" ]; then
        [ "$(readlink "$install/rust")" = "$cache/rust" ] ||
            refuse "out/set/rust is a link to $(readlink "$install/rust"), not to the" \
                "programs of this cache. Make the set folder anew (tools/set-folder.py)"
    elif [ -e "$install/rust" ]; then
        refuse "out/set/rust is there and is not a link"
    else
        ln -s "$cache/rust" "$install/rust" || refuse "could not make the link out/set/rust"
    fi
fi
packages=$install/share/psibase/packages

if [ "$edited" = 1 ]; then
    differs=$(awk '$1 == "differs" { print $2; exit }' "$manifest")
    say "THIS CHAIN IS OF AN EDITED TREE: psibase/ as it stood at $from," \
        "where $differs files differ from that commit"
    awk '$1 == "differ" { sub(/^differ [^ ]+  /, ""); print "boot:     " $0 }' "$manifest" |
        sed -n '1,5p'
    [ "$differs" -le 5 ] || say "    ... (out/cache/edited/MANIFEST names them all)"
    case $(awk '$1 == "packages" { print $2, $3; exit }' "$manifest") in
        "THE PIN'S") say "the packages are the pin's: the edit is not in them" ;;
    esac
    of="the EDITED tree"
else
    of="the pin $pin"
fi
case $programs_are in
    TAKEN*) say "THE PROGRAMS OF THIS CACHE WERE $programs_are" ;;
esac
say "boot script: ${script#"$top"/}"

mkdir -p "$top/out/chain" "$top/out/tmp"
echo "$of" > "$kind"
for with_file in $with_files; do
    say "booted with the set: the package file ${with_file#"$top"/}"
done
[ "$own_set" = 0 ] || say "the packages are read from psinet's set folder: ${packages#"$top"/}"
say "booting $set_name on https://$host:$port (the output is in out/boot.log)"
# The node and what it reads are the cache's, whatever the caller's
# environment names.
unset PSINODE_BIN PSINODE_RS_PREFIX
if ! TMPDIR="$top/out/tmp" PSIBASE_HOST="$host" BOOT_PACKAGES="$set_name$with_files" \
        PSIBASE_CA="$ca" PSIBASE_TLS_CERT="$cert" PSIBASE_TLS_KEY="$key" \
        bash "$script" "$install" "$port" "$chain" > "$log" 2>&1; then
    refuse "the boot failed; out/boot.log says why. Then: boot.sh stop"
fi
pid=$(cat "$chain/psinode.pid")
tool() { "$cache/rust/release/psibase" "$@" -a "http://$host/" --proxy "unix:$chain/socket"; }
failed=0
for package in "$@"; do
    if tool install --package-source "$packages" -y "$package" \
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

# The third question, through the cache's own terminal client (always by its
# path in the cache, never by its name): which key checkers the chain names.
# It needs no sign-in and no vault, and keeps nothing.
if [ "$has_psicl" = 0 ]; then
    say "THE THIRD QUESTION IS NOT ASKED: this cache holds no psicl (its programs were" \
        "taken, and the terminal client is not among them)"
elif checkers=$(PSICL_HOME="$top/out/tmp/psicl" "$cache/rust/release/psicl" \
        -a "http://$host/" --proxy "unix:$chain/socket" checkers 2>> "$log"); then
    say "psicl reads the chain's key checkers:" $(echo "$checkers" | awk '{ print $1 }')
else
    say "psicl DID NOT READ the chain's key checkers (out/boot.log says why)"
    failed=$((failed + 1))
fi
# psinet's own order of opening sign-up, where it was asked for.
if [ "$open_signup" = 1 ]; then
    sh "$here/signup.sh" --dev-provider ${PSINET_SIGNUP:-} || {
        say "SIGN-UP WAS NOT OPENED (tools/signup.sh said why)"
        failed=$((failed + 1))
    }
fi
say "node $pid, a chain of $of, in $chain. To stop and remove it: sh tools/boot.sh stop"
[ "$failed" -eq 0 ] || exit 1

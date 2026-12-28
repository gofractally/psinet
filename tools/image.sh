#!/bin/sh
# Makes an image of a test chain, and starts a chain from an image.
#
#   tools/image.sh make <name> <set> [<account>...]
#   tools/image.sh start <name>
#   tools/boot.sh stop          stops the chain `start` left (its folder is
#                               moved aside, to out/chain.before/)
#
# AN IMAGE IS FOR TESTS AND BENCHMARKS. It is the state of a chain at one
# block, in one file, with the key that signs the chain's blocks beside it,
# in out/images/<name>/. Every chain started from one image has the same
# chain id and the same blocks up to the image's block, and whoever has the
# folder has the key. A REAL NETWORK IS NEVER STARTED FROM A TEST IMAGE.
#
# MAKE boots a new test chain from the cache of the pin with the package set
# <set>, runs the deploy lines of the accounts (tools/deploy-lines.sh makes
# them and tools/run-lines.sh runs them; with no account named, every
# account of formula.toml), has the chain sign its state at a block after
# the last line, stops the node by its process id, and cuts the image with
# the pin's own program, psinode-rs-create-snapshot, which reads the stopped
# node's database and takes the newest state the producer signed. It prints
# the chain id, the image's block, the file's length and sha256, and the
# code each account runs. Then it stops the chain as `boot.sh stop` does:
# the chain's folder is moved aside, to out/chain.before/, not removed.
#
#   out/images/<name>/snapshot    the image: the file the pin's program wrote
#   out/images/<name>/block.key   the key, which only its owner can read
#   out/images/<name>/lines       the deploy lines that were run
#   out/images/<name>/IMAGE       what the image is of: the pin, the set, the
#                                 chain id, the block, the file's sha256 and
#                                 the code of each account
#
# THE KEY is made when the image is made, by the cache's `psibase` tool (key
# generate), in the image's folder. It is in no tracked file, it is never
# printed, and it is on no command line: the chain is booted with its public
# half, read from the file (`psibase boot --block-key <file>`), and the node
# reads the private half from its own config file, <chain>/config, which
# this script writes for it (a line `key = ...`, then the cache's config.in)
# and only the owner can read. That is why an image's chain is not booted by
# psibase's boot script, as the chain of tools/boot.sh is: with a key, that
# script gives the node the key on its command line.
# The key signs blocks and nothing else. The producer's ACCOUNT has no key
# (the chain is booted without one), so anybody may send as any account, as
# on every chain of tools/boot.sh, and the deploy lines run as they are,
# with no signer.
#
# THE SIGNED STATE. The pin's program writes only a state the producer
# signed, and a chain signs one only at the blocks its snapshot interval
# schedules; psibase has no request for one signed state. So this script
# sets the interval after the last line (transact's setSnapTime, the seconds
# of `interval` below) and waits until the node's log says that a state is
# signed. THE INTERVAL STAYS IN THE IMAGE: a chain started from it signs a
# state that often until it is told otherwise.
#
# START makes a new database from the image with the pin's own program,
# psinode-rs-load-snapshot, gives it the image's key in the same way, and
# starts the cache's node on it: a test node, on the host and the port of
# tools/boot.sh and in the same folder (out/chain/psinet-first), so there is
# still one chain at a time, and `boot.sh stop` stops it. It prints the
# chain id and the head, as the program that loaded says them and as the
# running chain answers, and the code each account runs, each held against
# the image's note; one that differs makes the exit status 1.
# A CHAIN STARTED FROM AN IMAGE SIGNS NO BLOCK AT FIRST: a producer on a
# chain that its own process did not boot waits 5 to 10 minutes before it
# signs anything (psibase's rule). The head stays at the image's block until
# then. This script neither waits for that nor changes it.
# AN IMAGE HOLDS NO PAGES. The pin's program writes the state the chain's
# nodes agree on. The bytes of an app's pages are kept beside that state,
# where no transaction reads them, and are not in the file. A chain started
# from an image runs each account's code, and answers what a service
# answers; for a page of any account, the base's own too, it answers 500
# ("... is named by a folder but its chunk is missing").
# AND NOTHING OF THE NODE: the sign-up service, the rule that sends a visitor
# to sign in, and an admin's passkey are a node's own and are in no image.
#
# NOTHING OF TWO COMMITS IS MIXED: an image is of the pin it was made at,
# and is started only with the cache of that pin.
set -u
umask 077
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
tls_cert=$top/out/chain/tls-cert.pem
tls_key=$top/out/chain/tls-key.pem
kind=$top/out/chain/kind
ca=${PSIBASE_CA:-$HOME/.psibase-dev-ca}
producer=prod
interval=60   # seconds between two signed states (see THE SIGNED STATE)
patience=180  # the longest wait, in seconds, for the first signed state
say() { echo "image: $*"; }
refuse() { echo "image: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }
if have sha256sum; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi
# After a chain is started nothing is removed when a step fails: what is
# left says why.
fail() {
    echo "image: FAILED: $*" >&2
    echo "image: the chain is left as it is; out/boot.log and the node's log in" \
        "out/chain/psinet-first say more. To stop it: sh tools/boot.sh stop" >&2
    [ ! -e "$image.part" ] || echo "image: out/images/$name.part is left too, with the" \
        "key that was made for it: look, then remove that folder" >&2
    exit 1
}

usage="usage: image.sh make <name> <set> [<account>...]   |   image.sh start <name>"
[ $# -ge 2 ] || refuse "$usage"
verb=$1
name=$2
shift 2
case $name in
    "" | -* | *[!a-z0-9-]*) refuse "'$name' is no name for an image (small letters, digits, -)" ;;
esac
case $host in
    "" | *[!a-z0-9.-]*) refuse "'$host' is not a host name" ;;
esac
image=$top/out/images/$name

# ---- the pin and its cache --------------------------------------------------

lock=$top/psibase.lock
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
[ -e "$top/psibase/.git" ] || refuse "psibase/ is empty. First: git submodule update --init psibase"
at=$(git -C "$top/psibase" rev-parse HEAD) || refuse "psibase/ is not a git tree"
[ "$at" = "$pin" ] ||
    refuse "psibase/ is at $at; psibase.lock pins $pin. An image is made and started at the pin"
cache=$top/out/cache/$pin
manifest=$cache/MANIFEST
[ -f "$manifest" ] || refuse "there is no cache of the pin ($pin). First: sh tools/build.sh"
! grep -q '^EDITED ' "$manifest" || refuse "$manifest is of an edited tree, not of the pin"
node=$cache/rust/rust-node-target/release/psinode-rs
cutter=$node-create-snapshot
loader=$node-load-snapshot
tool=$cache/rust/release/psibase
for program in "$node" "$cutter" "$loader" "$tool"; do
    awk -v f="${program#"$cache"/}" '$1 == "sha256" && $3 == f { found = 1 }
        END { exit !found }' "$manifest" || refuse "the cache lacks the program" \
        "${program##*/}. First: sh tools/build.sh programs"
done
if [ -e "$chain" ] || [ -e "$log" ] || [ -e "$tls_cert" ] || [ -e "$tls_key" ] ||
        [ -e "$kind" ]; then
    up=$(cat "$kind" 2> /dev/null)
    refuse "a chain is up, or was not stopped${up:+ (it is of $up)}. First: boot.sh stop"
fi
[ -f "$ca/ca.pem" ] && [ -f "$ca/ca.key" ] ||
    refuse "no developer certificate authority in $ca (ca.pem, ca.key):" \
        "the chain's certificate is signed with it"
for t in curl openssl od; do
    have "$t" || refuse "the tool '$t' is not on PATH"
done
if have lsof && [ -n "$(lsof -nP -iTCP:"$port" -sTCP:LISTEN 2> /dev/null)" ]; then
    refuse "something listens on port $port already"
fi

# ---- a node of the cache on the chain's folder ------------------------------

# The certificate for the host and its subdomains, signed by the developer
# certificate authority: made as psibase's boot script makes it
# (psibase/tools/page-load/boot-chain.sh), into out/chain/.
certificate() {
    cnf=$top/out/tmp/tls.cnf
    serial=$top/out/tmp/tls.srl
    printf '%s\n' '[req]' 'distinguished_name = dn' 'prompt = no' '[dn]' "CN = $host" \
        '[v3_leaf]' 'basicConstraints = critical, CA:FALSE' \
        'keyUsage = critical, digitalSignature' 'extendedKeyUsage = serverAuth' \
        "subjectAltName = DNS:$host, DNS:*.$host" 'authorityKeyIdentifier = keyid' > "$cnf"
    openssl ecparam -name prime256v1 -genkey -noout -out "$tls_key" 2>> "$log" &&
        openssl req -new -key "$tls_key" -config "$cnf" 2>> "$log" |
        openssl x509 -req -CA "$ca/ca.pem" -CAkey "$ca/ca.key" -CAserial "$serial" \
            -CAcreateserial -days 825 -extfile "$cnf" -extensions v3_leaf \
            -out "$tls_cert" 2>> "$log"
    # SAFE: two single files this function wrote, out/tmp/tls.cnf and tls.srl;
    # safe_remove takes a plain file of that name below this psinet's out/ only.
    [ ! -e "$cnf" ] || safe_remove file "$cnf" tls.cnf
    [ ! -e "$serial" ] || safe_remove file "$serial" tls.srl
    [ -s "$tls_cert" ] || fail "no certificate for $host was made"
}

# The node's own config file, with the key in it: the line `key = ...`, then
# the config the cache gives every new node. (The key goes from one file to
# the other: it is an argument of no program.)
node_config() { # <key file>
    {
        printf 'key = '
        cat "$1"
        echo
        cat "$cache/share/psibase/config.in"
    } > "$chain/config" || fail "could not write the node's config file"
}

# The node: the cache's, a TEST node (--insecure-test-mode), started as
# psibase's boot script starts one, without a key on its command line.
start_node() {
    unset PSINODE_BIN PSIBASE_ADMIN_ENROLL_PASSWORD
    PSINODE_RS_PREFIX=$cache nohup "$node" "$chain" --producer "$producer" --host "$host" \
        --listen "https://127.0.0.1:$port" --listen "$chain/socket" \
        --tls-cert "$tls_cert" --tls-key "$tls_key" --insecure-test-mode \
        > "$chain/node.log" 2>&1 &
    pid=$!
    echo "$pid" > "$chain/psinode.pid"
    n=0
    while [ ! -S "$chain/socket" ] && kill -0 "$pid" 2> /dev/null && [ $n -lt 60 ]; do
        sleep 1
        n=$((n + 1))
    done
    kill -0 "$pid" 2> /dev/null || fail "the node did not start"
    [ -S "$chain/socket" ] || fail "the node (process $pid) made no socket in 60 s"
}

# What the chain is asked, over the node's own socket (plain http; the
# service is named by the host of the address).
ask() { # <service> <path>
    curl -sS -f --max-time 30 --unix-socket "$chain/socket" -H 'x-psibase-local: 1' \
        "http://$1.$host$2" 2>> "$log"
}
chain_id() { ask transact /common/chainid | tr -d '"\n' | tr 'A-F' 'a-f'; }
# The number of the head block, from the packed record the chain gives a
# signer: one byte of length, then the head's number in four bytes, the low
# byte first (which is how the machines this runs on read a number).
head_block() { ask transact /common/tapos/head | od -An -tu4 -j1 -N4 | tr -d ' \n'; }
code_of() { # <account>: the hash of the code it runs, as setcode records it; - for none
    hash=$(curl -sS -f --max-time 30 --unix-socket "$chain/socket" -H 'x-psibase-local: 1' \
        -H 'Content-Type: application/graphql' \
        -d "query { code(account: \"$1\") { codeHash } }" "http://setcode.$host/graphql" \
        2>> "$log" | sed -n 's/.*"codeHash":"\([0-9A-Fa-f]*\)".*/\1/p' | tr 'A-F' 'a-f')
    case $hash in
        "" | *[!0]*) echo "${hash:--}" ;;
        *) echo - ;;
    esac
}
# The newest block whose state the node's log says is signed. The log names
# the block by its id, and an id begins with the block's number, in eight
# hex digits.
signed_block() {
    digits=$(sed -n 's/.*Verified state checksum \([0-9A-Fa-f]\{8\}\).*/\1/p' \
        "$chain/node.log" | tail -n 1)
    [ -z "$digits" ] || echo "$((0x$digits))"
}

# ---- make -------------------------------------------------------------------

make_image() {
    [ $# -ge 1 ] || refuse "$usage"
    set_name=$1
    shift
    case $set_name in
        -*) refuse "$usage" ;;
    esac
    [ ! -e "$image" ] || refuse "there is an image $name already (out/images/$name), and an" \
        "image is not made over. Choose another name, or remove that folder yourself"
    [ ! -e "$image.part" ] || refuse "out/images/$name.part is there: an earlier run did" \
        "not finish. Look at it, remove it, and run this again"
    sh "$here/check-outputs.sh" "$cache" "$lock" ||
        refuse "the cache is not what its manifest says"
    # The lines first: nothing is booted for an account the formula lacks.
    PSINET_HOST=$host sh "$here/deploy-lines.sh" "$@" > /dev/null ||
        refuse "the deploy lines were not made"
    accounts=$(awk '$2 == "files" && $3 == "deploy" {
        for (i = 4; i < NF; i++) if ($i == "--sender") print $(i + 1) }' "$top/out/deploy.lines")
    for account in $accounts; do
        [ -f "$top/out/accounts/$account/psibase.json" ] ||
            refuse "there is no folder of $account (out/accounts/$account)." \
                "First: sh tools/accounts.sh $account"
    done

    mkdir -p "$top/out/chain" "$top/out/tmp" "$image.part" || refuse "could not make $image.part"
    echo "an image ($name) that is being made, of the pin $pin" > "$kind"
    : > "$log"
    "$tool" key generate -o "$image.part/block.key" >> "$log" 2>&1 ||
        fail "the psibase tool made no key"
    cp "$top/out/deploy.lines" "$image.part/lines" || fail "could not keep the lines"
    certificate
    mkdir "$chain" || fail "could not make $chain"
    node_config "$image.part/block.key"
    start_node
    say "booting $set_name on https://$host:$port with a block key made for this image" \
        "(the output is in out/boot.log)"
    "$tool" boot -a "http://$host/" --proxy "unix:$chain/socket" -p "$producer" \
        --block-key "$image.part/block.key" \
        --package-source "$cache/share/psibase/packages" "$set_name" >> "$log" 2>&1 ||
        fail "the boot failed"
    first=$(head_block)
    sleep 4
    second=$(head_block)
    [ -n "$first" ] && [ -n "$second" ] && [ "$first" != "$second" ] ||
        fail "the chain's head did not move in 4 seconds (block '$first', then '$second')"
    say "the chain's head moves: the node signs blocks with the key"

    (cd "$top" && sh "$here/run-lines.sh" "$image.part/lines") || fail "a deploy line failed"

    before=$(head_block)
    [ -n "$before" ] || fail "the chain did not say where its head is"
    order=$top/out/tmp/snapshot-interval.json
    echo "[{\"sender\":\"transact\",\"service\":\"transact\",\"method\":\"setSnapTime\"," \
        "\"data\":{\"seconds\":$interval}}]" > "$order"
    "$tool" push "$order" -a "http://$host/" --proxy "unix:$chain/socket" >> "$log" 2>&1 ||
        fail "the chain did not take the snapshot interval (transact's setSnapTime)"
    # SAFE: the one file written a few lines above, out/tmp/snapshot-interval.json;
    # safe_remove takes a plain file of that name below this psinet's out/ only.
    safe_remove file "$order" snapshot-interval.json
    say "the head was block $before after the last line. Waiting for the node to sign a" \
        "state after it (at most $patience s)"
    n=0
    signed=
    while [ $n -lt $patience ]; do
        signed=$(signed_block)
        [ "${signed:-0}" -le "$before" ] || break
        sleep 2
        n=$((n + 2))
    done
    [ "${signed:-0}" -gt "$before" ] ||
        fail "the node signed no state after block $before in $patience s"
    id=$(chain_id)
    [ ${#id} -eq 64 ] || fail "the chain did not say its id"
    codes=$(for account in $accounts; do echo "account $account $(code_of "$account")"; done)

    kill "$pid"
    n=0
    while kill -0 "$pid" 2> /dev/null && [ $n -lt 30 ]; do
        sleep 1
        n=$((n + 1))
    done
    ! kill -0 "$pid" 2> /dev/null || fail "node $pid did not stop"
    say "stopped node $pid; cutting the image with the pin's program"
    cut=$("$cutter" "$chain" "$image.part/snapshot" 2>&1) || {
        echo "$cut" >> "$log"
        fail "the pin's program cut no image: $(echo "$cut" | tail -n 1)"
    }
    echo "$cut" >> "$log"
    block=$(echo "$cut" | sed -n 's/^Snapshot of block \([0-9][0-9]*\) written.*/\1/p')
    [ -n "$block" ] && [ "$block" -gt "$before" ] ||
        fail "the image is of block '$block', which is not after the last line (block $before)"
    bytes=$(wc -c < "$image.part/snapshot" | tr -d ' ')
    hash=$(sum "$image.part/snapshot")
    {
        echo "# An image of a test chain, for tests and benchmarks. Written by psinet's"
        echo "# tools/image.sh. A real network is never started from it."
        echo "pin $pin"
        echo "set $set_name"
        echo "producer $producer"
        echo "chain $id"
        echo "block $block"
        echo "snapshot-interval $interval"
        echo "bytes $bytes"
        echo "sha256 $hash  snapshot"
        echo "$codes"
    } > "$image.part/IMAGE" || fail "could not write the image's note"
    mv "$image.part" "$image" || fail "could not put out/images/$name in place"
    sh "$here/boot.sh" stop || refuse "the image is made, and the chain was not stopped"

    say "the image $name: out/images/$name/"
    say "    chain id  $id"
    say "    block     $block"
    say "    file      snapshot, $bytes bytes, sha256 $hash"
    echo "$codes" | while read -r word account code; do
        case $code in
            -) say "    $account runs no code" ;;
            *) say "    $account runs $code" ;;
        esac
    done
    say "    the key   block.key, which only its owner can read. It is printed nowhere"
    say "To start a chain from it: sh tools/image.sh start $name"
}

# ---- start ------------------------------------------------------------------

start_image() {
    [ $# -eq 0 ] || refuse "$usage"
    note=$image/IMAGE
    for f in IMAGE snapshot block.key; do
        [ -f "$image/$f" ] || refuse "there is no image $name: out/images/$name/$f is not there." \
            "First: sh tools/image.sh make $name <set>"
    done
    of=$(awk '$1 == "pin" { print $2; exit }' "$note")
    [ "$of" = "$pin" ] || refuse "the image $name is of the pin $of; psibase.lock pins $pin." \
        "Nothing of two commits is mixed"
    [ -n "$(find "$image/block.key" -perm 600)" ] ||
        refuse "out/images/$name/block.key can be read by others than its owner"
    want=$(awk '$1 == "sha256" { print $2; exit }' "$note")
    [ "$(sum "$image/snapshot")" = "$want" ] ||
        refuse "out/images/$name/snapshot is not the file the image's note names (sha256)"
    sh "$here/check-outputs.sh" "$cache" "$lock" ||
        refuse "the cache is not what its manifest says"
    producer=$(awk '$1 == "producer" { print $2; exit }' "$note")
    was_chain=$(awk '$1 == "chain" { print $2; exit }' "$note")
    was_block=$(awk '$1 == "block" { print $2; exit }' "$note")

    mkdir -p "$top/out/chain" "$top/out/tmp" || refuse "could not make $top/out/chain"
    echo "the image $name, of the pin $pin" > "$kind"
    : > "$log"
    loaded=$("$loader" "$chain" "$image/snapshot" 2>&1) || {
        echo "$loaded" >> "$log"
        fail "the pin's program did not load the image: $(echo "$loaded" | tail -n 1)"
    }
    echo "$loaded" >> "$log"
    wrong=0
    held() { # <what> <is> <the image's>
        if [ "$2" = "$3" ]; then
            say "    $1 $2: the image's"
        else
            say "    $1 $2: NOT THE IMAGE'S, which is $3"
            wrong=$((wrong + 1))
        fi
    }
    is_chain=$(echo "$loaded" | awk '$1 == "Chain:" { print tolower($2) }')
    is_head=$(echo "$loaded" | awk '$1 == "Head:" { print tolower($2) }')
    say "a new database is made from out/images/$name/snapshot. The program that loaded says:"
    held "chain id" "$is_chain" "$was_chain"
    # (the id of a block begins with its number, in eight hex digits)
    held "head: block" "$((0x$(echo "${is_head:-0}" | cut -c1-8)))" "$was_block"

    node_config "$image/block.key"
    certificate
    start_node
    say "node $pid runs on https://$host:$port. The chain answers:"
    held "chain id" "$(chain_id)" "$was_chain"
    held "head: block" "$(head_block)" "$was_block"
    words() { case $1 in -) echo "no code" ;; *) echo "$1" ;; esac; }
    awk '$1 == "account" { print $2, $3 }' "$note" | {
        while read -r account code; do
            held "$account runs" "$(words "$(code_of "$account")")" "$(words "$code")"
        done
        exit "$wrong"
    }
    wrong=$?
    say "THIS NODE SIGNS NO BLOCK FOR 5 TO 10 MINUTES (psibase's rule for a producer on a chain" \
        "its process did not boot): the head stays at block $was_block until then"
    say "AN IMAGE HOLDS NO PAGES: this chain runs the accounts' code and answers 500 for a" \
        "page of any account"
    say "To stop it and set its folder aside: sh tools/boot.sh stop"
    [ "$wrong" -eq 0 ] || exit 1
}

case $verb in
    make) make_image "$@" ;;
    start) start_image "$@" ;;
    *) refuse "$usage" ;;
esac

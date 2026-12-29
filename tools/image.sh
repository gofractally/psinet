#!/bin/sh
# Makes an image of a test chain, and starts a chain from an image.
#
#   tools/image.sh make <name> <set> [<account>...]
#   tools/image.sh start <name>
#   tools/boot.sh stop          stops and removes the chain `start` left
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
# code each account runs. Then it removes the chain, as `boot.sh stop` does.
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
# still one chain at a time, and `boot.sh stop` removes it. It prints the
# chain id and the head, as the program that loaded says them and as the
# running chain answers, and the code each account runs, each held against
# the image's note; one that differs makes the exit status 1.
#
# THE NODE OF `start` IS TOLD NOT TO WAIT: it is given
# --skip-consensus-record-wait on its command line, as psibase's own script
# for a chain from an image gives it
# (psibase/rust/node/psinode/live/image_pages_live.py). The wait is
# psibase's guard for a producer whose record of what it signed was lost,
# against signing twice: a node that has a producer's name and no such
# record signs nothing for 5 to 10 minutes, and by then whatever the name
# signed before is decided or given up. THE OPTION IS RIGHT HERE AND NOWHERE
# ELSE. A chain just made from a test image has no other node, and its key
# lies in a file beside the image: nothing is guarded by the wait. A REAL
# NETWORK'S START FROM AN IMAGE IS NOT THIS SCRIPT, and this script gives the
# option to no other node (the node `make` boots a chain on does not get
# it). `start` waits for the first block after the image's and says how many
# seconds after the node's start it was there.
#
# AN IMAGE HOLDS THE PAGES. The pin's program writes the state the chain's
# nodes agree on, and with it the bytes of the file store's replicated
# chunks, which is where the pages of every app are kept, beside that
# state. The program that loads says how many chunks and bytes it took, and
# this script passes that on. (The program of an earlier pin left those
# bytes out: a chain started from such an image answered 500 for a page of
# any account, "... is named by a folder but its chunk is missing".)
#
# AND NOTHING OF THE NODE: the sign-up service, the rule that sends a visitor
# to sign in, and the way in for the node's admin are a node's own and are in
# no image. So `start` puts on its node what psibase's boot script
# (psibase/tools/page-load/boot-chain.sh) puts on a node after a boot, by the
# same calls in the same order (the function node_things names the lines):
# a one-time password for the admin page, which the node is given in its
# environment; the sign-up service, installed on the node; the number of the
# network's token in a file beside the chain, where the chain names one;
# sign-up opened by psibase's own script (psibase/tools/signup/
# open-signup.sh, sent as the producer and with its development provider,
# as the boot script calls it), which makes the inviting account and, on a
# chain that bills in a token, pays it out of the producer's balance; and
# the rule that sends a visitor to sign in. THE ONE-TIME PASSWORD is made
# here and is in the chain's
# folder, in a file only its owner can read
# (out/chain/psinet-first/admin-enroll-password.txt). It is never printed and
# is on no command line, and `boot.sh stop` removes it with the folder.
# For this `start` needs bash and python3, which psibase's script needs.
# WHO BILLS IS THE CHAIN'S TO SAY (psibase 7c5cb13a14): the token is asked
# of the account `transact` names as the billing service
# (getBillingService, then that account's get_billing_token), and psibase's
# script that opens sign-up asks the same. Where nobody bills there is no
# token, no file is written, and sign-up opens with nothing paid. WHERE A
# SERVICE BILLS THAT HAS NAMED NO TOKEN YET (psinet's `fuel`, until
# fuel.init_billing) psibase's script does not open sign-up: `start` says
# so and goes on. psinet's own order for such a chain (the token, fuel,
# the switch, then that script) is tools/signup.sh.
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
first_block=60 # the longest wait, in seconds, for a started chain's first new block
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
        "out/chain/psinet-first say more. To stop and remove it: sh tools/boot.sh stop" >&2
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
# psibase's boot script starts one, without a key on its command line. What
# is given to this function is put at the end of the node's command line.
# Where the chain's folder holds a one-time password for the admin page (see
# node_things), the node is given it in its environment and no other program
# is: it is set in the one process that becomes the node.
password=$chain/admin-enroll-password.txt
start_node() { # [<option of the node>...]
    unset PSINODE_BIN PSIBASE_ADMIN_ENROLL_PASSWORD
    (
        if [ -f "$password" ]; then
            PSIBASE_ADMIN_ENROLL_PASSWORD=$(cat "$password")
            export PSIBASE_ADMIN_ENROLL_PASSWORD
        fi
        PSINODE_RS_PREFIX=$cache
        export PSINODE_RS_PREFIX
        exec nohup "$node" "$chain" --producer "$producer" --host "$host" \
            --listen "https://127.0.0.1:$port" --listen "$chain/socket" \
            --tls-cert "$tls_cert" --tls-key "$tls_key" --insecure-test-mode "$@" \
            > "$chain/node.log" 2>&1
    ) &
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
    sh "$here/boot.sh" stop || refuse "the image is made, and the chain was not removed"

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

# THE NODE'S OWN THINGS, which are in no image: what psibase's boot script
# (psibase/tools/page-load/boot-chain.sh) puts on a node after a boot, put on
# the node of `start` by the same calls in the same order. The lines named
# are that script's at psibase 7c5cb13a14. (The one-time password of the
# admin page, :128-133 and :254, is made before the node starts: see
# start_image.)
node_things() {
    tool_at() { "$tool" "$@" --proxy "unix:$chain/socket"; }
    say "the node's own things, put on it as psibase's boot script puts them on a node:"

    # The sign-up service, a service of the node (:168).
    tool_at install -a "http://$host/" --package-source "$cache/share/psibase/packages" \
        --local -y XSignup > "$chain/signup-install.log" 2>&1 ||
        fail "the sign-up service (XSignup) was not installed on the node:" \
            "out/chain/psinet-first/signup-install.log says why"
    say "    the sign-up service (XSignup) is on the node. psibase's tool, asked to install" \
        "it there, said: $(tail -n 1 "$chain/signup-install.log" | cut -c1-200)"

    # The number of the network's token, in a file beside the chain, where
    # psibase's browser tests and demo scripts look for it (:170-220). IT IS
    # ASKED OF THE SERVICE THE CHAIN NAMES AS THE ONE THAT BILLS, as that
    # script asks: `transact` says which account bills (getBillingService),
    # and that account says which token (get_billing_token). No billing
    # account is named here. WHERE THERE IS NO TOKEN NO FILE IS WRITTEN (a
    # reader finds no file, not an empty one): nobody bills, the service
    # that bills has named no token, or the chain did not say who bills,
    # which is said as what it is and is not taken for "nobody bills".
    answered() { # <method>: what a pushed transaction's record shows it answered, as JSON
        tool_at push -a "http://$host/" --trace json - 2>> "$log" | python3 -c '
import json, sys
def walk(x):
    if isinstance(x, dict):
        a = x.get("action")
        if isinstance(a, dict) and a.get("method") == sys.argv[1] and "retval" in x:
            print(json.dumps(x["retval"])); sys.exit(0)
        for v in x.values(): walk(v)
    elif isinstance(x, list):
        for v in x: walk(v)
try:
    walk(json.load(sys.stdin))
except ValueError:
    pass
sys.exit(1)' "$1"
    }
    who=$(printf '[{"sender":"%s","service":"transact","method":"getBillingService","data":{}}]\n' \
        "$producer" | answered getBillingService) || who=
    case $who in
        '""') say "    nobody bills on this chain (transact names no billing service), so it" \
            "has no token: no file psi-token is written" ;;
        '"'*'"')
            billing=${who#\"}
            billing=${billing%\"}
            case $billing in
                *[!a-z0-9-]*) say "    THE CHAIN'S ANSWER TO WHO BILLS IS NO ACCOUNT'S NAME:" \
                    "no file psi-token is written" ;;
                *)
                    token=$(printf '[{"sender":"%s","service":"%s","method":"%s","data":{}}]\n' \
                        "$producer" "$billing" get_billing_token | answered get_billing_token) ||
                        token=
                    case $token in
                        "" | *[!0-9]*) say "    the service that bills, $billing, HAS NAMED NO" \
                            "TOKEN: no file psi-token is written" ;;
                        *)
                            echo "$token" > "$chain/psi-token"
                            say "    the network's token is number $token, the token $billing" \
                                "bills in (kept in the chain's folder: psi-token)" ;;
                    esac ;;
            esac ;;
        *) say "    THE CHAIN DID NOT SAY WHO BILLS (transact.getBillingService, sent by" \
            "$producer): no file psi-token is written" ;;
    esac

    # Sign-up opened by psibase's own script (:228-243), called as the boot
    # script calls it: sent as the producer (--from), with the development
    # provider asked for in so many words (--dev-provider), and no billing
    # account named: the script asks the chain who bills. It sets the
    # configuration and makes the inviting account with the key this node
    # signs as it with; on a chain that bills in a token the producer pays
    # that account its fuel and what it gives. Its scratch folder is made
    # under out/tmp and removed by the script itself. As in the boot
    # script, a failure is said and the start goes on (a chain whose
    # billing service has named no token is one: tools/signup.sh).
    if TMPDIR="$top/out/tmp" bash "$opener" --from "$producer" --dev-provider \
            "$chain/socket" "$host" "$tool" -a "http://$host/" --proxy "unix:$chain/socket" \
            > "$chain/signup-open.log" 2>&1; then
        say "    sign-up is opened, by psibase's own script (tools/signup/open-signup.sh)"
    else
        say "    SIGN-UP WAS NOT OPENED: psibase's script failed" \
            "(out/chain/psinet-first/signup-open.log says why)"
    fi

    # The rule that sends a visitor to sign in (:244-245): asked of the node
    # as its admin, which on a test node its own socket is.
    gate=$(curl -sS --max-time 30 --unix-socket "$chain/socket" -X PUT \
        "http://x-http.$host/identity_gate" -H 'Content-Type: application/json' \
        -d '{"required":true}' -o /dev/null -w '%{http_code}' 2>> "$log")
    if [ "$gate" = 200 ]; then
        say "    the rule that sends a visitor to sign in is on (the node took it: 200)"
    else
        say "    THE RULE THAT SENDS A VISITOR TO SIGN IN WAS NOT TAKEN: the node answered" \
            "'$gate'"
        wrong=$((wrong + 1))
    fi

    # What the sign-up service answers a visitor, through the port (:246-247),
    # asked as tools/boot.sh asks it.
    if answer=$(curl -sS --max-time 20 --cacert "$ca/ca.pem" \
            --resolve "x-signup.$host:$port:127.0.0.1" \
            "https://x-signup.$host:$port/status" 2>&1); then
        say "    the sign-up service answers a visitor: $answer"
    else
        say "    THE SIGN-UP SERVICE DID NOT ANSWER through the port: $answer"
        wrong=$((wrong + 1))
    fi
    say "    the admin page (https://x-admin.$host:$port) takes a one-time password," \
        "which is in out/chain/psinet-first/admin-enroll-password.txt and is shown nowhere"
}

start_image() {
    [ $# -eq 0 ] || refuse "$usage"
    began=$(date +%s)
    for t in bash python3; do
        have "$t" || refuse "the tool '$t' is not on PATH: psibase's script that opens" \
            "sign-up needs it"
    done
    opener=$top/psibase/tools/signup/open-signup.sh
    [ -f "$opener" ] || refuse "there is no psibase/tools/signup/open-signup.sh"
    git -C "$top/psibase" diff --quiet HEAD -- tools/page-load tools/signup ||
        refuse "the boot scripts of psibase/ are not as the pin has them"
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
    # The one-time password of the node's admin page (psibase's boot script,
    # boot-chain.sh :128-133, makes one the same way and keeps it in the
    # chain's folder, :254). Made before the node starts, which reads it from
    # its environment; kept in a file only the owner can read (the umask of
    # this script); printed nowhere.
    openssl rand -hex 12 | sed 's/....../&-/g; s/-$//' > "$password" &&
        [ "$(wc -c < "$password" | tr -d ' ')" -eq 28 ] ||
        fail "no one-time password for the node's admin page was made"
    node_started=$(date +%s)
    start_node --skip-consensus-record-wait
    say "node $pid runs on https://$host:$port, told not to wait before it signs" \
        "(--skip-consensus-record-wait: right for a chain just made from a test image, and" \
        "for no other). The chain answers:"
    held "chain id" "$(chain_id)" "$was_chain"
    # The head: the image's block, then the first block this node makes.
    n=0
    now=$(head_block)
    while [ "${now:-0}" -le "$was_block" ] && [ $n -lt $first_block ]; do
        sleep 1
        n=$((n + 1))
        now=$(head_block)
    done
    [ "${now:-0}" -gt "$was_block" ] ||
        fail "the node made no block after the image's (block $was_block) in $first_block s"
    first_new=$(date +%s)
    say "    head: block $now, a block after the image's (block $was_block): the chain makes" \
        "blocks. It was there $((first_new - node_started)) s after the node was started and" \
        "$((first_new - began)) s after this command began (the head is read once a second)"
    words() { case $1 in -) echo "no code" ;; *) echo "$1" ;; esac; }
    awk '$1 == "account" { print $2, $3 }' "$note" | {
        while read -r account code; do
            held "$account runs" "$(words "$(code_of "$account")")" "$(words "$code")"
        done
        exit "$wrong"
    }
    wrong=$?
    pages=$(echo "$loaded" | sed -n 's/^Of the write-only database: //p')
    say "THE PAGES, as the program that loaded says: ${pages:-IT SAID NOTHING OF THEM}"
    node_things
    say "To stop and remove it: sh tools/boot.sh stop"
    [ "$wrong" -eq 0 ] || exit 1
}

case $verb in
    make) make_image "$@" ;;
    start) start_image "$@" ;;
    *) refuse "$usage" ;;
esac

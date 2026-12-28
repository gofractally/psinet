#!/bin/sh
# Makes the lines that deploy the accounts of formula.toml, in its order:
# prints them, and writes them to out/deploy.lines.
#
#   tools/deploy-lines.sh                every account of formula.toml
#   tools/deploy-lines.sh <account>...   those accounts, in the order of the formula
#
# A LINE is a program and its arguments with one space between them, and
# nothing else: no quote, no variable, no word of a shell. A person can read
# the file aloud; tools/run-lines.sh runs each line as it stands, from the
# top of psinet. The lines are made here from the formula and are never
# written by hand: change the formula and make them again.
#
# TODAY A LINE CALLS THE `psibase` TOOL of the pin's cache, by its path
# (out/cache/<pin>/rust/release/psibase). For each account, in this order:
#
#   psibase create <account> --insecure ...
#       only for an account the formula marks new = "yes": the chain does
#       not have it yet. --insecure: anybody may act as the account, which
#       is what every account of a test chain booted without a key is.
#   psibase files upload out/accounts/<account> --sender <account> ...
#       sends the folder into the account's files (only what the chain does
#       not hold already); as many transactions as that takes.
#   psibase files deploy out/accounts/<account> --sender <account> ...
#       THE DEPLOY, ONE TRANSACTION: the account's code is set from the
#       folder's code files and the folder becomes the account's site.
#       Deploying a folder again changes nothing.
#   psibase push out/deploy.actions/<account>.set-schema.json ...
#       only for an account whose folder holds a service of its own: the
#       action packages.setSchema, sent by the account, with the schema
#       the folder holds beside that service's code. THE DEPLOY REGISTERS
#       NO SCHEMA (https://github.com/gofractally/psibase/issues/3537), and
#       without one the `psibase` tool cannot pack the arguments of an
#       action of the service ("no schema is registered for <account>").
#       The line goes when the deploy registers the schema itself. The
#       action is a file because a line holds no quote: this script writes
#       it, from the folder, when it makes the lines.
#
# Who and where are on every line, so no line rests on an earlier one:
# `--sender <account>` is who, and `--api http://<host>/ --proxy
# unix:<socket>` is the node, reached over its own socket. The host and the
# socket are the ones tools/boot.sh boots with ($PSINET_HOST, default
# psinet-first.localhost; out/chain/psinet-first/socket).
# NO KEY IS ON A LINE: on a chain booted without a key nothing signs. A
# chain whose accounts hold keys needs lines that say who signs, and these
# do not yet.
#
# NOTHING OF TWO COMMITS IS MIXED. An account gets its lines only when its
# folder is there and the note beside it (out/accounts/<account>.from,
# written by tools/accounts.sh) says that it was built at the pin the
# formula gives the account now. A folder left from the pin before is
# refused, and so is an account that was never built: no line is written,
# and the lines of the run before are no longer at out/deploy.lines (they
# are moved aside when a run begins, to out/deploy.lines.before).
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
formula=$top/formula.toml
lock=$top/psibase.lock
lines=$top/out/deploy.lines
host=${PSINET_HOST:-psinet-first.localhost}
refuse() { echo "deploy-lines: REFUSED: $*" >&2; exit 1; }

[ -f "$formula" ] || refuse "there is no $formula"
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
case $host in
    "" | *[!a-z0-9.-]*) refuse "'$host' is not a host name" ;;
esac
tool=out/cache/$pin/rust/release/psibase
node="--api http://$host/ --proxy unix:out/chain/psinet-first/socket"

# The tables of the formula, a line each: account, new ("yes" or "-"), pin.
tables() {
    awk '
        function out() {
            if (seen) print (account == "" ? "-" : account), (new == "" ? "-" : new),
                (pin == "" ? "-" : pin)
            account = new = pin = ""
        }
        /^\[\[account\]\]/ { out(); seen = 1; next }
        /^\[/ { out(); seen = 0; next }
        seen && /^[a-z]+ *= *"/ {
            key = $1
            value = $0
            sub(/^[a-z]+ *= *"/, "", value)
            sub(/".*$/, "", value)
            if (key == "account") account = value
            if (key == "new") new = value
            if (key == "pin") pin = value
        }
        END { out() }' "$formula"
}

wanted() { # <account>: asked for on the command line, or nothing was asked for
    [ "$asked" = "" ] && return 0
    for one in $asked; do
        [ "$one" = "$1" ] && return 0
    done
    return 1
}

asked="$*"
found=0
mkdir -p "$top/out" || refuse "could not make $top/out"
# The lines of the run before are moved aside first, to out/deploy.lines.before:
# when this run is refused there is no out/deploy.lines, so tools/run-lines.sh
# has no lines of an earlier formula or an earlier pin to run.
[ ! -e "$lines" ] || mv "$lines" "$lines.before" ||
    refuse "could not move the lines of the run before aside ($lines.before)"
: > "$lines.part" || refuse "could not write $lines.part"
while read -r account new at_pin; do
    [ -n "$account" ] || continue
    wanted "$account" || continue
    found=$((found + 1))
    case $account in
        - | *[!a-z0-9-]*) refuse "formula.toml: '$account' is not an account's name" ;;
    esac
    note=$top/out/accounts/$account.from
    [ -d "$top/out/accounts/$account" ] && [ -f "$note" ] ||
        refuse "there is no folder out/accounts/$account with its note beside it." \
            "First: sh tools/accounts.sh $account"
    built_at=$(awk '$1 == "pin" { print $2; exit }' "$note")
    [ "$built_at" = "$at_pin" ] ||
        refuse "out/accounts/$account was built at '$built_at'; formula.toml pins" \
            "$account at $at_pin. Nothing of two commits is mixed: no line was" \
            "written. First: sh tools/accounts.sh $account"
    case $new in
        yes) echo "$tool create $account --insecure $node" ;;
        -) ;;
        *) refuse "formula.toml: new = \"$new\" for $account; it is \"yes\" or left out" ;;
    esac
    echo "$tool files upload out/accounts/$account --sender $account $node"
    echo "$tool files deploy out/accounts/$account --sender $account $node"
    # The schema (psibase issue 3537, see the top of this file). The
    # account's own service is the code file psibase.json gives the value
    # "", and its schema is the file beside it: <name>.schema.json beside
    # <name>.wasm (psibase/packages/user/Ipfs/APP.md).
    own=$(awk -F'"' '/^[ \t]*"[^"]*\.wasm":[ \t]*""[ \t]*,?[ \t]*$/ { print $2; exit }' \
        "$top/out/accounts/$account/psibase.json")
    [ -z "$own" ] || {
        schema=$top/out/accounts/$account/${own%.wasm}.schema.json
        [ -f "$schema" ] ||
            refuse "out/accounts/$account holds the service $own and no schema beside it"
        action=out/deploy.actions/$account.set-schema.json
        mkdir -p "$top/out/deploy.actions" || refuse "could not make out/deploy.actions"
        {
            printf '[{"sender":"%s","service":"packages","method":"setSchema","data":{"schema":' \
                "$account"
            cat "$schema"
            printf '}}]\n'
        } > "$top/$action" || refuse "could not write $action"
        echo "$tool push $action $node"
    }
done >> "$lines.part" << END_OF_TABLES
$(tables)
END_OF_TABLES
[ "$found" -gt 0 ] || refuse "formula.toml names no account${asked:+ called: $asked}"
mv "$lines.part" "$lines" || refuse "could not write $lines"
cat "$lines"

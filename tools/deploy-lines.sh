#!/bin/sh
# Makes the lines that deploy the accounts of formula.toml, in its order:
# prints them, and writes them to out/deploy.lines.
#
#   tools/deploy-lines.sh                every account of formula.toml
#   tools/deploy-lines.sh <account>...   those accounts, in the order of the formula
#   tools/deploy-lines.sh --list ...     and, for each, the line that lists the
#                                        app in the store (below)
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
# ONE LINE MORE, THE ACCOUNT'S OWN, OFF UNLESS IT IS ASKED FOR: by the
# account's table in the formula (lists = "yes") or, for every account of
# the run, by --list. It is the account's last line:
#
#   psibase files list out/accounts/<account> --sender <account> ...
#       THE APP LISTS ITSELF IN THE STORE: the action appstore.list, sent by
#       the app's own account, with the folder it has deployed as its site
#       and the three words of the folder's profile.json (name, summary,
#       category). The tool refuses a folder that is not what the account
#       has deployed, so the line comes after the deploy. An account whose
#       folder holds no profile.json gets no such line: asked for, it is
#       refused here, and no line is written.
#
# THREE ACTS THAT ARE NOT THE ACCOUNT'S OWN, each only where the formula
# says so, each an action in a file of out/deploy.actions/ as the schema's
# is:
#
#   psibase push out/deploy.actions/<account>.new-account.json ...
#       for new = "accounts", before the upload, in place of `psibase
#       create`: the action accounts.newAccount SENT AS THE ACCOUNT
#       `accounts`, which is the one sender a name of under 8 letters is
#       made by. The account is anybody's (its auth service is auth-any),
#       as `psibase create --insecure` makes one.
#   psibase push out/deploy.actions/<account>.set-flags.json ...
#       for flags = "isPrivileged", after the deploy: the action
#       setcode.setFlags SENT AS THE ACCOUNT `setcode`, which puts that
#       flag on the account's code row. Privileged code may open another
#       service's rows and the node's own.
#   psibase push out/deploy.actions/<account>.bills.json ...
#       for bills = "yes", last, when the code, its flag and its schema are
#       there: the action transact.setBillingService SENT AS THE ACCOUNT
#       `transact`. From that action on Transact calls this account at the
#       start and the end of every transaction, and no longer the service
#       that billed before.
#
# THESE THREE ARE SENT AS `accounts`, `setcode` AND `transact`. THAT WORKS
# ONLY ON A TEST CHAIN WHOSE ACCOUNTS ARE ANYBODY'S, booted without a key.
# On a network with keys they are the producers' acts, to be proposed and
# approved as the network's rules say, and THESE LINES DO NOT DO THEM.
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
# formula gives the account now. A folder of psinet's own tree has no pin
# in the formula: its note must name the tree psinet's commit holds for
# the folder now, with no change in it that is not committed, and the pin
# of psibase it was built against must be the pin. A folder left from the
# pin before is refused, and so is an account that was never built: no
# line is written,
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

# The tables of the formula, a line each: account, new, pin, source, flags,
# bills, lists, http ("-" for what a table does not say).
tables() {
    # Keep [[playground.account]] out of the default image and deploy.
    awk -v asked="$asked" '
        function word(text) { return text == "" ? "-" : text }
        function out() {
            if (seen) print word(account), word(new), word(pin), word(source), word(flags),
                word(bills), word(lists), word(http)
            account = new = pin = source = flags = bills = lists = http = ""
        }
        $0 == "[[playground.account]]" { out(); seen = (asked != ""); next }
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
            if (key == "source") source = value
            if (key == "flags") flags = value
            if (key == "bills") bills = value
            if (key == "lists") lists = value
            if (key == "http") http = value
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

# An action a service's own account sends to itself, as `psibase push` reads
# one from a file: the three acts at the top of this file.
act() { # <the service, which is the sender too> <method> <the members of its data>
    printf '[{"sender":"%s","service":"%s","method":"%s","data":{%s}}]\n' "$1" "$1" "$2" "$3"
}

list_all=0
if [ "${1:-}" = --list ]; then
    list_all=1
    shift
fi
asked="$*"
found=0
mkdir -p "$top/out" || refuse "could not make $top/out"
# The lines of the run before are moved aside first, to out/deploy.lines.before:
# when this run is refused there is no out/deploy.lines, so tools/run-lines.sh
# has no lines of an earlier formula or an earlier pin to run.
[ ! -e "$lines" ] || mv "$lines" "$lines.before" ||
    refuse "could not move the lines of the run before aside ($lines.before)"
: > "$lines.part" || refuse "could not write $lines.part"
while read -r account new at_pin source flags bills lists http; do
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
    case $source in
        psibase/* | apps/*)
            [ "$built_at" = "$at_pin" ] ||
                refuse "out/accounts/$account was built at '$built_at'; formula.toml pins" \
                    "$account at $at_pin. Nothing of two commits is mixed: no line was" \
                    "written. First: sh tools/accounts.sh $account" ;;
        *)
            # A folder of psinet's own tree: what was built must be what
            # psinet's commit holds now, built against the pin.
            built_tree=$(awk '$1 == "tree" { print $2; exit }' "$note")
            built_against=$(awk '$1 == "against" { print $2; exit }' "$note")
            tree_now=$(git -C "$top" rev-parse --verify -q "HEAD:$source") ||
                refuse "psinet's commit holds no folder $source ($account)"
            [ -z "$(git -C "$top" status --porcelain -- "$source")" ] ||
                refuse "$source/ holds a change that is not committed: no line was written" \
                    "for $account. Commit it, then: sh tools/accounts.sh $account"
            [ "$built_tree" = "$tree_now" ] && [ "$built_against" = "$pin" ] ||
                refuse "out/accounts/$account was built of the tree '$built_tree' (psinet at" \
                    "'$built_at') against psibase '$built_against'; psinet's commit holds" \
                    "$tree_now for $source now and the pin is $pin. Nothing of two commits" \
                    "is mixed: no line was written. First: sh tools/accounts.sh $account" ;;
    esac
    mkdir -p "$top/out/deploy.actions" || refuse "could not make out/deploy.actions"
    case $new in
        yes) echo "$tool create $account --insecure $node" ;;
        accounts)
            action=out/deploy.actions/$account.new-account.json
            act accounts newAccount \
                "\"name\":\"$account\",\"authService\":\"auth-any\",\"mode\":\"matchExisting\"" \
                > "$top/$action" || refuse "could not write $action"
            echo "$tool push $action $node" ;;
        -) ;;
        *) refuse "formula.toml: new = \"$new\" for $account; it is \"yes\"," \
            "\"accounts\" or left out" ;;
    esac
    echo "$tool files upload out/accounts/$account --sender $account $node"
    echo "$tool files deploy out/accounts/$account --sender $account $node"
    case $flags in
        isPrivileged)
            # (the flag's number: isPrivileged is bit 0 of a code row's flags,
            # psibase/libraries/psibase/common/include/psibase/nativeTables.hpp)
            action=out/deploy.actions/$account.set-flags.json
            act setcode setFlags "\"service\":\"$account\",\"flags\":1" \
                > "$top/$action" || refuse "could not write $action"
            echo "$tool push $action $node" ;;
        -) ;;
        *) refuse "formula.toml: flags = \"$flags\" for $account; it is \"isPrivileged\"" \
            "or left out" ;;
    esac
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
        {
            printf '[{"sender":"%s","service":"packages","method":"setSchema","data":{"schema":' \
                "$account"
            cat "$schema"
            printf '}}]\n'
        } > "$top/$action" || refuse "could not write $action"
        echo "$tool push $action $node"
    }
    # A combined service and query server has no +1 to register.
    case $http in
        self)
            action=out/deploy.actions/$account.register-server.json
            printf '[{"sender":"%s","service":"http","method":"registerServer","data":{"server":"%s"}}]\n' \
                "$account" "$account" > "$top/$action" || refuse "could not write $action"
            echo "$tool push $action $node" ;;
        -) ;;
        *) refuse "$account: http must be self or omitted" ;;
    esac
    case $bills in
        yes)
            action=out/deploy.actions/$account.bills.json
            act transact setBillingService "\"service\":\"$account\"" \
                > "$top/$action" || refuse "could not write $action"
            echo "$tool push $action $node" ;;
        -) ;;
        *) refuse "formula.toml: bills = \"$bills\" for $account; it is \"yes\" or left out" ;;
    esac
    # The app lists itself in the store: only where it is asked for.
    case $lists in
        yes | -) ;;
        *) refuse "formula.toml: lists = \"$lists\" for $account; it is \"yes\" or left out" ;;
    esac
    if [ "$lists" = yes ] || [ "$list_all" = 1 ]; then
        [ -f "$top/out/accounts/$account/profile.json" ] ||
            refuse "out/accounts/$account holds no profile.json (the name, the summary and" \
                "the category the store lists an app by): no line lists $account"
        echo "$tool files list out/accounts/$account --sender $account $node"
    fi
done >> "$lines.part" << END_OF_TABLES
$(tables)
END_OF_TABLES
[ "$found" -gt 0 ] || refuse "formula.toml names no account${asked:+ called: $asked}"
mv "$lines.part" "$lines" || refuse "could not write $lines"
cat "$lines"

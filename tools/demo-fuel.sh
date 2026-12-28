#!/bin/sh
# Shows the billing service `fuel` at work, on the chain started from an
# image of psinet.
#
#   tools/demo-fuel.sh        stage A, then stage B
#   tools/demo-fuel.sh a      stage A alone
#   tools/demo-fuel.sh b      stage B alone, on a chain stage A was run on
#
# FIRST, by hand:
#   sh tools/accounts.sh fuel            builds out/accounts/fuel
#   sh tools/image.sh start <image>      an image that was made WITHOUT the
#                                        account fuel: its chain is billed
#                                        by psibase's own service, vserver
# The chain is left running at the end. This script removes nothing.
#
# STAGE A: THE BILLING SERVICE CHANGES FROM vserver TO fuel.
#   1. Who bills: the answer of transact.getBillingService. It is vserver.
#   2. One transaction is sent and its record kept (`--trace json` of the
#      `psibase` tool). The stage's check is run on it and MUST REFUSE it:
#      that record names vserver. This is the proof that the check can
#      fail.
#   3. The lines of the account fuel are made (tools/deploy-lines.sh fuel)
#      and run (tools/run-lines.sh): the account, its code, the flag, the
#      schema, and Transact told that fuel bills.
#   4. Who bills: it is fuel.
#   5. One more transaction, and what its record holds: every call in
#      order, what fuel.startTransaction was given and answered, the
#      transaction's own actions, and what fuel.endTransaction was given
#      (the run time, the bytes stored by each action, the services that
#      ran).
#   THE CHECK, on a transaction's record: it ended without an error;
#   Transact called fuel.startTransaction once, before the first authority
#   check and the first action; it called fuel.endTransaction once, after
#   the last action; the tool read both calls' arguments by the service's
#   schema; and no call of the record is made to vserver or by it.
#
# The two transactions each make an account (`psibase create <name>
# --insecure`), under a name made from the time of day.
#
# THE RECORD is a folder of this run, out/demo/fuel-<day>-<time>/:
# record.txt, which is what this script prints, and beside it every
# transaction's record as the tool gave it (JSON) and the lines' output.
# A stage's last line says whether it held: "STAGE A HELD" or "STAGE A DID
# NOT HOLD: <why>". The exit status is 0 only when every stage run held.
#
# The acts of stage A's lines are sent as the accounts `accounts`,
# `setcode` and `transact`: this is a test chain's demo
# (tools/deploy-lines.sh says so at its top).
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
lock=$top/psibase.lock
host=${PSINET_HOST:-psinet-first.localhost}
chain=$top/out/chain/psinet-first
refuse() { echo "demo-fuel: REFUSED: $*" >&2; exit 1; }

stages=${1:-ab}
case $stages in
    a | b | ab) ;;
    *) refuse "usage: demo-fuel.sh [a | b]" ;;
esac
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
case $host in
    "" | *[!a-z0-9.-]*) refuse "'$host' is not a host name" ;;
esac
tool=$top/out/cache/$pin/rust/release/psibase
[ -x "$tool" ] || refuse "there is no $tool. First: sh tools/build.sh"
command -v python3 > /dev/null 2>&1 ||
    refuse "the tool 'python3' is not on PATH (it reads the transactions' records)"
[ -S "$chain/socket" ] ||
    refuse "no chain runs (there is no socket $chain/socket)." \
        "First: sh tools/image.sh start <image>"
cd "$top" || exit 1

stamp=$(date +%Y%m%d-%H%M%S)
folder=$top/out/demo/fuel-$stamp
[ ! -e "$folder" ] || refuse "$folder is there already"
mkdir -p "$folder" || refuse "could not make $folder"
record=$folder/record.txt
# A name for an account of this run: <three letters> and the time of day,
# its digits as letters.
letters=$(date +%H%M%S | tr 0123456789 aeionrstlc)

say() { echo "$*" | tee -a "$record"; }
shown() { tee -a "$record" < "$1"; } # <file>: into the record, as it is

# ---- the reader of a transaction's record -----------------------------------
# One Python program, given here: it reads the JSON the `psibase` tool
# prints for `--trace json`, in which the tool has already unpacked every
# action's arguments by its service's schema. Nothing is unpacked here.
reader_program=$(cat << 'END_OF_READER'
import json
import sys


def load(path):
    text = open(path).read()
    starts = [i for i in (text.find("{"), text.find("[")) if i != -1]
    if not starts:
        raise SystemExit("%s holds no record (the tool printed no JSON)" % path)
    return json.loads(text[min(starts):])


def calls(doc):
    """Every call of the record, in its order: (depth, the call's trace)."""
    rows = []

    def walk(x, depth):
        if isinstance(x, dict):
            a = x.get("action")
            here = depth
            if isinstance(a, dict) and "service" in a and "method" in a:
                rows.append((depth, x))
                here = depth + 1
            for k, v in x.items():
                if k != "action":
                    walk(v, here)
        elif isinstance(x, list):
            for v in x:
                walk(v, depth)

    walk(doc, 0)
    return rows


def name(trace):
    a = trace["action"]
    return "%s => %s::%s" % (a.get("sender") or "", a["service"], a["method"])


def answer(doc, method):
    """What the first call of `method` returned."""
    for _, trace in calls(doc):
        if trace["action"]["method"] == method and "retval" in trace:
            return trace["retval"]
    return None


def own_actions(rows):
    """The transaction's own actions: the calls Transact runs for it, which
    are the calls one level below the transaction that Transact is not the
    sender of."""
    return [i for i, (depth, t) in enumerate(rows)
            if depth == 1 and t["action"].get("sender") != "transact"]


def check(doc, bills, other):
    """The stage's check. A line for each thing looked at; True if all hold."""
    rows = calls(doc)
    held = True

    def line(ok, text):
        nonlocal held
        held = held and ok
        print("   %s %s" % ("holds:  " if ok else "REFUSED:", text))

    line(not doc.get("error"), "the transaction ended without an error" if not doc.get("error")
         else "the transaction ended with the error: %s" % doc.get("error"))
    where = {m: [i for i, (_, t) in enumerate(rows)
                 if t["action"]["service"] == bills and t["action"]["method"] == m]
             for m in ("startTransaction", "endTransaction")}
    for m in ("startTransaction", "endTransaction"):
        n = len(where[m])
        line(n == 1, "%s::%s is called %s" % (bills, m, "once" if n == 1 else "%d times" % n))
    own = own_actions(rows)
    checks = [i for i, (_, t) in enumerate(rows) if t["action"]["method"] == "checkAuthSys"]
    if where["startTransaction"] and own and checks:
        start = where["startTransaction"][0]
        line(rows[start][1]["action"].get("sender") == "transact" and start < checks[0]
             and start < own[0],
             "the start is Transact's call (call %d), before the first authority check "
             "(call %d)\n            and the first action (call %d)"
             % (start + 1, checks[0] + 1, own[0] + 1))
    else:
        line(False, "there is a start, an authority check and an action to put in order")
    if where["endTransaction"] and own:
        end = where["endTransaction"][0]
        line(rows[end][1]["action"].get("sender") == "transact" and end > own[-1],
             "the end is Transact's call (call %d), after the last action (call %d)"
             % (end + 1, own[-1] + 1))
    else:
        line(False, "there is an end and an action to put in order")
    for m in ("startTransaction", "endTransaction"):
        read = [isinstance(rows[i][1]["action"].get("data"), dict) for i in where[m]]
        line(bool(read) and all(read),
             "the tool read the arguments of %s::%s by the service's schema" % (bills, m))
    strangers = [name(t) for _, t in rows
                 if other in (t["action"].get("sender"), t["action"]["service"])]
    line(not strangers, "no call is made to %s or by it" % other if not strangers
         else "%d call(s) to %s or by it:%s" % (
             len(strangers), other, "".join("\n            " + one for one in strangers)))
    return held


def stored(row):
    return "%d bytes added, %d removed; in write-only rows %d added, %d removed" % (
        row.get("objectiveAdded", 0), row.get("objectiveRemoved", 0),
        row.get("writeOnlyAdded", 0), row.get("writeOnlyRemoved", 0))


def show(doc, bills):
    """The record, for a person."""
    rows = calls(doc)
    print("   every call of the record, in its order (%d):" % len(rows))
    for n, (depth, t) in enumerate(rows, 1):
        print("   %3d %s%s%s" % (n, "  " * depth, name(t) if depth else "the transaction",
                                 "   FAILED" if t.get("error") else ""))
    own = [rows[i][1] for i in own_actions(rows)]
    for _, t in rows:
        a = t["action"]
        if a["service"] != bills or a["method"] not in ("startTransaction", "endTransaction"):
            continue
        data = a.get("data")
        if not isinstance(data, dict):
            print("   %s::%s: its arguments are packed bytes only (%d of them): the tool had "
                  "no schema to read them by" % (bills, a["method"], len(a.get("rawData") or [])))
            continue
        if a["method"] == "startTransaction":
            s = data.get("start", data)
            print("   %s::startTransaction was given:" % bills)
            print("      who pays            %s" % s.get("payer"))
            print("      who acts            %s" % s.get("actor"))
            print("      the transaction     %s bytes as it was sent" % s.get("netBytes"))
            print("      proofs' stated gas  %s" % s.get("claimGas"))
            print("      the block           %s, of %s" % (s.get("blockNum"), s.get("blockTime")))
            limit = (t.get("retval") or {}).get("runNs") if isinstance(t.get("retval"), dict) \
                else t.get("retval")
            print("   and answered: run time allowed: %s" % (
                "no limit of its own" if limit is None else "%s ns" % limit))
            print("   the transaction's own actions, between the two calls:")
            for n, action in enumerate(own, 1):
                print("      %d. %s" % (n, name(action)))
        else:
            u = data.get("usage", data)
            print("   %s::endTransaction was given:" % bills)
            print("      run time            %s ns" % u.get("cpuNs"))
            by_action = u.get("storedByAction") or []
            for n, row in enumerate(by_action, 1):
                what = name(own[n - 1]) if n <= len(own) else "?"
                print("      stored by action %d  %s" % (n, stored(row)))
                print("                          (%s)" % what)
            print("      stored by the system %s" % stored(u.get("systemStored") or {}))
            print("      the services that ran:")
            print("          %s" % ", ".join(u.get("calledServices") or []))


mode = sys.argv[1]
doc = load(sys.argv[2])
if mode == "answer":
    got = answer(doc, sys.argv[3])
    print("" if got is None else got)
elif mode == "check":
    sys.exit(0 if check(doc, sys.argv[3], sys.argv[4]) else 1)
elif mode == "show":
    show(doc, sys.argv[3])
END_OF_READER
)
reader() { python3 -I -c "$reader_program" "$@"; }

# ---- what is sent -----------------------------------------------------------

node="--api http://$host/ --proxy unix:out/chain/psinet-first/socket"
# One action of a file, sent with its record kept: <file of the action> <record>
push() {
    $tool push "$1" --trace json $node > "$2" 2> "$2.said"
}
# Who bills: Transact's own answer.
who_bills() { # <a name for the files>
    echo '[{"sender":"prod","service":"transact","method":"getBillingService","data":{}}]' \
        > "$folder/$1.json"
    push "$folder/$1.json" "$folder/$1.trace.json" || return 1
    reader answer "$folder/$1.trace.json" getBillingService
}
# One transaction: an account is made. <the account> <record>
make_account() {
    $tool create "$1" --insecure --trace json $node > "$2" 2> "$2.said"
}

# ---- stage A ----------------------------------------------------------------

stage_a() {
    say "STAGE A: the billing service changes from vserver to fuel"
    say ""
    billed_by=$(who_bills a1-who-bills) || {
        why="Transact did not say who bills ($(tail -n 1 "$folder/a1-who-bills.trace.json.said"))"
        return 1
    }
    say "1. Who bills before (transact.getBillingService): $billed_by"
    [ "$billed_by" = vserver ] || {
        why="the chain is billed by '$billed_by' before the lines, not by vserver: this stage"
        why="$why shows the change, so it starts from an image made without the account fuel"
        return 1
    }
    say ""
    say "2. A transaction sent before the change: psibase create fdb$letters --insecure"
    make_account "fdb$letters" "$folder/a2-before.trace.json" || {
        why="the transaction before the change failed ($(tail -n 1 \
            "$folder/a2-before.trace.json.said"))"
        return 1
    }
    say "   The stage's check, run on its record. It must refuse it:"
    if reader check "$folder/a2-before.trace.json" fuel vserver > "$folder/a2-before.check"; then
        shown "$folder/a2-before.check"
        why="the check passed a transaction that vserver billed: it cannot fail"
        return 1
    fi
    shown "$folder/a2-before.check"
    say "   REFUSED, as it must be: the check can fail."
    say ""
    say "3. The lines of the account fuel (tools/deploy-lines.sh fuel), run by" \
        "tools/run-lines.sh:"
    PSINET_HOST=$host sh "$here/deploy-lines.sh" fuel > "$folder/a3-lines.txt" 2>&1 || {
        shown "$folder/a3-lines.txt"
        why="the lines were not made"
        return 1
    }
    sh "$here/run-lines.sh" > "$folder/a3-lines-run.txt" 2>&1
    ran=$?
    # (what a line said, without the long ones: the upload's list of files)
    awk '/^line [0-9]+: / { sub(/ --api .*$/, ""); sub(/: [^ ]*\/psibase /, ": psibase ")
            print "   " $0; next }
        /^run-lines: / || /FAILED/ || /[Ee]rror/ { print "   " $0 }' \
        "$folder/a3-lines-run.txt" | tee -a "$record"
    [ "$ran" = 0 ] || {
        why="a line failed (out/demo/fuel-$stamp/a3-lines-run.txt holds all it said)"
        return 1
    }
    say ""
    billed_by=$(who_bills a4-who-bills) || {
        why="Transact did not say who bills after the lines"
        return 1
    }
    say "4. Who bills after: $billed_by"
    say ""
    say "5. A transaction sent after the change: psibase create fda$letters --insecure"
    make_account "fda$letters" "$folder/a5-after.trace.json" || {
        say "   the tool said: $(tail -n 3 "$folder/a5-after.trace.json.said")"
        why="the transaction after the change failed"
        return 1
    }
    reader show "$folder/a5-after.trace.json" fuel > "$folder/a5-after.shown" || {
        why="the record of the transaction after the change could not be read"
        return 1
    }
    shown "$folder/a5-after.shown"
    say ""
    say "   The stage's check, run on this record:"
    reader check "$folder/a5-after.trace.json" fuel vserver > "$folder/a5-after.check"
    checked=$?
    shown "$folder/a5-after.check"
    [ "$billed_by" = fuel ] || {
        why="after the lines Transact names '$billed_by' as the billing service, not fuel"
        return 1
    }
    [ "$checked" = 0 ] || {
        why="the check refused the transaction sent after the change"
        return 1
    }
    return 0
}

# ---- the stages asked for ---------------------------------------------------

say "demo-fuel: $(date '+%Y-%m-%d %H:%M:%S')"
say "psinet at $(git -C "$top" rev-parse HEAD), psibase at $pin"
say "the chain: http://$host/ over out/chain/psinet-first/socket"
say "this record: out/demo/fuel-$stamp/record.txt"
say ""
status=0
case $stages in
    a | ab)
        why=
        if stage_a; then
            say ""
            say "STAGE A HELD"
        else
            say ""
            say "STAGE A DID NOT HOLD: $why"
            status=1
        fi ;;
esac
case $stages in
    b | ab)
        say ""
        say "STAGE B is not in this script yet."
        [ "$stages" = ab ] || status=1 ;;
esac
exit $status

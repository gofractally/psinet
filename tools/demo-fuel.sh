#!/bin/sh
# Shows the billing service `fuel` at work, on the chain started from an
# image of psinet.
#
#   tools/demo-fuel.sh        stage A, then stage B
#   tools/demo-fuel.sh a      stage A alone
#   tools/demo-fuel.sh b      stage B alone, on a chain stage A was run on
#   tools/demo-fuel.sh c      stage C, on a chain BOOTED with the package Fuel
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
# STAGE B: BILLING IS SWITCHED ON, AND AN ACCOUNT PAYS WITH FUEL.
#   1. A token is made for the demo, a stand-in for the network's: the
#      producer account creates it, issues it all to itself, and gives up
#      taking it back, freezing and cancelling. fuel takes only such a
#      token, one that is not routed through its issuer's service either.
#   2. fuel is told its token and who receives the fees
#      (fuel.init_billing, sent by fuel). Billing is not on yet.
#   3. An account is made, and fuel is bought for it: one tokens.transfer
#      by the producer into what fuel holds for the account (an escrow of
#      fuel's kind 31). The same for the account fuel, which sends the
#      switch, and for the producer: from the switch on every sender pays.
#   4. Before the switch the account reads its fuel in two transactions
#      (fuel.get_resources, which an account may ask only for itself).
#      The stage's check is run on the two and MUST REFUSE them: billing
#      is off, and the fuel did not go down. The check can fail.
#   5. The switch: fuel.enable_billing, sent by fuel.
#   6. The account's transaction, its record kept: it reads its fuel (the
#      answer is its fuel BEFORE this transaction is charged) and accepts
#      the token, which stores a row.
#   7. The account's next transaction reads its fuel again (AFTER), and
#      asks fuel what it charges for the figures the end call of 6
#      carried: its bytes as sent, its run time, the bytes it stored.
#   8. A transaction of an account with no fuel (`psibase create`, which
#      the account `accounts` pays for) is refused.
#   THE CHECK, on two transactions of the account that follow each other:
#   the first passes stage A's check and names the account as the one who
#   pays; fuel says billing is on; the account's fuel after is less than
#   before; and what was taken is what fuel's prices come to for the
#   figures of the first one's end call (within 2 in a hundred: a price
#   moves a little from block to block).
#   AFTER STAGE B EVERY SENDER ON THE CHAIN NEEDS FUEL. Start a chain from
#   the image again for anything else.
#
# THE RECORD is a folder of this run, out/demo/fuel-<day>-<time>/:
# record.txt, which is what this script prints, and beside it every
# transaction's record as the tool gave it (JSON) and the lines' output.
# A stage's last line says whether it held: "STAGE A HELD" or "STAGE A DID
# NOT HOLD: <why>". The exit status is 0 only when every stage run held.
#
# STAGE C: fuel FROM THE BOOT, AS A PACKAGE. NO LINE IS SENT.
#   First, by hand: sh tools/accounts.sh fuel; sh tools/package.sh fuel;
#   then a boot that is given the package. Either as a file beside a set
#   of the base's:  sh tools/boot.sh --with out/packages/Fuel.psi <set>
#   or by the set's name from psinet's own set folder, which holds the
#   package and a ProdDefault that needs it:
#       python3 -I tools/set-folder.py <folder of the base's packages>
#       sh tools/boot.sh [--with <the base's AuthAny.psi>] --set-folder \
#           ProdDefault
#   1. Who bills, asked before this script has sent anything else: fuel.
#      On a chain booted from the base's folder WITHOUT the package the
#      answer is vserver and the stage does not hold: run it there once to
#      see the check fail.
#   2. The code rows of fuel and of vserver, as setcode tells them: both
#      are installed, both flagged; the set's own billing service is still
#      there, and Transact does not call it.
#   3. One transaction, and stage A's check on its record.
#   4. The account psi: it is there, on the auth service auth-delg, owned
#      by root, with no code. (This does not tell psinet's set from the
#      base's: psibase's package of reserved names lists psi as well, and
#      the base's ProdDefault, DevDefault and PrivDefault need that
#      package.)
#
# The acts of stage A's lines are sent as the accounts `accounts`,
# `setcode` and `transact`, and stage B's as `fuel` and the producer: this
# is the demo of a test chain, whose accounts are anybody's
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
    a | b | ab | c) ;;
    *) refuse "usage: demo-fuel.sh [a | b | c]" ;;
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


def own_answer(doc, method):
    """What the transaction's own action of that method returned (a check of
    authority asks some of the same methods: those calls are not meant)."""
    rows = calls(doc)
    for i in own_actions(rows):
        if rows[i][1]["action"]["method"] == method:
            return rows[i][1].get("retval")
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


def figures(doc, bills):
    """What the end call carried, and the bytes of the start call."""
    out = {"payer": None, "net": 0, "cpu": 0, "stored": 0}
    for _, t in calls(doc):
        a = t["action"]
        if a["service"] != bills or not isinstance(a.get("data"), dict):
            continue
        if a["method"] == "startTransaction":
            s = a["data"].get("start", a["data"])
            out["payer"], out["net"] = s.get("payer"), int(s.get("netBytes") or 0)
        if a["method"] == "endTransaction":
            u = a["data"].get("usage", a["data"])
            out["cpu"] = int(u.get("cpuNs") or 0)
            out["stored"] = max(0, sum(int(r.get("objectiveAdded") or 0)
                                       - int(r.get("objectiveRemoved") or 0)
                                       for r in u.get("storedByAction") or []))
    return out


def number(x):
    return int(x["value"]) if isinstance(x, dict) else int(x)


def has(doc):
    """An account's fuel as get_resources answered: (fuel, waiting in escrow)."""
    got = answer(doc, "get_resources")
    return None if not isinstance(got, dict) else (int(got["fuel"]), int(got["escrow"]))


def next_actions(doc, bills, user):
    """The account's next transaction: its fuel again, whether billing is
    on, and fuel's prices for the figures of the transaction before."""
    f = figures(doc, bills)

    def act(method, data):
        return {"sender": user, "service": bills, "method": method, "data": data}

    print(json.dumps([act("get_resources", {"user": user}), act("is_billing_enabled", {}),
                      act("get_net_cost", {"bytes": f["net"]}),
                      act("get_cpu_cost", {"ns": f["cpu"]}),
                      act("get_disk_cost", {"bytes": f["stored"]})]))


def check_b(first, second, bills, other, user):
    """Stage B's check, on two transactions of the account that follow each
    other. A line for each thing looked at; True if all hold."""
    held = check(first, bills, other)

    def line(ok, text):
        nonlocal held
        held = held and ok
        print("   %s %s" % ("holds:  " if ok else "REFUSED:", text))

    f = figures(first, bills)
    line(f["payer"] == user, "the one who pays for it is %s" % f["payer"])
    on = answer(second, "is_billing_enabled")
    line(on is True, "fuel says billing is %s" % ("on" if on is True else "off"))
    before, after = has(first), has(second)
    if before is None or after is None:
        line(False, "the account's fuel was read before and after")
        return False
    taken = sum(before) - sum(after)
    line(taken > 0, "the account's fuel went down: %d before, %d after, %d taken"
         % (sum(before), sum(after), taken) if taken > 0 else
         "the account's fuel did not go down: %d before, %d after" % (sum(before), sum(after)))
    prices = [answer(second, m) for m in ("get_net_cost", "get_cpu_cost", "get_disk_cost")]
    if any(p is None for p in prices):
        line(False, "fuel said its prices for the transaction's figures")
        return False
    comes_to = sum(number(p) for p in prices)
    line(taken > 0 and abs(comes_to - taken) * 50 <= taken,
         "fuel's prices for the figures of its end call come to %d; %d was taken"
         % (comes_to, taken))
    return held


def show_b(first, second, bills):
    """What the account had, what its transaction used, and what that cost."""
    before, after = has(first), has(second)
    f = figures(first, bills)
    for when, got in (("before", before), ("after ", after)):
        print("   the account's fuel %s  %s" % (when, "not read" if got is None else
              "%d (and %d bought, waiting to be taken in)" % got))
    if before is not None and after is not None:
        print("   taken                      %d" % (sum(before) - sum(after)))
    rows = (("its %d bytes as sent" % f["net"], "get_net_cost"),
            ("its run time, %d ns" % f["cpu"], "get_cpu_cost"),
            ("the %d bytes it stored" % f["stored"], "get_disk_cost"))
    print("   what fuel charges for the figures of the end call (asked in the next transaction):")
    total = 0
    for what, method in rows:
        price = answer(second, method)
        if price is not None:
            total += number(price)
        print("      %-28s %s" % (what, "not said" if price is None else number(price)))
    print("      %-28s %d" % ("together", total))


mode = sys.argv[1]
doc = load(sys.argv[2])
if mode == "next-actions":
    next_actions(doc, sys.argv[3], sys.argv[4])
elif mode == "check-b":
    sys.exit(0 if check_b(doc, load(sys.argv[3]), sys.argv[4], sys.argv[5], sys.argv[6]) else 1)
elif mode == "show-b":
    show_b(doc, load(sys.argv[3]), sys.argv[4])
elif mode == "token":
    row = answer(doc, "getToken") or {}
    print("token %s: %s decimals, issuer %s, issued %s of at most %s,\n"
          "            flags %s, may_proxy %s"
          % tuple(row.get(k) for k in ("id", "precision", "issuer", "issued", "max_issued",
                                       "flags", "may_proxy")))
elif mode == "account":
    row = own_answer(doc, "getAccount")
    print("%s %s" % ((row or {}).get("authService") or "none",
                     own_answer(doc, "getOwner") or "none"))
elif mode == "answer":
    got = answer(doc, sys.argv[3])
    print("" if got is None else got if isinstance(got, str) else json.dumps(got))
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

# ---- stage B ----------------------------------------------------------------

# Actions of a file made here, sent as one transaction: <name> <the actions>
# The record is out/demo/<run>/<name>.trace.json.
sent() {
    printf '%s\n' "$2" > "$folder/$1.json"
    push "$folder/$1.json" "$folder/$1.trace.json"
}
said() { tail -n 1 "$folder/$1.trace.json.said"; } # <name>: the tool's last line
# Where the producer's own balance of a token is, and what fuel holds for an
# account as its fuel (an escrow of fuel's kind 31), as tokens.transfer
# reads an address.
own_balance='{"trustee":"prod","beneficiary":"prod","kind":0,"tag":"0"}'
fuel_of() { printf '{"trustee":"fuel","beneficiary":"%s","kind":31,"tag":"0"}' "$1"; }
buys() { # <token> <for whom> <amount>: the producer buys fuel for an account
    printf '{"sender":"prod","service":"tokens","method":"transfer","data":{%s}}' \
        "\"token_id\":$1,\"from\":$own_balance,\"to\":$(fuel_of "$2"),\"amount\":{\"value\":$3},\
\"memo\":\"fuel\",\"data\":\"\",\"flags\":0,\"terms\":0"
}
# The account reads its fuel: <name>. And its next transaction, which reads
# it again and asks the prices for the figures of <the one before>: <name>
reads() {
    sent "$1" "[{\"sender\":\"$user\",\"service\":\"fuel\",\"method\":\"get_resources\",\
\"data\":{\"user\":\"$user\"}}$2]"
}
reads_after() { # <name> <the one before>
    reader next-actions "$folder/$2.trace.json" fuel "$user" > "$folder/$1.json" &&
        push "$folder/$1.json" "$folder/$1.trace.json"
}

stage_b() {
    user=fdu$letters
    supply=210000000000000
    bought=10000000
    say "STAGE B: billing is switched on, and an account pays with fuel"
    say ""
    billed_by=$(who_bills b0-who-bills) || {
        why="Transact did not say who bills"
        return 1
    }
    [ "$billed_by" = fuel ] || {
        why="the chain is billed by '$billed_by', not by fuel: stage A comes first"
        return 1
    }
    sent b0-is-on '[{"sender":"prod","service":"fuel","method":"is_billing_enabled","data":{}}]' ||
        {
            why="fuel did not say whether billing is on ($(said b0-is-on))"
            return 1
        }
    [ "$(reader answer "$folder/b0-is-on.trace.json" is_billing_enabled)" = false ] || {
        why="billing is on already on this chain: this stage shows the switch, so it starts"
        why="$why from a chain on which it was not run"
        return 1
    }

    say "1. A token for the demo, a stand-in for the network's. The producer account (prod)"
    say "   creates it (tokens.create: 4 decimals, at most $supply of its smallest unit),"
    say "   issues it all to itself (tokens.mint), and gives up taking it back, freezing and"
    say "   cancelling (tokens.setTokenConf, three times)."
    sent b1-create "[{\"sender\":\"prod\",\"service\":\"tokens\",\"method\":\"create\",\
\"data\":{\"precision\":4,\"max_issued\":{\"value\":$supply}}}]" || {
        why="the token was not made ($(said b1-create))"
        return 1
    }
    token=$(reader answer "$folder/b1-create.trace.json" create)
    case $token in
        "" | *[!0-9]*)
            why="tokens.create answered no number of a token ('$token')"
            return 1 ;;
    esac
    conf() { # <the setting's number>
        printf '{"sender":"prod","service":"tokens","method":"setTokenConf","data":{%s}}' \
            "\"token_id\":$token,\"setting\":$1"
    }
    sent b1-issue "[{\"sender\":\"prod\",\"service\":\"tokens\",\"method\":\"mint\",\"data\":\
{\"token_id\":$token,\"amount\":{\"value\":$supply},\"memo\":\"the demo's token\"}},\
$(conf 1),$(conf 2),$(conf 4),\
{\"sender\":\"prod\",\"service\":\"tokens\",\"method\":\"getToken\",\
\"data\":{\"token_id\":$token}}]" || {
        why="the token was not issued and set ($(said b1-issue))"
        return 1
    }
    say "   The token service's row of it (tokens.getToken):"
    say "   $(reader token "$folder/b1-issue.trace.json")"
    say "   (flags 7: taking back, freezing and cancelling are given up; may_proxy 0: no"
    say "   transfer of it is routed through its issuer's service)"
    say ""
    say "2. fuel is told its token and who receives the fees: fuel.init_billing, sent by fuel"
    say "   (fee_receiver prod, token $token)."
    sent b2-init "[{\"sender\":\"fuel\",\"service\":\"fuel\",\"method\":\"init_billing\",\
\"data\":{\"fee_receiver\":\"prod\",\"token\":$token}}]" || {
        why="fuel did not take the token ($(said b2-init))"
        return 1
    }
    say ""
    say "3. An account is made: psibase create $user --insecure. And fuel is bought, $bought"
    say "   of the token's smallest unit (1,000.0000) each, for $user, for the account fuel"
    say "   (it sends the switch) and for prod: three tokens.transfer by prod, each into what"
    say "   fuel holds for the account (trustee fuel, beneficiary the account, kind 31)."
    make_account "$user" "$folder/b3-account.trace.json" || {
        why="the account $user was not made ($(tail -n 1 "$folder/b3-account.trace.json.said"))"
        return 1
    }
    sent b3-buy "[$(buys "$token" "$user" "$bought"),$(buys "$token" fuel "$bought"),\
$(buys "$token" prod "$bought")]" || {
        why="the fuel was not bought ($(said b3-buy))"
        return 1
    }
    say ""
    say "4. BEFORE THE SWITCH the account reads its fuel in two transactions that follow each"
    say "   other (fuel.get_resources, sent by $user)."
    reads b4-first "" && reads_after b4-second b4-first || {
        why="the account's fuel was not read before the switch ($(said b4-first);" \
            "$(said b4-second))"
        return 1
    }
    reader show-b "$folder/b4-first.trace.json" "$folder/b4-second.trace.json" fuel \
        > "$folder/b4.shown"
    shown "$folder/b4.shown"
    say "   The stage's check, run on these two. It must refuse them:"
    if reader check-b "$folder/b4-first.trace.json" "$folder/b4-second.trace.json" fuel \
        vserver "$user" > "$folder/b4.check"; then
        shown "$folder/b4.check"
        why="the check passed two transactions sent while billing was off: it cannot fail"
        return 1
    fi
    shown "$folder/b4.check"
    say "   REFUSED, as it must be: the check can fail."
    say ""
    say "5. The switch: fuel.enable_billing, sent by fuel."
    sent b5-switch '[{"sender":"fuel","service":"fuel","method":"enable_billing","data":{}}]' || {
        why="billing was not switched on ($(said b5-switch))"
        return 1
    }
    say ""
    say "6. The account's transaction, two actions sent by $user: it reads its fuel"
    say "   (fuel.get_resources: the answer is its fuel before this transaction is charged)"
    say "   and accepts the token (tokens.accept, which stores a row)."
    reads b6-billed ",{\"sender\":\"$user\",\"service\":\"tokens\",\"method\":\"accept\",\
\"data\":{\"token_id\":$token}}" || {
        why="the account's transaction failed ($(said b6-billed))"
        return 1
    }
    reader show "$folder/b6-billed.trace.json" fuel | awk '/startTransaction was given/ { on = 1 }
        on { print }' > "$folder/b6.shown"
    shown "$folder/b6.shown"
    say ""
    say "7. The account's next transaction: its fuel again, and fuel's prices for those figures."
    reads_after b7-after b6-billed || {
        why="the account's fuel was not read after its transaction ($(said b7-after))"
        return 1
    }
    reader show-b "$folder/b6-billed.trace.json" "$folder/b7-after.trace.json" fuel \
        > "$folder/b7.shown"
    shown "$folder/b7.shown"
    say ""
    say "8. An account with no fuel: psibase create fdn$letters --insecure, which the account"
    say "   \`accounts\` pays for, and it has none."
    if make_account "fdn$letters" "$folder/b8-no-fuel.trace.json"; then
        refused=
        say "   IT WAS NOT REFUSED."
    else
        refused=$(tail -n 1 "$folder/b8-no-fuel.trace.json.said" | sed 's/^ *//')
        say "   Refused. The tool's last line: $refused"
    fi
    say ""
    say "   The stage's check, run on the transactions of 6 and 7:"
    reader check-b "$folder/b6-billed.trace.json" "$folder/b7-after.trace.json" fuel vserver \
        "$user" > "$folder/b7.check"
    checked=$?
    shown "$folder/b7.check"
    [ "$checked" = 0 ] || {
        why="the check refused the account's transaction"
        return 1
    }
    case $refused in
        *"insufficient resource balance"*) ;;
        *)
            why="a transaction paid for by an account with no fuel was not refused for that"
            return 1 ;;
    esac
    say "   holds:   a transaction that an account with no fuel pays for is refused"
    say ""
    say "   From here on every sender on this chain needs fuel."
    return 0
}

# ---- stage C ----------------------------------------------------------------

# An account's code row, as setcode tells the node itself: <account>
code_row() {
    curl -sS -f --max-time 30 --unix-socket "$chain/socket" -H 'x-psibase-local: 1' \
        -H 'Content-Type: application/graphql' \
        -d "query { code(account: \"$1\") { codeHash flags } }" "http://setcode.$host/graphql" \
        2> /dev/null | sed -n 's/.*"codeHash":"\([0-9A-Fa-f]*\)","flags":\[\([^]]*\)\].*/\1 \2/p'
}

stage_c() {
    say "STAGE C: fuel from the boot, as a package, with no line sent"
    say ""
    billed_by=$(who_bills c1-who-bills) || {
        why="Transact did not say who bills ($(tail -n 1 "$folder/c1-who-bills.trace.json.said"))"
        return 1
    }
    say "1. Who bills (transact.getBillingService), asked before anything else is sent:" \
        "$billed_by"
    [ "$billed_by" = fuel ] || {
        why="the chain is billed by '$billed_by', not by fuel: it was not booted with the"
        why="$why package Fuel (tools/boot.sh --with out/packages/Fuel.psi <set>, or"
        why="$why tools/boot.sh --set-folder ProdDefault)"
        return 1
    }
    say ""
    say "2. The code rows, as setcode tells them (the code's hash, the flags):"
    for one in fuel vserver; do
        row=$(code_row "$one")
        say "   $one: ${row:-no code}"
    done
    case $(code_row fuel) in
        *isPrivileged*) ;;
        *)
            why="the code row of fuel does not carry the flag isPrivileged"
            return 1 ;;
    esac
    say ""
    say "3. A transaction: psibase create fdc$letters --insecure"
    make_account "fdc$letters" "$folder/c3.trace.json" || {
        say "   the tool said: $(tail -n 3 "$folder/c3.trace.json.said")"
        why="the transaction failed"
        return 1
    }
    reader show "$folder/c3.trace.json" fuel > "$folder/c3.shown" || {
        why="the transaction's record could not be read"
        return 1
    }
    shown "$folder/c3.shown"
    say ""
    say "   Stage A's check, run on this record:"
    reader check "$folder/c3.trace.json" fuel vserver > "$folder/c3.check"
    checked=$?
    shown "$folder/c3.check"
    [ "$checked" = 0 ] || {
        why="the check refused the transaction"
        return 1
    }
    say ""
    sent c4-psi '[{"sender":"prod","service":"accounts","method":"getAccount",
"data":{"name":"psi"}},{"sender":"prod","service":"auth-delg","method":"getOwner",
"data":{"owner":"psi"}}]' || {
        why="the chain did not say what the account psi is ($(said c4-psi))"
        return 1
    }
    psi_is=$(reader account "$folder/c4-psi.trace.json")
    psi_code=$(code_row psi)
    say "4. The account psi (accounts.getAccount, auth-delg.getOwner, setcode's code row):"
    psi_has=${psi_code:+the code $psi_code}
    say "   auth service ${psi_is% *}, owner ${psi_is#* }, ${psi_has:-no code}"
    [ "$psi_is" = "auth-delg root" ] && [ -z "$psi_code" ] || {
        why="the account psi is not there as the boot of a network makes it: on auth-delg,"
        why="$why owned by root, with no code"
        return 1
    }
    say "   holds:   psi is an account on auth-delg, owned by root, with no code"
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
        why=
        [ "$stages" = b ] || say ""
        if [ "$status" != 0 ]; then
            say "STAGE B WAS NOT RUN: stage A did not hold"
        elif stage_b; then
            say ""
            say "STAGE B HELD"
        else
            say ""
            say "STAGE B DID NOT HOLD: $why"
            status=1
        fi ;;
esac
case $stages in
    c)
        why=
        if stage_c; then
            say ""
            say "STAGE C HELD"
        else
            say ""
            say "STAGE C DID NOT HOLD: $why"
            status=1
        fi ;;
esac
exit $status

#!/bin/sh
# Shows the billing service `fuel` at work, on the chain started from an
# image of psinet.
#
#   tools/demo-fuel.sh        stage A, then stage B
#   tools/demo-fuel.sh a      stage A alone
#   tools/demo-fuel.sh b      stage B alone, on a chain that fuel bills and
#                             on which billing is off: one stage A was run
#                             on, or one booted with the package Fuel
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
#      and run one by one, as tools/run-lines.sh runs them, each with its
#      record kept: the account, its code, the flag, the schema, and
#      Transact told that fuel bills.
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
# STAGE B: THE TOKEN psi, BILLING SWITCHED ON, AND AN ACCOUNT PAYS WITH FUEL.
#   It needs the account psi as a boot makes it: on auth-delg, owned by
#   root, with no code and no key (psibase's package of reserved names
#   lists psi; psinet's own ProdDefault names it too).
#   1. The network's token, made by psi (tokens.createNamed, sent as psi):
#      4 decimal places, at most 210000000000000 of its smallest unit
#      (21,000,000,000.0000), taking back, freezing and cancelling given
#      up from the start, may_proxy 0, the name psi. fuel takes only such
#      a token. The check of the token is run on its row at once and MUST
#      REFUSE it: nothing is issued yet.
#   2. Half is issued (tokens.mint by psi) and sent to the producer. A
#      transfer into the balance of an account that has not said so
#      waits, held under its sender, until the receiver takes it
#      (tokens.canReceive is asked, and says so). So the producer accepts
#      the token and says that deposits land (tokens.accept,
#      tokens.setState 1); then psi sends the half and it lands. The other
#      half stays unissued. THE CHECK OF THE TOKEN: its issuer is psi,
#      half is issued, the most is the ceiling, its settings are 7 and
#      may_proxy is 0; and the producer has the half.
#   3. fuel is told its token and that the fees go to psi
#      (fuel.init_billing, sent by fuel). Billing is not on yet.
#   4. An account is made, and fuel is bought for it: one tokens.transfer
#      by the producer into what fuel holds for the account (an escrow of
#      fuel's kind 31). The same for the account fuel, which sends the
#      switch, for the producer, and for psi, which asks for its fees:
#      from the switch on every sender pays.
#   5. Before the switch the account reads its fuel in two transactions
#      (fuel.get_resources, which an account may ask only for itself).
#      The stage's check is run on the two and MUST REFUSE them: billing
#      is off, and the fuel did not go down. The check can fail.
#   6. The switch, last: fuel.enable_billing, sent by fuel.
#   7. The account's transaction, its record kept: it reads its fuel (the
#      answer is its fuel BEFORE this transaction is charged) and accepts
#      the token, which stores a row.
#   8. The account's next transaction reads its fuel again (AFTER), and
#      asks fuel what it charges for the figures the end call of 7
#      carried: its bytes as sent, its run time, the bytes it stored.
#   9. A transaction of an account with no fuel (`psibase create`, which
#      the account `accounts` pays for) is refused.
#  10. The fees: what fuel owes psi (fuel.get_fees_owed, asked by psi),
#      none before the switch and some after; then psi has fuel pay
#      (fuel.pay_fees), after which fuel owes it nothing and holds that
#      much for it (an escrow of fuel's kind 33).
#  11. Who paid for each transaction of the run, read from every record
#      kept: the payer Transact named to the billing service. These are
#      the accounts that need fuel before the switch.
#   THE CHECK, on two transactions of the account that follow each other:
#   the first passes stage A's check and names the account as the one who
#   pays; fuel says billing is on; the account's fuel after is less than
#   before; and what was taken is what fuel's prices come to for the
#   figures of the first one's end call (within 2 in a hundred: a price
#   moves a little from block to block). And: the transaction of 9 is
#   refused for want of fuel; the fees owed to psi grew, and fuel.pay_fees
#   paid them to it.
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
# `setcode` and `transact`, and stage B's as `psi`, as `fuel` and as the
# producer, with no key: this is the demo of a test chain, whose accounts
# are anybody's (tools/deploy-lines.sh says so at its top). On a network
# with keys they are the producers' acts, and this script does none there.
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


def load_all(path):
    """Every record of a file: a command that sends several transactions
    prints one after another, with its own words between them."""
    text, docs, at, decoder = open(path).read(), [], 0, json.JSONDecoder()
    while True:
        starts = [i for i in (text.find("{", at), text.find("[", at)) if i != -1]
        if not starts:
            return docs
        try:
            doc, at = decoder.raw_decode(text, min(starts))
            docs.append(doc)
        except ValueError:
            at = min(starts) + 1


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


def own_answer(doc, method, which=1):
    """What the transaction's own action of that method returned (a check of
    authority asks some of the same methods: those calls are not meant).
    `which`: the first of them, the second, ..."""
    rows = calls(doc)
    for i in own_actions(rows):
        if rows[i][1]["action"]["method"] == method:
            which -= 1
            if which == 0:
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


def plain(x):
    """An answer, for a line of the script: a name or a number as it is."""
    if x is None:
        return ""
    if isinstance(x, dict) and list(x) == ["value"]:
        return str(x["value"])
    if isinstance(x, dict) and "exists" in x and isinstance(x.get("amount"), dict):
        return str(x["amount"].get("value"))  # an escrow: what is in it
    return x if isinstance(x, str) else json.dumps(x)


def check_token(doc, issuer, issued, most):
    """The token's row, as getToken answered it, against what it must be."""
    row = own_answer(doc, "getToken") or {}
    held = True
    for what, key, must in (("its issuer is", "issuer", issuer),
                            ("issued:", "issued", int(issued)),
                            ("the most that may ever be issued:", "max_issued", int(most)),
                            ("its settings (7: taking back, freezing, cancelling given up):",
                             "flags", 7),
                            ("may_proxy (0: no transfer goes through an issuer's service):",
                             "may_proxy", 0)):
        got = row.get(key)
        ok = got == must
        held = held and ok
        print("   %s %s %s%s" % ("holds:  " if ok else "REFUSED:", what, got,
                                 "" if ok else ", not %s" % must))
    return held


def payers(paths):
    """Who paid for each transaction of the run: the payer the billing
    service was told at the start, whichever service that was."""
    seen = []
    for path in paths:
        label = path.rsplit("/", 1)[-1].replace(".trace.json", "")
        try:
            docs = load_all(path)
        except OSError:
            continue
        for doc in docs:
            rows = calls(doc)
            if not rows:
                continue
            # (an action sent as `transact` itself is told from Transact's
            # own calls by its service: Transact calls others, and itself
            # only for the transaction's action)
            own = [name(rows[i][1]) for i in own_actions(rows)] or [
                name(t) for depth, t in rows if depth == 1
                and t["action"].get("sender") == t["action"]["service"] == "transact"]
            start = [t["action"] for _, t in rows
                     if t["action"]["method"] == "startTransaction"
                     and isinstance(t["action"].get("data"), dict)]
            who = start[0]["data"].get("start", start[0]["data"]).get("payer") if start else None
            if who and who not in seen:
                seen.append(who)
            more = "" if len(own) < 2 else " and %d more" % (len(own) - 1)
            print("   %-13s %-12s %s%s%s" % (
                label, who or "NO BILLING CALL IN ITS RECORD:", "".join(own[:1]), more,
                "   FAILED" if doc.get("error") else ""))
    print("   The accounts that paid in this run: %s" % ", ".join(seen))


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
doc = load(sys.argv[2]) if mode != "payers" else None
if mode == "next-actions":
    next_actions(doc, sys.argv[3], sys.argv[4])
elif mode == "check-b":
    sys.exit(0 if check_b(doc, load(sys.argv[3]), sys.argv[4], sys.argv[5], sys.argv[6]) else 1)
elif mode == "show-b":
    show_b(doc, load(sys.argv[3]), sys.argv[4])
elif mode == "payers":
    payers(sys.argv[2:])
elif mode == "own":
    print(plain(own_answer(doc, sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 1)))
elif mode == "check-token":
    sys.exit(0 if check_token(doc, sys.argv[3], sys.argv[4], sys.argv[5]) else 1)
elif mode == "token":
    row = own_answer(doc, "getToken") or {}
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
    say "3. The lines of the account fuel (tools/deploy-lines.sh fuel), run one by one as"
    say "   tools/run-lines.sh runs them, each with its record kept:"
    PSINET_HOST=$host sh "$here/deploy-lines.sh" fuel > "$folder/a3-lines.txt" 2>&1 || {
        shown "$folder/a3-lines.txt"
        why="the lines were not made"
        return 1
    }
    # Run as tools/run-lines.sh runs them: each line shown, then run as it is
    # written, and the first failure ends it. Here each line's record is
    # kept too (--trace json), for the list of who paid at stage B's end.
    : > "$folder/a3-lines-run.txt"
    set -f
    number=0
    ran=0
    while IFS= read -r line <&3; do
        number=$((number + 1))
        echo "line $number: $line" >> "$folder/a3-lines-run.txt"
        $line --trace json > "$folder/a3-line-$number.trace.json" \
            2>> "$folder/a3-lines-run.txt" || {
            echo "demo-fuel: line $number FAILED; the lines after it were not run" \
                >> "$folder/a3-lines-run.txt"
            ran=1
            break
        }
    done 3< "$top/out/deploy.lines"
    set +f
    [ "$ran" != 0 ] || echo "demo-fuel: $number lines ran, none failed" \
        >> "$folder/a3-lines-run.txt"
    # (what a line said, without the long ones: the upload's list of files)
    awk '/^line [0-9]+: / { sub(/ --api .*$/, ""); sub(/: [^ ]*\/psibase /, ": psibase ")
            print "   " $0; next }
        /^demo-fuel: / || /FAILED/ || /[Ee]rror/ { print "   " $0 }' \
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

# An account's code row, as setcode tells the node itself: <account>
code_row() {
    curl -sS -f --max-time 30 --unix-socket "$chain/socket" -H 'x-psibase-local: 1' \
        -H 'Content-Type: application/graphql' \
        -d "query { code(account: \"$1\") { codeHash flags } }" "http://setcode.$host/graphql" \
        2> /dev/null | sed -n 's/.*"codeHash":"\([0-9A-Fa-f]*\)","flags":\[\([^]]*\)\].*/\1 \2/p'
}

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
    half=105000000000000
    bought=10000000
    say "STAGE B: the token psi, billing switched on, and an account pays with fuel"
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
    sent b0-psi '[{"sender":"prod","service":"accounts","method":"getAccount",
"data":{"name":"psi"}},{"sender":"prod","service":"auth-delg","method":"getOwner",
"data":{"owner":"psi"}}]' || {
        why="the chain did not say what the account psi is ($(said b0-psi))"
        return 1
    }
    psi_is=$(reader account "$folder/b0-psi.trace.json")
    [ "$psi_is" = "auth-delg root" ] && [ -z "$(code_row psi)" ] || {
        why="the chain has no account psi as a boot makes it (on auth-delg, owned by root,"
        why="$why with no code): it has '$psi_is'"
        return 1
    }
    say "   THIS IS A TEST CHAIN, whose accounts are anybody's: the tool sends as psi, as fuel"
    say "   and as the producer (prod), and signs nothing. The account psi is the boot's: on"
    say "   auth-delg, owned by root, with no code and no key. On a network with keys these"
    say "   acts are the producers', and this script does not do them there."
    say ""
    say "1. The network's token, made by the account psi. tokens.createNamed, sent as psi:"
    say "   4 decimal places; at most $supply of its smallest unit"
    say "   (21,000,000,000.0000); settings 7, which gives up taking it back, freezing and"
    say "   cancelling from the start; may_proxy 0; the name psi."
    sent b1-create "[{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"createNamed\",\
\"data\":{\"precision\":4,\"max_issued\":{\"value\":$supply},\"settings\":7,\"may_proxy\":0,\
\"name\":\"psi\"}},{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"getNamed\",\
\"data\":{\"issuer\":\"psi\",\"name\":\"psi\"}}]" || {
        why="the token was not made ($(said b1-create))"
        return 1
    }
    token=$(reader own "$folder/b1-create.trace.json" createNamed)
    case $token in
        "" | *[!0-9]*)
            why="tokens.createNamed answered no number of a token ('$token')"
            return 1 ;;
    esac
    [ "$(reader own "$folder/b1-create.trace.json" getNamed)" = "$token" ] || {
        why="psi's token named psi (tokens.getNamed) is not the token just made"
        return 1
    }
    read_token="{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"getToken\",\
\"data\":{\"token_id\":$token}}"
    psi_own='{"trustee":"psi","beneficiary":"psi","kind":0,"tag":"0"}'
    would="{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"canReceive\",\
\"data\":{\"token_id\":$token,\"from\":$psi_own,\"to\":$own_balance}}"
    arrives() { # <what tokens.canReceive answered>
        case $1 in
            1) echo "it would land (1)" ;;
            2) echo "it would wait, held under psi, until the producer takes it (2)" ;;
            *) echo "it would fail ($1)" ;;
        esac
    }
    sent b1-row "[$read_token]" || {
        why="the token's row was not read ($(said b1-row))"
        return 1
    }
    say "   It is token $token, and psi's token named psi (tokens.getNamed) is token $token."
    say "   The row of it (tokens.getToken), held to what the network's token must be once"
    say "   half is issued. It must be refused: nothing is issued yet."
    if reader check-token "$folder/b1-row.trace.json" psi "$half" "$supply" \
        > "$folder/b1-row.check"; then
        shown "$folder/b1-row.check"
        why="the token's check passed a token of which nothing is issued: it cannot fail"
        return 1
    fi
    shown "$folder/b1-row.check"
    say "   REFUSED, as it must be: the check can fail."
    say ""
    say "2. Half is issued and sent to the producer; the other half stays unissued."
    sent b2-issue "[{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"mint\",\"data\":\
{\"token_id\":$token,\"amount\":{\"value\":$half},\"memo\":\"half of the supply\"}},$would]" || {
        why="half was not issued ($(said b2-issue))"
        return 1
    }
    say "   psi issues $half to itself (tokens.mint). Asked, what a transfer of"
    say "   it to the producer's balance would do now (tokens.canReceive):"
    say "   $(arrives "$(reader own "$folder/b2-issue.trace.json" canReceive)")."
    by_prod='"sender":"prod","service":"tokens"'
    sent b2-accept "[{$by_prod,\"method\":\"accept\",\"data\":{\"token_id\":$token}},\
{$by_prod,\"method\":\"setState\",\"data\":{\"token_id\":$token,\"state\":1}},\
{$by_prod,\"method\":\"canReceive\",\
\"data\":{\"token_id\":$token,\"from\":$psi_own,\"to\":$own_balance}}]" || {
        why="the producer did not accept the token ($(said b2-accept))"
        return 1
    }
    say "   The producer accepts the token and says that deposits of it land (tokens.accept,"
    say "   tokens.setState 1, sent by prod). Asked again:"
    say "   $(arrives "$(reader own "$folder/b2-accept.trace.json" canReceive)")."
    sent b2-send "[{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"transfer\",\"data\":{\
\"token_id\":$token,\"from\":$psi_own,\"to\":$own_balance,\"amount\":{\"value\":$half},\
\"memo\":\"the producers' half\",\"data\":\"\",\"flags\":0,\"terms\":0}},$read_token,\
{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"getBalance\",\
\"data\":{\"token_id\":$token,\"account\":\"psi\"}}]" || {
        why="the half was not sent to the producer ($(said b2-send))"
        return 1
    }
    sent b2-has "[{\"sender\":\"prod\",\"service\":\"tokens\",\"method\":\"getBalance\",\
\"data\":{\"token_id\":$token,\"account\":\"prod\"}}]" || {
        why="the producer's balance was not read ($(said b2-has))"
        return 1
    }
    prod_has=$(reader own "$folder/b2-has.trace.json" getBalance)
    say "   psi sends it to the producer's balance (tokens.transfer). Then, each asked by the"
    say "   account itself (tokens.getBalance): the producer has $prod_has,"
    say "   psi has $(reader own "$folder/b2-send.trace.json" getBalance)."
    say "   The token's row now:"
    say "   $(reader token "$folder/b2-send.trace.json")"
    say "   The check of the token, on this row:"
    reader check-token "$folder/b2-send.trace.json" psi "$half" "$supply" > "$folder/b2-row.check"
    token_checked=$?
    shown "$folder/b2-row.check"
    [ "$token_checked" = 0 ] || {
        why="the token is not what the network's token must be"
        return 1
    }
    [ "$prod_has" = "$half" ] || {
        why="the producer has '$prod_has' of the token, not the half ($half)"
        return 1
    }
    say "   holds:   the producer has the half that was issued"
    say ""
    say "3. fuel is told its token and who receives the fees: fuel.init_billing, sent by fuel"
    say "   (fee_receiver psi, token $token). Billing is not on yet."
    sent b3-init "[{\"sender\":\"fuel\",\"service\":\"fuel\",\"method\":\"init_billing\",\
\"data\":{\"fee_receiver\":\"psi\",\"token\":$token}},\
{\"sender\":\"fuel\",\"service\":\"fuel\",\"method\":\"get_fee_receiver\",\"data\":{}},\
{\"sender\":\"fuel\",\"service\":\"fuel\",\"method\":\"get_billing_token\",\"data\":{}}]" || {
        why="fuel did not take the token ($(said b3-init))"
        return 1
    }
    fees_to=$(reader own "$folder/b3-init.trace.json" get_fee_receiver)
    bills_in=$(reader own "$folder/b3-init.trace.json" get_billing_token)
    say "   fuel says: the fees go to $fees_to (fuel.get_fee_receiver); it bills in token" \
        "$bills_in"
    say "   (fuel.get_billing_token)."
    [ "$fees_to" = psi ] && [ "$bills_in" = "$token" ] || {
        why="fuel names '$fees_to' for the fees and token '$bills_in', not psi and $token"
        return 1
    }
    say ""
    say "4. An account is made: psibase create $user --insecure. And fuel is bought, $bought"
    say "   of the token's smallest unit (1,000.0000) each, for $user, for the account fuel"
    say "   (it sends the switch), for prod and for psi (it asks for its fees in 10): four"
    say "   tokens.transfer by prod out of its half, each into what fuel holds for the account"
    say "   (trustee fuel, beneficiary the account, kind 31)."
    make_account "$user" "$folder/b4-account.trace.json" || {
        why="the account $user was not made ($(tail -n 1 "$folder/b4-account.trace.json.said"))"
        return 1
    }
    sent b4-buy "[$(buys "$token" "$user" "$bought"),$(buys "$token" fuel "$bought"),\
$(buys "$token" prod "$bought"),$(buys "$token" psi "$bought")]" || {
        why="the fuel was not bought ($(said b4-buy))"
        return 1
    }
    asks_owed='{"sender":"psi","service":"fuel","method":"get_fees_owed",
"data":{"receiver":"psi"}}'
    say ""
    say "5. BEFORE THE SWITCH the account reads its fuel in two transactions that follow each"
    say "   other (fuel.get_resources, sent by $user)."
    reads b5-first "" && reads_after b5-second b5-first || {
        why="the account's fuel was not read before the switch ($(said b5-first);" \
            "$(said b5-second))"
        return 1
    }
    reader show-b "$folder/b5-first.trace.json" "$folder/b5-second.trace.json" fuel \
        > "$folder/b5.shown"
    shown "$folder/b5.shown"
    sent b5-owed "[$asks_owed]" || {
        why="fuel did not say what psi is owed ($(said b5-owed))"
        return 1
    }
    owed_before=$(reader own "$folder/b5-owed.trace.json" get_fees_owed)
    say "   The fees fuel owes psi, as psi asks (fuel.get_fees_owed, which an account may ask"
    say "   only for itself): $owed_before"
    say "   The stage's check, run on the two transactions. It must refuse them:"
    if reader check-b "$folder/b5-first.trace.json" "$folder/b5-second.trace.json" fuel \
        vserver "$user" > "$folder/b5.check"; then
        shown "$folder/b5.check"
        why="the check passed two transactions sent while billing was off: it cannot fail"
        return 1
    fi
    shown "$folder/b5.check"
    say "   REFUSED, as it must be: the check can fail."
    say ""
    say "6. THE SWITCH, last: fuel.enable_billing, sent by fuel."
    sent b6-switch '[{"sender":"fuel","service":"fuel","method":"enable_billing","data":{}}]' || {
        why="billing was not switched on ($(said b6-switch))"
        return 1
    }
    say ""
    say "7. The account's transaction, two actions sent by $user: it reads its fuel"
    say "   (fuel.get_resources: the answer is its fuel before this transaction is charged)"
    say "   and accepts the token (tokens.accept, which stores a row)."
    reads b7-billed ",{\"sender\":\"$user\",\"service\":\"tokens\",\"method\":\"accept\",\
\"data\":{\"token_id\":$token}}" || {
        why="the account's transaction failed ($(said b7-billed))"
        return 1
    }
    reader show "$folder/b7-billed.trace.json" fuel | awk '/startTransaction was given/ { on = 1 }
        on { print }' > "$folder/b7.shown"
    shown "$folder/b7.shown"
    say ""
    say "8. The account's next transaction: its fuel again, and fuel's prices for those figures."
    reads_after b8-after b7-billed || {
        why="the account's fuel was not read after its transaction ($(said b8-after))"
        return 1
    }
    reader show-b "$folder/b7-billed.trace.json" "$folder/b8-after.trace.json" fuel \
        > "$folder/b8.shown"
    shown "$folder/b8.shown"
    say ""
    say "9. An account with no fuel: psibase create fdn$letters --insecure, which the account"
    say "   \`accounts\` pays for, and it has none."
    if make_account "fdn$letters" "$folder/b9-no-fuel.trace.json"; then
        refused=
        say "   IT WAS NOT REFUSED."
    else
        refused=$(tail -n 1 "$folder/b9-no-fuel.trace.json.said" | sed 's/^ *//')
        say "   Refused. The tool's last line: $refused"
    fi
    say ""
    sent b10-fees "[$asks_owed,{\"sender\":\"psi\",\"service\":\"fuel\",\
\"method\":\"pay_fees\",\"data\":{}},$asks_owed,\
{\"sender\":\"psi\",\"service\":\"tokens\",\"method\":\"getEscrow\",\"data\":{\"token_id\":$token,\
\"address\":{\"trustee\":\"fuel\",\"beneficiary\":\"psi\",\"kind\":33,\"tag\":\"0\"}}}]" || {
        why="psi's transaction about its fees failed ($(said b10-fees))"
        return 1
    }
    owed_after=$(reader own "$folder/b10-fees.trace.json" get_fees_owed)
    owed_paid=$(reader own "$folder/b10-fees.trace.json" get_fees_owed 2)
    fees_held=$(reader own "$folder/b10-fees.trace.json" getEscrow)
    say "10. The fees, in one transaction of psi. It asks what fuel owes it"
    say "    (fuel.get_fees_owed): $owed_after (it was $owed_before before the switch)."
    say "    It has fuel pay (fuel.pay_fees). It asks again: $owed_paid. And it reads what fuel"
    say "    holds for it as fees (tokens.getEscrow: trustee fuel, beneficiary psi, kind 33):"
    say "    $fees_held."
    say ""
    say "11. Who paid for each transaction of this run: the payer Transact named to the billing"
    say "    service at the transaction's start, read from every record kept (its file, the"
    say "    payer, its first action). Each of these accounts needs fuel before the switch if"
    say "    it is to send after it."
    reader payers "$folder"/a*.trace.json "$folder"/b[0-9]-*.trace.json \
        "$folder"/b[0-9][0-9]-*.trace.json > "$folder/b11.payers"
    shown "$folder/b11.payers"
    say ""
    say "   The stage's check, run on the transactions of 7 and 8:"
    reader check-b "$folder/b7-billed.trace.json" "$folder/b8-after.trace.json" fuel vserver \
        "$user" > "$folder/b8.check"
    checked=$?
    shown "$folder/b8.check"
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
    case $owed_after in
        "" | *[!0-9]* | 0)
            why="no fees are owed to psi after the switch ('$owed_after')"
            return 1 ;;
    esac
    [ "$owed_after" -gt "${owed_before:-0}" ] || {
        why="the fees owed to psi did not grow: $owed_before before the switch, $owed_after after"
        return 1
    }
    [ "$owed_paid" = 0 ] && [ "$fees_held" = "$owed_after" ] || {
        why="fuel.pay_fees did not pay psi what it was owed: owed $owed_after, then"
        why="$why $owed_paid; held for psi $fees_held"
        return 1
    }
    say "   holds:   the fees go to psi: fuel owed it $owed_after ($owed_before before the switch),"
    say "            and after fuel.pay_fees it holds $fees_held for psi and owes it $owed_paid"
    say ""
    say "   From here on every sender on this chain needs fuel."
    return 0
}

# ---- stage C ----------------------------------------------------------------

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

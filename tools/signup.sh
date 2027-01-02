#!/bin/sh
# Opens sign-up on the TEST chain tools/boot.sh left running, where the
# chain is psinet's: the account `fuel` bills.
#
#   tools/signup.sh [--dev-provider]     all five steps; with --dev-provider
#                                        the node's own test provider is on
#   tools/signup.sh --billing-only       steps 1 to 3 and 5: the token, the
#                                        fuel, the switch; SIGN-UP IS LEFT
#                                        AS IT IS
#   tools/boot.sh --signup               the boot, then this with
#                                        --dev-provider
#
# WHY PSINET HAS A STEP OF ITS OWN. On psinet's chain `fuel` bills from the
# boot and names no token until it is told one (fuel.init_billing), and a
# new account enters through psinet's own Invite: the node's sign-up
# service (x-signup) signs an invitation for a visitor a provider vouches
# for, and Invite's CAMPAIGN pays what the new account starts with. The
# host holds no money and makes no account. So this script does, in this
# order:
#
#   1. THE TOKEN'S ACTS, as tools/demo-fuel.sh has them in stage B (its
#      steps 1 to 3; the figures are that stage's, and the two are changed
#      together). The token psi, made by the account psi
#      (tokens.createNamed: 4 decimal places, at most 210000000000000 of
#      its smallest unit, settings 7, may_proxy 0, the name psi). Half is
#      issued (tokens.mint by psi); the producer accepts the token and says
#      that deposits land (tokens.accept, tokens.setState 1); psi sends the
#      half to the producer. fuel is told its token and that the fees go to
#      psi (fuel.init_billing, sent by fuel).
#   2. FUEL FOR THE ACCOUNTS THAT SEND ONCE BILLING IS ON (stage B's step
#      4): 10000000 of the smallest unit (1,000.0000) each, a
#      tokens.transfer by the producer into what fuel holds for the account
#      (trustee fuel, kind 31). The accounts are the one list `fueled`
#      below. `accounts` IS IN IT AS A STEP OF A TEST CHAIN'S BOOT: it lets
#      the admin tool make accounts after billing is on (`psibase create`,
#      which the account `accounts` pays for). What a real launch funds is
#      not decided by this tool.
#   3. THE SWITCH (stage B's step 6): fuel.enable_billing, sent by fuel.
#   4. SIGN-UP OPENED THROUGH INVITE:
#      a. the host's public signing point is read (GET x-signup/issuer, over
#         the node's socket: the node's vault holds the key);
#      b. Invite's campaign for that point is made and paid by the producer,
#         by Invite's own script of the pin (apps/invite/tools/campaign.py,
#         whose --settings names them): the sponsor's account, its child
#         that is the campaign, the seats, what a new account is given.
#         Left out where Invite's check says the campaign is approved for
#         this point already;
#      c. the host's WHOLE configuration is written (PUT x-signup/config:
#         a member left out of it is unset): open, the invite service, the
#         campaign, how many invitations one sign-in and all together are
#         given in an hour, the test provider as asked, no outside
#         provider. Left out where the host names this campaign already, so
#         that a provider set later is not written over;
#      d. Invite's check of the campaign (its seats, the point, the two
#         allowances), and the host's own word that it can issue.
#   5. The token's number, in the file psi-token of the chain's folder,
#      where psibase's boot script puts it on a chain that names one.
#
# Then it asks the chain three things and says the answers: who bills,
# which token `fuel` bills in, and what the node's sign-up service answers
# a visitor through the port.
#
# A STEP THAT IS DONE IS NOT DONE AGAIN: where `fuel` names a token already
# the token's acts are left out, where billing is on the fuel is not bought
# again and the switch is not sent, and step 4 leaves out what is there. So
# a chain whose billing was switched on with --billing-only has sign-up
# opened later by this script run again without it.
#
# THIS IS A TEST CHAIN'S TOOL. It sends as psi, as fuel and as the producer
# with no key, which works where the producer's account is anybody's (a
# chain of tools/boot.sh), and nowhere else. On a network with keys these
# are the producers' acts, and this script does none there. After it,
# every sender on the chain needs fuel, and tools/demo-fuel.sh stage B,
# which shows the switch, has nothing left to show on that chain.
#
# NEEDS: a chain of tools/boot.sh (psinet's set: the package Fuel, the
# accounts psi and invite), python3, curl and node, and what
# tools/playground.py build made of Invite (its campaign check).
# What is sent and what the chain answered is kept in the chain's folder
# (out/chain/psinet-first/signup/), which `boot.sh stop` removes with it.
# THIS SCRIPT REMOVES NOTHING.
set -u
export GIT_OPTIONAL_LOCKS=0
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
host=${PSINET_HOST:-psinet-first.localhost}
port=${PSINET_PORT:-8921}
chain=$top/out/chain/psinet-first
ca=${PSIBASE_CA:-$HOME/.psibase-dev-ca}
kept=$chain/signup
producer=prod
# THE ONE LIST of the accounts that are bought fuel before the switch. fuel
# sends the switch; the producer pays and asks; psi is owed the fees and
# asks for them; `accounts` pays for an account made by the admin tool (a
# step of a TEST chain's boot: see 2 above); `invite` sends its own acts of
# the campaign.
fueled="fuel $producer psi accounts invite"
# The figures of tools/demo-fuel.sh, stage B.
supply=210000000000000
half=105000000000000
bought=10000000
say() { echo "signup: $*"; }
refuse() { echo "signup: REFUSED: $*" >&2; exit 1; }
fail() {
    echo "signup: FAILED: $*" >&2
    echo "signup: the chain is left as it is; what was sent and answered is in" \
        "out/chain/psinet-first/signup/" >&2
    exit 1
}
have() { command -v "$1" > /dev/null 2>&1; }

billing_only=0
dev_provider=false
case $#:${1:-} in
    0:) ;;
    1:--billing-only) billing_only=1 ;;
    1:--dev-provider) dev_provider=true ;;
    *) refuse "usage: signup.sh [--dev-provider | --billing-only]" ;;
esac
case $host in
    "" | *[!a-z0-9.-]*) refuse "'$host' is not a host name" ;;
esac
lock=$top/psibase.lock
pin=$(awk '/^\[/ { t = ($0 == "[pin]") }
    t && $1 == "commit" { split($0, a, "\""); print a[2]; exit }' "$lock")
case $pin in
    "" | *[!0-9a-f]*) refuse "$lock names no pinned commit" ;;
esac
tool=$top/out/cache/$pin/rust/release/psibase
[ -x "$tool" ] || refuse "there is no $tool. First: sh tools/build.sh"
for t in python3 curl; do
    have "$t" || refuse "the tool '$t' is not on PATH"
done
[ -S "$chain/socket" ] ||
    refuse "no chain runs (there is no socket $chain/socket)." \
        "First: sh tools/boot.sh"
[ -e "$top/psibase/.git" ] || refuse "psibase/ is empty"
at=$(git -C "$top/psibase" rev-parse HEAD) || refuse "psibase/ is not a git tree"
[ "$at" = "$pin" ] || refuse "psibase/ is at $at; psibase.lock pins $pin"
campaign_tool=$top/apps/invite/tools/campaign.py
# Where tools/invite.py keeps the check it built with Invite's package (its
# PsinetInvite.from names the file's sha256; tools/playground.py holds it to that).
probe=$top/out/packages/check-invite-campaign.cjs
if [ "$billing_only" = 0 ]; then
    have node || refuse "the tool 'node' is not on PATH (Invite's campaign check runs in it)"
    [ -f "$campaign_tool" ] || refuse "there is no apps/invite/tools/campaign.py: the Invite" \
        "of this commit has no campaign script"
    [ -z "$(git -C "$top/apps/invite" status --porcelain -- tools)" ] ||
        refuse "apps/invite/tools is not as its commit has it"
    [ -f "$probe" ] || refuse "there is no $probe. First: tools/playground.py build"
    # The campaign Invite's script makes, in its own words: the sponsor, its
    # child that is the campaign, and what a new account is given (the gift
    # and the starter fuel, in the token's smallest unit).
    setting() {
        python3 -I "$campaign_tool" --settings | python3 -I -c '
import json, re, sys
value = json.load(sys.stdin)[sys.argv[1]]
text = value if isinstance(value, str) else json.dumps(value)
if not re.fullmatch(r"[a-z0-9+-]{1,40}", text):
    raise SystemExit(1)
print(text)' "$1"
    }
    sponsor=$(setting primary) && campaign=$(setting child) && gift=$(setting gift) &&
        starter=$(setting starter) ||
        refuse "apps/invite/tools/campaign.py --settings did not name its campaign"
fi
mkdir -p "$kept" "$top/out/tmp" || refuse "could not make $kept"

# ---- what is sent, and what the chain answered ------------------------------

# Actions sent as one transaction, with its record kept: <name> <the actions>
# (The records are numbered on from those of a run before on this chain, so
# that a second run writes over none of them.)
number=$(ls "$kept" 2> /dev/null | sed -n 's/^\([0-9][0-9]\)-.*/\1/p' | sort | tail -n 1)
number=${number#0}
number=${number:-0}
sent() {
    number=$((number + 1))
    last=$kept/$(printf '%02d' "$number")-$1
    printf '%s\n' "$2" > "$last.json"
    "$tool" push "$last.json" --trace json -a "http://$host/" --proxy "unix:$chain/socket" \
        > "$last.trace.json" 2> "$last.said"
}
said() { tail -n 1 "$last.said" 2> /dev/null; } # the tool's last line
# What the transaction's own action of a method answered, read from the last
# record: <method>. (Its own actions: the calls one level below the
# transaction that Transact is not the sender of. A check of authority may
# ask the same method; that call is not meant.) An answer of nothing is the
# word null; no such action in the record is status 1.
answer() {
    python3 -I -c '
import json, sys
text = open(sys.argv[1]).read()
starts = [i for i in (text.find("{"), text.find("[")) if i != -1]
if not starts:
    raise SystemExit(1)
doc = json.loads(text[min(starts):])
rows = []
def walk(x, depth):
    if isinstance(x, dict):
        a = x.get("action")
        below = depth
        if isinstance(a, dict) and "service" in a and "method" in a:
            rows.append((depth, x))
            below = depth + 1
        for k, v in x.items():
            if k != "action":
                walk(v, below)
    elif isinstance(x, list):
        for v in x:
            walk(v, depth)
walk(doc, 0)
for depth, t in rows:
    a = t["action"]
    if depth == 1 and a.get("sender") != "transact" and a["method"] == sys.argv[2]:
        got = t.get("retval")
        if isinstance(got, dict) and list(got) == ["value"]:
            got = got["value"]
        print(got if isinstance(got, str) else json.dumps(got))
        raise SystemExit(0)
raise SystemExit(1)' "$last.trace.json" "$1"
}
act() { # <sender> <service> <method> <data>: one action, as the tool reads it
    printf '{"sender":"%s","service":"%s","method":"%s","data":%s}' "$1" "$2" "$3" "$4"
}
own_of() { printf '{"trustee":"%s","beneficiary":"%s","kind":0,"tag":"0"}' "$1" "$1"; }
fuel_of() { printf '{"trustee":"fuel","beneficiary":"%s","kind":31,"tag":"0"}' "$1"; }
transfer() { # <sender> <token> <from> <to> <amount> <memo>
    act "$1" tokens transfer "{\"token_id\":$2,\"from\":$3,\"to\":$4,\"amount\":{\"value\":$5},\
\"memo\":\"$6\",\"data\":\"\",\"flags\":0,\"terms\":0}"
}

# ---- the chain as it is -----------------------------------------------------

sent who-bills "[$(act "$producer" transact getBillingService '{}')]" ||
    fail "Transact did not say who bills ($(said))"
billed_by=$(answer getBillingService) || fail "the record names no answer to who bills"
[ "$billed_by" = fuel ] ||
    refuse "the chain is billed by '$billed_by', not by fuel: this script is for a chain of" \
        "psinet's set (tools/boot.sh). On a chain of psibase's own sets" \
        "psibase's boot script opens sign-up itself"
sent state "[$(act "$producer" fuel get_billing_token '{}'),\
$(act "$producer" fuel is_billing_enabled '{}')]" ||
    fail "fuel did not say its token and whether billing is on ($(said))"
token=$(answer get_billing_token) || fail "the record names no answer to which token fuel bills in"
is_on=$(answer is_billing_enabled) || fail "the record names no answer to whether billing is on"
say "THIS IS A TEST CHAIN'S TOOL: it sends as psi, as fuel and as the producer ($producer)" \
    "and signs nothing"

# ---- 1. the token's acts ----------------------------------------------------

case $token in
    null)
        # BEFORE ANYTHING IS SENT: can the network's logo be read from the boot
        # package? The token's icon is set in the transaction after the one
        # that makes the token, and a run that stopped between the two left a
        # token made and nothing else (seen on a trial whose Home folder
        # lacked its branding file). The number given here is not sent; the
        # icon's handle does not depend on it.
        python3 -I "$here/set-folder.py" psi-icon \
            "$top/out/set/share/psibase/packages/Home.psi" 1 > /dev/null ||
            fail "could not resolve the network logo in the boot package: nothing was sent"
        # Keep action arguments outside nested double quotes. On macOS,
        # /bin/sh can expand the commas of a JSON object inside "$(...)"
        # as separate arguments, leaving just the first field as data.
        create=$(act psi tokens createNamed "{\"precision\":4,\
\"max_issued\":{\"value\":$supply},\"settings\":7,\"may_proxy\":0,\"name\":\"psi\"}")
        sent create "[$create,$(act psi tokens getNamed '{"issuer":"psi","name":"psi"}')]" ||
            fail "the token was not made (tokens.createNamed, sent as psi): $(said)"
        token=$(answer createNamed) || fail "the record names no answer of tokens.createNamed"
        case $token in
            "" | *[!0-9]*) fail "tokens.createNamed answered no number of a token ('$token')" ;;
        esac
        [ "$(answer getNamed)" = "$token" ] ||
            fail "psi's token named psi (tokens.getNamed) is not the token just made"
        issue=$(act psi tokens mint "{\"token_id\":$token,\
\"amount\":{\"value\":$half},\"memo\":\"half of the supply\"}")
        # Reuse the image Branding already stored. The number is the verified
        # createNamed result. An existing token never enters this branch.
        icon=$(python3 -I "$here/set-folder.py" psi-icon \
            "$top/out/set/share/psibase/packages/Home.psi" "$token") ||
            fail "could not resolve the network logo in the boot package"
        sent issue "[$issue,$icon]" ||
            fail "issuing psi and setting its network icon failed: $(said)"
        accept=$(act "$producer" tokens accept "{\"token_id\":$token}")
        state=$(act "$producer" tokens setState "{\"token_id\":$token,\"state\":1}")
        sent accept "[$accept,$state]" ||
            fail "the producer did not accept the token: $(said)"
        sent send "[$(transfer psi "$token" "$(own_of psi)" "$(own_of "$producer")" "$half" \
            "the producers' half")]" || fail "the half was not sent to the producer: $(said)"
        init=$(act fuel fuel init_billing "{\"fee_receiver\":\"psi\",\"token\":$token}")
        sent init "[$init,$(act fuel fuel get_billing_token '{}')]" ||
            fail "fuel did not take the token (fuel.init_billing, sent as fuel): $(said)"
        [ "$(answer get_billing_token)" = "$token" ] ||
            fail "fuel names another token than the one it was told ($token)"
        say "1. the token psi is token $token, made by psi; half ($half) is the producer's;" \
            "fuel bills in it and the fees go to psi" ;;
    *[!0-9]*) fail "fuel's answer to which token it bills in is no number ('$token')" ;;
    *) say "1. fuel names token $token already: the token's acts are not sent again" ;;
esac

# ---- 2. fuel for those who send, and 3. the switch --------------------------

case $is_on in
    false)
        buys=
        for account in $fueled; do
            buys="$buys${buys:+,}$(transfer "$producer" "$token" "$(own_of "$producer")" \
                "$(fuel_of "$account")" "$bought" fuel)"
        done
        sent buy "[$buys]" || fail "the fuel was not bought: $(said)"
        say "2. fuel is bought, $bought each, for: $fueled"
        sent switch "[$(act fuel fuel enable_billing '{}')]" ||
            fail "billing was not switched on (fuel.enable_billing, sent as fuel): $(said)"
        sent is-on "[$(act "$producer" fuel is_billing_enabled '{}')]" ||
            fail "fuel did not say whether billing is on: $(said)"
        [ "$(answer is_billing_enabled)" = true ] || fail "fuel says billing is still off"
        say "3. billing is on: from here every sender on this chain needs fuel" ;;
    true) say "2, 3. billing is on already: no fuel is bought and the switch is not sent" ;;
    *) fail "fuel's answer to whether billing is on is neither true nor false ('$is_on')" ;;
esac

# ---- 4. sign-up, opened by psibase's own script ------------------------------

# The node's sign-up service, asked as its admin: over the node's own socket.
A() { curl -sS --max-time 30 --unix-socket "$chain/socket" "$@"; }
asked() { # <name> <path>: the answer in $kept/<name>.json; only 200 is taken
    code=$(A -o "$kept/$1.json" -w '%{http_code}' "http://x-signup.$host$2") ||
        fail "the sign-up service did not answer GET $2"
    [ "$code" = 200 ] ||
        fail "the sign-up service answered $code to GET $2: $(cut -c1-300 "$kept/$1.json")"
}
member() { # <name> <member>: a member of the answer kept as <name>, as text
    python3 -I -c '
import json, sys
value = json.load(open(sys.argv[1])).get(sys.argv[2])
print(value if isinstance(value, str) else json.dumps(value))' "$kept/$1.json" "$2"
}
checked() { # <name>: Invite's check of the campaign, its words in $kept/<name>.log
    node "$probe" "$chain/socket" "$host" "$campaign" "$point" "$gift" "$starter" \
        > "$kept/$1.log" 2>&1
}
if [ "$billing_only" = 1 ]; then
    say "4. SIGN-UP IS LEFT AS IT IS (--billing-only): this script, run again without it," \
        "opens it"
else
    asked issuer /issuer
    point=$(member issuer key)
    case $point in
        04*) [ ${#point} = 130 ] || point= ;;
        *) point= ;;
    esac
    case $point in
        "" | *[!0-9a-fA-F]*)
            fail "the sign-up service named no signing point (GET /issuer):" \
                "$(member issuer why | cut -c1-300)" ;;
    esac
    if checked campaign-before; then
        say "4b. Invite's campaign $campaign is approved for this host's point already:" \
            "it is not made again"
    else
        python3 -I "$campaign_tool" --host "$host" --socket "$chain/socket" --psibase "$tool" \
            --producer "$producer" --issuer "$point" > "$kept/campaign.log" 2>&1 || {
            tail -n 6 "$kept/campaign.log" | cut -c1-400 | sed 's/^/signup:     /'
            fail "Invite's script did not make the campaign (out/chain/psinet-first/signup/campaign.log)"
        }
        say "4b. $(tail -n 1 "$kept/campaign.log" | cut -c1-300)"
    fi
    asked config-before /config
    if [ "$(member config-before open)" = true ] &&
            [ "$(member config-before invite_service)" = invite ] &&
            [ "$(member config-before campaign)" = "$campaign" ]; then
        say "4c. the host is open through invite and $campaign already: its configuration" \
            "is left as it is"
    else
        config="{\"open\":true,\"dev_provider\":$dev_provider,\"inviter\":\"$sponsor\",\
\"invite_service\":\"invite\",\"campaign\":\"$campaign\",\
\"max_per_identity\":3,\"identity_window_seconds\":3600,\
\"max_in_all\":100,\"all_window_seconds\":3600,\"providers\":[]}"
        printf '%s\n' "$config" > "$kept/config-sent.json"
        code=$(A -o "$kept/config.out" -w '%{http_code}' -X PUT "http://x-signup.$host/config" \
            -H 'Content-Type: application/json' -d "$config") ||
            fail "the sign-up service did not answer PUT /config"
        case $code in
            2??) ;;
            *) fail "the sign-up service answered $code to PUT /config:" \
                "$(cut -c1-300 "$kept/config.out")" ;;
        esac
        say "4c. the host's configuration is written: open through invite and $campaign," \
            "3 invitations a sign-in and 100 in all in an hour, test provider $dev_provider"
    fi
    checked campaign-after || {
        tail -n 3 "$kept/campaign-after.log" | cut -c1-400 | sed 's/^/signup:     /'
        fail "Invite's check of the campaign did not pass"
    }
    asked issuer-after /issuer
    [ "$(member issuer-after ready)" = true ] ||
        fail "the sign-up service says it cannot issue: $(member issuer-after why | cut -c1-300)"
    [ "$(member issuer-after key)" = "$point" ] ||
        fail "the sign-up service names another signing point than the campaign was made for"
    say "4d. $(tail -n 1 "$kept/campaign-after.log" | cut -c1-300)"
fi

# ---- 5. the token's number beside the chain ----------------------------------

echo "$token" > "$chain/psi-token" || fail "could not write the file psi-token"
say "5. the token's number is in out/chain/psinet-first/psi-token"

# ---- the three things asked ---------------------------------------------------

sent asked "[$(act "$producer" transact getBillingService '{}'),\
$(act "$producer" fuel get_billing_token '{}'),$(act "$producer" fuel is_billing_enabled '{}')]" ||
    fail "the chain did not answer after sign-up was opened: $(said)"
say "who bills (transact.getBillingService): $(answer getBillingService);" \
    "its token (fuel.get_billing_token): $(answer get_billing_token);" \
    "billing on (fuel.is_billing_enabled): $(answer is_billing_enabled)"
# A Unix-only billing rehearsal has no public sign-up endpoint.
[ "$billing_only" = 0 ] || exit 0
status=$(curl -sS --max-time 20 --cacert "$ca/ca.pem" \
    --resolve "x-signup.$host:$port:127.0.0.1" "https://x-signup.$host:$port/status" 2>&1) ||
    fail "the sign-up service did not answer through the port: $status"
say "the sign-up service answers a visitor: $status"
case $status in
    *'"open":true'*'"invite_service":"invite"'*) ;;
    *) fail "the sign-up service does not say that it is open through invite" ;;
esac

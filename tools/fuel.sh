#!/bin/bash
# Gives an account fuel on a test chain of psinet, from the treasury the boot
# gave the first producer. psinet is billed by the account `fuel`: what an
# account can spend on its transactions is what `fuel` holds for it (an escrow
# of fuel's kind 31). An account made with `psibase create` has none.
#
#   tools/fuel.sh <build-dir> <chain-dir> <account> [amount in ten-thousandths of psi, default 1000000000 = 100,000.0000]
#
# <build-dir> holds rust/release/psibase (out/cache/<pin> of this tree).
# <chain-dir> is the chain's folder (out/chain/psinet-first): its `socket`, and
# `psi-token`, the token's number (tools/signup.sh writes it at a start).
# The arguments are those of psibase's tools/apps-demo/fuel.sh, which gives
# under psibase's own billing account; a walk that takes a fuel script by a
# setting (ROLES_FUEL of Home's roles walks) takes this one on psinet.
#
# Environment: PSIBASE_HOST (the network's name).
set -euo pipefail
BUILD=${1:?usage: fuel.sh <build-dir> <chain-dir> <account> [amount]}
DIR=${2:?usage: fuel.sh <build-dir> <chain-dir> <account> [amount]}
TO=${3:?usage: fuel.sh <build-dir> <chain-dir> <account> [amount]}
TOKEN=$(cat "$DIR/psi-token")
"$BUILD/rust/release/psibase" push -a "http://${PSIBASE_HOST:?PSIBASE_HOST}/" --proxy "unix:$DIR/socket" - > /dev/null <<JSON
[{"sender":"prod","service":"tokens","method":"transfer","data":{"token_id":$TOKEN,
  "from":{"trustee":"prod","beneficiary":"prod","kind":0,"tag":"0"},
  "to":{"trustee":"fuel","beneficiary":"$TO","kind":31,"tag":"0"},
  "amount":{"value":${4:-1000000000}},"memo":"fuel from the treasury","data":"","flags":0,"terms":0}}]
JSON
echo "$TO has more fuel"

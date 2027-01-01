#!/bin/sh
# Build Psinet's Invite UI in a private copy of the prepared page tree
# (tools/page-member.py). The application uses the pin's shared TypeScript,
# Vite settings and CommonApi. The output is the uncompressed site root. The
# package adds plugins and CSP.
set -eu
[ "$#" -ge 1 ] && [ "$#" -le 2 ] || {
    echo "usage: invite-page.sh <new-output-directory> [prepared-page-tree]" >&2
    exit 1
}
here=$(CDPATH= cd "$(dirname "$0")" && pwd -P)
if [ "$#" = 1 ]; then
    sh "$here/page-tree.sh" check
fi
exec python3 -I "$here/page-member.py" "$here/../invite/ui" packages/user/Invite/ui "$1" \
    ${2:+--pages "$2"} --needs index.html --needs _immutable.txt --needs accept.js --needs accept.css \
    -- sh -c '$PSINET_RUN yarn build && $PSINET_RUN yarn test'

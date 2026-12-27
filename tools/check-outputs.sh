#!/bin/sh
# Holds a folder of built outputs to psibase.lock.
#
#   tools/check-outputs.sh <folder> [<lock file>]
#
# REFUSES the folder (exit 1) unless every file the lock names is in it with
# the sha256 the lock gives, and says which file is missing or differs.
# A file the lock names with no hash (the node program and the `psibase`
# tool, today) must be there; it is said to be NOT held to a hash.
# Files of the folder that the lock does not name are counted, not read.
# Reads only. Exit 2: the check could not be made.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
folder=${1:?usage: check-outputs.sh <folder> [<lock file>]}
lock=${2:-$here/../psibase.lock}
[ -d "$folder" ] || { echo "check-outputs: no folder at $folder" >&2; exit 2; }
[ -f "$lock" ] || { echo "check-outputs: no lock file at $lock" >&2; exit 2; }

case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) machine=macos-arm64 ;;
    Linux-x86_64) machine=linux-x86_64 ;;
    *) echo "check-outputs: the lock has no table for $(uname -s)-$(uname -m)" >&2; exit 2 ;;
esac
if command -v sha256sum > /dev/null 2>&1; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi
value() { # value <table> <key>: a plain "key = "text"" line of the lock
    awk -v t="[$1]" -v k="$2" '
        /^\[/ { in_t = ($0 == t) }
        in_t && $1 == k && $2 == "=" { split($0, a, "\""); print a[2]; exit }' "$lock"
}
pin=$(value pin commit)
built=$(value built commit)
[ -n "$pin" ] && [ -n "$built" ] || {
    echo "check-outputs: $lock names no pin or no built commit" >&2; exit 2; }

# The lock's files, one a line: <path in the folder> <tab> <sha256 or nothing>.
# A table [programs.<machine>] is read for this machine only.
list=$(awk -v own="programs.$machine" '
    /^\[/ { t = $0; gsub(/[\[\]]/, "", t); dir = ""
            use = (t !~ /^programs\./ || t == own); next }
    /^folder *= *"/ { split($0, a, "\""); dir = a[2]; next }
    /^"/ && use { split($0, a, "\""); print dir "/" a[2] "\t" a[4] }' "$lock")
[ -n "$list" ] || { echo "check-outputs: $lock names no file" >&2; exit 2; }

tab=$(printf '\t')
held=0; unheld=0; bad=0
while IFS="$tab" read -r path want; do
    if [ ! -f "$folder/$path" ]; then
        echo "MISSING   $path"; bad=$((bad + 1))
    elif [ -z "$want" ]; then
        echo "NO HASH   $path  (there; the lock gives no hash to hold it to)"
        unheld=$((unheld + 1))
    else
        got=$(sum "$folder/$path")
        if [ "$got" = "$want" ]; then
            held=$((held + 1))
        else
            echo "DIFFERS   $path"
            echo "          the lock says   $want"
            echo "          the folder has  $got"
            bad=$((bad + 1))
        fi
    fi
done <<EOF
$list
EOF

# What is in the lock's folders and not in the lock.
extra=0
names=$(echo "$list" | cut -f1)
for dir in $(awk '/^folder *= *"/ { split($0, a, "\""); print a[2] }' "$lock" | sort -u); do
    [ -d "$folder/$dir" ] || continue
    for f in "$folder/$dir"/*; do
        [ -f "$f" ] || continue
        echo "$names" | grep -Fxq "$dir/$(basename "$f")" || extra=$((extra + 1))
    done
done

echo "check-outputs: the lock's hashes are of psibase $built"
[ "$built" = "$pin" ] || echo "check-outputs: THAT IS NOT THE PIN ($pin)"
[ "$extra" -eq 0 ] ||
    echo "check-outputs: $extra files beside them are not named by the lock (not read)"
if [ "$bad" -ne 0 ]; then
    echo "check-outputs: REFUSED: $bad missing or differing, $held as the lock says"
    exit 1
fi
echo "check-outputs: ok: $held files as the lock says, $unheld there with no hash to hold them to"

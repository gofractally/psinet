#!/bin/sh
# Checks a cache folder against its own manifest.
#
#   tools/check-outputs.sh [--official] [<cache folder> [<lock file>]]
#
# Without a folder: the cache of the pin, out/cache/<the pin of psibase.lock>.
#
# REFUSES the folder (exit 1) unless it holds a manifest (MANIFEST, written by
# tools/build.sh) and every file the manifest lists is in it with the sha256
# the manifest gives; it says which file is missing or differs. A file of the
# folder that the manifest does not list is named, and not read.
# It also says which parts the manifest records: a cache with one part, or
# without one of the three programs, is as its manifest says, and is not
# whole.
#
# A cache of an EDITED tree (out/cache/edited, made by `build.sh --edited`)
# is checked the same way, and said to be one. It is never an official set.
#
# THE OFFICIAL SET. When psibase.lock records an official set of the cache's
# commit (the tables [official...], described in the lock), each file of the
# cache is compared with it and the count is said. A development build has
# other bytes and is NOT refused for that. With --official it is: the folder
# is refused unless every file the lock records is in it with that sha256.
# When the lock records no official set, nothing is compared, and --official
# is refused.
#
# Reads only. Exit 2: the check could not be made.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
official=0
if [ "${1:-}" = --official ]; then
    official=1
    shift
fi
lock=${2:-$top/psibase.lock}
[ -f "$lock" ] || { echo "check-outputs: no lock file at $lock" >&2; exit 2; }
value() { # <table> <key>: a plain `key = "text"` line of the lock
    awk -v t="[$1]" -v k="$2" '
        /^\[/ { in_t = ($0 == t) }
        in_t && $1 == k && $2 == "=" { split($0, a, "\""); print a[2]; exit }' "$lock"
}
folder=${1:-$top/out/cache/$(value pin commit)}
[ -d "$folder" ] || { echo "check-outputs: no folder at $folder" >&2; exit 2; }
folder=$(cd "$folder" && pwd -P)
manifest=$folder/MANIFEST
[ -f "$manifest" ] || {
    echo "check-outputs: REFUSED: $folder has no MANIFEST: tools/build.sh did not make it"
    exit 1
}
if command -v sha256sum > /dev/null 2>&1; then
    sum() { sha256sum "$1" | cut -d' ' -f1; }
else
    sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi

commit=$(awk '$1 == "commit" { print $2; exit }' "$manifest")
[ -n "$commit" ] || { echo "check-outputs: REFUSED: $manifest names no commit"; exit 1; }
echo "check-outputs: $folder"
edited=0
! grep -q '^EDITED ' "$manifest" || edited=1
if [ "$edited" = 1 ]; then
    differs=$(awk '$1 == "differs" { print $2; exit }' "$manifest")
    echo "check-outputs: an EDITED tree: psibase/ as it stood at $commit," \
        "where $differs files differ from that commit"
else
    echo "check-outputs: psibase $commit"
fi
case $(basename "$folder") in
    *[!0-9a-f]*) ;;
    "$commit")
        [ "$edited" = 0 ] || {
            echo "check-outputs: REFUSED: the cache of an edited tree, in a commit's folder"
            exit 1
        } ;;
    *) echo "check-outputs: REFUSED: the folder's name is another commit than its manifest's"
        exit 1 ;;
esac
whole=1
for part in programs packages; do
    line=$(awk -v p="$part" '$1 == p { sub(/^[^ ]+ /, ""); print; exit }' "$manifest")
    [ -n "$line" ] || whole=0
    if [ "$part" = programs ] && [ -n "$line" ]; then
        lacks=
        for program in rust/rust-node-target/release/psinode-rs rust/release/psibase \
                rust/release/psicl; do
            awk -v f="$program" '$1 == "sha256" && $3 == f { found = 1 }
                END { exit !found }' "$manifest" || lacks="$lacks ${program##*/}"
        done
        [ -z "$lacks" ] || {
            line="LACKS$lacks: $line"
            whole=0
        }
    fi
    echo "check-outputs:   $part: ${line:-NOT THERE}"
done

# The manifest's files, one a line: <sha256> <path in the folder>.
list=$(awk '$1 == "sha256" { print $2, $3 }' "$manifest")
[ -n "$list" ] || { echo "check-outputs: REFUSED: $manifest lists no file"; exit 1; }
held=0
bad=0
while read -r want path; do
    if [ ! -f "$folder/$path" ]; then
        echo "MISSING   $path"
        bad=$((bad + 1))
    else
        got=$(sum "$folder/$path")
        if [ "$got" = "$want" ]; then
            held=$((held + 1))
        else
            echo "DIFFERS   $path"
            echo "          the manifest says  $want"
            echo "          the folder has     $got"
            bad=$((bad + 1))
        fi
    fi
done <<EOF
$list
EOF

# What is in the cache's two folders and not in the manifest.
extra=0
for f in $(cd "$folder" && for d in rust share; do [ ! -d "$d" ] || find "$d" -type f; done); do
    echo "$list" | cut -d' ' -f2 | grep -Fxq "$f" || {
        echo "NOT LISTED   $f  (not read)"
        extra=$((extra + 1))
    }
done

if [ "$bad" -ne 0 ]; then
    echo "check-outputs: REFUSED: $bad missing or differing, $held as the manifest says"
    exit 1
fi
note=
[ "$extra" -eq 0 ] || note=", $extra beside them not listed"
[ "$whole" -eq 1 ] || note="$note; the cache is NOT WHOLE"
echo "check-outputs: ok: $held files as the manifest says$note"

# ---- the official set, when the lock records one --------------------------

if [ "$edited" = 1 ]; then
    echo "check-outputs: an edited tree is never an official set: nothing is compared with one"
    [ "$official" -eq 0 ] || { echo "check-outputs: REFUSED: --official"; exit 1; }
    exit 0
fi
recorded=$(value official commit)
if [ -z "$recorded" ]; then
    echo "check-outputs: the lock records no official set: nothing is compared with one"
    [ "$official" -eq 0 ] || {
        echo "check-outputs: REFUSED: --official, and there is no official set to hold it to"
        exit 1
    }
    exit 0
fi
if [ "$recorded" != "$commit" ]; then
    echo "check-outputs: the lock's official set is of $recorded, another commit: not compared"
    [ "$official" -eq 0 ] || { echo "check-outputs: REFUSED: --official"; exit 1; }
    exit 0
fi
# The lock's files, one a line: <sha256> <path>. Each table [official.<name>]
# has a `folder` and lines `"<file>" = "<sha256>"`.
records=$(awk '
    /^\[/ { t = $0; gsub(/[\[\]]/, "", t); use = (t ~ /^official\./); dir = ""; next }
    use && /^folder *= *"/ { split($0, a, "\""); dir = a[2]; next }
    use && /^"/ { split($0, a, "\""); print a[4], dir "/" a[2] }' "$lock")
[ -n "$records" ] || { echo "check-outputs: the lock's official set names no file" >&2; exit 2; }
same=0
other=0
while read -r want path; do
    got=$(echo "$list" | awk -v p="$path" '$2 == p { print $1; exit }')
    if [ "$got" = "$want" ]; then
        same=$((same + 1))
    else
        other=$((other + 1))
        [ "$official" -eq 0 ] || echo "NOT THE OFFICIAL FILE   $path"
    fi
done <<EOF
$records
EOF
echo "check-outputs: of the official set's files, $same are in the cache byte for byte," \
    "$other are not"
if [ "$other" -ne 0 ]; then
    [ "$official" -eq 0 ] || {
        echo "check-outputs: REFUSED: this is not the official set"
        exit 1
    }
    echo "check-outputs: so this is a development build, which is not refused for that"
fi

#!/bin/sh
# Fetches the files psinet.lock names, and checks each before it is used.
#
#   tools/fetch.sh             every file of psinet.lock that is for this machine
#   tools/fetch.sh <name>...   the files of those names
#
# A file is downloaded to out/fetched/<name>.part. Its length and then its
# sha256 are compared with what psinet.lock says, and only a file that is
# the one named there is moved to out/fetched/<name>. An archive with an
# `unpack` line is then unpacked into out/<unpack>/, a folder of its own
# that this script makes new and puts nothing else in. A file that is not
# the one named is left as <name>.part and is never unpacked.
#
# A file that is already at out/fetched/<name> is not fetched again: its
# length and sha256 are checked again. Check the extracted CLI as well.
# An archive that is unpacked already is not unpacked again: every path it
# names must still be in out/<unpack>/, folders too, or this script stops.
#
# Nothing is installed on the machine and nothing is run: what a fetched
# file holds is another party's, and this script only keeps it.
# It needs curl, tar and a sha256 tool (shasum or sha256sum).
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
lock=$top/psinet.lock
kept=$top/out/fetched
say() { echo "fetch: $*"; }
refuse() { echo "fetch: REFUSED: $*" >&2; exit 1; }
have() { command -v "$1" > /dev/null 2>&1; }

[ -f "$lock" ] || refuse "there is no $lock"
have curl || refuse "the tool 'curl' is not on PATH (it downloads)"
have tar || refuse "the tool 'tar' is not on PATH (it unpacks)"
if have shasum; then
    sum() { shasum -a 256 "$1" | awk '{ print $1 }'; }
elif have sha256sum; then
    sum() { sha256sum "$1" | awk '{ print $1 }'; }
else
    refuse "no sha256 tool on PATH (shasum or sha256sum)"
fi
case "$(uname -s) $(uname -m)" in
    "Darwin arm64") machine=macos-arm64 ;;
    "Linux x86_64") machine=linux-x86_64 ;;
    "Linux aarch64") machine=linux-arm64 ;;
    *) machine=other ;;
esac

# The tables of psinet.lock, a line each: name, url, sha256, bytes, host,
# unpack ("-" where a table has no such line). No value holds a space.
tables() {
    awk '
        function out() {
            if (name != "") print name, url, sha, bytes, host, (unpack == "" ? "-" : unpack)
            name = url = sha = bytes = host = unpack = ""
        }
        /^\[\[file\]\]/ { out(); next }
        /^[a-z0-9]+ *= */ {
            key = $1
            value = $0
            sub(/^[a-z0-9]+ *= */, "", value)
            gsub(/"/, "", value)
            if (key == "name") name = value
            if (key == "url") url = value
            if (key == "sha256") sha = value
            if (key == "bytes") bytes = value
            if (key == "host") host = value
            if (key == "unpack") unpack = value
        }
        END { out() }' "$lock"
}

wanted() { # <name>: asked for on the command line, or nothing was asked for
    [ "$asked" = "" ] && return 0
    for one in $asked; do
        [ "$one" = "$1" ] && return 0
    done
    return 1
}

# The paths of a listing on stdin that <folder> does not hold: how many, and
# the first. A clean-up of a temporary place removes the empty folders of an
# unpacked tree and leaves its files: a compiler then finds no header where
# a folder was. A name with a backslash is the listing's own spelling of
# another character and is not judged.
gone() { # <folder>
    count=0
    first=
    while IFS= read -r member; do
        case $member in
            "" | *\\*) continue ;;
        esac
        if [ -e "$1/$member" ] || [ -L "$1/$member" ]; then
            continue
        fi
        count=$((count + 1))
        [ -n "$first" ] || first=$member
    done
    echo "$count $first"
}

asked="$*"
found=0
while read -r name url sha bytes host unpack; do
    [ -n "$name" ] || continue
    wanted "$name" || continue
    found=$((found + 1))
    case $name in
        /* | *..*) refuse "psinet.lock names a file '$name': a name is a path under out/fetched" ;;
    esac
    case $unpack in
        /* | *..*) refuse "psinet.lock unpacks $name into '$unpack': it is a path under out/" ;;
    esac
    case $sha in
        *[!0-9a-f]* | "") refuse "psinet.lock gives no sha256 for $name" ;;
    esac
    [ ${#sha} -eq 64 ] || refuse "the sha256 psinet.lock gives for $name is not 64 digits"
    if [ "$host" != any ] && [ "$host" != "$machine" ]; then
        if [ "$asked" = "" ]; then
            say "$name is for $host; this machine is $machine: left out"
            continue
        fi
        refuse "$name is for $host; this machine is $machine"
    fi
    file=$kept/$name
    mkdir -p "$(dirname "$file")" || refuse "cannot make $(dirname "$file")"
    if [ -f "$file" ]; then
        length=$(wc -c < "$file" | tr -d ' ')
        [ "$length" = "$bytes" ] || refuse "$file is $length bytes, psinet.lock says $bytes"
        is=$(sum "$file")
        [ "$is" = "$sha" ] ||
            refuse "$file has changed: its sha256 is $is, psinet.lock says $sha"
        say "$name is here and is the file psinet.lock names"
    else
        say "$name: downloading $url"
        curl -sS -L -f --max-time 1800 -o "$file.part" "$url" ||
            refuse "$name was not downloaded from $url"
        length=$(wc -c < "$file.part" | tr -d ' ')
        [ "$length" = "$bytes" ] ||
            refuse "$file.part is $length bytes, psinet.lock says $bytes: not used"
        is=$(sum "$file.part")
        [ "$is" = "$sha" ] ||
            refuse "the sha256 of $file.part is $is, psinet.lock says $sha: not used"
        mv "$file.part" "$file" || refuse "cannot move $file.part to $file"
        say "$name: $bytes bytes, sha256 $sha: the file psinet.lock names"
    fi
    [ "$unpack" != - ] || continue
    into=$top/out/$unpack
    if [ -d "$into" ]; then
        # The archive digest alone cannot establish which program a previous
        # extraction left on disk. Never run an unverified cached executable.
        case "$name" in
            psidk-*.tar.gz)
                [ ! -L "$into" ] && [ ! -L "$into/psidk" ] && [ -x "$into/psidk" ] &&
                    tar -xOf "$file" psidk | cmp -s - "$into/psidk" ||
                    refuse "cached executable does not match $name in out/$unpack"
                ;;
        esac
        listing=$(tar -tf "$file") || refuse "$file could not be listed"
        missing=$(printf '%s\n' "$listing" | gone "$into")
        case $missing in
            "0 "*) ;;
            *) refuse "out/$unpack no longer holds ${missing%% *} of the paths $name names" \
                "(the first: ${missing#* }). Something has removed them since it was" \
                "unpacked; a clean-up of a temporary place removes empty folders." \
                "Remove out/$unpack and run this again" ;;
        esac
        say "$name is unpacked already in out/$unpack"
        continue
    fi
    [ ! -e "$into.part" ] ||
        refuse "$into.part is there: an earlier unpacking did not finish. Look at it," \
            "remove it, and run this again"
    mkdir -p "$into.part" || refuse "cannot make $into.part"
    tar -xf "$file" -C "$into.part" || refuse "$file could not be unpacked into $into.part"
    mv "$into.part" "$into" || refuse "cannot move $into.part to $into"
    say "$name: unpacked into out/$unpack"
done << END_OF_TABLES
$(tables)
END_OF_TABLES
[ "$found" -gt 0 ] || refuse "psinet.lock names no file${asked:+ called: $asked}"

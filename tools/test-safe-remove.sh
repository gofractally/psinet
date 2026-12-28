#!/bin/sh
# Tries the one removal psinet's scripts have, safe_remove, with no chain, no
# build and no network: on made-up folders and files in a scratch folder of
# its own below out/. And it holds every script of tools/ to that function.
#
#   tools/test-safe-remove.sh
#
# 1. THE SAME TEXT. A script of tools/ that removes anything holds the block
#    between the lines "safe_remove: begin" and "safe_remove: end". The block
#    of each must be, byte for byte, the block of this file.
# 2. NO OTHER REMOVAL. Outside that block no script of tools/ calls rm, and
#    none sets a trap. (A call of rmdir, which takes an empty folder only,
#    is shown.)
# 3. WHAT IS REFUSED. While these cases are tried, `rm` is not the system's:
#    it is a function of this file that only notes that it was called. A
#    mistake in safe_remove could therefore remove nothing here, and the
#    note must stay empty.
# 4. WHAT IS TAKEN, with the system's rm: a folder and a file this run made.
#
# A line for each case, "ok" or "WRONG"; the exit status is 0 only when no
# line says WRONG. The scratch folder, out/tmp/test-safe-remove.<number of
# the run>, is removed at the end by safe_remove itself.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
# --- safe_remove: begin ------------------------------------------------------
# THE ONLY REMOVAL IN THIS SCRIPT. The same text, line for line, is in every
# script of tools/ that removes anything (psinet's scripts read no file of
# shell text, so each holds its own); tools/test-safe-remove.sh tries it and
# holds the scripts to that.
#   safe_remove folder <path> <last name>    a folder and all that is in it
#   safe_remove file <path> <last name>      one plain file
# It removes only what lies below out/ of the psinet this script is part of.
# The path must be whole (from /, no ".." in it), must not be a link, must
# be of the kind said and have the last name said; and the path the system
# resolves it to must be the path as it was given (so no link is on the
# way) and must begin with $safe_remove_below/. That is the folder out/
# beside this script's own folder, worked out when the script started and
# then fixed (readonly): no argument, no setting of the caller and no later
# line can name another. Anything else is refused: status 1, and nothing is
# removed.
safe_remove_below=$(CDPATH= cd "$(dirname "$0")/.." && pwd -P)/out
readonly safe_remove_below
safe_remove_refused() {
    echo "safe_remove: REFUSED, nothing removed: $*" >&2
    return 1
}
safe_remove() {
    safe_remove_kind=${1:-}
    safe_remove_path=${2:-}
    safe_remove_last=${3:-}
    case $safe_remove_below in
        /?*/out) ;;
        *) safe_remove_refused "this script does not know where psinet's out/ is" ||
            return 1 ;;
    esac
    [ -f "${safe_remove_below%/out}/psibase.lock" ] ||
        safe_remove_refused "${safe_remove_below%/out} is not the top of a psinet" ||
        return 1
    [ -n "$safe_remove_path" ] || safe_remove_refused "no path was given" || return 1
    [ -n "$safe_remove_last" ] ||
        safe_remove_refused "no last name was given for $safe_remove_path" || return 1
    case $safe_remove_path in
        /*) ;;
        *) safe_remove_refused "$safe_remove_path is not a path from /" || return 1 ;;
    esac
    case /$safe_remove_path/ in
        */../*) safe_remove_refused "$safe_remove_path holds '..'" || return 1 ;;
    esac
    [ ! -L "$safe_remove_path" ] ||
        safe_remove_refused "$safe_remove_path is a link" || return 1
    [ "$(basename "$safe_remove_path")" = "$safe_remove_last" ] ||
        safe_remove_refused "the last name of $safe_remove_path is not" \
            "$safe_remove_last" || return 1
    case $safe_remove_kind in
        folder)
            [ -d "$safe_remove_path" ] ||
                safe_remove_refused "$safe_remove_path is not a folder" || return 1
            safe_remove_is=$(CDPATH= cd "$safe_remove_path" 2> /dev/null && pwd -P) ||
                safe_remove_refused "$safe_remove_path could not be entered" || return 1 ;;
        file)
            [ -f "$safe_remove_path" ] ||
                safe_remove_refused "$safe_remove_path is not a plain file" || return 1
            safe_remove_is=$(CDPATH= cd "$(dirname "$safe_remove_path")" 2> /dev/null &&
                pwd -P) ||
                safe_remove_refused "the folder of $safe_remove_path could not be" \
                    "entered" || return 1
            safe_remove_is=$safe_remove_is/$safe_remove_last ;;
        *) safe_remove_refused "'$safe_remove_kind' is neither folder nor file" ||
            return 1 ;;
    esac
    case $safe_remove_is in
        "$safe_remove_below"/?*) ;;
        *) safe_remove_refused "$safe_remove_path is $safe_remove_is, which is not" \
            "below $safe_remove_below/" || return 1 ;;
    esac
    [ "$safe_remove_is" = "$safe_remove_path" ] ||
        safe_remove_refused "$safe_remove_path is $safe_remove_is when resolved: a" \
            "link is on the way, or the path is not written plainly" || return 1
    case $safe_remove_kind in
        folder) rm -r "$safe_remove_is" ;;
        file) rm "$safe_remove_is" ;;
    esac
}
# --- safe_remove: end --------------------------------------------------------

test_wrong=0
# Each line is shown with the two long beginnings of this machine left out.
test_show() { sed -e "s|$top|<psinet>|g" -e "s|$HOME|<home>|g"; }
test_ok() { echo "ok     $*" | test_show; }
test_bad() {
    echo "WRONG  $*" | test_show
    test_wrong=$((test_wrong + 1))
}

# ---- 1. the same text -------------------------------------------------------

test_block_of() { # <script>: its block, the two marker lines with it
    awk '/^# --- safe_remove: begin/ { on = 1 }
        on { print }
        /^# --- safe_remove: end/ { on = 0 }' "$1"
}
test_block_here=$(test_block_of "$here/test-safe-remove.sh")
[ -n "$test_block_here" ] || test_bad "this file holds no safe_remove block"
echo "1. the same text"
for test_script in "$here"/*.sh; do
    test_script_name=$(basename "$test_script")
    if grep -q '^# --- safe_remove: begin' "$test_script"; then
        if [ "$(test_block_of "$test_script")" = "$test_block_here" ]; then
            test_ok "$test_script_name holds the block, byte for byte the one of this file"
        else
            test_bad "$test_script_name holds a block that is NOT the one of this file"
        fi
    else
        echo "       $test_script_name holds no block"
    fi
done

# ---- 2. no other removal ----------------------------------------------------

test_outside() { # <script>: "<line number>: <line>" of each line outside the block
    awk '/^# --- safe_remove: begin/ { on = 1 }
        !on && $0 !~ /^[ \t]*#/ { print FNR ": " $0 }
        /^# --- safe_remove: end/ { on = 0 }' "$1"
}
echo "2. no other removal"
for test_script in "$here"/*.sh; do
    test_script_name=$(basename "$test_script")
    test_found=$(test_outside "$test_script" |
        grep -E '(^|[^A-Za-z0-9_./-])(rm|unlink|trap)([[:space:]]|$)')
    if [ -z "$test_found" ]; then
        test_ok "$test_script_name: outside the block no removal, and no trap"
    else
        test_bad "$test_script_name removes outside the block, or sets a trap:"
        echo "$test_found" | sed 's/^/           /'
    fi
    test_outside "$test_script" | grep -E '(^|[^A-Za-z0-9_./-])rmdir([[:space:]]|$)' |
        sed "s/^/       $test_script_name (rmdir, an empty folder only) line /"
done

# ---- the made-up folders and files ------------------------------------------

test_scratch=$top/out/tmp/test-safe-remove.$$
test_rm_calls=$test_scratch/rm-was-called
[ ! -e "$test_scratch" ] || { echo "$test_scratch is there already" >&2; exit 1; }
mkdir -p "$test_scratch/real/inside" "$test_scratch/real2/sub" || exit 1
echo kept > "$test_scratch/real/inside/a-file"
echo kept > "$test_scratch/real2/keep"
echo kept > "$test_scratch/plain"
ln -s "$top/tools" "$test_scratch/link-outside" || exit 1
ln -s "$test_scratch/real2" "$test_scratch/link-inside" || exit 1
ln -s "$top" "$test_scratch/via-outside" || exit 1
ln -s "$test_scratch/real2" "$test_scratch/via-inside" || exit 1
ln -s "$test_scratch/plain" "$test_scratch/link-to-file" || exit 1
ln -s "$top/README.md" "$test_scratch/file-link-outside" || exit 1
# A made-up chain's folder, as tools/boot.sh names one, with a file named as
# a node's config is (the line in it is made up: no key), and a link to the
# folder above it.
mkdir -p "$test_scratch/chain/psinet-first/db" || exit 1
echo "made-up = yes" > "$test_scratch/chain/psinet-first/config"
echo kept > "$test_scratch/chain/psinet-first/db/a-file"
ln -s "$test_scratch/chain" "$test_scratch/chain-link" || exit 1

# ---- 3. what is refused -----------------------------------------------------

test_refused() { # <what> <the arguments of safe_remove...>
    test_what=$1
    shift
    test_said=$(safe_remove "$@" 2>&1)
    test_status=$?
    if [ "$test_status" = 1 ] && [ ! -s "$test_rm_calls" ]; then
        echo "ok     refused: $test_what"
        echo "           ${test_said#safe_remove: REFUSED, nothing removed: }"
    else
        echo "WRONG  NOT REFUSED: $test_what (status $test_status; it said: $test_said)"
    fi
}
echo "3. what is refused (the removal command is a stand-in here: it must not be called)"
test_lines=$(
    rm() { echo "$*" >> "$test_rm_calls"; }
    cd "$test_scratch" || exit 1
    test_refused "a folder: an empty value" folder "" some-name
    test_refused "a folder: /" folder / /
    test_refused "a folder: the home folder" folder "$HOME" "$(basename "$HOME")"
    test_refused "a folder: the top of psinet" folder "$top" "$(basename "$top")"
    test_refused "a folder: out/ itself" folder "$top/out" out
    test_refused "a folder: tools/, a real folder outside out/" folder "$top/tools" tools
    test_refused "a folder: a path with .." folder "$test_scratch/real/../real" real
    test_refused "a folder: a link that points outside out/" folder \
        "$test_scratch/link-outside" link-outside
    test_refused "a folder: a link that points inside out/" folder \
        "$test_scratch/link-inside" link-inside
    test_refused "a folder: a real folder outside, reached through a link" folder \
        "$test_scratch/via-outside/tools" tools
    test_refused "a folder: a real folder inside, reached through a link" folder \
        "$test_scratch/via-inside/sub" sub
    test_refused "a folder: another last name than the one said" folder \
        "$test_scratch/real" real2
    test_refused "a folder: no last name said" folder "$test_scratch/real"
    test_refused "a folder: a path that does not begin at /" folder real real
    test_refused "a folder: the path written with a / at its end" folder \
        "$test_scratch/real/" real
    test_refused "a folder: a plain file is there" folder "$test_scratch/plain" plain
    test_refused "a folder: nothing is there" folder "$test_scratch/absent" absent
    test_refused "a folder: a made-up chain's folder, reached through a link" folder \
        "$test_scratch/chain-link/psinet-first" psinet-first
    test_refused "a kind that is neither folder nor file" tree "$test_scratch/real" real
    test_refused "a file: an empty value" file "" some-name
    test_refused "a file: a real file outside out/" file "$top/README.md" README.md
    test_refused "a file: a link to a file inside out/" file \
        "$test_scratch/link-to-file" link-to-file
    test_refused "a file: a link to a file outside out/" file \
        "$test_scratch/file-link-outside" file-link-outside
    test_refused "a file: a real file inside, reached through a link" file \
        "$test_scratch/via-inside/keep" keep
    test_refused "a file: a folder is there" file "$test_scratch/real" real
    test_refused "a file: another last name than the one said" file \
        "$test_scratch/plain" plane
)
echo "$test_lines" | test_show
test_wrong=$((test_wrong + $(echo "$test_lines" | grep -c '^WRONG')))
if [ -e "$test_rm_calls" ]; then
    test_bad "THE STAND-IN WAS CALLED in a case that had to be refused:" \
        "$(cat "$test_rm_calls")"
else
    test_ok "the stand-in for the removal command was not called once in those cases"
fi
if (safe_remove_below=/) 2> /dev/null; then
    test_bad "a later line could set safe_remove_below"
else
    test_ok "refused by the shell: a later line that sets safe_remove_below"
fi
for test_kept in "$test_scratch/real/inside/a-file" "$test_scratch/real2/keep" \
        "$test_scratch/real2/sub" "$test_scratch/plain" "$top/tools/test-safe-remove.sh" \
        "$test_scratch/chain/psinet-first/config" "$test_scratch/chain/psinet-first/db/a-file" \
        "$top/README.md" "$top/psibase.lock"; do
    [ -e "$test_kept" ] || test_bad "$test_kept IS GONE"
done
test_ok "everything those cases named is still there"

# ---- 4. what is taken -------------------------------------------------------

echo "4. what is taken (with the system's rm)"
if safe_remove folder "$test_scratch/real" real && [ ! -e "$test_scratch/real" ]; then
    test_ok "taken: a real folder this run made, with a folder and a file in it"
else
    test_bad "a real folder this run made was NOT removed"
fi
if safe_remove file "$test_scratch/plain" plain && [ ! -e "$test_scratch/plain" ]; then
    test_ok "taken: a plain file this run made"
else
    test_bad "a plain file this run made was NOT removed"
fi
if safe_remove folder "$test_scratch/chain/psinet-first" psinet-first &&
        [ ! -e "$test_scratch/chain/psinet-first" ] && [ -d "$test_scratch/chain" ]; then
    test_ok "taken whole: a made-up chain's folder, with a config file and a folder in it"
else
    test_bad "a made-up chain's folder was NOT removed whole, or the folder above it is gone"
fi
[ -e "$test_scratch/real2/keep" ] && [ -L "$test_scratch/link-to-file" ] ||
    test_bad "something beside what was named is gone from the scratch folder"
# The scratch folder itself. It holds links to tools/, to the top of psinet
# and to README.md: rm takes the links and never what they point to.
if safe_remove folder "$test_scratch" "test-safe-remove.$$" && [ ! -e "$test_scratch" ]; then
    test_ok "taken: the scratch folder of this run (it held seven links)"
else
    test_bad "the scratch folder of this run was NOT removed: $test_scratch"
fi
for test_kept in "$top/tools/test-safe-remove.sh" "$top/tools/boot.sh" "$top/README.md" \
        "$top/psibase.lock" "$top/out"; do
    [ -e "$test_kept" ] || test_bad "$test_kept IS GONE"
done
test_ok "what the links pointed to is still there: tools/, README.md, the top of psinet"

if [ "$test_wrong" -eq 0 ]; then
    echo "test-safe-remove: every case is as it should be"
else
    echo "test-safe-remove: $test_wrong WRONG"
    exit 1
fi

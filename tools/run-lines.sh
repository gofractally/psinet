#!/bin/sh
# Runs a file of lines, from the top of psinet: reads a line, shows it,
# runs it, and stops at the first that fails.
#
#   tools/run-lines.sh [<file>]      (default: out/deploy.lines)
#
# There is no logic here and none in a line. A line is a program and its
# arguments with spaces between them; it is run as it stands, by no shell:
# a quote, a `$`, a `*`, a `;` or a `|` in a line is an argument like any
# other and does nothing. What a line prints is shown as it comes. The
# exit status is 1 when a line failed, and the lines after it are not run.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
top=$(cd "$here/.." && pwd -P)
file=${1:-$top/out/deploy.lines}
case $file in
    /*) ;;
    *) file=$PWD/$file ;;
esac
[ -f "$file" ] || { echo "run-lines: there is no $file" >&2; exit 1; }
cd "$top" || exit 1
set -f
number=0
while IFS= read -r line <&3; do
    number=$((number + 1))
    echo "line $number: $line"
    $line || {
        echo "run-lines: line $number FAILED; the lines after it were not run" >&2
        exit 1
    }
done 3< "$file"
echo "run-lines: $number lines ran, none failed"

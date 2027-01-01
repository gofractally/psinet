#!/usr/bin/env python3
# Runs one command with a limit on how long it may take.
#
#   python3 -I tools/limit.py <seconds> <command> [<argument>...]
#
# The command is started in a process group of its own, so that what it
# starts in turn (a compiler, a tester) is ended with it. It ends with the
# command's own exit status. When the command has not ended after
# <seconds>, every process of its group is told to end (and, ten seconds
# later, stopped); this then says so and ends with status 124. A run that
# is itself told to end (ctrl-C, or a signal to end) ends the group the
# same way and ends with status 130.
#
# WHY: a test of a service runs on a test chain, in a tester that has no
# limit of its own: one that does not end would hold a build for ever, and
# the memory it takes with it. tools/package.sh runs a service's tests
# through this.
import os
import signal
import subprocess
import sys


def tell(child, sign):
    """Sends the sign to every process of the command's group; False when none is left to take it."""
    try:
        os.killpg(child.pid, sign)
    except (ProcessLookupError, PermissionError):
        # (No such group any more; or, on macOS, a group of which only processes that have ended are left.)
        return False
    return True


def end(child):
    for sign in (signal.SIGTERM, signal.SIGKILL):
        if not tell(child, sign):
            break
        try:
            child.wait(timeout=10)
        except subprocess.TimeoutExpired:
            continue
        # (The command is gone; what it started and left behind is stopped too.)
        tell(child, signal.SIGKILL)
        break
    child.wait()


def main():
    if len(sys.argv) < 3 or not sys.argv[1].isdigit() or int(sys.argv[1]) < 1:
        sys.exit("usage: limit.py <seconds> <command> [<argument>...]")
    seconds = int(sys.argv[1])
    child = subprocess.Popen(sys.argv[2:], start_new_session=True)

    def told(sign, frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, told)
    try:
        return child.wait(timeout=seconds)
    except subprocess.TimeoutExpired:
        end(child)
        print(f"limit: '{sys.argv[2]}' had not ended after {seconds} s, and was stopped with all it started", file=sys.stderr)
        return 124
    except KeyboardInterrupt:
        end(child)
        return 130


if __name__ == "__main__":
    sys.exit(main())

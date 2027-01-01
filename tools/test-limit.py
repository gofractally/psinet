#!/usr/bin/env python3
# Tries tools/limit.py on commands of its own making.
#
#   python3 -I tools/test-limit.py
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

LIMIT = Path(__file__).resolve().parent/"limit.py"


def limited(seconds, *command):
    return subprocess.run([sys.executable, "-I", str(LIMIT), str(seconds), *command],
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


class Limit(unittest.TestCase):
    def test_a_command_that_ends_gives_its_own_status_and_output(self):
        done = limited(30, sys.executable, "-I", "-c", "import sys; print('said'); sys.exit(7)")
        self.assertEqual((done.returncode, done.stdout, done.stderr), (7, "said\n", ""))

    def test_a_command_that_does_not_end_is_stopped_with_what_it_started(self):
        # The command starts a second process, writes both numbers, and sleeps: neither ends within the limit.
        # (The second holds none of the command's pipes, so a run that left it alive would still come back.)
        with tempfile.TemporaryDirectory() as folder:
            note = Path(folder)/"pids"
            inner = "import time; time.sleep(120)"
            outer = ("import os, subprocess, sys, time; "
                     f"child = subprocess.Popen([sys.executable, '-I', '-c', {inner!r}], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); "
                     f"open({str(note)!r}, 'w').write(f'{{os.getpid()}} {{child.pid}}'); "
                     "time.sleep(120)")
            started = time.monotonic()
            done = limited(2, sys.executable, "-I", "-c", outer)
            took = time.monotonic() - started
            pids = [int(word) for word in note.read_text().split()]
        self.assertEqual(done.returncode, 124)
        self.assertIn("had not ended after 2 s", done.stderr)
        self.assertLess(took, 30)
        self.assertEqual(len(pids), 2)
        # (A process that was stopped is gone once whoever started it has taken note: a moment later.)
        until = time.monotonic() + 10
        while any(alive(pid) for pid in pids) and time.monotonic() < until:
            time.sleep(0.1)
        self.assertEqual([pid for pid in pids if alive(pid)], [])

    def test_a_limit_that_is_no_count_of_seconds_is_refused(self):
        for words in (["0", "true"], ["soon", "true"], ["5"]):
            done = subprocess.run([sys.executable, "-I", str(LIMIT), *words], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            self.assertEqual(done.returncode, 1, words)
            self.assertIn("usage: limit.py", done.stderr)


if __name__ == "__main__":
    unittest.main()

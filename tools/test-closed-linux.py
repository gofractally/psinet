"""The filter of tools/closed-linux.py, run here step by step as the kernel runs it.

No Linux is needed: the filter is thirteen steps of four kinds, and this
follows them over the record the kernel hands a filter (struct seccomp_data).
What it does not show is that the kernel takes the filter and that Landlock
holds the writes: those are shown by a run on Linux.
"""
from pathlib import Path
import runpy
import struct
import unittest

closed = runpy.run_path(str(Path(__file__).with_name("closed-linux.py")))
ALLOW, REFUSE = closed["SECCOMP_ALLOW"], closed["SECCOMP_EPERM"]
LOAD, EQUAL, AT_LEAST, RETURN = (closed[name] for name in ("LOAD", "EQUAL", "AT_LEAST", "RETURN"))


def verdict(steps, arch, number, arguments=()):
    # struct seccomp_data, little-endian: int nr; __u32 arch; __u64 ip; __u64 args[6].
    arguments = list(arguments) + [0] * (6 - len(arguments))
    record = struct.pack("<iIQ6Q", number, arch, 0, *arguments)
    value, at = 0, 0
    for _ in range(len(steps) + 1):
        what, so, otherwise, constant = steps[at]
        if what == LOAD:
            value, = struct.unpack_from("<I", record, constant)
            at += 1
        elif what == EQUAL:
            at += 1 + (so if value == constant else otherwise)
        elif what == AT_LEAST:
            at += 1 + (so if value >= constant else otherwise)
        elif what == RETURN:
            return constant
        else:
            raise AssertionError(f"a step of an unknown kind at {at}")
    raise AssertionError("the filter did not end")


class Filter(unittest.TestCase):
    def test_each_machine(self):
        for machine, (arch, socket, ioctl) in closed["MACHINES"].items():
            steps = closed["filter_steps"](arch, socket, ioctl)
            with self.subTest(machine=machine):
                # What the kernel asks of a filter: every step fits its
                # fields, every jump lands inside, and the last step returns.
                for index, (what, so, otherwise, constant) in enumerate(steps):
                    self.assertIn(what, (LOAD, EQUAL, AT_LEAST, RETURN))
                    self.assertTrue(0 <= so < 256 and 0 <= otherwise < 256 and 0 <= constant < 1 << 32)
                    if what in (EQUAL, AT_LEAST):
                        self.assertLess(index + 1 + max(so, otherwise), len(steps))
                self.assertEqual(steps[-1][0], RETURN)
                struct.pack("=HBBI", *steps[0])

                # No socket by either door, and no call of the 32-bit table.
                self.assertEqual(verdict(steps, arch, socket), REFUSE)
                self.assertEqual(verdict(steps, arch, closed["SYS_IO_URING_SETUP"]), REFUSE)
                self.assertEqual(verdict(steps, arch, closed["X32_SYSCALLS"] + socket), REFUSE)
                # A program of another machine kind is refused every call.
                self.assertEqual(verdict(steps, arch ^ 1, 0), REFUSE)
                # No input pushed into a terminal, whatever is set in the
                # half of the argument the kernel does not read.
                for request in (closed["TIOCSTI"], closed["TIOCLINUX"]):
                    for upper in (0, 1 << 32, 0xFFFFFFFF << 32):
                        self.assertEqual(verdict(steps, arch, ioctl, (0, upper | request, 0)), REFUSE)
                # Every other terminal request is left alone (TCGETS, TIOCGWINSZ),
                # and a request number in another argument refuses nothing.
                for request in (0x5401, 0x5413, 0):
                    self.assertEqual(verdict(steps, arch, ioctl, (0, request, 0)), ALLOW)
                self.assertEqual(verdict(steps, arch, ioctl, (closed["TIOCSTI"], 0, closed["TIOCSTI"])), ALLOW)
                # Every other call goes through, with the request's number as an argument too.
                refused = {socket, closed["SYS_IO_URING_SETUP"]}
                for number in range(0, 600):
                    if number in refused or number == ioctl:
                        continue
                    self.assertEqual(verdict(steps, arch, number, (0, closed["TIOCSTI"], 0)), ALLOW, number)


if __name__ == "__main__":
    unittest.main()

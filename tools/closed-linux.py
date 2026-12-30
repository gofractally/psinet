#!/usr/bin/env python3
# Runs a program on Linux with the network closed and its writes held to the
# folders named: what sandbox-exec does for tools/accounts.sh on macOS.
#
#   python3 -I tools/closed-linux.py <folder>... -- <program> <arguments>...
#
# Landlock refuses every write outside the folders (and /dev/null, /dev/shm).
# seccomp refuses to open a socket of any kind, and to push input into a
# terminal (the program is started from a person's terminal, and what it
# typed there would run with that person's rights, outside all of this).
# Both hold for the program and all it starts, and need no privileges, so
# this also works in a container that allows no namespaces. A machine that
# lacks either is refused: the program is never run without them.
import ctypes
import os
import platform
import struct
import sys

LANDLOCK_CREATE_RULESET, LANDLOCK_ADD_RULE, LANDLOCK_RESTRICT_SELF = 444, 445, 446
LANDLOCK_CREATE_RULESET_VERSION = 1
LANDLOCK_RULE_PATH_BENEATH = 1
# ABI 3 (Linux 6.2) is the first that also refuses to truncate a file.
LANDLOCK_ABI = 3
WRITE_FILE, TRUNCATE = 1 << 1, 1 << 14
# WRITE_FILE, REMOVE_DIR to MAKE_SYM, REFER and TRUNCATE.
WRITES = WRITE_FILE | sum(1 << bit for bit in range(4, 14)) | TRUNCATE

PR_SET_SECCOMP, PR_SET_NO_NEW_PRIVS = 22, 38
SECCOMP_MODE_FILTER = 2
SECCOMP_ALLOW, SECCOMP_EPERM = 0x7FFF0000, 0x00050001
# For each machine: its AUDIT_ARCH and the numbers of its socket and ioctl calls.
MACHINES = {"x86_64": (0xC000003E, 41, 16), "aarch64": (0xC00000B7, 198, 29)}
X32_SYSCALLS = 0x40000000
SYS_IO_URING_SETUP = 425
# The two terminal requests that put input where the terminal's reader takes
# it for typed: TIOCSTI, and TIOCLINUX (a console's paste).
TIOCSTI, TIOCLINUX = 0x5412, 0x541C
# Where the filter reads in what the kernel hands it (struct seccomp_data,
# both machines little-endian): the call's number, the machine, and the low
# half of the call's second argument. The kernel takes an ioctl's request
# from that half alone, so the other half is not compared: a filter that
# compares both lets a request through with anything set in the upper half.
NUMBER, ARCH, SECOND_ARGUMENT = 0, 4, 24
LOAD, EQUAL, AT_LEAST, RETURN = 0x20, 0x15, 0x35, 0x06

libc = ctypes.CDLL(None, use_errno=True)


def refuse(text):
    sys.exit("closed-linux: REFUSED: " + text)


def call(what, result):
    if result < 0:
        refuse(f"{what}: {os.strerror(ctypes.get_errno())}")
    return result


def hold_writes(folders):
    abi = libc.syscall(LANDLOCK_CREATE_RULESET, None, 0, LANDLOCK_CREATE_RULESET_VERSION)
    if abi < LANDLOCK_ABI:
        refuse("this kernel offers no Landlock that holds writes (Linux 6.2 or newer, "
               "with landlock among its security modules)")
    handled = struct.pack("=Q", WRITES)
    rules = call("landlock_create_ruleset",
                 libc.syscall(LANDLOCK_CREATE_RULESET, handled, len(handled), 0))
    for path in folders + ["/dev/null", "/dev/shm"]:
        try:
            place = os.open(path, os.O_PATH | os.O_CLOEXEC)
        except OSError as e:
            refuse(str(e))
        allowed = WRITES if os.path.isdir(path) else WRITE_FILE | TRUNCATE
        call(f"landlock_add_rule {path}",
             libc.syscall(LANDLOCK_ADD_RULE, rules, LANDLOCK_RULE_PATH_BENEATH,
                          struct.pack("=Qi", allowed, place), 0))
        os.close(place)
    call("landlock_restrict_self", libc.syscall(LANDLOCK_RESTRICT_SELF, rules, 0))
    os.close(rules)


def filter_steps(arch, socket, ioctl):
    """The filter, a step a line: (what, where to go if so, if not, the value).
    A place to go is the name of a later step; "next" is the step below."""
    named = [
        ("", LOAD, "next", "next", ARCH),
        ("", EQUAL, "next", "refuse", arch),
        ("", LOAD, "next", "next", NUMBER),
        ("", AT_LEAST, "refuse", "next", X32_SYSCALLS),
        ("", EQUAL, "refuse", "next", socket),
        # io_uring can open a socket without the socket call.
        ("", EQUAL, "refuse", "next", SYS_IO_URING_SETUP),
        ("", EQUAL, "terminal", "next", ioctl),
        ("", RETURN, "next", "next", SECCOMP_ALLOW),
        ("terminal", LOAD, "next", "next", SECOND_ARGUMENT),
        ("", EQUAL, "refuse", "next", TIOCSTI),
        ("", EQUAL, "refuse", "next", TIOCLINUX),
        ("", RETURN, "next", "next", SECCOMP_ALLOW),
        ("refuse", RETURN, "next", "next", SECCOMP_EPERM),
    ]
    at = {name: index for index, (name, *_) in enumerate(named) if name}
    # A jump counts the steps it passes over, and only goes down.
    return [(what, *(0 if to == "next" else at[to] - index - 1 for to in (so, otherwise)), value)
            for index, (_, what, so, otherwise, value) in enumerate(named)]


def close_network(arch, socket, ioctl):
    steps = filter_steps(arch, socket, ioctl)
    code = ctypes.create_string_buffer(b"".join(struct.pack("=HBBI", *s) for s in steps))
    program = struct.pack("@HP", len(steps), ctypes.addressof(code))
    call("seccomp", libc.prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, program, 0, 0))


def main(args):
    if "--" not in args[1:-1]:
        refuse("usage: closed-linux.py <folder>... -- <program> <arguments>...")
    split = args.index("--")
    folders, command = args[:split], args[split + 1:]
    if platform.system() != "Linux" or platform.machine() not in MACHINES:
        refuse(f"this is {platform.system()} {platform.machine()}, not Linux on "
               + " or ".join(MACHINES))
    call("no_new_privs", libc.prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0))
    hold_writes(folders)
    close_network(*MACHINES[platform.machine()])
    try:
        os.execvp(command[0], command)
    except OSError as e:
        refuse(f"{command[0]}: {e.strerror}")


if __name__ == "__main__":
    main(sys.argv[1:])

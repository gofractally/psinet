#!/usr/bin/env python3
"""Run Pit's cross-node test on a new local Playground started with PSINET_HOST=pitnet.localhost."""
import json
import os
from pathlib import Path
import subprocess as sp
import tempfile
import time
import tomllib

root = Path(__file__).resolve().parents[2]
out = root / "out"
pin = tomllib.loads((root / "psibase.lock").read_text())["pin"]["commit"]
cache = out / "cache" / pin / "rust"
cli = cache / "release/psibase"
node = cache / "rust-node-target/release/psinoder"
primary = out / "chain/psinet-first"
hosts = ["pitnet.localhost", "pithub.localhost", "pitwest.localhost"]
paths = [primary / "socket"]
workers = []


def request(i, service, endpoint, method="GET", *, syncing=False, **body):
    args = ["curl", "--unix-socket", paths[i], "-fsS", "--max-time", "15", "-X", method,
            f"http://{service}.{hosts[i]}/{endpoint}"]
    if body:
        args.extend(["-H", "Content-Type: application/json", "--data-binary", json.dumps(body)])
    return sp.check_output(args, stderr=sp.PIPE if syncing else None)


def peers(i, endpoint):
    return json.loads(request(i, "x-peers", endpoint))


def wait_for(condition, message, seconds=30):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        if any(p.poll() is not None for p in workers):
            raise RuntimeError("a follower exited, see its node.log")
        if condition():
            return
        time.sleep(.2)
    raise RuntimeError("timeout waiting for " + message)


def follow(folder, i):
    folder.mkdir(mode=0o700)
    paths.append(folder/"socket")
    # LocalEndpoint dials x-peers.psibase.localhost over the private socket.
    # Keep the distinct browser host as well. Pin the startup services too,
    # before psibase install can see any preinstalled local packages.
    env = dict(os.environ, PSINODE_RS_PREFIX=str(out/"set"))
    with (folder/"node.log").open("wb") as log:
        workers.append(sp.Popen([node, folder, "--p2p", "--host", "psibase.localhost",
                                 "--host", hosts[i], "--listen", paths[i],
                                 "--service-threads", "4", "--insecure-test-mode"],
                                cwd=cache.parent, env=env, stdout=log, stderr=sp.STDOUT))
    wait_for(paths[i].is_socket, "local socket")
    sp.run([cli, "install", "--local", "-y", "--package-source", out/"set/share/psibase/packages",
            "--package-source", out/"roomlink", "XTimer", "XPeers", "XIntro", "ChatRoomLink",
            "-a", "http://" + hosts[i] + "/", "--proxy", "unix:" + str(paths[i])], check=True)
    request(i, "x-http", "identity_gate", "PUT", required=False)
    for service, endpoint in (("x-peers", "channels"), ("x-intro", "streams")):
        request(i, service, endpoint, "PUT", services=["roomlink"])


def synced():
    for i in (1, 2):
        try:
            if request(i, "pit", "desk/pit+1/0/0", syncing=True)[:33] != network:
                return False
        except sp.CalledProcessError:
            return False
    return True


def connected():
    rows = [peers(i,"channels") for i in range(3)]
    return [len(r) for r in rows] == [1,2,1] and all(
        "roomlink" in link["services"] for r in rows for link in r)


if os.environ.get("PSINET_HOST") != hosts[0] or not paths[0].is_socket():
    raise SystemExit("Use a fresh disposable pitnet.localhost Playground")
if peers(0, "peers") or peers(0, "channels"):
    raise SystemExit("The test requires a disconnected development producer")
fuel = int((primary / "psi-token").read_text().strip())
network = request(0, "pit", "desk/pit+1/0/0")[:33]
if len(network) != 33 or network[0] != 54:
    raise SystemExit("no Pit service")
tmp = Path(tempfile.mkdtemp(prefix="pit-", dir="/tmp"))
print("Follower logs in", tmp, flush=True)
try:
    follow(tmp/"middle", 1)
    follow(tmp/"west", 2)
    for i in [1, 0]:
        request(i, "x-peers", "connect", "POST", url=str(paths[i+1]))
    wait_for(connected, "two RoomLink hops")
    wait_for(synced, "replication from the producer", 120)
    print("RoomLink peers [1,2,1], Pit installed at all sites", flush=True)
    env = dict(os.environ, PIT_TEST_FUEL=str(fuel), PIT_TEST_SOCKET=str(paths[0]),
               PATH=str(cli.parent)+os.pathsep+os.environ["PATH"])
    sp.run(["node", "tools/pit/trade.mjs", out/"pit-test", *paths], cwd=root, env=env, check=True)
    sp.run(["node", "apps/pit/tools/chain.mjs"], cwd=root, env=env, check=True)
finally:
    for worker in reversed(workers):
        worker.terminate()
        try:
            worker.wait(10)
        except sp.TimeoutExpired:
            worker.kill()
            worker.wait()

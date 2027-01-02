# XRooms review

Any Home app can join a public room using the common SDK. Chat and Pit are separate clients of that API. XRooms handles introductions inside each psinode. The browsers exchange app data over binary WebRTC channels. The chain records confirmed Chat posts and settled Pit trades. Offers and rosters stay off chain.

## Transport

```mermaid
flowchart LR
  subgraph A["Site A · producer"]
    HA["Home · Chat and Pit frames"] <-->|authenticated WebSocket| IA["XIntro"]
    IA <--> RA["XRooms"] <--> PA["XPeers"]
    TA["XTimer"] --> PA
  end
  subgraph B["Site B · follower"]
    HB["Home · Chat and Pit frames"] <-->|authenticated WebSocket| IB["XIntro"]
    IB <--> RB["XRooms"] <--> PB["XPeers"]
    TB["XTimer"] --> PB
  end
  subgraph C["Site C · follower"]
    HC["Home · Chat and Pit frames"] <-->|authenticated WebSocket| IC["XIntro"]
    IC <--> RC["XRooms"] <--> PC["XPeers"]
    TC["XTimer"] --> PC
  end
  PA <-->|existing node link| PB
  PB <-->|existing node link| PC
  HA <-.->|WebRTC| HC
  HA <-.->|WebRTC| HB
  HB <-.->|WebRTC| HC
```

1. The frame calls `openRoom`. Home supplies the app label, checks the window origin and owns the stream handle. A single authenticated XIntro socket carries both apps' streams.
2. XRooms keeps leases, a bounded neighbor sample and expiring routes in local session storage. XPeers carries topic samples and addressed signaling across the existing node connections. A and C can negotiate through B. Each browser learns up to eight neighbors.
3. WebRTC carries PSSZ inventories containing short IDs, batched requests and binary replies. The SDK handles transport. Each app chooses its payload and admission rules. The routing key grants no authority over an account.
4. A Chat post hint triggers a read of the authenticated plugin when needed. The hint contains only a post ID and timestamp. A sender cannot establish a post by broadcasting a hint. Pit validates signed orders, sets local relay priority and submits a fill through its ordinary chain path. See [Pit settlement](PIT.md).

## One inventory schema

The [PSIO definitions and Rust fixtures](https://github.com/gofractally/psibase/blob/codex/xrooms/packages/local/XRooms/tests/inventory.rs) generate the schema consumed by the [browser SDK](https://github.com/gofractally/psibase/blob/codex/xrooms/packages/user/CommonApi/common/packages/common-lib/src/rooms/inventory.ts). A WebRTC message contains one PSSZ inventory. An advertisement and a request can each contain up to 32 IDs. Replies include the full ID, an optional key for signed lines and the payload. The SDK fits up to 16 ranked replies into the 12 KiB packet budget using actual encoded sizes.

The SDK checks and decodes the reflected inventory once. Its TypeScript reader borrows payload bytes for synchronous use and copies accepted bodies before queueing asynchronous work. The receiver checks the decoded scope against the data channel. Each app still authenticates its own body. The browser test [observes outgoing frames](tools/pit/inventory.ts) and fails on a malformed inventory, wrong channel, unexpected signed-line key or missing phase. Look for the Chat and Pit PSSZ inventory counts in the trading run.

## Review sources

| Branch | Review focus |
| --- | --- |
| [PSIO](https://github.com/gofractally/psio/tree/codex/xrooms/js) | TypeScript validator, checked decoding with borrowed byte fields and 64-bit integer lists |
| [Psibase](https://github.com/gofractally/psibase/compare/aaf0c98480f54a6d034846e9bef3ed041a397e81...codex/xrooms) | Generic stream and peer hooks, [XRooms](https://github.com/gofractally/psibase/tree/codex/xrooms/packages/local/XRooms), XDefault, Home and the [common SDK](https://github.com/gofractally/psibase/blob/codex/xrooms/packages/user/CommonApi/common/packages/common-lib/src/rooms.ts) |
| [Chat](https://github.com/gofractally/chat/tree/codex/xrooms) | [Rust reflection](https://github.com/gofractally/chat/blob/codex/xrooms/native/view-schema.rs), public room hints and optional signed-line verifier |
| [Pit](https://github.com/gofractally/exchange/tree/codex/xrooms) | SDK room adapter, signed batch admission and market priority |
| [Psinet](https://github.com/gofractally/psinet/tree/codex/xrooms) | Separate Pit and Exchange packages, local review assembly, Home and the two test modes |

For inspection, run the following in a clean parent directory. The script fetches detached snapshots, checks the PSIO pin against Psibase plus the Chat and Pit pins against the formula and gitlinks and verifies the service, SDK, client and test files. It needs no running node.

```sh
git clone --branch codex/xrooms https://github.com/gofractally/psinet.git psinet-rooms
sh psinet-rooms/tools/pit/fetch-xrooms.sh review-inputs
```

## Two reproducible checks

Use a short local path. Install the [Psibase build prerequisites](https://github.com/gofractally/psibase/blob/codex/xrooms/README.md#build-from-source) and [Playground prerequisites](PLAYGROUND.md). Use an empty disposable Playground, a development CA and Google Chrome. The test producer permits unsigned administrative actions. Keep it isolated. This is a local review build.

```sh
# Start next to psinet-rooms. Use a full Psibase clone for the build.
git clone --branch codex/xrooms https://github.com/gofractally/psibase.git psibase-rooms
git -C psibase-rooms submodule update --init --recursive
export PSINET_XROOMS_BUILD="$PWD/psibase-rooms/build"
cmake -S psibase-rooms -B "$PSINET_XROOMS_BUILD" -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build "$PSINET_XROOMS_BUILD" --parallel 6 --target package-index psibase-tester rust/release/psibase
cd psinet-rooms
export PSINET_HOST=pitnet.localhost PSINET_PORT=9381
python3 -I tools/playground.py build --jobs 2
npm install --prefix out/pit-driver --no-save playwright@1.49.0 ws@8.21.0 esbuild@0.28.2
export NODE_PATH="$PWD/out/pit-driver/node_modules"
export PATH="$NODE_PATH/.bin:$PATH"
sh tools/pit/build-test.sh
python3 -I tools/pit/three.py --defaults
python3 -I tools/playground.py start
python3 -I tools/pit/three.py
python3 -I tools/playground.py verify
```

**Current Psibase** uses three fresh psinoder processes and a minimal chain with signed test accounts. The test leaves both operator lists untouched. It checks two negotiated node links, three direct browser links per app and delivery of a Chat refresh hint above JavaScript's safe integer range to exactly the other two Chat frames. It tests discovery and messaging only.

**Psinet** uses its existing platform and tester pin `01a90c3663`. The [temporary assembler](tools/pit/rooms.py) stages the new XDefault, XRooms and the browser bundle compiled from the TypeScript SDK. It preserves the pinned CommonApi service, XIntro and XPeers. Current XIntro calls `Accounts.recoveryOf` on each send. The older Accounts contract cannot answer that call. The disposable Playground explicitly enables XRooms on those older local services. The trading test additionally checks token deltas at all three sites, replay protection, directed and public fills, revocation and withdrawal.

Both tests use real WebSockets, Chrome WebRTC, served SDK bytes and the Home stream router. The fixture supplies the signed-in Home greeting, serves the client modules inside separate app frames and bridges WebSockets to the nodes' private Unix sockets. It injects a confirmed-post notification into Chat's adapter. The trading test signs test transactions with the CLI and submits at the producer. It does not test the interactive wallet, real-world NAT traversal or private and external-chain settlement.

## Rollout boundaries

- The new public-room scope includes `psibase/inventory/pssz/v1`. Refresh the shared SDK on all participating sites and reload existing tabs. Old and new clients cannot exchange inventory in the same room. The node signaling protocol and private room framing are unchanged.
- XDefault installs XIntro and XRooms. An absent policy allows installed XRooms. Explicit policies, including empty lists, win. Preserve operator choices when upgrading. Reconnect peer links to renegotiate channels.
- On a site without XRooms, Chat still reads and writes posts through its plugin. Live peer hints are unavailable. Pit loses automatic discovery and clears the live book. Existing on-chain balances remain accessible.
- The old RoomLink protocol and XRooms use different service names. Upgrade participating sites together. No additional signaling daemon or service-specific certificates are required. WebRTC can expose network addresses. Discovery does not guarantee confidentiality or reachability.
- Before promoting Psinet, publish a matching platform and tester release, refresh the dependency locks, remove the review overlay and old-pin policy setup, then repeat both tests. The Psibase review preserves account freeze checks. No consensus changes are required for these local services.

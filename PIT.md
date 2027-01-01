# Pit on Psinet

See the [XRooms handoff](XROOMS.md) for the published inputs, planned SDK move and three-node comparison. The diagrams below describe the working RoomLink baseline.

This review starts at `claude/sdk-platform` commit `f9d01576`. The formula lists two independent apps. Exchange keeps `@ex` 0.1.8 and its original commit `3cb230e3`. Pit uses `@pit` 0.1.1, a separate account, service, client plugin, UI and Store listing. No migration of Exchange balances or orders is involved.

## Which network carries what?

```mermaid
flowchart TB
  subgraph browsers["Three browser sessions · one public market"]
    direction LR
    A["Pit A · taker"]
    B["Pit B · peer"]
    C["Pit C · maker"]
    A <-->|WebRTC| B
    B <-->|WebRTC| C
    C <-->|WebRTC| A
  end
  subgraph nodes["Three psinode processes · two existing node links"]
    direction LR
    subgraph na["A · Pitnet · producer"]
      XA[XIntro] --- RA[RoomLink] --- PA[XPeers]
    end
    subgraph nb["B · Hub · follower"]
      XB[XIntro] --- RB[RoomLink] --- PB[XPeers]
    end
    subgraph nc["C · West · follower"]
      XC[XIntro] --- RC[RoomLink] --- PC[XPeers]
    end
    PA <-->|P2P| PB
    PB <-->|P2P| PC
  end
  A -. local WebSocket .-> XA
  B -. local WebSocket .-> XB
  C -. local WebSocket .-> XC
  A == signed fill ==> F["A · Pit service → Tokens"]
  F == block ==> H["B · replica"]
  H == block ==> W["C · replica"]
```

The bottom arrows show block replication on the same A–B–C node connections. There is no A–C node link. RoomLink is a local Wasm service inside each participating psinode. XTimer schedules local work. XIntro multiplexes application streams on the browser's connection. XPeers carries announcements and addressed signaling between adjacent nodes. Operators enable the service per node. Browser HTTPS still uses the local development CA. There is no additional signaling daemon or service-specific PKI.

## One fill, from the maker at C to the taker at A

```mermaid
sequenceDiagram
  participant C as Pit C
  participant W as West node
  participant H as Hub node
  participant P as Pitnet node
  participant A as Pit A
  participant T as Tokens
  C->>W: Subscribe via XIntro with room and ephemeral key
  A->>P: Subscribe in the same app and market
  W->>H: XPeers topic sample
  H->>P: Forward bounded sample
  P-->>A: Neighbor update via XIntro
  A->>P: Addressed WebRTC signaling
  P->>H: Relay
  H->>W: Relay
  W->>C: Deliver via XIntro
  Note over C,A: Answer follows the return route. WebRTC opens.
  C->>A: Advertise short IDs
  A->>C: Ask for missing IDs in a batch
  C->>A: Binary signed offer batch
  A->>A: Check market, time, signing authority and limits
  A->>P: Taker transaction containing pit.fill
  P->>P: Verify exact deal and mark family used
  P->>T: runAs taker child, transfer payment
  P->>T: runAs maker child, transfer asset
  P->>P: Check both debits and both credits
  P->>H: Replicate block
  H->>W: Replicate block
```

The diagram follows one possible delivery over a direct browser link. Other peers can announce and relay accepted orders. The test checks exact bytes at both recipients without assuming which neighbor won the race. In a larger room each browser holds a bounded neighbor set. There is no global member directory.

| Location | State | Lifetime |
| --- | --- | --- |
| Pit browser and Chat transport | Local order book, inventory IDs, pending pulls, admission and relay priorities | Session and offer deadlines |
| Node-local RoomLink | Local subscriptions, ephemeral keys, up to eight advertised endpoints per site and topic, bounded routes and signaling | Connections, routing expiry and local timers |
| Pit on chain | Registered child seats, key and authorization sequence, consumed maker/family/end tuples, per-account fill statistics | Chain state, subject to service cleanup |
| Tokens on chain | Ownership and balances at the two child addresses | Chain state |

Pit authenticates public orders with the trading key. Chat supplies transport and its app-defined admission hook. No second Chat signature or work puzzle is needed on this stream. Ordinary signed Chat channels keep their own verifier. The browser's key for routing confers no spending authority.

A failed credit rolls back both transfers and the used marker. Anyone can accept a public order for its full quantity. A directed offer can let the named taker choose a smaller quantity within the maker's signed limits. Both consume their family once. A parent can revoke its seat by advancing the child's authorization sequence. The child uses Pit as its auth service. This gives deployed Pit code authority over the assets placed in the child. Review the service upgrade policy before using valuable assets.

## Reproduce on a disposable local chain

Use the [Playground prerequisites](PLAYGROUND.md) and a short checkout path. This exercise uses a loopback development producer, fresh local operator policies, test accounts and newly issued tokens. Do not run it against an existing network. Install Chrome for Playwright's chrome channel.

```sh
git clone -b codex/pit-sdk-integration https://github.com/gofractally/psinet.git pit-review
cd pit-review
export PSINET_HOST=pitnet.localhost PSINET_PORT=9277
python3 -I tools/playground.py build
python3 -I tools/playground.py start
npm install --prefix out/pit-driver --no-save playwright@1.49.0 ws@8.21.0 esbuild@0.28.2
export NODE_PATH="$PWD/out/pit-driver/node_modules"
export PATH="$NODE_PATH/.bin:$PATH"
sh tools/pit/build-test.sh
python3 -I tools/pit/three.py
python3 -I tools/playground.py verify
```

The driver makes two more psinodes in separate directories with separate Unix sockets, then stops the followers. It leaves the Playground producer available. It provisions three actors, joins one market using three isolated Chrome contexts and waits for all three browser links. It rotates roles A→B, B→C, C→A. Each trade checks delivery, the two Tokens calls, exact changes in four balances, the used marker on every node and refusal of a replay. A separate pair exercises price and quantity checks, tampering, wrong chain, expiry, insufficient funds, partial fills, revocation and withdrawal.

The browser test uses the actual Pit and Chat client modules. The driver supplies the Home stream adapter over authenticated local WebSockets and signs and submits the taker transactions with the Psibase CLI at the producer. This exercises three sites on one computer. It does not test WAN traversal, the interactive wallet approval screens, confidential payments or external chains.

See [the Git-pinned tester input](https://github.com/gofractally/psinet/tree/codex/pit-sdk-inputs) for the temporary build recipe. Psinet checks the downloaded bytes, the package set and the SDK tester handle. A change to the Psibase pin needs its matching tester and a regenerated tester.lock.

## Where can the taker submit?

One local socket supports discovery even when the connected node only follows blocks. Submission is a separate question. On the [pinned Psibase implementation](https://github.com/gofractally/psibase/blob/01a90c36638a649d3a5fac7a952c163dee682baa/rust/node/psinode/NOTES.md#L4728-L4743), a follower queues a submitted transaction locally. It can expire there without reaching a producer. A non-leader producer can forward to the leader.

| Taker's connection | Order book | Submission |
| --- | --- | --- |
| A, producing | Direct browser gossip | Local producer |
| B or C, following | Same market and binary offers | The test submits the signed fill at A. Direct submission to B expired in a separate trial. |
| B or C, producing | Same market and binary offers | The optional test submits to the taker's own producer. |

For a wallet on a follower, the missing integration is a producer submission route. The wallet should choose an approved endpoint on the same chain, submit the same signed bytes, and check the receipt against its own node. A timeout is not a rejection. Reconcile the family marker before signing a replacement. Keep wallet authority and this routing decision out of Chat.

The three-node driver prints separate maker, taker and submission hosts for each fill. On a separately configured, disposable three-producer fixture, run the following after building the driver. The first socket must be the local Playground. The other two must serve pithub.localhost and pitwest.localhost, be synced, and have the local RoomLink packages and policy enabled. This command does not reconfigure producers.

```sh
export PATH="$PWD/out/cache/$(git rev-parse HEAD:psibase)/rust/release:$PATH"
export PIT_TEST_FUEL="$(cat out/chain/psinet-first/psi-token)"
node tools/pit/trade.mjs --submit-at-taker out/pit-test \
  "$PWD/out/chain/psinet-first/socket" "$HUB_SOCKET" "$WEST_SOCKET"
```

## Observed results and open issues

Both tests ran on one Mac with three psinoder processes, Chrome browser contexts and throwaway accounts. A, B and C label network roles. The clean boot used the host pitreview.localhost for A because the other fixture was already running at pitnet.localhost.

| Fixture | Where fills entered | Observed result |
| --- | --- | --- |
| Fresh 0.1.1 package, producer A, followers B and C | A for every taker | 3 fills, 6 transfers, 3 rejected replays. All three nodes returned each consumed family. |
| Three CFT producers, B elected leader | B, C and A in that order | Same results, with each taker submitting locally. |
| Negative control with B as a follower | B | WebRTC worked. The submitted transaction expired. |

Every successful run checked the two debits and two credits per trade. The signed amounts were 500 for 751, 200 for 250 and 100 for 176 in raw units. The driver samples browser delivery at 100 ms intervals. These measurements should not be used as latency or throughput benchmarks.

The clean package installed its own HTTP handler. Its desk endpoint returned 55 bytes and the chain ID matched Home. Playground applied 208 boot transactions and verified 24 Store listings. All 1,581 tests across the 17 app suites passed. Chrome opened both apps signed out. The 10 live Home introduction tests also passed. The three-producer experiment reused an earlier development chain on which the same HTTP handler had been registered manually. Only the fresh chain is evidence of correct boot packaging.

**Producer transition to investigate.** On a separate unsigned development network, two new producers joined via the middle node. The observer waited for the nodes' normal consensus-record timers. B began producing in term 16 while the set changed from A to A, B and C. Each node logged one error about block 830 (`0000033E…`), saying the light records were not written because B was not a producer at that block. Full nodes continued and attested the same delta set at block 1023. This does not establish that a new light client can cross the change of producers. Reproduce the transition independently of Pit and check [light-record creation](https://github.com/gofractally/psibase/blob/01a90c36638a649d3a5fac7a952c163dee682baa/rust/node/psinode-native/LIGHT-RECORDS.md#L379-L390) before depending on it.

## Review map

| Repository | Change |
| --- | --- |
| [Psinet](https://github.com/gofractally/psinet/tree/codex/pit-sdk-integration) | Formula, locks, Home service streams, test-only local node activation, and browser and chain tests |
| [Psibase](https://github.com/gofractally/psibase/tree/codex/pit-sdk-integration) | XPeers, XIntro, XTimer and Accounts child approval. The three patches were rebased onto `bytemaster/head`. |
| [Psibase used for the live tests](https://github.com/gofractally/psibase/tree/codex/pit-sdk-before-head-752be2c5c7) | This Psinet build still selects `01a90c3663` with its matching SDK tester. The live results above describe that pin. The snapshot also retains the subsequent broker tests. |
| [Chat](https://github.com/gofractally/chat/tree/codex/pit-sdk-integration) | Local RoomLink package, generic binary side channels and SDK-compatible verifier |
| [Pit app](https://github.com/gofractally/exchange/tree/codex/pit-app-sdk) | Standalone app tree mounted at `apps/pit`, pinned independently from Exchange |
| [Exchange sources](https://github.com/gofractally/exchange/tree/codex/pit-sdk-platform/psibase-pit) | The same Pit sources inside the development repository |
| [Tester input](https://github.com/gofractally/psinet/tree/codex/pit-sdk-inputs) | Temporary browser tester build for the Psibase pin and its rebuild recipe |

Review the operator policy, app-controlled child authority and producer routing before enabling this outside a local test network. On a platform update, rebuild the browser tester for that exact revision or use an equivalent published build. Refresh the lock and rerun the three-node test.

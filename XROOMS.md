# Move public room discovery into Psibase

**Handoff to Claude · 1 January 2027**

The published implementation is **RoomLink**. **XRooms** is the proposed Psibase package. Claude owns the Psibase, standard Home and common SDK work. Once a matching SDK build is published, the app team can cut Chat, Pit and Psinet over together. No consensus change is proposed.

An app should be able to open its own room through the common SDK without installing Chat or calling its plugin. The node introduces a few neighbors and carries signaling. The browsers exchange the application's binary messages over WebRTC. Chat owns its message policy. Pit owns order admission, pricing and settlement.

## Get the exact source

Run in a fresh directory. No GitHub login, recursive submodule checkout, running chain or SDK is needed to inspect the code.

```sh
git clone --depth=1 --branch codex/pit-sdk-integration https://github.com/gofractally/psinet.git pit-review
sh pit-review/tools/pit/fetch-xrooms.sh xrooms-inputs
```

The [fetch script](tools/pit/fetch-xrooms.sh) creates four shallow source trees and three **unapplied** patches. It verifies the revisions, both app pins in Psinet and the byte-for-byte match between the RoomLink and Pit wire definitions. Use the outer `pit-review` checkout for the test commands below. The inner Psinet checkout preserves the pre-handoff inputs.

| Published review branch | Pinned source | What to take |
| --- | --- | --- |
| [chat · codex/pit-sdk-integration](https://github.com/gofractally/chat/tree/codex/pit-sdk-integration/side-channels) | [a5ba25b](https://github.com/gofractally/chat/tree/a5ba25b52cea82ed60172329022459132e9747e7/side-channels) | **Authoritative Rooms source.** Both the Rust local service and the six browser modules. |
| [psibase · codex/pit-sdk-integration](https://github.com/gofractally/psibase/tree/codex/pit-sdk-integration) | [358cb423d6](https://github.com/gofractally/psibase/commit/358cb423d6e47e5a6447d741191e11afffe65f61) | Generic XIntro streams, XPeers channels, XTimer callback ordering and tests. Later Accounts commits are separate. |
| [psibase · codex/peer-service-channels](https://github.com/gofractally/psibase/tree/codex/peer-service-channels) | [0304b6f03e](https://github.com/gofractally/psibase/commit/0304b6f03e2605ce9e15dbfc3c24bf6f6a4f553b) | Only the standard Home UI changes from this older commit. |
| [psinet · codex/pit-sdk-integration](https://github.com/gofractally/psinet/tree/codex/pit-sdk-integration) | [e406d82](https://github.com/gofractally/psinet/commit/e406d8215ae01cda519441398a8da33b3061a263) · [58067ff](https://github.com/gofractally/psinet/tree/58067ffd3e63ff9e24ebd4c44bf7957f25ec9ee5/tools/pit) | Psinet's separate Home implementation, packaging and three-node test. |
| [exchange · codex/pit-app-sdk](https://github.com/gofractally/exchange/tree/codex/pit-app-sdk) | [6ff947d](https://github.com/gofractally/exchange/tree/6ff947dd1b7256347d5e0febfae90d07f6753454) | Standalone Pit app and existing SDK consumer example. |

Start on the current integration branches. Check which hooks already exist before porting. The patches are scoped to the paths below. The two versions of Home differ in `peer.ts`, so keep the patches separate.

```sh
# PSIBASE and PSINET point to the intended target checkouts.
git -C "$PSIBASE" apply --check "$PWD"/xrooms-inputs/patches/psibase-*.patch
git -C "$PSINET" apply --check "$PWD"/xrooms-inputs/patches/psinet-home.patch
```

## Where the code runs

```mermaid
flowchart TB
  A["App A + common SDK"] <-->|"binary WebRTC payloads"| C["Same app on C + common SDK"]
  A <-->|"Home · local WebSocket"| I1
  C <-->|"Home · local WebSocket"| I3
  subgraph one["psinode A"]
    I1[XIntro] <--> R1[XRooms] <--> P1[XPeers]
  end
  subgraph two["psinode B · no browser needed"]
    P2[XPeers] <--> R2[XRooms]
  end
  subgraph three["psinode C"]
    I3[XIntro] <--> R3[XRooms] <--> P3[XPeers]
  end
  P1 <-->|"existing node link"| P2
  P2 <-->|"existing node link"| P3
```

1. Home maps the signed-in page to its app and opens a stream over the existing XIntro socket. XIntro authenticates the local user. The app label separates namespaces. A custom client can supply a label, so it cannot establish identity or trading authority.
2. XRooms stores a session lease. XPeers carries bounded topic samples and addressed WebRTC offers and answers between nodes. Each browser receives neighbor changes. No global roster, extra signaling daemon or new certificate authority is needed.
3. The SDK connects the assigned neighbors. Inventory, batch pulls and payloads travel over binary data channels. A Pit taker submits a signed fill separately through the normal transaction path. XRooms has no order book, message archive, settlement keys or chain records.
4. Leaving a page, switching accounts or losing the socket releases the subscription. Rejoin with backoff and refresh the app's transient state. XPeers schedules coalesced work and deadlines through XTimer.

## Claude's implementation sequence

### 1. Bring over the generic hooks

- `psibase-local.patch` contains the [stream contract](https://github.com/gofractally/psibase/blob/358cb423d6e47e5a6447d741191e11afffe65f61/packages/local/XIntro/STREAMS.md) and [channel contract](https://github.com/gofractally/psibase/blob/358cb423d6e47e5a6447d741191e11afffe65f61/packages/local/XPeers/CHANNELS.md). Keep XIntro open/write/close requests 240–242 and data/end replies 243–244. Retain per-account limits, peer negotiation, bounded queues and wakeups on demand.
- `psibase-home.patch` targets `packages/user/Home/ui/src`. `psinet-home.patch` targets `home/ui/src` in the Psinet repo, which supplies its own Home build. Both route through `intro-link.ts`, `peer.ts` and `service-streams.ts`. Keep frame ownership, origin checks and per-page handles. Private peer presence, contact permissions and direct messages must continue to work independently.
- Run `packages/local/XPeers/test_channels.py` with its node fixture and both Home suites, including `service-streams.test.ts`. Verify teardown on page removal, logout, disconnect and operator disable.

### 2. Package the local service as XRooms

Use [discovery/rust/roomlink/src](https://github.com/gofractally/chat/tree/a5ba25b52cea82ed60172329022459132e9747e7/side-channels/discovery/rust/roomlink/src) as the reference. Preserve behavior and schema if porting it to the Psibase local-service toolchain.

| Source | Responsibility to preserve |
| --- | --- |
| `lib.rs` | Only XIntro calls `uiStream`. Only XPeers calls `peerTick`. Session storage, 2,048 leases per node, six per local app and user, signaling only between assigned neighbors. |
| `mesh.rs` and `graph.rs` | Topic = SHA-256 of PSSZ(app, room). Bound the routing data to 512 sites and eight hops. At most eight assigned neighbors per browser. Expire routes and rearm deadlines. |
| `wire.rs` | PSSZ `Join{room,key}`, `Signal{peer,attempt,answer,description}`, `Member{id,key}` and `PeerUpdate{id,peers,removed,signals}`. Preserve 64-bit IDs as bigint in JS. A new subscription gets a nonzero ID, then incremental updates. |

Room names are 1–31 lowercase ASCII letters, digits or hyphens. The 33-byte routing identifier starts with 2 or 3. It conveys no signing authority. SDP descriptions are limited to 3,800 bytes. Keep the app namespace even when two apps choose the same room name. A future shared namespace across apps would require explicit authorization from its owner.

- Build `packages/local/XRooms` as `XRooms.psi` with service account `x-rooms`. Register the target, schema, local account, package dependencies, install outputs and package index. In the top-level `CMakeLists.txt`, add **XIntro and XRooms** to XDefault. XPeers and XTimer are already included. Keep Chat and Pit out of the dependency graph.
- **Installation and enablement are separate.** On new default installations, enable `x-rooms` on XIntro `/streams` and XPeers `/channels` before connecting peers. Preserve operator opt-outs and existing custom lists on upgrade. Both PUT endpoints replace the entire policy. Do not overwrite a running node's list or re-enable a service at every boot. Document opt-in for existing nodes and reconnect to renegotiate changed channels. XPeers permission is needed for the current wakeup path even on a single node.
- XPeers negotiates `account/1`. Existing `roomlink/1` and proposed `x-rooms/1` form separate meshes. Coordinate the cutover on all participating hops. Report missing or disabled service separately from a working room with zero peers.

### 3. Publish one browser implementation in the common SDK

Start in `packages/user/CommonApi/common/packages/common-lib/src`. Export a typed room opener through `@psibase/common-lib` alongside the dock API. A suggested spelling is `dock.rooms.open(options)`. This is a proposed interface. Today's portable reference is [publicRoom](https://github.com/gofractally/chat/blob/a5ba25b52cea82ed60172329022459132e9747e7/side-channels/public.mjs#L63).

| Layer | SDK responsibility |
| --- | --- |
| `public.mjs` and `webrtc.mjs` | Own the Home stream, PSSZ codec, discovery, ICE configuration, WebRTC setup, reconnect, binary data channels, backpressure and cleanup. Use the dock's origin and ICE helpers. |
| `host.mjs`, `pull.mjs`, `codec.mjs`, `work.mjs` | Preserve scoped streams, inventory IDs, batched pulls, deduplication, local priority, expiration, bounded queues and optional admission strategies. Move Chat-specific verification into the Chat adapter. |
| Application contract | Supply chain, room, protocol owner, name, major version, policy, admission, priority and receive callbacks. Expose status, errors, peer count, drops, binary publish with lifetime and idempotent close. Distinguish joining, joined with no neighbors, connected, disabled and disconnected. |

Generate or maintain a single SDK codec from the Rust wire definition. Check it against [the TypeScript fixture](https://github.com/gofractally/chat/blob/a5ba25b52cea82ed60172329022459132e9747e7/side-channels/tests/codec.ts) and Pit client PSSZ vectors. Keep `Uint8Array` payloads end to end. The service never runs app admission callbacks. Test installed SDK runtime exports and declarations from an independent sandboxed app with no Chat dependency.

**Copy from Chat.** Pit has an older snapshot. The published Chat codec includes the key activation time `setMs` and the host rechecks it after asynchronous verification. Preserve both. The Chat-specific `judge.wasm` is generated by `side-channels/build.py` from `judge.rs`. Keep it optional and owned by Chat.

## App cutover after the SDK is available

1. **Chat** uses the common opener for public side channels. Keep signed Chat lines, moderation and any work policy in the app adapter. Preserve the existing indexed posts, DMs and voice paths. A missing room service should disable the affected live features with a visible reason.
2. **Pit** replaces `ui/chat` imports in `ui/main.ts` with the SDK opener. Preserve the `pit/orders` major 3 stream, signed batch admission, local reputation, expiration margin and relay-local spread priority. Keep directed requests off the broadcast path. No extra Chat signature or mining is required. Preserve Chat-backed text and normal Pit settlement. Show a disconnected book as unavailable and suppress stale offers.
3. **Remove duplication** once both apps pass parity tests. Delete Pit's `tools/sync-chat.sh`, copied transport and redundant Rust discovery codec and plugin methods. Remove the Chat-owned installer only after the new local package is available.
4. **Psinet** pins matching Psibase and SDK builds and updates the tester and package locks. Replace `tools/pit/build-roomlink.sh`, the special install and receipt handling in `tools/playground.py`, and fixture assumptions in `tools/pit/{browser.ts,trade.mjs,three.py,build-test.sh}` with XDefault and checks for `x-rooms`. Check the built artifacts for stale `roomlink` targets and duplicate transports. Keep Exchange and Pit registered separately.

## What was verified

- Fresh HTTPS fetches from the published branches, matching Chat and Pit pins, matching wire definitions and clean `git apply --check` for both Psibase patches on [bytemaster/head at b4e39ba1](https://github.com/gofractally/psibase/commit/b4e39ba1a8ab0d17ed6dcd960e7d51c5f14f8bd0) and the Psinet Home patch on [claude/sdk-platform at 0e67f8e](https://github.com/gofractally/psinet/commit/0e67f8e9a405fea2a47c19cf0429045299863517). This checks patch applicability. Compilation against those newer heads remains to be done.
- Both browser bundles built. The optional `--rooms-source` mode selects all six modules from Chat. The build checks esbuild's input manifest and fails on a mixture of implementations.
- **RoomLink baseline** on the [tested Psibase pin](https://github.com/gofractally/psibase/commit/01a90c36638a649d3a5fac7a952c163dee682baa) using the published Chat source, three Chrome contexts and three local psinodes in a line. A produced blocks, B and C followed. There were two node links and three direct browser links. Makers rotated A → B, B → C and C → A. All three fills settled, six Tokens transfers matched expected balances, all three used markers replicated to each node and all three replays failed. The negative and withdrawal tests also passed.
- The run used an existing disposable development producer at `pitreview.localhost` with two fresh followers. The harness supplied the authenticated Home socket adapter and submitted through A using the CLI. It exercised binary WebRTC and real local settlement. Signed-in Home, the wallet UI, WAN traversal, follower submission and the proposed XRooms build remain outside this result.

To reproduce the source comparison, follow [the disposable Playground setup](PIT.md#reproduce-on-a-disposable-local-chain) through the dependency and PATH setup. Run these commands in the prepared Psinet checkout in place of the normal build and three-node test.

```sh
sh tools/pit/build-test.sh --rooms-source
python3 -I tools/pit/three.py
python3 -I tools/playground.py verify
```

## Acceptance after cutover

| Check | Required outcome |
| --- | --- |
| Fresh XDefault on A–B–C | XIntro and XRooms are present and enabled by default. Each hop negotiates `x-rooms/1`. No manual service installation, external signaling server or per-room certificates. |
| Signed-in Home and SDK | Launch two instances of a small independent app on A and C with no Chat installed. They connect through idle B and exchange exact binary bytes. A different app using the same room name stays isolated. Switching account or closing the page tears down the stream. |
| Recovery and operator controls | Disable the service, interrupt a hop, restore it and reconnect. Verify clear status, no stale active offers, bounded retries, recovery, preserved unrelated policy and normal block sync. |
| Chat and Pit | Test actual Chat live messages and ordinary posts separately. Run Pit using only the installed SDK, rotate roles and repeat all settlement assertions above. Verify order expiry, signature rejection, cancellation of streams and browser cleanup. |
| Publication | Record the three node revisions, app and SDK pins, actual submission route, receipts and test output. Publish each change on its owner's review branch. Leave integration heads to their maintainers. |

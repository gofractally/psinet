# Invite in Psinet

Psinet builds the invitation app and services from this directory. The initial source came from
[Set 18](https://github.com/gofractally/psibase/tree/7c5cb13a14bc1841c935dbe57b0d503233a7c828/packages/user/Invite).
The shared Rust service interface now lives under `client-plugin/service-api`.
Psibase supplies the SDK and the Rust node. The platform sign-up service calls the installed
Invite service. The network chooses whether to install it.

## Build and test

The normal `python3 -I tools/playground.py build` flow builds both packages before
assembling the set. For a focused rebuild in a prepared checkout, run these commands at
the repository root with Node 22, cargo-component and the Wasm SDK on the build machine.

```sh
sh tools/prepare-pages.sh
python3 -I tools/invite.py
python3 -I tools/invite.py check
```

Prepare the platform sources, Cargo tools and Wasm dependencies with the ordinary
platform and Fuel builds first. Use the same `WASI_SDK_PREFIX` used for the platform
packages. WASI SDK 29 works with this pin. The service build uses the Rust tester and explicitly disables the C++ node.
It reads the pin's Wasm dependencies under `out/build/<pin>/wasm/deps`. With an
imported cache, set `PSINET_WASM_DEPS` to that dependency directory and make sure the
prepared source tree contains the pinned PSIO and RapidJSON dependencies. The host
tester can be selected with `PSIBASE_TESTER_EXECUTABLE`.

| Output | Contents |
| --- | --- |
| `InviteService.psi` | `invite` runs the service, `invite+1` serves HTTP and `invite+2` answers PQL and invitation previews. The first two compile from C++ to Wasm and the third from Rust to Wasm. |
| `Invite.psi` | Public Files site, invitation acceptance page, PSSZ client, psicl view, compatibility component and Store listing. |

`tools/invite.py` compares the client interface against the generated service schema,
loads the packaged client and terminal modules through the pinned Supervisor loader,
and checks the page policy and Store actions before publishing local build receipts.
The receipts bind each package to the same source tree, platform pin and build scripts.
`tools/set-folder.py` checks them again before boot. The two packages share one account
entry in `formula.toml`. Home supplies the name for the starter grid until a live Store
card is available. The app has the usual user permission checks.

When updating the platform, check sign-up with a funded inviter and with insufficient
funds. Exercise creation, declined payment, redemption and cancellation on a new chain
using its configured billing service. Run the Invite client, terminal and query tests
against the same Rust service bindings. The legacy component has a separate lock
and target. All generated files belong under `out/`.

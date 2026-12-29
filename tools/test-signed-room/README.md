# Signed lobby integration check

Run only on a disposable local psinet chain. Run after `python3 -I tools/playground.py run`. Each run creates an `auth-any` account, funds it with 100 test PSI (1,000,000 base units) from the disposable producer for Fuel, then adds its public directory keys, one Coinopoly lobby post and one Chat reply. The account is new even on an existing test chain. Its keys are generated in memory. No wallet, real account or browser session is used.

## Prerequisites

- A clean psinet checkout with the pinned Chat and Contacts submodules initialized.
- A running node with Accounts, Contacts, Chat and Coinopoly deployed and the Coinopoly lobby open for posting. Use its Unix socket and the expected chain ID from the trusted boot record.
- The matching `out/cache/<pin>/rust/release/psibase` and `out/src/<pin>` with `external/psio`, as prepared by a native program build. For a prebuilt node, supply `--psibase-source /path/to/prepared/psibase` from the same pin.
- macOS or Linux, Python 3.11 or newer, a Rust toolchain able to build the pinned sources, Cargo and curl with Unix socket support. Cargo uses the Contacts lockfile. Add `--offline` when its dependencies are cached.

Run from the psinet root with `CHAIN_ID` set to the full expected 64-digit hexadecimal ID. Use a short relative socket path for macOS.

```sh
PSINET_HOST=playground18.localhost python3 -I tools/test-signed-room/run.py \
    --disposable-playtest out/chain/psinet-first/socket "$CHAIN_ID"
```

`PSINET_HOST` may be any single lowercase DNS label under `.localhost`. The probe checks the chain ID before each transaction. The copied Rust workspace lives in a temporary directory and compiled artifacts go under `out/target/signed-room`. Neither submodule needs edits.

The probe checks both signatures through Contacts and posts via `oply.postRoom` and `chat.replyRoom`. The first action invokes `chat.postAppRoom` and may create the lobby. The second invokes Coinopoly's policy callback. Both go through Chat's transaction check and `contacts.verifyApp`. The probe uses the checked-out Chat plugin's prepared binary PQL request and typed PSSZ reply to verify the author, originating app, text, time, increasing IDs and reply reference. It permits existing messages and waits four seconds between posts for the service rate limit.

This is a service integration test. It exercises application signatures made with two app-specific keys. Browser approval, wallet key storage and transaction-level user authentication need separate tests.

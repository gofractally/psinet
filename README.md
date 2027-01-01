# Pit review input

This branch supplies the browser test runner for the Pit review of Psinet. It runs local SDK tests. The chain and node binaries come from the regular Psibase build. Psinet checks the length and SHA-256 of this file in psinet.lock and verifies the assembled suite with tester.lock.

Build with Rust 1.100.0, target wasm32-unknown-unknown, Psibase 01a90c36638a649d3a5fac7a952c163dee682baa, PSIO c9504032f069cdb49c6d6b7f6cf6a7add4a0413d and gofractally/psisdk 1e40936344e00a6ccfe47050178043c7968257e6. Work from a new directory with PSIBASE, PSIO_SOURCE and PSISDK pointing at those checkouts. The offline Cargo build needs the locked crates in its cache.

```sh
cp -R "$PSISDK/tools/psinodew" recipe
python3 - <<'PY'
from pathlib import Path
p=Path("recipe/prepare.py")
p.write_text(p.read_text().replace("0f5315366fc7b22b6aaced275c73e9e60f050105","01a90c36638a649d3a5fac7a952c163dee682baa"))
PY
PSIO_SOURCE="$PSIO_SOURCE" python3 recipe/tester/prepare.py "$PSIBASE" staged
cd staged
RUSTUP_TOOLCHAIN=1.100.0 RUSTFLAGS="--remap-path-prefix=$HOME/.cargo=/cargo --remap-path-prefix=$HOME=/build" cargo build --locked --offline --release --target wasm32-unknown-unknown -p psitestw
python3 ../recipe/link.py --tester target/wasm32-unknown-unknown/release/psitestw.wasm ../psitestw-01a90c3663.wasm
```

Replace the review URL with a versioned SDK release when that release carries the tester for the selected Psibase pin.

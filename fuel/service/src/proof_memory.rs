//! Psinet policy for an instance of proof code (also used for first auth).
//! Keep the platform defaults and every other native setting untouched.
use psibase::{
    kv_get, kv_put, wasm_config_key, DbId, KvHandle, KvMode, WasmConfigRow,
    PROOF_WASM_CONFIG_TABLE,
};

const PAGES: u32 = 32;

fn read(db: &KvHandle) -> Option<WasmConfigRow> {
    kv_get(db, &wasm_config_key(PROOF_WASM_CONFIG_TABLE))
        .expect("cannot read the proof Wasm limits")
}

/// The row is absent until Transact finishes boot. Never create a partial
/// row or reduce an operator's separately configured limit.
pub fn apply_default() {
    let db = KvHandle::open_direct(DbId::Native, &[], KvMode::ReadWrite);
    if let Some(mut row) = read(&db) {
        if row.vmOptions.max_pages == WasmConfigRow::DEFAULT_PROOF_PAGES {
            row.vmOptions.max_pages = PAGES;
            kv_put(&db, &wasm_config_key(PROOF_WASM_CONFIG_TABLE), &row);
        }
    }
}

pub fn pages() -> u32 {
    let db = KvHandle::open_direct(DbId::Native, &[], KvMode::Read);
    read(&db)
        .unwrap_or_else(|| WasmConfigRow::default_for(PROOF_WASM_CONFIG_TABLE))
        .vmOptions
        .max_pages
}

// Compile with the platform being audited. Invoke the same signing helpers
// as the terminal, then compare its PSSZ and hashes with consensus vectors.
use psibase::{claim_gas, SignFor, Transaction};
use std::cell::RefCell;

thread_local! {
    static INPUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
    static OUTPUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
}

#[no_mangle]
pub extern "C" fn reset() {
    INPUT.with(|b| b.borrow_mut().clear());
    OUTPUT.with(|b| b.borrow_mut().clear());
}
#[no_mangle]
pub extern "C" fn push_byte(b: u8) {
    INPUT.with(|v| v.borrow_mut().push(b));
}
#[no_mangle]
pub extern "C" fn read_byte(i: usize) -> u8 {
    OUTPUT.with(|v| v.borrow()[i])
}
fn answer(bytes: Vec<u8>) -> i32 {
    let len = bytes.len();
    OUTPUT.with(|v| v.replace(bytes));
    len as i32
}

#[no_mangle]
pub extern "C" fn checkers() -> i32 {
    INPUT.with(|b| {
        let input = b.borrow();
        let Ok(parsed) = psibase::Checkers::of_bytes(&input) else {
            return -1;
        };
        let mut result = Vec::new();
        for entry in parsed.entries() {
            result.extend_from_slice(&entry.account.value.to_le_bytes());
            result.extend_from_slice(&parsed.held_by(entry.account).unwrap());
        }
        answer(result)
    })
}

#[no_mangle]
pub extern "C" fn prepare(sign_in: bool, wrong_block: bool) -> i32 {
    INPUT.with(|b| {
        let input = b.borrow();
        let (block, raw) = input.split_at(32);
        let mut tx: Transaction = psio::from_pssz(raw).unwrap();
        // The same unit price as the signed-transaction fixtures in
        // Psibase's rust/psibase/tests/claims_vectors.rs.
        let check = claim_gas::SIGNATURE_CHECK;
        let k = check / 8192 + 1;
        let pair = claim_gas::Pair {
            limit: claim_gas::TOP * k,
            setup: 8192 * k - check,
        };
        let mut target = if sign_in {
            SignFor::sign_in(pair)
        } else {
            SignFor {
                ref_block_index: tx.tapos.refBlockIndex,
                block_id: block.try_into().unwrap(),
                pair,
            }
        };
        if wrong_block {
            target.ref_block_index ^= 1;
        }
        tx.tapos.claimBudget = 0xdead;
        match psibase::to_sign(tx, &target) {
            Err(psibase::NothingToSign::NotTheHeadsBlock) => -1,
            Err(_) => -2,
            Ok(signed) => {
                let mut result = signed.packed;
                result.extend_from_slice(&signed.id);
                result.extend_from_slice(&signed.signed_hash);
                answer(result)
            }
        }
    })
}

#[no_mangle]
pub extern "C" fn repack() -> i32 {
    INPUT.with(|b| {
        let input = b.borrow();
        let tx: psibase::SignedTransaction = psio::from_pssz(&input).unwrap();
        answer(psibase::signed_transaction(
            tx.transaction.bytes().to_vec(),
            tx.proofs,
        ))
    })
}

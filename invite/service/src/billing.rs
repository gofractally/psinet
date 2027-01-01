//! Who bills on this chain, and what this service asks of it.
//!
//! EVERY USE OF `psibase::services::virtual_server` IN THIS CRATE IS IN THIS FILE, so
//! that a move to a smaller interface is one edit here.
//!
//! No billing account is named anywhere in the crate. `transact` is asked which account
//! bills (`getBillingService`), and that account is called, whatever its name; where
//! `transact` names the null account nobody bills and nobody is called.
//!
//! What is asked of the account that bills, by the resource service's interface:
//!
//! - `get_billing_token()`: the token resources are billed in.
//!
//! And in the tests only, to have a chain with such a token (`testing`): `init()` and
//! `init_billing(fee_receiver, token)`.

use psibase::services::transact::Wrapper as Transact;
use psibase::services::virtual_server::Wrapper as Billing;
use psibase::{AccountNumber, ServiceWrapper};

/// The account that bills, by `transact`'s word, or none. (The call aborts the action
/// if it fails: a read that fails is never taken for "nobody bills".)
pub fn service() -> Option<AccountNumber> {
    let named = Transact::call().getBillingService();
    (named.value != 0).then_some(named)
}

/// The token resources are billed in: the token a sponsor's deposit and a campaign's
/// pool are kept in. None where nobody bills, or where whoever bills has named no
/// token yet.
pub fn token() -> Option<u32> {
    service().and_then(|billing| Billing::call_to(billing).get_billing_token())
}

/// For the tests: a chain on which the account that bills has a token.
#[cfg(test)]
pub mod testing {
    use super::Billing;
    use psibase::services::{staged_tx, transact};
    use psibase::tester::PRODUCER_ACCOUNT;
    use psibase::{AccountNumber, Chain, Push, ServiceWrapper};

    /// The account `transact` names as the one that bills on this chain.
    pub fn who_bills(chain: &Chain) -> AccountNumber {
        transact::Wrapper::push_from(chain, PRODUCER_ACCOUNT)
            .getBillingService()
            .get()
            .unwrap()
    }

    /// Starts the account that bills, as whoever installs it does: it answers
    /// questions from then on, and names no token yet. Answers who it is.
    pub fn start(chain: &Chain) -> AccountNumber {
        let billing = who_bills(chain);
        assert_ne!(billing.value, 0, "the test chain names no billing service");
        Billing::push_from_to(chain, billing, billing)
            .init()
            .get()
            .unwrap();
        chain.finish_block();
        billing
    }

    /// Has the account that bills take `token` as its token, with `fee_receiver` as
    /// the account its fees go to, as the billing service's own tests do it. Billing
    /// is not switched on: no transaction of a test is charged.
    ///
    /// Both actions go to the account `transact` names, not to an account named here.
    /// The second is the producers' to send: it is staged by the chain's producer, as
    /// that account.
    pub fn name_token(chain: &Chain, fee_receiver: AccountNumber, token: u32) {
        let billing = start(chain);
        let names = Billing::pack_from_to(billing, billing).init_billing(fee_receiver, token);
        staged_tx::Wrapper::push_from(chain, PRODUCER_ACCOUNT)
            .propose(vec![names], true)
            .get()
            .unwrap();
        chain.start_block();
    }
}

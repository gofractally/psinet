//! The invite service in Rust: sign-up by invitation on a sponsor's sub-account.
//!
//! NOT INSTALLED ANYWHERE YET: the invite service a chain runs is the C++ one beside
//! this crate. This crate grows beside it until it takes its place.
//!
//! A CAMPAIGN is what one sub-account of a sponsor may sign people up with. The sponsor
//! (`bob`) makes a sub-account (`bob+1`) whose auth service is this service, and
//! configures a campaign on it. Later actions of this service let that sub-account send
//! one thing only: the use of a link. This file has the ground: the campaign's record,
//! its money, its end, and the voiding of its links.
//!
//! WHERE THE MONEY IS. In escrows of the token service that this service holds in trust
//! for the sponsor, never in the sub-account's balance:
//!
//! - the DEPOSIT, `{this service, sponsor, KIND_DEPOSIT}`: the sponsor pays in and takes
//!   out itself, by plain transfers of the token service; this service takes from it;
//! - a campaign's POOL, `{this service, sponsor, KIND_POOL, tag}`, the tag being the
//!   sub-account's number under its sponsor (1 to 255): only this service moves it.
//!   `fund` moves deposit to pool; `defund` and `close` move pool to deposit.
//!
//! Both are in the token resources are billed in (src/billing.rs). A pool's token is
//! written in the campaign's record when the pool is first funded, and the pool is taken
//! out in that token whatever the chain bills in by then: money put aside is never left
//! where no action reaches it.
//!
//! WHO MAY DO WHAT.
//!
//! - `configure`, `fund`, `defund`, `revoke`: the sponsor, which is the account the
//!   sub-account is a sub-account of, and nobody else.
//! - `close`: the sponsor; and anybody once the campaign's end has passed, so that a
//!   sponsor who can send nothing still gets the pool back into the deposit.
//! - `setConfig`: this service's own account.
//! - `openDeposits` and the getters: anybody.
//!
//! VOIDING. An invitation names the sign-in sequence its sub-account had when it was
//! made. `revoke` and `close` move that number, which only the sub-account's auth
//! service may do for it, and every invitation made before is void from then on.
//!
//! NO TIMER: nothing here happens by itself. A campaign past its end stays as it is
//! until somebody sends `close`.

mod billing;
mod tables;

#[cfg(test)]
mod tests;

pub use tables::tables::{Campaign, Config, CAMPAIGN_CLOSED, CAMPAIGN_OPEN};

use psibase::services::tokens::Kind;

/// The kind of the escrow a sponsor's deposit is in.
pub const KIND_DEPOSIT: Kind = Kind::own(0);
// (The kind after it, `Kind::own(1)`, is kept for what a registered link holds.)
/// The kind of the escrow a campaign's pool is in.
pub const KIND_POOL: Kind = Kind::own(2);

/// The size of an issuer's key: a point of P-256, not compressed (04, X, Y).
pub const ISSUER_KEY_LEN: usize = 65;

/// The flavors of link a campaign may take today, as bits: 0 (plain) and 1 (with a
/// gift). Flavor 2, a sign-up host's, waits for the list of approved hosts.
pub const FLAVORS_TAKEN: u8 = 0b011;

/// What a sponsor states for a campaign (`configure`).
#[derive(
    Debug,
    Clone,
    PartialEq,
    Eq,
    psio::PsszPack,
    psio::PsszUnpack,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
#[allow(non_snake_case)]
pub struct CampaignTerms {
    /// The key that signs the campaign's free links: 65 bytes (04, X, Y). Empty: the
    /// campaign takes no free link.
    pub issuerKey: Vec<u8>,
    /// The flavors of link the campaign takes: bit n set for flavor n.
    pub flavors: u8,
    /// How many sign-ups the campaign may pay for in all.
    pub seats: u32,
    /// The largest sign-up transaction a link of the campaign pays for, in bytes.
    pub maxTransactionBytes: u32,
    /// The most claim gas such a transaction may state.
    pub maxClaimGas: u64,
    /// The second (since 1970) from which the campaign takes no link. 0: no end.
    pub expires: u64,
}

#[psibase::service(name = "invite", tables = "tables::tables")]
#[allow(non_snake_case)]
pub mod service {
    use crate::billing;
    use crate::tables::tables::*;
    use crate::{CampaignTerms, FLAVORS_TAKEN, ISSUER_KEY_LEN, KIND_DEPOSIT, KIND_POOL};
    use psibase::services::accounts::{self, Account, ACTS_AS_PRIMARY, HELD};
    use psibase::services::token_types::Quantity;
    use psibase::services::tokens::{self, Address, Tag, Terms, TransferFlags};
    use psibase::*;

    fn check(holds: bool, refusal: &str) {
        if !holds {
            abort_message(refusal);
        }
    }

    // ---- what is read of the chain ------------------------------------------------

    /// The time of the block being made, in seconds since 1970. Read from the
    /// chain's own status row: no service is called.
    fn now() -> u64 {
        let native = KvHandle::new(DbId::Native, &[], KvMode::Read);
        let status = kv_get::<StatusRow, _>(&native, &status_key())
            .unwrap()
            .unwrap();
        u64::from(status.current.time.ticks())
    }

    fn account(name: AccountNumber) -> Option<Account> {
        accounts::Wrapper::call().getAccount(name)
    }

    fn config() -> Config {
        ConfigTable::read()
            .get_index_pk()
            .get(&())
            .unwrap_or_default()
    }

    /// The sponsor of `child`, who must be the sender: the account `child` is a
    /// sub-account of. Nobody else speaks for a campaign.
    fn sponsor_sends(child: AccountNumber) -> AccountNumber {
        check(child.is_subaccount(), "a campaign is on a sub-account");
        let sponsor = child.base();
        check(
            get_sender() == sponsor,
            "only the account the sub-account is of may do this",
        );
        sponsor
    }

    fn campaign_of(child: AccountNumber) -> Campaign {
        match CampaignTable::read().get_index_pk().get(&child) {
            Some(campaign) => campaign,
            None => abort_message("the sub-account has no campaign"),
        }
    }

    fn ended(campaign: &Campaign) -> bool {
        campaign.expires != 0 && now() >= campaign.expires
    }

    // ---- where the money is ---------------------------------------------------------

    fn deposit_of(sponsor: AccountNumber) -> Address {
        Address::held(get_service(), sponsor, KIND_DEPOSIT)
    }

    fn pool_of(child: AccountNumber) -> Address {
        Address::tagged(
            get_service(),
            child.base(),
            KIND_POOL,
            Tag(u64::from(child.subaccount().0)),
        )
    }

    /// A deposit's terms: the sponsor takes out itself, and this service takes from it.
    fn deposit_terms() -> Terms {
        Terms::TRUSTEE_WITHDRAWS | Terms::BENEFICIARY_WITHDRAWS
    }

    fn billing_token() -> u32 {
        match billing::token() {
            Some(token) => token,
            None => abort_message("this chain has no token that resources are billed in"),
        }
    }

    fn held_at(token: u32, address: Address) -> u64 {
        if token == 0 {
            return 0;
        }
        tokens::Wrapper::call().getEscrow(token, address).amount.value
    }

    /// Moves `amount` between two escrows this service holds. `terms` are the terms
    /// of `to`: a row that is there must have exactly these, and a row this transfer
    /// opens has exactly these.
    fn move_funds(token: u32, from: Address, to: Address, amount: u64, terms: Terms, memo: &str) {
        tokens::Wrapper::call().transfer(
            token,
            from,
            to,
            Quantity::new(amount),
            Memo::new(memo.to_string()).unwrap(),
            Vec::new(),
            TransferFlags::NONE,
            terms,
        );
    }

    // ---- start and settings -------------------------------------------------------

    /// Starts the service: once, by whoever installs it. Again changes nothing.
    #[action]
    fn init() {
        let started = InitTable::read_write();
        if started.get_index_pk().get(&()).is_some() {
            return;
        }
        started.put(&InitRow {}).unwrap();
        ConfigTable::read_write().put(&Config::default()).unwrap();
    }

    #[pre_action(exclude(init))]
    fn check_init() {
        check(
            InitTable::read().get_index_pk().get(&()).is_some(),
            "the invite service is not started",
        );
    }

    /// Sets the limits every campaign is held to. This service's own account sends it:
    /// the network's governance. Campaigns configured before keep what they have.
    #[action]
    fn setConfig(config: Config) {
        check(
            get_sender() == get_service(),
            "only the invite service's own account sets its limits",
        );
        ConfigTable::read_write().put(&config).unwrap();
    }

    /// The limits every campaign is held to.
    #[action]
    fn getConfig() -> Config {
        config()
    }

    /// Has this service accept the token resources are billed in and offer deposits in
    /// it: from then on a sponsor's transfer to `{this service, sponsor, KIND_DEPOSIT}`
    /// opens its deposit. Anybody may send it; sent again it changes nothing.
    ///
    /// A pool is not offered: only this service's own transfer opens one (`fund`).
    #[action]
    fn openDeposits() {
        let token = billing_token();
        // A trustee holds only a token it has accepted, and offers nothing in one it
        // has not.
        tokens::Wrapper::call().accept(token);
        tokens::Wrapper::call().setOffer(token, KIND_DEPOSIT, Some(deposit_terms()));
    }

    // ---- a campaign -------------------------------------------------------------------

    /// States a campaign on the sub-account `child`. The sender is its sponsor.
    ///
    /// On a sub-account with no campaign, or whose campaign was closed, a new campaign
    /// starts: no seat is used. On one with an open campaign the terms are replaced and
    /// the seats used stay. Either way the record takes the sign-in sequence the
    /// sub-account has now: invitations that name another are not good.
    ///
    /// Nothing is voided here. A new issuer's key does refuse the links the old key
    /// signed for as long as it is the campaign's key; `revoke` voids them for good.
    ///
    /// Refused: a `child` that is no sub-account, or not the sender's; a sub-account
    /// that does not exist, is not under this service, is held, or acts as its primary
    /// account; a sponsor that is held; an issuer's key that is not 65 bytes starting
    /// with 04 (or empty); no flavor, or a flavor not taken; more seats, bytes or claim
    /// gas than the network's limits allow; an end that is not in the future.
    #[action]
    fn configure(child: AccountNumber, terms: CampaignTerms) {
        let sponsor = sponsor_sends(child);

        let Some(sub) = account(child) else {
            abort_message("the sub-account does not exist")
        };
        check(
            sub.authService == get_service(),
            "the sub-account is not under the invite service",
        );
        check(sub.state & HELD == 0, "the sub-account is held");
        check(
            sub.state & ACTS_AS_PRIMARY == 0,
            "the sub-account acts as its primary account",
        );
        check(sub.state == 0, "the sub-account is in a state this service does not know");
        // The chain asks a sponsor's hold of nobody when the sponsor's code calls this
        // service, or when the account that decides for a held account acts for it.
        let Some(owner) = account(sponsor) else {
            abort_message("the sponsor does not exist")
        };
        check(owner.state & HELD == 0, "the sponsor is held");

        let limits = config();
        check(
            terms.issuerKey.is_empty()
                || (terms.issuerKey.len() == ISSUER_KEY_LEN && terms.issuerKey[0] == 4),
            "an issuer's key is 65 bytes that start with 04, or none",
        );
        check(terms.flavors != 0, "a campaign takes at least one flavor of link");
        check(
            terms.flavors & !FLAVORS_TAKEN == 0,
            "a campaign names a flavor of link that is not taken",
        );
        check(
            terms.seats <= limits.maxSeats,
            "more seats than a campaign may have",
        );
        check(
            terms.maxTransactionBytes <= limits.maxTransactionBytes,
            "a larger sign-up transaction than a campaign may allow",
        );
        check(
            terms.maxClaimGas <= limits.maxClaimGas,
            "more claim gas than a campaign may allow",
        );
        check(
            terms.expires == 0 || terms.expires > now(),
            "the campaign's end is not in the future",
        );

        let campaigns = CampaignTable::read_write();
        let before = campaigns.get_index_pk().get(&child);
        let seats_used = match &before {
            Some(old) if old.state == CAMPAIGN_OPEN => old.seatsUsed,
            _ => 0,
        };
        campaigns
            .put(&Campaign {
                child,
                issuerKey: terms.issuerKey,
                authSequence: sub.authSequence,
                flavors: terms.flavors,
                seats: terms.seats,
                seatsUsed: seats_used,
                maxTransactionBytes: terms.maxTransactionBytes,
                maxClaimGas: terms.maxClaimGas,
                expires: terms.expires,
                state: CAMPAIGN_OPEN,
                // (a pool that was funded keeps its token, and is reached in it)
                token: before.map_or(0, |old| old.token),
            })
            .unwrap();
    }

    /// Moves `amount` from the sponsor's deposit to the pool of the campaign on
    /// `child`. The sender is the sponsor. The campaign is open and not past its end.
    ///
    /// The pool is in the token resources are billed in now. Where it was funded in
    /// another token before, it must be empty first (`defund`).
    #[action]
    fn fund(child: AccountNumber, amount: Quantity) {
        let sponsor = sponsor_sends(child);
        let mut campaign = campaign_of(child);
        check(campaign.state == CAMPAIGN_OPEN, "the campaign is closed");
        check(!ended(&campaign), "the campaign is past its end");
        check(amount.value > 0, "an amount is more than zero");

        let token = billing_token();
        if campaign.token != token {
            check(
                held_at(campaign.token, pool_of(child)) == 0,
                "the pool holds another token: take it out first",
            );
            campaign.token = token;
            CampaignTable::read_write().put(&campaign).unwrap();
        }
        move_funds(
            token,
            deposit_of(sponsor),
            pool_of(child),
            amount.value,
            Terms::TRUSTEE_WITHDRAWS,
            "to a campaign's pool",
        );
    }

    /// Moves `amount` from the pool of the campaign on `child` back to the sponsor's
    /// deposit. The sender is the sponsor. Open or closed, past its end or not, with
    /// the sub-account held or not: what is in a pool always goes home.
    #[action]
    fn defund(child: AccountNumber, amount: Quantity) {
        let sponsor = sponsor_sends(child);
        let campaign = campaign_of(child);
        check(amount.value > 0, "an amount is more than zero");
        check(campaign.token != 0, "the pool was never funded");
        move_funds(
            campaign.token,
            pool_of(child),
            deposit_of(sponsor),
            amount.value,
            deposit_terms(),
            "from a campaign's pool",
        );
    }

    /// Ends the campaign on `child`: its links are void, its pool goes back to the
    /// sponsor's deposit, and it takes nothing more. The sender is the sponsor, or,
    /// once the campaign's end has passed, anybody. `configure` starts a new campaign
    /// on the same sub-account.
    #[action]
    fn close(child: AccountNumber) {
        check(child.is_subaccount(), "a campaign is on a sub-account");
        let mut campaign = campaign_of(child);
        check(campaign.state == CAMPAIGN_OPEN, "the campaign is closed");
        check(
            get_sender() == child.base() || ended(&campaign),
            "only the sponsor closes a campaign before its end",
        );

        // This service's own record first; then the two services it calls.
        campaign.state = CAMPAIGN_CLOSED;
        CampaignTable::read_write().put(&campaign).unwrap();

        // Every invitation made so far names the number this moves. (Where the
        // sub-account is no longer under this service nothing moves, and nothing is
        // sent as it by this service's word either.)
        accounts::Wrapper::call().incAuthSeq(child);

        let pool = pool_of(child);
        let left = held_at(campaign.token, pool);
        if left > 0 {
            move_funds(
                campaign.token,
                pool,
                deposit_of(child.base()),
                left,
                deposit_terms(),
                "a campaign closed",
            );
        }
    }

    /// Voids every invitation of the campaign on `child` made so far, and leaves the
    /// campaign open with its seats and its pool. The sender is the sponsor. The
    /// invitations made from now on name the sub-account's new sign-in sequence.
    #[action]
    fn revoke(child: AccountNumber) {
        sponsor_sends(child);
        let mut campaign = campaign_of(child);
        check(campaign.state == CAMPAIGN_OPEN, "the campaign is closed");

        let Some(before) = account(child) else {
            abort_message("the sub-account does not exist")
        };
        // Only an account's auth service moves its number this way: for a
        // sub-account that left this service nothing would move, and that is said.
        accounts::Wrapper::call().incAuthSeq(child);
        let after = account(child).map_or(before.authSequence, |sub| sub.authSequence);
        check(
            after != before.authSequence,
            "the sub-account is not under the invite service",
        );
        campaign.authSequence = after;
        CampaignTable::read_write().put(&campaign).unwrap();
    }

    // ---- what anybody may read ------------------------------------------------------

    /// The campaign on `child`, open or closed; none where there never was one.
    #[action]
    fn getCampaign(child: AccountNumber) -> Option<Campaign> {
        CampaignTable::read().get_index_pk().get(&child)
    }

    /// What `sponsor` has on deposit with this service, in the token resources are
    /// billed in. Zero where the chain has no such token.
    #[action]
    fn getDeposit(sponsor: AccountNumber) -> Quantity {
        Quantity::new(held_at(
            billing::token().unwrap_or(0),
            deposit_of(sponsor),
        ))
    }

    /// What the pool of the campaign on `child` holds, in the pool's own token
    /// (`Campaign::token`). Zero where there is no campaign or it was never funded.
    #[action]
    fn getPool(child: AccountNumber) -> Quantity {
        let token = CampaignTable::read()
            .get_index_pk()
            .get(&child)
            .map_or(0, |campaign| campaign.token);
        Quantity::new(held_at(token, pool_of(child)))
    }
}

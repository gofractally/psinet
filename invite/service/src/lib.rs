//! The invite service in Rust: sign-up by invitation on a sponsor's sub-account.
//!
//! NOT INSTALLED ANYWHERE YET: the invite service a chain runs is the C++ one beside
//! this crate. This crate grows beside it until it takes its place.
//!
//! A CAMPAIGN is what one sub-account of a sponsor may sign people up with. The sponsor
//! (`bob`) makes a sub-account (`bob+1`) whose auth service is this service, and
//! configures a campaign on it. As that sub-account's auth service, this service lets one
//! thing be sent as it: the use of a link (`redeem`), by whoever holds the link.
//!
//! A LINK carries an invitation (the crate `invite-statement` has its bytes) and the
//! private half of a temporary key. A FREE link is the invitation and its issuer's
//! signature and nothing on the chain: the campaign's record names the issuer's key.
//! Today a link makes an account and nothing more: links with funds, registered links
//! and links into an app are refused until they are built.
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
//! - `redeem`: the sub-account, as the one action of a transaction that is signed with
//!   the invitation's temporary key. Not the sponsor in its name, and no service.
//! - `configure`, `fund`, `defund`, `revoke`: the sponsor, which is the account the
//!   sub-account is a sub-account of, and nobody else.
//! - `close`: the sponsor; and anybody once the campaign's end has passed, so that a
//!   sponsor who can send nothing still gets the pool back into the deposit.
//! - `setConfig`: this service's own account.
//! - `openDeposits` and the getters: anybody.
//! - The auth interface (`checkAuthSys` and the rest) is a set of questions: anybody may
//!   ask, nothing is stored by an answer, and an answer lets nothing through by itself.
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

pub use tables::tables::{Campaign, Config, Receipt, Use, CAMPAIGN_CLOSED, CAMPAIGN_OPEN};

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
    use psibase::services::auth_sig::{self, KeySpec};
    use psibase::services::token_types::Quantity;
    use psibase::services::tokens::{self, Address, Tag, Terms, TransferFlags};
    use psibase::services::transact::auth_interface::READ_ONLY_FLAG;
    use psibase::services::transact::{self, ServiceMethod};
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
        u64::from(status().current.time.ticks())
    }

    /// The chain's own status row: its id, the block being made, its head.
    fn status() -> StatusRow {
        let native = KvHandle::new(DbId::Native, &[], KvMode::Read);
        kv_get::<StatusRow, _>(&native, &status_key())
            .unwrap()
            .unwrap()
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

    /// The row of the sub-account `child`, where a campaign may be stated on it and a
    /// link of it used: it is under this service, is not held, does not act as its
    /// primary account, and its sponsor is not held.
    fn in_good_standing(child: AccountNumber) -> Account {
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
        // The chain does not stop what is sent as a sub-account whose sponsor is held,
        // nor a held sponsor's code when it calls this service, nor the account that
        // decides for a held account when it acts for it. This service refuses all.
        let Some(sponsor) = account(child.base()) else {
            abort_message("the sponsor does not exist")
        };
        check(sponsor.state & HELD == 0, "the sponsor is held");
        sub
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
        sponsor_sends(child);
        let sub = in_good_standing(child);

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

    // ---- the sub-account's auth service: the use of a link, and nothing else ---------

    const ONE_ACTION: &str = "the use of a link is the only action of its transaction";
    const ONE_CLAIM: &str = "the use of a link carries one claim: the link's temporary key";
    const NO_CHECKER: &str = "the claim does not name a checker this chain has for its key now";

    fn redeem_method() -> MethodNumber {
        MethodNumber::new(method_raw!("redeem"))
    }

    /// The sub-account's row and its campaign, where the chain's state lets a link of
    /// the campaign be used now. It writes nothing.
    fn usable(child: AccountNumber) -> (Account, Campaign) {
        // (Anybody makes a new account that is no sub-account with this service as its
        // auth service: the accounts service asks nobody. Nothing is sent as it.)
        check(
            child.is_subaccount(),
            "a link is used as its sponsor's sub-account",
        );
        let sub = in_good_standing(child);
        let campaign = campaign_of(child);
        check(campaign.state == CAMPAIGN_OPEN, "the campaign is closed");
        check(!ended(&campaign), "the campaign is past its end");
        // (They differ where the sub-account's number was moved past this service:
        // the sponsor may act as its sub-account, and so give it code.)
        check(
            campaign.authSequence == sub.authSequence,
            "the campaign's links were voided",
        );
        check(
            !campaign.issuerKey.is_empty(),
            "the campaign takes no free link",
        );
        check(
            campaign.seatsUsed < campaign.seats,
            "the campaign has no seat left",
        );
        (sub, campaign)
    }

    /// The claims of the use of a link: one, whose checker is one this chain has for
    /// the claim's key now. Any stored code can be named in a claim, code that accepts
    /// every proof too: a claim of such code proves nothing about who signed.
    fn one_held_claim(claims: &[Claim]) {
        check(claims.len() == 1, ONE_CLAIM);
        check(
            is_current_checker(&claims[0].verifier, &claims[0].rawData),
            NO_CHECKER,
        );
    }

    /// The transaction being run, held to what the use of a link is: one action, which
    /// is `redeem` sent by `child`; not sequenced; one claim, held as `one_held_claim`
    /// holds it.
    ///
    /// - One action: a second one would ride on the link, and the sub-account pays.
    /// - Not sequenced: a sequenced transaction moves its sender's sequence, and one
    ///   guest would move it under another guest's transaction.
    fn whole_transaction(child: AccountNumber) -> Transaction {
        let transaction = transact::Wrapper::call().getTransaction();
        check(transaction.actions.len() == 1, ONE_ACTION);
        let action = &transaction.actions[0];
        check(
            action.sender == child
                && action.service == get_service()
                && action.method == redeem_method(),
            ONE_ACTION,
        );
        check(
            transaction.tapos.flags & Tapos::SEQUENCED_FLAG == 0,
            "the use of a link is not a sequenced transaction",
        );
        one_held_claim(&transaction.claims);
        transaction
    }

    /// Whether `sender` may send `action` with `claims`: asked by `transact` for a
    /// sub-account under this service, once before a transaction is taken (read-only:
    /// there is no transaction to read then, and no proof was checked yet) and again
    /// when it runs.
    ///
    /// Yes only to `redeem` of this service, on a campaign that can take a link now,
    /// with one claim held to a current checker. Before a transaction is taken the
    /// claims are the ones the question names; when it runs, the transaction is read
    /// and held whole (`whole_transaction`), its own claims with it. Everything else
    /// is refused, in words: the answer is never a plain no.
    ///
    /// NOTHING IS WRITTEN HERE, in either mode. And a yes here lets nothing through by
    /// itself: `redeem` holds the invitation, the issuer's signature and the temporary
    /// key to the transaction when it runs.
    #[action]
    fn checkAuthSys(
        flags: u32,
        sender: AccountNumber,
        action: ServiceMethod,
        claims: Vec<Claim>,
    ) -> bool {
        check(
            action.service == get_service() && action.method == redeem_method(),
            "only the use of a link is sent as this sub-account",
        );
        usable(sender);
        if flags & READ_ONLY_FLAG != 0 {
            one_held_claim(&claims);
        } else {
            whole_transaction(sender);
        }
        true
    }

    /// No account moves onto this service: an account that exists would then be
    /// reached by whoever holds a link. A sponsor makes its sub-account on it, which
    /// the accounts service does not ask about.
    #[action]
    #[allow(unused_variables)]
    fn canAuthUserSys(user: AccountNumber) {
        abort_message("no account moves onto the invite service");
    }

    // (`canActAsSys` is not answered: a sub-account under this service never acts as
    // its primary account. The accounts service takes an auth service that lacks the
    // action for a no.)

    /// Nobody stands behind a sub-account under this service: no other account's word
    /// sends anything as it.
    #[action]
    #[allow(unused_variables)]
    fn getDlgsSys(sender: AccountNumber) -> Vec<AccountNumber> {
        Vec::new()
    }

    #[action]
    #[allow(unused_variables)]
    fn isAuthSys(sender: AccountNumber, authorizers: Vec<AccountNumber>) -> bool {
        false
    }

    #[action]
    #[allow(unused_variables)]
    fn isRejectSys(sender: AccountNumber, rejecters: Vec<AccountNumber>) -> bool {
        false
    }

    // ---- the use of a link -------------------------------------------------------------

    /// The claim gas the transaction states, as `transact` reads it for whoever bills:
    /// the library's reading of the header's budget under the pair in force at the
    /// block the transaction names.
    fn stated_claim_gas(tapos: &Tapos) -> u64 {
        let named = status()
            .head
            .as_ref()
            .and_then(|head| named_block(head.header.blockNum, tapos.refBlockIndex));
        let Some(named) = named else {
            abort_message("the transaction names no block")
        };
        let native = KvHandle::new(DbId::Native, &[], KvMode::Read);
        let record = kv_get::<ClaimGasRow, _>(&native, &claim_gas_key())
            .unwrap()
            .unwrap_or_default()
            .record();
        claim_gas::gas(
            claim_gas::in_force(&record, Some(named)).limit,
            tapos.claimBudget,
        )
    }

    /// Whether `key`, as a claim holds a key, is the temporary key `temporary` (04, X,
    /// Y): the same point in either form, or its mirror, whose private half is known
    /// to whoever knows the temporary key's.
    fn is_the_temporary_key(key: &[u8], temporary: &[u8; invite_statement::KEY_LEN]) -> bool {
        match ec_point(key, KeyType::Secp256r1) {
            Some(point) if point.len() >= 33 => point[1..33] == temporary[1..33],
            _ => false,
        }
    }

    /// Uses a free link: makes the account `account`, with the keys `owner` and
    /// `active` under auth-sig and the link's sponsor as its recovery partner.
    ///
    /// `statement` is the invitation's 320 bytes, `signature` its issuer's signature
    /// over the invitation's digest (64 bytes, r then s, s in its low form: what the
    /// chain's checker of P-256 keys takes).
    ///
    /// The sender is the invitation's sub-account, and this is the one action of a
    /// transaction signed with the invitation's temporary key. Whoever holds the link
    /// chooses the name and the keys and nothing else.
    ///
    /// Refused, each in its own words:
    /// - called by a service, or run for the sub-account by another account (the
    ///   sponsor may act as its sub-account: the claims are then another
    ///   transaction's);
    /// - a campaign that cannot take a link now (`usable`), a transaction that is not
    ///   the use of a link (`whole_transaction`);
    /// - an invitation for another chain, invite service, sub-account or sponsor, or
    ///   one that names another sign-in sequence than the sub-account has: it was
    ///   voided;
    /// - an invitation before its time or past it;
    /// - a transaction not signed with the invitation's temporary key: whoever saw
    ///   the invitation and lacks that key uses nothing;
    /// - a transaction larger, or stating more claim gas, than the invitation allows,
    ///   and an invitation that allows more than its campaign;
    /// - an invitation the campaign's issuer did not sign, by the chain's own checker
    ///   for the key;
    /// - a flavor the campaign does not take; a link used as often as it may be; a
    ///   campaign with no seat left;
    /// - the temporary key as a key of the new account: the sponsor or a sign-up host
    ///   may know it;
    /// - a name that is an account already.
    ///
    /// What this service keeps of it is written first, and the account is made last.
    #[action]
    fn redeem(
        statement: Vec<u8>,
        signature: Vec<u8>,
        account: AccountNumber,
        owner: KeySpec,
        active: KeySpec,
    ) {
        check(
            psibase_service::call_frame().top,
            "the use of a link is an action of a transaction itself",
        );
        let child = get_sender();
        let (sub, mut campaign) = usable(child);
        let transaction = whole_transaction(child);

        let invitation = match invite_statement::Statement::decode(&statement) {
            Ok(invitation) => invitation,
            Err(refusal) => abort_message(&refusal.to_string()),
        };
        // (`decode` took the length.)
        let mut bytes = [0u8; invite_statement::STATEMENT_LEN];
        bytes.copy_from_slice(&statement);

        // Whose it is.
        check(
            invitation.chain_id == status().chainId,
            "the invitation is for another chain",
        );
        check(
            invitation.invite_service == get_service().value,
            "the invitation is for another invite service",
        );
        check(
            invitation.child == child.value,
            "the invitation is for another sub-account",
        );
        check(
            invitation.parent == child.base().value,
            "the invitation names another sponsor",
        );
        check(
            invitation.auth_sequence == sub.authSequence,
            "the invitation was voided",
        );

        // When.
        let at = now();
        check(invitation.valid_from <= at, "the invitation is not good yet");
        check(at < invitation.expires, "the invitation has expired");

        // Who sends it: the holder of the temporary key.
        let temporary = invite_statement::claim_key(&invitation.temporary_key);
        check(
            compressed_key(&transaction.claims[0].rawData) == compressed_key(&temporary),
            "the transaction is not signed with the invitation's temporary key",
        );

        // What the sub-account pays for.
        check(
            invitation.max_transaction_bytes <= campaign.maxTransactionBytes,
            "the invitation allows a larger transaction than its campaign",
        );
        check(
            invitation.max_claim_gas <= campaign.maxClaimGas,
            "the invitation allows more claim gas than its campaign",
        );
        check(
            psio::to_pssz(&transaction).len() as u64
                <= u64::from(invitation.max_transaction_bytes),
            "the transaction is larger than the invitation allows",
        );
        check(
            stated_claim_gas(&transaction.tapos) <= invitation.max_claim_gas,
            "the transaction states more claim gas than the invitation allows",
        );

        // What the campaign takes.
        check(
            !invitation.is_registered(),
            "a registered link is not taken yet",
        );
        check(
            invitation.flavor < 8 && campaign.flavors & (1 << invitation.flavor) != 0,
            "the campaign does not take this flavor of link",
        );
        check(
            invitation.billing == 0
                && invitation.token == 0
                && invitation.starter_fuel == 0
                && invitation.gift == 0,
            "a link with funds is not taken yet",
        );
        check(
            invitation.app == 0 && invitation.app_arg == [0u8; 32],
            "a link that names an app is not taken yet",
        );
        check(
            invitation.optional_target == 0 || invitation.optional_target == account.value,
            "the invitation is for another account",
        );

        // The issuer's word: the campaign's key signed these bytes, by the checker the
        // chain has for the key now.
        check(
            invitation.issuer_key[..] == campaign.issuerKey[..],
            "the invitation names another issuer's key",
        );
        let issuer = invite_statement::claim_key(&invitation.issuer_key);
        let Some(checker) = verifier_for(&issuer).and_then(checker_hash) else {
            abort_message("this chain has no checker for the issuer's key")
        };
        check(
            checker_accepts(
                &checker,
                &invite_statement::digest(&bytes),
                &issuer,
                &signature,
            ),
            "the issuer did not sign this invitation",
        );

        // The new account.
        for key in [&owner, &active] {
            check(
                !is_the_temporary_key(&key.key.0, &invitation.temporary_key),
                "the link's temporary key cannot be a key of the new account",
            );
        }
        check(
            !accounts::Wrapper::call().exists(account),
            "the account exists already",
        );

        // What this service keeps: the link's use, the campaign's seat, the receipt.
        let uses = UseTable::read_write();
        let mut used = uses
            .get_index_pk()
            .get(&(child, sub.authSequence, invitation.invite_id))
            .unwrap_or(Use {
                child,
                authSequence: sub.authSequence,
                inviteId: invitation.invite_id,
                count: 0,
            });
        check(
            used.count < invitation.max_uses,
            "the invitation's uses are spent",
        );
        used.count += 1;
        uses.put(&used).unwrap();

        campaign.seatsUsed += 1;
        CampaignTable::read_write().put(&campaign).unwrap();

        let counts = SignupCountTable::read_write();
        let mut made = counts.get_index_pk().get(&()).unwrap_or_default();
        made.count += 1;
        counts.put(&made).unwrap();
        ReceiptTable::read_write()
            .put(&Receipt {
                account,
                child,
                sequence: made.count,
                inviteId: invitation.invite_id,
                app: AccountNumber::new(invitation.app),
                appArg: invitation.app_arg,
            })
            .unwrap();

        // Last, the account. Its recovery partner is the sponsor: the account the
        // sub-account is of, never this service and never the sub-account.
        auth_sig::Wrapper::call().newAccount(account, owner, active, Some(child.base()));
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
    /// The record of the sign-up that made `account`; none for an account no link of
    /// this service made.
    #[action]
    fn getReceipt(account: AccountNumber) -> Option<Receipt> {
        ReceiptTable::read().get_index_pk().get(&account)
    }

    /// How many accounts the free link `inviteId` of `child` has made, for invitations
    /// that name the sign-in sequence `authSequence`.
    #[action]
    fn getUses(child: AccountNumber, authSequence: u64, inviteId: [u8; 16]) -> u32 {
        UseTable::read()
            .get_index_pk()
            .get(&(child, authSequence, inviteId))
            .map_or(0, |used| used.count)
    }

    #[action]
    fn getPool(child: AccountNumber) -> Quantity {
        let token = CampaignTable::read()
            .get_index_pk()
            .get(&child)
            .map_or(0, |campaign| campaign.token);
        Quantity::new(held_at(token, pool_of(child)))
    }
}

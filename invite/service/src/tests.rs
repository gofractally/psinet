//! The tests of the ground: a campaign's record, its money, its end, and the voiding of its
//! links. The use of a link has a file of its own (tests/redeem.rs). Each test has a chain
//! of its own with this crate's package on it.
//!
//! What is read of the chain is read without a transaction (`ask!`, or the chain's rows),
//! so that a reading never moves what it reads.

use crate::billing::testing::name_token;
use crate::{
    Campaign, CampaignTerms, Config, Wrapper as Invite, CAMPAIGN_CLOSED, CAMPAIGN_OPEN,
    KIND_DEPOSIT, KIND_POOL,
};
use psibase::services::accounts::{
    self, Account, NewAccountMode, Wrapper as Accounts, ACTS_AS_PRIMARY, HELD,
};
use psibase::services::token_types::{Precision, Quantity};
use psibase::services::tokens::{
    self, Address, Escrow, Tag, Terms, TransferFlags, Wrapper as Tokens, STATE_ACCEPT,
};
use psibase::services::{auth_any, transact};
use psibase::tester::PRODUCER_ACCOUNT;
use psibase::{
    account, status_key, AccountNumber, Chain, DbId, MicroSeconds, Push, ServiceWrapper,
    StatusRow, Subaccount,
};

/// This service's account.
const SERVICE: AccountNumber = Invite::SERVICE;
/// The sponsor.
const BOB: AccountNumber = account!("bob");
/// Somebody else.
const ALICE: AccountNumber = account!("alice");
/// The issuer of the token resources are billed in, on a chain that has one.
const MINTER: AccountNumber = account!("minter");
/// Where the billing service's fees go.
const FEES: AccountNumber = account!("fees");

/// `of`'s sub-account number `n`.
fn sub(of: AccountNumber, n: u8) -> AccountNumber {
    of.with_subaccount(Subaccount(n))
}

/// The sub-account the tests put a campaign on: `bob+1`.
fn child() -> AccountNumber {
    sub(BOB, 1)
}

/// What a service answers to an action, asked without a transaction.
macro_rules! ask {
    ($chain:expr, $action:expr, $answer:ty) => {{
        let trace = $chain.run_action(psibase::RunMode::RPC, false, $action);
        assert!(trace.error.is_none(), "{:?}", trace.error_text());
        psio::from_pssz::<$answer>(&trace.action_traces[0].raw_retval).unwrap()
    }};
}

// The use of a link, through both doors: the question before a transaction is taken, and
// the transaction itself. (Declared here, below `ask!`, which it uses.)
mod redeem;

/// The time of the block being made, in seconds: what the service reads as now.
fn now(chain: &Chain) -> u64 {
    let status = chain
        .kv_get::<StatusRow, _>(StatusRow::DB, &status_key())
        .unwrap()
        .unwrap();
    u64::from(status.current.time.ticks())
}

fn campaign(chain: &Chain, child: AccountNumber) -> Option<Campaign> {
    ask!(chain, Invite::pack_from(ALICE).getCampaign(child), Option<Campaign>)
}

fn account_row(chain: &Chain, name: AccountNumber) -> Account {
    ask!(chain, Accounts::pack_from(ALICE).getAccount(name), Option<Account>)
        .expect("the account exists")
}

/// Writes `row` over the row the accounts service keeps for the account, from outside the
/// chain: for a row that no action of the chain is known to the tests to give. The row is
/// found by what it holds.
fn write_account_row(chain: &mut Chain, row: &Account) {
    let wanted = psio::to_pssz(&account_row(chain, row.accountNum));
    let keys: Vec<Vec<u8>> = chain
        .database_rows(DbId::Service)
        .into_iter()
        .filter(|(_, size)| *size == wanted.len())
        .map(|(key, _)| key)
        .filter(|key| chain.kv_get_bytes(DbId::Service, key).as_deref() == Some(&wanted[..]))
        .collect();
    assert_eq!(keys.len(), 1, "one row holds the account");
    // (A chain takes a row from outside only between two blocks, and keeps it once the
    // state is committed.)
    chain.finish_block();
    chain.kv_put_bytes(DbId::Service, &keys[0], &psio::to_pssz(row));
    chain.commit_state();
    chain.start_block();
    assert_eq!(
        psio::to_pssz(&account_row(chain, row.accountNum)),
        psio::to_pssz(row),
        "the accounts service reads the row the test wrote"
    );
}

/// An issuer's key as a campaign takes one: 65 bytes that start with 04.
fn issuer_key() -> Vec<u8> {
    let mut key = vec![4u8];
    key.extend([7u8; 64]);
    key
}

/// Terms every limit of a new chain allows.
fn terms() -> CampaignTerms {
    CampaignTerms {
        issuerKey: issuer_key(),
        flavors: 0b01,
        seats: 10,
        maxTransactionBytes: 2048,
        maxClaimGas: 1 << 20,
        expires: 0,
    }
}

/// The ground of every test: bob, alice, and bob's sub-account `bob+1` under this service.
fn ground(chain: &Chain) {
    chain.new_account(BOB).unwrap();
    chain.new_account(ALICE).unwrap();
    let made = Accounts::push_from(chain, BOB)
        .newAccount(child(), SERVICE, NewAccountMode::RequireNew)
        .get()
        .unwrap();
    assert!(made, "bob makes bob+1 under the invite service");
    let row = account_row(chain, child());
    assert_eq!(
        (row.authService, row.authSequence, row.state),
        (SERVICE, 0, 0),
        "(the sub-account's auth service, its sign-in sequence, its state) when made"
    );
    chain.start_block();
}

fn configure(chain: &Chain, sender: AccountNumber, child: AccountNumber, terms: CampaignTerms) {
    Invite::push_from(chain, sender)
        .configure(child, terms)
        .get()
        .unwrap();
    chain.start_block();
}

/// `configure` by `sender` is refused with `words`.
#[track_caller]
fn configure_refused(
    chain: &Chain,
    sender: AccountNumber,
    child: AccountNumber,
    terms: CampaignTerms,
    words: &str,
) {
    Invite::push_from(chain, sender)
        .configure(child, terms)
        .match_error(words)
        .unwrap();
    chain.start_block();
}

// ---- money --------------------------------------------------------------------------

/// A chain that bills in a token, with this service open to deposits in it, and bob
/// holding `BOBS` of it. Billing is not switched on: no transaction here is charged.
const BOBS: u64 = 1_000_0000;

fn billing_ground(chain: &Chain) -> u32 {
    for name in [MINTER, FEES] {
        chain.new_account(name).unwrap();
    }
    let supply: u64 = 21_000_000_0000;
    let token = Tokens::push_from(chain, MINTER)
        .create(Precision::new(4).unwrap(), Quantity::from(supply))
        .get()
        .unwrap();
    Tokens::push_from(chain, MINTER)
        .mint(token, Quantity::from(supply), "".into())
        .get()
        .unwrap();
    for setting in [
        tokens::TokenSettings::UNRECALLABLE,
        tokens::TokenSettings::UNFREEZABLE,
        tokens::TokenSettings::UNCANCELLABLE,
    ] {
        Tokens::push_from(chain, MINTER)
            .setTokenConf(token, setting)
            .get()
            .unwrap();
    }
    for holder in [FEES, PRODUCER_ACCOUNT, BOB, ALICE] {
        Tokens::push_from(chain, holder).accept(token).get().unwrap();
        Tokens::push_from(chain, holder)
            .setState(token, STATE_ACCEPT)
            .get()
            .unwrap();
    }
    chain.finish_block();
    name_token(chain, FEES, token);

    // Anybody opens the service to deposits.
    Invite::push_from(chain, ALICE).openDeposits().get().unwrap();
    pay(chain, token, MINTER, Address::own(MINTER), Address::own(BOB), BOBS).unwrap();
    chain.start_block();
    token
}

/// A plain transfer of the token service, sent by `sender`.
fn pay(
    chain: &Chain,
    token: u32,
    sender: AccountNumber,
    from: Address,
    to: Address,
    amount: u64,
) -> Result<(), psibase::Error> {
    let sent = Tokens::push_from(chain, sender).transfer(
        token,
        from,
        to,
        amount.into(),
        "".into(),
        vec![],
        TransferFlags::NONE,
        Terms::NONE,
    );
    chain.start_block();
    sent.get().map(|_| ())
}

fn deposit_of(sponsor: AccountNumber) -> Address {
    Address::held(SERVICE, sponsor, KIND_DEPOSIT)
}

fn pool_of(child: AccountNumber) -> Address {
    Address::tagged(
        SERVICE,
        child.base(),
        KIND_POOL,
        Tag(u64::from(child.subaccount().0)),
    )
}

/// What is at an escrow of `token`, by the token service's own word to its beneficiary.
fn escrow(chain: &Chain, token: u32, address: Address) -> Escrow {
    ask!(
        chain,
        Tokens::pack_from(address.beneficiary).getEscrow(token, address),
        Escrow
    )
}

fn balance(chain: &Chain, token: u32, of: AccountNumber) -> u64 {
    ask!(chain, Tokens::pack_from(of).getBalance(token, of), Quantity).value
}

/// (bob's balance, bob's deposit, the pool of `bob+1`), by the token service's word.
fn bobs(chain: &Chain, token: u32) -> (u64, u64, u64) {
    (
        balance(chain, token, BOB),
        escrow(chain, token, deposit_of(BOB)).amount.value,
        escrow(chain, token, pool_of(child())).amount.value,
    )
}

// ---- start and limits ---------------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn the_service_starts_with_its_limits_and_no_campaign(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    assert_eq!(
        ask!(chain, Invite::pack_from(ALICE).getConfig(), Config),
        Config::default(),
        "the limits of a chain whose governance has said nothing"
    );
    assert_eq!(campaign(&chain, child()), None, "a sub-account nobody configured");

    // Starting it again changes nothing: the limits set meanwhile stay.
    let limits = Config {
        maxSeats: 5,
        maxTransactionBytes: 1000,
        maxClaimGas: 77,
    };
    Invite::push_from(&chain, SERVICE)
        .setConfig(limits.clone())
        .get()?;
    chain.start_block();
    Invite::push_from(&chain, ALICE).init().get()?;
    chain.start_block();
    assert_eq!(
        ask!(chain, Invite::pack_from(ALICE).getConfig(), Config),
        limits,
        "the limits after `init` was sent again"
    );
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn only_the_services_own_account_sets_the_limits_and_a_campaign_is_held_to_them(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let limits = Config {
        maxSeats: 5,
        maxTransactionBytes: 1000,
        maxClaimGas: 77,
    };
    for outsider in [BOB, ALICE] {
        Invite::push_from(&chain, outsider)
            .setConfig(limits.clone())
            .match_error("only the invite service's own account sets its limits")?;
        chain.start_block();
    }
    assert_eq!(
        ask!(chain, Invite::pack_from(ALICE).getConfig(), Config),
        Config::default(),
        "the limits after two accounts that are not the service tried"
    );
    Invite::push_from(&chain, SERVICE)
        .setConfig(limits.clone())
        .get()?;
    chain.start_block();

    let at_the_limits = CampaignTerms {
        seats: 5,
        maxTransactionBytes: 1000,
        maxClaimGas: 77,
        ..terms()
    };
    configure_refused(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            seats: 6,
            ..at_the_limits.clone()
        },
        "more seats than a campaign may have",
    );
    configure_refused(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            maxTransactionBytes: 1001,
            ..at_the_limits.clone()
        },
        "a larger sign-up transaction than a campaign may allow",
    );
    configure_refused(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            maxClaimGas: 78,
            ..at_the_limits.clone()
        },
        "more claim gas than a campaign may allow",
    );
    assert_eq!(campaign(&chain, child()), None, "after three refusals");
    configure(&chain, BOB, child(), at_the_limits);
    assert_eq!(campaign(&chain, child()).map(|c| c.seats), Some(5));
    Ok(())
}

// ---- who configures what --------------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn bob_configures_a_campaign_on_his_sub_account(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let end = now(&chain) + 1000;
    let first = CampaignTerms {
        expires: end,
        ..terms()
    };
    configure(&chain, BOB, child(), first);
    assert_eq!(
        campaign(&chain, child()),
        Some(Campaign {
            child: child(),
            issuerKey: issuer_key(),
            authSequence: 0,
            flavors: 0b01,
            seats: 10,
            seatsUsed: 0,
            maxTransactionBytes: 2048,
            maxClaimGas: 1 << 20,
            expires: end,
            state: CAMPAIGN_OPEN,
            token: 0,
        }),
        "the campaign as bob stated it"
    );
    // Configuring moves nothing of the sub-account.
    assert_eq!(account_row(&chain, child()).authSequence, 0);

    // Stated again, the terms are replaced: another key, both flavors, no free link.
    let second = CampaignTerms {
        issuerKey: Vec::new(),
        flavors: 0b11,
        seats: 3,
        maxTransactionBytes: 512,
        maxClaimGas: 9,
        expires: 0,
    };
    configure(&chain, BOB, child(), second);
    let now_has = campaign(&chain, child()).unwrap();
    assert_eq!(
        (
            now_has.issuerKey,
            now_has.flavors,
            now_has.seats,
            now_has.maxTransactionBytes,
            now_has.maxClaimGas,
            now_has.expires,
            now_has.state
        ),
        (Vec::new(), 0b11, 3, 512, 9, 0, CAMPAIGN_OPEN),
        "the campaign as bob stated it the second time"
    );
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn terms_that_are_no_terms_are_refused(chain: psibase::Chain) -> Result<(), psibase::Error> {
    ground(&chain);
    let key = "an issuer's key is 65 bytes that start with 04, or none";
    let mut short = issuer_key();
    short.pop();
    let mut long = issuer_key();
    long.push(7);
    let mut compressed = issuer_key();
    compressed[0] = 2;
    for bad in [short, long, compressed, vec![4u8]] {
        configure_refused(
            &chain,
            BOB,
            child(),
            CampaignTerms {
                issuerKey: bad,
                ..terms()
            },
            key,
        );
    }
    configure_refused(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            flavors: 0,
            ..terms()
        },
        "a campaign takes at least one flavor of link",
    );
    // Flavor 2 (a sign-up host's) and every bit above it.
    for bit in 2..8 {
        configure_refused(
            &chain,
            BOB,
            child(),
            CampaignTerms {
                flavors: 0b01 | (1 << bit),
                ..terms()
            },
            "a campaign names a flavor of link that is not taken",
        );
    }
    // An end that is this block's time is not in the future; one second more is.
    let this_block = now(&chain);
    configure_refused(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            expires: this_block,
            ..terms()
        },
        "the campaign's end is not in the future",
    );
    assert_eq!(campaign(&chain, child()), None, "after every refusal");
    let next = now(&chain) + 1;
    configure(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            expires: next,
            ..terms()
        },
    );
    assert_eq!(campaign(&chain, child()).map(|c| c.expires), Some(next));
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn nobody_but_the_sponsor_configures(chain: psibase::Chain) -> Result<(), psibase::Error> {
    ground(&chain);
    let not_yours = "only the account the sub-account is of may do this";
    // Another account; the service's own account; and bob, on somebody else's.
    configure_refused(&chain, ALICE, child(), terms(), not_yours);
    configure_refused(&chain, SERVICE, child(), terms(), not_yours);
    configure_refused(&chain, BOB, sub(ALICE, 1), terms(), not_yours);
    // An account that is no sub-account has no campaign, its own or anybody's.
    configure_refused(&chain, BOB, BOB, terms(), "a campaign is on a sub-account");
    configure_refused(&chain, ALICE, BOB, terms(), "a campaign is on a sub-account");
    // A sub-account of bob's that was never made.
    configure_refused(&chain, BOB, sub(BOB, 9), terms(), "the sub-account does not exist");
    for name in [child(), sub(ALICE, 1), BOB, sub(BOB, 9)] {
        assert_eq!(campaign(&chain, name), None, "{name}");
    }
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_sub_account_on_another_auth_service_takes_no_campaign(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let other = sub(BOB, 2);
    Accounts::push_from(&chain, BOB)
        .newAccount(other, auth_any::SERVICE, NewAccountMode::RequireNew)
        .get()?;
    chain.start_block();
    configure_refused(
        &chain,
        BOB,
        other,
        terms(),
        "the sub-account is not under the invite service",
    );
    assert_eq!(campaign(&chain, other), None);
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_held_sub_account_takes_no_campaign(chain: psibase::Chain) -> Result<(), psibase::Error> {
    ground(&chain);
    Accounts::push(&chain).freeze(vec![child()], None).get()?;
    chain.start_block();
    assert_eq!(account_row(&chain, child()).state, HELD);
    configure_refused(&chain, BOB, child(), terms(), "the sub-account is held");
    assert_eq!(campaign(&chain, child()), None);

    Accounts::push(&chain).unfreeze(vec![child()], None).get()?;
    chain.start_block();
    configure(&chain, BOB, child(), terms());
    assert!(campaign(&chain, child()).is_some(), "once the hold is lifted");
    Ok(())
}

/// No action of the chain gives the bit to a sub-account under this service: the accounts
/// service asks the sub-account's auth service first, and this service has no answer to
/// that question. `configure` refuses the bit all the same, and to show it the test
/// writes the bit into the sub-account's row itself.
#[psibase::test_case(packages("InviteRs"))]
fn a_sub_account_that_acts_as_its_primary_takes_no_campaign(
    mut chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    // By the chain's own action the bit is not to be had.
    let asked = Accounts::push_from(&chain, BOB).setActAs(child(), true, SERVICE, 0);
    assert!(
        asked.trace.error.is_some(),
        "bob asked for bob+1 to act as bob, and the chain took it"
    );
    chain.start_block();
    assert_eq!(account_row(&chain, child()).state, 0);

    let mut row = account_row(&chain, child());
    row.state = ACTS_AS_PRIMARY;
    write_account_row(&mut chain, &row);
    assert_eq!(
        account_row(&chain, child()).state,
        ACTS_AS_PRIMARY,
        "the accounts service reads the bit the test wrote"
    );

    configure_refused(
        &chain,
        BOB,
        child(),
        terms(),
        "the sub-account acts as its primary account",
    );
    assert_eq!(campaign(&chain, child()), None);
    Ok(())
}

/// A held sponsor sends nothing itself: the chain refuses its transaction before this
/// service is reached. This service is reached as a held sponsor only when the account
/// that decides for a held account (`accounts`) acts for it, and refuses then.
#[psibase::test_case(packages("InviteRs"))]
fn a_held_sponsor_configures_nothing(chain: psibase::Chain) -> Result<(), psibase::Error> {
    ground(&chain);
    Accounts::push(&chain).freeze(vec![BOB], None).get()?;
    chain.start_block();

    let own = Invite::push_from(&chain, BOB).configure(child(), terms());
    assert!(own.trace.error.is_some(), "a held bob's own transaction was taken");
    chain.start_block();
    assert_eq!(campaign(&chain, child()), None);

    transact::Wrapper::push_from(&chain, accounts::SERVICE)
        .runAs(Invite::pack_from(BOB).configure(child(), terms()), vec![])
        .match_error("the sponsor is held")?;
    chain.start_block();
    assert_eq!(campaign(&chain, child()), None);

    Accounts::push(&chain).unfreeze(vec![BOB], None).get()?;
    chain.start_block();
    configure(&chain, BOB, child(), terms());
    assert!(campaign(&chain, child()).is_some(), "once the hold is lifted");
    Ok(())
}

// ---- the deposit and the pool -----------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn where_nobody_names_a_billing_token_nothing_is_funded(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    configure(&chain, BOB, child(), terms());
    // The account that bills is started and has named no token.
    crate::billing::testing::start(&chain);
    chain.start_block();
    let none = "this chain has no token that resources are billed in";
    Invite::push_from(&chain, ALICE).openDeposits().match_error(none)?;
    chain.start_block();
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(1))
        .match_error(none)?;
    chain.start_block();
    Invite::push_from(&chain, BOB)
        .defund(child(), Quantity::from(1))
        .match_error("the pool was never funded")?;
    chain.start_block();
    assert_eq!(ask!(chain, Invite::pack_from(ALICE).getDeposit(BOB), Quantity).value, 0);
    assert_eq!(ask!(chain, Invite::pack_from(ALICE).getPool(child()), Quantity).value, 0);
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn fund_then_defund_returns_the_exact_amount(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    configure(&chain, BOB, child(), terms());
    assert_eq!(bobs(&chain, token), (BOBS, 0, 0), "(balance, deposit, pool) at the start");

    // Bob pays into his deposit by a plain transfer, and the row opens on the terms the
    // service offers: both bob and the service take from it.
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 600_0000)?;
    assert_eq!(bobs(&chain, token), (BOBS - 600_0000, 600_0000, 0));
    assert_eq!(
        escrow(&chain, token, deposit_of(BOB)).terms,
        Terms::TRUSTEE_WITHDRAWS | Terms::BENEFICIARY_WITHDRAWS
    );

    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(250_0001))
        .get()?;
    chain.start_block();
    assert_eq!(
        bobs(&chain, token),
        (BOBS - 600_0000, 349_9999, 250_0001),
        "(balance, deposit, pool) after `fund`"
    );
    assert_eq!(
        escrow(&chain, token, pool_of(child())).terms,
        Terms::TRUSTEE_WITHDRAWS,
        "only the service takes from a pool"
    );
    assert_eq!(campaign(&chain, child()).unwrap().token, token, "the pool's token");
    assert_eq!(
        (
            ask!(chain, Invite::pack_from(ALICE).getDeposit(BOB), Quantity).value,
            ask!(chain, Invite::pack_from(ALICE).getPool(child()), Quantity).value
        ),
        (349_9999, 250_0001),
        "(deposit, pool) as the service tells anybody"
    );

    Invite::push_from(&chain, BOB)
        .defund(child(), Quantity::from(250_0001))
        .get()?;
    chain.start_block();
    assert_eq!(
        bobs(&chain, token),
        (BOBS - 600_0000, 600_0000, 0),
        "(balance, deposit, pool) after `defund` of the same amount"
    );

    // And the deposit is bob's to take out, whole, by a plain transfer.
    pay(&chain, token, BOB, deposit_of(BOB), Address::own(BOB), 600_0000)?;
    assert_eq!(bobs(&chain, token), (BOBS, 0, 0), "(balance, deposit, pool) at the end");
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn what_is_not_there_is_not_moved(chain: psibase::Chain) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 100)?;

    // No campaign yet.
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(10))
        .match_error("the sub-account has no campaign")?;
    chain.start_block();
    configure(&chain, BOB, child(), terms());

    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(0))
        .match_error("an amount is more than zero")?;
    chain.start_block();
    // One more than the deposit holds: the token service refuses, and nothing moved.
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(101))
        .match_error("insufficient balance")?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 100, 100, 0));
    assert_eq!(campaign(&chain, child()).unwrap().token, 0, "no pool was opened");

    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(40))
        .get()?;
    chain.start_block();
    Invite::push_from(&chain, BOB)
        .defund(child(), Quantity::from(0))
        .match_error("an amount is more than zero")?;
    chain.start_block();
    // One more than the pool holds.
    Invite::push_from(&chain, BOB)
        .defund(child(), Quantity::from(41))
        .match_error("insufficient balance")?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 100, 60, 40));
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn an_outsider_moves_nothing(chain: psibase::Chain) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    configure(&chain, BOB, child(), terms());
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 600)?;
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(250))
        .get()?;
    chain.start_block();
    let before = (BOBS - 600, 350, 250);
    assert_eq!(bobs(&chain, token), before);

    // Through this service: alice, and the service's own account, are not the sponsor.
    let not_yours = "only the account the sub-account is of may do this";
    for outsider in [ALICE, SERVICE] {
        Invite::push_from(&chain, outsider)
            .fund(child(), Quantity::from(1))
            .match_error(not_yours)?;
        chain.start_block();
        Invite::push_from(&chain, outsider)
            .defund(child(), Quantity::from(1))
            .match_error(not_yours)?;
        chain.start_block();
        Invite::push_from(&chain, outsider)
            .revoke(child())
            .match_error(not_yours)?;
        chain.start_block();
    }
    // A campaign with no end is the sponsor's alone to close.
    Invite::push_from(&chain, ALICE)
        .close(child())
        .match_error("only the sponsor closes a campaign before its end")?;
    chain.start_block();

    // Past this service, by the token service's own transfer: alice reaches neither
    // escrow, and bob does not reach into the pool, which only the service takes from.
    for (sender, from) in [
        (ALICE, deposit_of(BOB)),
        (ALICE, pool_of(child())),
        (BOB, pool_of(child())),
    ] {
        let taken = pay(&chain, token, sender, from, Address::own(sender), 1);
        assert!(taken.is_err(), "{sender} took from {from:?}");
    }
    assert_eq!(bobs(&chain, token), before, "after every outsider's try");
    assert_eq!(balance(&chain, token, ALICE), 0);
    assert_eq!(campaign(&chain, child()).unwrap().state, CAMPAIGN_OPEN);
    assert_eq!(account_row(&chain, child()).authSequence, 0);
    Ok(())
}

/// A pool is written down with its token and is taken out in that token, whatever the
/// chain bills in later. Here the chain stops billing altogether: with the pool asked for
/// "in the billing token" no action would reach it any more.
#[psibase::test_case(packages("InviteRs"))]
fn a_pool_goes_home_in_its_own_token_when_the_chain_stops_billing(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    configure(&chain, BOB, child(), terms());
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 600)?;
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(250))
        .get()?;
    chain.start_block();

    transact::Wrapper::push(&chain)
        .setBillingService(AccountNumber::new(0))
        .get()?;
    chain.start_block();
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(1))
        .match_error("this chain has no token that resources are billed in")?;
    chain.start_block();

    Invite::push_from(&chain, BOB)
        .defund(child(), Quantity::from(100))
        .get()?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 600, 450, 150), "after `defund`");
    assert_eq!(
        ask!(chain, Invite::pack_from(ALICE).getPool(child()), Quantity).value,
        150
    );
    Invite::push_from(&chain, BOB).close(child()).get()?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 600, 600, 0), "after `close`");
    pay(&chain, token, BOB, deposit_of(BOB), Address::own(BOB), 600)?;
    assert_eq!(bobs(&chain, token), (BOBS, 0, 0), "and bob has it all again");
    Ok(())
}

// ---- the end of a campaign, and the voiding of its links ----------------------------

#[psibase::test_case(packages("InviteRs"))]
fn close_ends_a_campaign_voids_its_links_and_sends_the_pool_home(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    configure(&chain, BOB, child(), terms());
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 600)?;
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(250))
        .get()?;
    chain.start_block();

    Invite::push_from(&chain, BOB).close(child()).get()?;
    chain.start_block();
    let closed = campaign(&chain, child()).unwrap();
    assert_eq!(
        (closed.state, closed.authSequence, closed.token),
        (CAMPAIGN_CLOSED, 0, token),
        "(state, the sign-in sequence its links named, the pool's token) once closed"
    );
    assert_eq!(
        account_row(&chain, child()).authSequence,
        1,
        "the sub-account's sign-in sequence moved: every link made before is void"
    );
    assert_eq!(bobs(&chain, token), (BOBS - 600, 600, 0), "the pool went home");

    // A closed campaign takes nothing more.
    let closed_words = "the campaign is closed";
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(1))
        .match_error(closed_words)?;
    chain.start_block();
    Invite::push_from(&chain, BOB)
        .close(child())
        .match_error(closed_words)?;
    chain.start_block();
    Invite::push_from(&chain, BOB)
        .revoke(child())
        .match_error(closed_words)?;
    chain.start_block();
    assert_eq!(account_row(&chain, child()).authSequence, 1);

    // A new campaign on the same sub-account names the sequence it has now.
    configure(&chain, BOB, child(), terms());
    let again = campaign(&chain, child()).unwrap();
    assert_eq!(
        (again.state, again.authSequence, again.seatsUsed, again.token),
        (CAMPAIGN_OPEN, 1, 0, token)
    );
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(5))
        .get()?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 600, 595, 5));
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn anybody_closes_a_campaign_past_its_end_and_the_pool_goes_to_its_sponsor(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    let end = now(&chain) + 30;
    configure(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            expires: end,
            ..terms()
        },
    );
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 600)?;
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(250))
        .get()?;
    chain.start_block();
    assert!(now(&chain) < end, "the campaign has not ended yet");
    Invite::push_from(&chain, ALICE)
        .close(child())
        .match_error("only the sponsor closes a campaign before its end")?;

    chain.start_block_after(MicroSeconds::from_ticks(60_000_000));
    assert!(now(&chain) >= end, "the campaign's end has passed");
    // Past its end it takes no more money, and nothing happened by itself.
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(1))
        .match_error("the campaign is past its end")?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 600, 350, 250), "nothing moved by itself");
    assert_eq!(campaign(&chain, child()).unwrap().state, CAMPAIGN_OPEN);

    Invite::push_from(&chain, ALICE).close(child()).get()?;
    chain.start_block();
    assert_eq!(campaign(&chain, child()).unwrap().state, CAMPAIGN_CLOSED);
    assert_eq!(
        bobs(&chain, token),
        (BOBS - 600, 600, 0),
        "alice closed it, and the pool is in bob's deposit"
    );
    assert_eq!(balance(&chain, token, ALICE), 0);
    assert_eq!(account_row(&chain, child()).authSequence, 1);
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn revoke_voids_the_links_made_so_far_and_keeps_the_campaign(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    configure(&chain, BOB, child(), terms());
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 600)?;
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(250))
        .get()?;
    chain.start_block();

    for expected in 1..=2u64 {
        Invite::push_from(&chain, BOB).revoke(child()).get()?;
        chain.start_block();
        let after = campaign(&chain, child()).unwrap();
        assert_eq!(
            (
                account_row(&chain, child()).authSequence,
                after.authSequence,
                after.state
            ),
            (expected, expected, CAMPAIGN_OPEN),
            "(the sub-account's sign-in sequence, the one the campaign names, its state)"
        );
    }
    assert_eq!(bobs(&chain, token), (BOBS - 600, 350, 250), "the pool stays");
    Invite::push_from(&chain, BOB)
        .revoke(sub(BOB, 9))
        .match_error("the sub-account has no campaign")?;
    Ok(())
}

/// While the sub-account is held nothing is sent as it, and its sponsor still voids its
/// links and takes its pool home: a hold never strands what a pool holds.
#[psibase::test_case(packages("InviteRs"))]
fn a_held_sub_accounts_links_are_voided_and_its_pool_goes_home(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let token = billing_ground(&chain);
    configure(&chain, BOB, child(), terms());
    pay(&chain, token, BOB, Address::own(BOB), deposit_of(BOB), 600)?;
    Invite::push_from(&chain, BOB)
        .fund(child(), Quantity::from(250))
        .get()?;
    chain.start_block();
    Accounts::push(&chain).freeze(vec![child()], None).get()?;
    chain.start_block();

    Invite::push_from(&chain, BOB).revoke(child()).get()?;
    chain.start_block();
    assert_eq!(account_row(&chain, child()).authSequence, 1);
    assert_eq!(campaign(&chain, child()).unwrap().authSequence, 1);
    assert_eq!(account_row(&chain, child()).state, HELD, "the hold is as it was");

    Invite::push_from(&chain, BOB)
        .defund(child(), Quantity::from(50))
        .get()?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 600, 400, 200));
    Invite::push_from(&chain, BOB).close(child()).get()?;
    chain.start_block();
    assert_eq!(bobs(&chain, token), (BOBS - 600, 600, 0));
    assert_eq!(account_row(&chain, child()).authSequence, 2);
    // A new campaign waits for the hold to be lifted.
    configure_refused(&chain, BOB, child(), terms(), "the sub-account is held");
    Ok(())
}

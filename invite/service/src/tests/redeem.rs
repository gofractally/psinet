//! The use of a free link, through both doors.
//!
//! THE FIRST DOOR is the question a node asks before it takes a transaction: `transact`'s
//! `checkFirstAuth`, which asks the sender's auth service (this service, for a sub-account
//! under it) with the read-only flag. No proof was checked by then and the transaction
//! cannot be read, so its yes is not final. THE SECOND DOOR is the transaction itself,
//! pushed: the node has checked the proof of its claim, `transact` asks this service again,
//! and `redeem` runs.
//!
//! The keys are P-256 keys made from a seed. The tests sign with them as an issuer's device
//! and a guest's device would; the service signs nothing.

use super::*;
use crate::tables::tables::ReceiptTable;
use crate::Receipt;
use invite_statement::Statement;
use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
use psibase::services::auth_sig::{self, AuthRecord, KeySpec, Wrapper as AuthSig};
use psibase::services::transact::auth_interface::READ_ONLY_FLAG;
use psibase::services::transact::{ServiceMethod, Wrapper as Transact};
use psibase::{
    Action, Claim, MethodNumber, RunMode, SignedTransaction, Transaction, TransactionTrace,
};

/// The accounts the links make. (Eight characters each: the accounts service gives no
/// shorter name to a sign-up.)
const CAROL: AccountNumber = account!("carolyne");
const DAVE: AccountNumber = account!("davidson");
const ERIN: AccountNumber = account!("emmeline");
const FRANK: AccountNumber = account!("fredrick");

// ---- keys -----------------------------------------------------------------------------

/// Whose key a seed makes.
const ISSUER: u8 = 1;
const TEMPORARY: u8 = 2;
const OWNER: u8 = 3;
const ACTIVE: u8 = 4;
const STRANGER: u8 = 5;

fn key(seed: u8) -> SigningKey {
    SigningKey::from_slice(&[seed; 32]).unwrap()
}

/// The key's point as an invitation holds a key: 04, X, Y.
fn point(key: &SigningKey) -> [u8; 65] {
    key.verifying_key()
        .to_encoded_point(false)
        .as_bytes()
        .try_into()
        .unwrap()
}

/// The key as a claim holds one, its point not compressed.
fn claimed(key: &SigningKey) -> Vec<u8> {
    invite_statement::claim_key(&point(key)).to_vec()
}

/// The same key as a claim holds one with its point compressed.
fn claimed_compressed(key: &SigningKey) -> Vec<u8> {
    let mut der = vec![
        0x30, 0x39, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08,
        0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x22, 0x00,
    ];
    der.extend_from_slice(key.verifying_key().to_encoded_point(true).as_bytes());
    der
}

/// `key`'s signature over `hash` as the chain's checker takes one: r, then s in its low
/// form.
fn sign(key: &SigningKey, hash: &[u8; 32]) -> Vec<u8> {
    let signature: Signature = key.sign_prehash(hash).unwrap();
    signature
        .normalize_s()
        .unwrap_or(signature)
        .to_bytes()
        .to_vec()
}

// ---- a campaign and its links ---------------------------------------------------------

/// What the tests' campaign lets a sign-up transaction be: larger than one is, and more
/// claim gas than the check of one P-256 signature is stated at.
const BYTES: u32 = 2048;
const GAS: u64 = 100_000_000;

fn link_terms() -> CampaignTerms {
    CampaignTerms {
        issuerKey: point(&key(ISSUER)).to_vec(),
        flavors: 0b01,
        seats: 10,
        maxTransactionBytes: BYTES,
        maxClaimGas: GAS,
        expires: 0,
    }
}

/// bob, alice, and `bob+1` with a campaign whose links the issuer's key signs.
fn link_ground(chain: &Chain) {
    ground(chain);
    configure(chain, BOB, child(), link_terms());
}

fn chain_id(chain: &Chain) -> [u8; 32] {
    chain
        .kv_get::<StatusRow, _>(StatusRow::DB, &status_key())
        .unwrap()
        .unwrap()
        .chainId
}

/// An invitation of the campaign on `bob+1` as it stands now: good from the start of time
/// for an hour more, for one use, for the temporary key of the tests.
fn invitation(chain: &Chain) -> Statement {
    Statement {
        chain_id: chain_id(chain),
        invite_service: SERVICE.value,
        child: child().value,
        parent: BOB.value,
        auth_sequence: account_row(chain, child()).authSequence,
        invite_id: [0x11; 16],
        issuer_key: point(&key(ISSUER)),
        temporary_key: point(&key(TEMPORARY)),
        valid_from: 0,
        expires: now(chain) + 3600,
        max_uses: 1,
        flavor: 0,
        billing: 0,
        token: 0,
        starter_fuel: 0,
        gift: 0,
        max_transaction_bytes: BYTES,
        max_claim_gas: GAS,
        optional_target: 0,
        flags: 0,
        app: 0,
        app_arg: [0; 32],
    }
}

/// What a link carries to the chain: the invitation's bytes and its issuer's signature.
#[derive(Clone)]
struct Link {
    statement: Vec<u8>,
    signature: Vec<u8>,
}

/// The link of `invitation`, signed by `issuer`.
fn link_signed_by(invitation: &Statement, issuer: &SigningKey) -> Link {
    let bytes = invitation.encode().unwrap();
    Link {
        statement: bytes.to_vec(),
        signature: sign(issuer, &invite_statement::digest(&bytes)),
    }
}

/// The link of `invitation`, signed by the campaign's issuer.
fn link(invitation: &Statement) -> Link {
    link_signed_by(invitation, &key(ISSUER))
}

// ---- a sign-up transaction ------------------------------------------------------------

/// `redeem` sent as `sender`, for the account `account` with the keys `owner` and
/// `active` (each as a claim holds a key).
fn redeem_from(
    sender: AccountNumber,
    link: &Link,
    account: AccountNumber,
    owner: Vec<u8>,
    active: Vec<u8>,
) -> Action {
    Invite::pack_from(sender).redeem(
        link.statement.clone(),
        link.signature.clone(),
        account,
        KeySpec::of(owner.into()),
        KeySpec::of(active.into()),
    )
}

/// `redeem` sent as `bob+1` for `account`, with the owner and active keys of the tests.
fn redeem(link: &Link, account: AccountNumber) -> Action {
    redeem_from(
        child(),
        link,
        account,
        claimed(&key(OWNER)),
        claimed(&key(ACTIVE)),
    )
}

/// A transaction of `actions` with `claims`, with the header the chain takes now and the
/// budget a signer states for the checks of such claims.
fn with_claims(chain: &Chain, actions: Vec<Action>, claims: Vec<Claim>) -> Transaction {
    let mut transaction = Transaction {
        tapos: Default::default(),
        actions,
        claims,
    };
    chain.fill_tapos(&mut transaction, 2);
    let verifiers: Vec<AccountNumber> = transaction
        .claims
        .iter()
        .map(|claim| psibase::verifier_for(&claim.rawData).expect("a key of a known type"))
        .collect();
    transaction.tapos.claimBudget = chain.signature_budget(&verifiers);
    transaction
}

/// A transaction of `actions` with one claim: the key `claim_key`, to be checked by the
/// code the chain has for such a key now.
fn transaction(chain: &Chain, actions: Vec<Action>, claim_key: &[u8]) -> Transaction {
    with_claims(chain, actions, vec![chain.key_claim(claim_key)])
}

/// The sign-up of `link` for `account`: one `redeem`, with the claim of the temporary key.
fn sign_up(chain: &Chain, link: &Link, account: AccountNumber) -> Transaction {
    transaction(
        chain,
        vec![redeem(link, account)],
        &claimed(&key(TEMPORARY)),
    )
}

/// THE SECOND DOOR. Pushes a packed transaction with `proofs`.
fn send_with(chain: &Chain, packed: Vec<u8>, proofs: Vec<Vec<u8>>) -> TransactionTrace {
    let trace = chain.push(&SignedTransaction {
        transaction: psio::pssz::Nested::unchecked(packed),
        proofs: proofs.into_iter().map(Into::into).collect(),
        subjectiveData: None,
    });
    chain.start_block();
    trace
}

/// Pushes `transaction` with one proof: `signer`'s signature over what the chain has a
/// key sign for it.
fn send(chain: &Chain, transaction: &Transaction, signer: &SigningKey) -> TransactionTrace {
    let packed = psio::to_pssz(transaction);
    let proof = sign(signer, &chain.signed_hash(&packed));
    send_with(chain, packed, vec![proof])
}

/// Pushes the sign-up of `link` for `account`, signed with the temporary key.
fn use_link(chain: &Chain, link: &Link, account: AccountNumber) -> TransactionTrace {
    let transaction = sign_up(chain, link, account);
    send(chain, &transaction, &key(TEMPORARY))
}

/// THE FIRST DOOR. What `transact` answers a node that asks, with no transaction running,
/// whether the first sender of `transaction` may send it: the answer, or the words of the
/// refusal.
fn asked(chain: &Chain, transaction: &Transaction) -> Result<bool, String> {
    let id = psibase::sha256(&psio::to_pssz(transaction));
    let trace = chain.run_action(
        RunMode::RPC,
        false,
        Transact::pack_from(ALICE).checkFirstAuth(id, transaction.clone(), None),
    );
    match trace.error_text() {
        Some(words) => Err(words),
        None => Ok(psio::from_pssz::<bool>(&trace.action_traces[0].raw_retval).unwrap()),
    }
}

/// `transaction` is refused with `words` at the first door, and at the second when
/// `signer` signs it.
#[track_caller]
fn refused_at_both_doors(
    chain: &Chain,
    transaction: &Transaction,
    signer: &SigningKey,
    words: &str,
) {
    match asked(chain, transaction) {
        Err(said) if said.contains(words) => {}
        other => panic!("asked before the transaction is taken: {other:?}, and not {words:?}"),
    }
    send(chain, transaction, signer).match_error(words).unwrap();
}

/// The method the sub-account may send, as the auth interface names an action.
fn the_use_of_a_link() -> ServiceMethod {
    ServiceMethod {
        service: SERVICE,
        method: MethodNumber::from("redeem"),
    }
}

// ---- what is read of the chain after --------------------------------------------------

fn exists(chain: &Chain, name: AccountNumber) -> bool {
    ask!(chain, Accounts::pack_from(ALICE).exists(name), bool)
}

/// How often the link of `invitation` was used, by the service's word.
fn uses(chain: &Chain, invitation: &Statement) -> u32 {
    ask!(
        chain,
        Invite::pack_from(ALICE).getUses(
            AccountNumber::new(invitation.child),
            invitation.auth_sequence,
            invitation.invite_id
        ),
        u32
    )
}

fn receipt(chain: &Chain, account: AccountNumber) -> Option<Receipt> {
    ask!(chain, Invite::pack_from(ALICE).getReceipt(account), Option<Receipt>)
}

/// The seats the campaign on `bob+1` has used; none where it has no campaign.
fn seats_used(chain: &Chain) -> u32 {
    campaign(chain, child()).map_or(0, |campaign| campaign.seatsUsed)
}

/// Every row this service keeps: its key and its value.
fn own_rows(chain: &Chain) -> Vec<(Vec<u8>, Vec<u8>)> {
    let prefix = psio::to_key(&SERVICE);
    chain
        .database_rows(DbId::Service)
        .into_iter()
        .filter(|(key, _)| key.starts_with(&prefix))
        .map(|(key, _)| {
            let value = chain.kv_get_bytes(DbId::Service, &key).unwrap();
            (key, value)
        })
        .collect()
}

/// A refused use of `invitation` for `account` left nothing: no account, no use, no
/// receipt, and `seats` seats of the campaign used as before.
#[track_caller]
fn nothing_made(chain: &Chain, invitation: &Statement, account: AccountNumber, seats: u32) {
    assert!(!exists(chain, account), "a refused use made the account");
    assert_eq!(uses(chain, invitation), 0, "a refused use was counted");
    assert_eq!(receipt(chain, account), None, "a refused use left a receipt");
    assert_eq!(seats_used(chain), seats, "a refused use took a seat");
}

/// The sign-up of `invitation` (signed by the campaign's issuer) for carolyne is refused
/// with `words` when it runs, and leaves nothing.
#[track_caller]
fn refused(chain: &Chain, invitation: &Statement, words: &str) {
    use_link(chain, &link(invitation), CAROL)
        .match_error(words)
        .unwrap();
    nothing_made(chain, invitation, CAROL, 0);
}

// ---- both doors, and what a link makes ------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn the_question_before_a_sign_up_is_answered_yes_and_stores_nothing(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let transaction = sign_up(&chain, &link(&invitation), CAROL);
    let kept = |chain: &Chain| (own_rows(chain), psio::to_pssz(&account_row(chain, child())));
    let before = kept(&chain);
    assert!(!before.0.is_empty(), "the service keeps rows: the campaign is one");

    // As a node asks: with no transaction running.
    assert_eq!(asked(&chain, &transaction), Ok(true));
    assert_eq!(kept(&chain), before, "the question changed a row");

    // Asked from inside somebody's transaction, where a write would be kept.
    let id = psibase::sha256(&psio::to_pssz(&transaction));
    let answer = Transact::push_from(&chain, ALICE)
        .checkFirstAuth(id, transaction.clone(), None)
        .get()?;
    assert!(answer, "asked from alice's transaction");
    chain.start_block();
    assert_eq!(kept(&chain), before, "the question, asked in a transaction, changed a row");

    // This service's own answer, asked of it directly: the same, and as little is kept.
    let own = ask!(
        chain,
        Invite::pack_from(ALICE).checkAuthSys(
            READ_ONLY_FLAG,
            child(),
            the_use_of_a_link(),
            transaction.claims.clone()
        ),
        bool
    );
    assert!(own, "the service's own answer");
    assert_eq!(kept(&chain), before);
    nothing_made(&chain, &invitation, CAROL, 0);
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_link_makes_an_account_whose_recovery_partner_is_the_sponsor(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let transaction = sign_up(&chain, &link(&invitation), CAROL);
    assert_eq!(asked(&chain, &transaction), Ok(true), "the first door");
    send(&chain, &transaction, &key(TEMPORARY)).ok()?;

    // The account, under auth-sig, with the keys its maker chose.
    assert_eq!(account_row(&chain, CAROL).authService, auth_sig::SERVICE);
    let record = ask!(
        chain,
        AuthSig::pack_from(ALICE).getRecord(CAROL),
        Option<AuthRecord>
    )
    .expect("auth-sig has a record of the new account");
    assert_eq!(
        record.partner,
        Some(BOB),
        "the recovery partner is the sponsor: not this service, and not the sub-account"
    );
    assert_eq!(
        (record.owner.key.0, record.active.key.0),
        (claimed(&key(OWNER)), claimed(&key(ACTIVE))),
        "(the owner key, the active key)"
    );

    // One seat, one use, one receipt.
    assert_eq!(seats_used(&chain), 1);
    assert_eq!(uses(&chain, &invitation), 1);
    assert_eq!(
        receipt(&chain, CAROL),
        Some(Receipt {
            account: CAROL,
            child: child(),
            sequence: 1,
            inviteId: invitation.invite_id,
            app: AccountNumber::new(0),
            appArg: [0; 32],
        })
    );
    assert_eq!(receipt(&chain, BOB), None, "an account no link made has no receipt");

    // The sub-account is what it was: the use of a link moves nothing of it.
    let sub = account_row(&chain, child());
    assert_eq!((sub.authService, sub.authSequence, sub.state), (SERVICE, 0, 0));

    // New terms for the open campaign keep the seat that was used.
    configure(&chain, BOB, child(), link_terms());
    assert_eq!(seats_used(&chain), 1, "the seats used, after the terms were stated again");
    Ok(())
}

/// Everything of a use is one transaction: where the account is not made, the link is
/// not spent. (The refusal here is the accounts service's own, the last thing asked.)
#[psibase::test_case(packages("InviteRs"))]
fn a_use_whose_account_is_not_made_spends_nothing(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let short = account!("carol");
    use_link(&chain, &link, short)
        .match_error("account name must be at least 8 characters")?;
    nothing_made(&chain, &invitation, short, 0);

    use_link(&chain, &link, CAROL).ok()?;
    assert_eq!((uses(&chain, &invitation), seats_used(&chain)), (1, 1));
    Ok(())
}

// ---- the transaction is the use of a link and nothing else ----------------------------

const ONE_ACTION: &str = "the use of a link is the only action of its transaction";
const ONE_CLAIM: &str = "the use of a link carries one claim: the link's temporary key";
const NO_CHECKER: &str = "the claim does not name a checker this chain has for its key now";
const ONLY_THE_USE: &str = "only the use of a link is sent as this sub-account";

#[psibase::test_case(packages("InviteRs"))]
fn a_second_action_rides_on_no_link(chain: psibase::Chain) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let temporary = key(TEMPORARY);
    let claim = claimed(&temporary);
    // What a guest might add: an action as the sub-account, and one as an account that
    // needs no key.
    let as_child = Accounts::pack_from(child()).setAuthServ(auth_any::SERVICE);
    let as_alice = Invite::pack_from(ALICE).init();

    // After the use of the link. (Alice's first: nothing but the rule of one action
    // stands between her rider and the link.)
    for rider in [as_alice.clone(), redeem(&link, DAVE), as_child.clone()] {
        let both = transaction(&chain, vec![redeem(&link, CAROL), rider], &claim);
        send(&chain, &both, &temporary).match_error(ONE_ACTION)?;
    }
    // Before it, as the sub-account: that action is the one asked about first.
    let both = transaction(&chain, vec![as_child, redeem(&link, CAROL)], &claim);
    refused_at_both_doors(&chain, &both, &temporary, ONLY_THE_USE);
    // Before it, as alice: her action is hers to send, and the use is then not alone.
    let both = transaction(&chain, vec![as_alice, redeem(&link, CAROL)], &claim);
    send(&chain, &both, &temporary).match_error(ONE_ACTION)?;

    nothing_made(&chain, &invitation, CAROL, 0);
    assert!(!exists(&chain, DAVE));
    assert_eq!(account_row(&chain, child()).authService, SERVICE);
    // Alone, the same link is taken.
    use_link(&chain, &link, CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_sequenced_transaction_uses_no_link(chain: psibase::Chain) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let before = account_row(&chain, child()).txSequence;

    let mut sequenced = sign_up(&chain, &link, CAROL);
    chain.fill_tapos_sequenced(&mut sequenced, chain.next_sequence(child()));
    send(&chain, &sequenced, &key(TEMPORARY))
        .match_error("the use of a link is not a sequenced transaction")?;
    assert_eq!(
        account_row(&chain, child()).txSequence,
        before,
        "the sub-account's sequence, which one guest would move under another"
    );
    nothing_made(&chain, &invitation, CAROL, 0);

    use_link(&chain, &link, CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_claim_whose_checker_is_not_the_chains_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let temporary = key(TEMPORARY);
    // Code the chain holds that is no checker of keys, and the hash that names no code.
    let some_code = chain
        .code_hash_of(auth_any::SERVICE)
        .expect("auth-any has code");
    for verifier in [some_code, [0u8; 32]] {
        let claim = Claim {
            verifier,
            rawData: claimed(&temporary),
        };
        let stub = with_claims(&chain, vec![redeem(&link, CAROL)], vec![claim.clone()]);
        // The first door: no proof is checked there, so this service's word is all.
        match asked(&chain, &stub) {
            Err(said) if said.contains(NO_CHECKER) => {}
            other => panic!("asked about a claim of {verifier:?}: {other:?}"),
        }
        let own = chain.run_action(
            RunMode::RPC,
            false,
            Invite::pack_from(ALICE).checkAuthSys(
                READ_ONLY_FLAG,
                child(),
                the_use_of_a_link(),
                vec![claim],
            ),
        );
        assert!(
            own.error_text().is_some_and(|said| said.contains(NO_CHECKER)),
            "the service's own answer: {:?}",
            own.error_text()
        );
        // The second door. The node runs the code a claim names before this service is
        // asked, and neither of these is code that checks a proof: the refusal is the
        // node's own. (Code that takes every proof is not on this chain, so that this
        // service's refusal of it when the transaction runs is not shown here.)
        let trace = send(&chain, &stub, &temporary);
        assert!(trace.error.is_some(), "a claim of {verifier:?} was taken");
        nothing_made(&chain, &invitation, CAROL, 0);
    }
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn the_use_of_a_link_carries_exactly_one_claim(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let (temporary, stranger) = (key(TEMPORARY), key(STRANGER));

    // None.
    let bare = with_claims(&chain, vec![redeem(&link, CAROL)], vec![]);
    assert!(
        matches!(asked(&chain, &bare), Err(said) if said.contains(ONE_CLAIM)),
        "asked about a transaction with no claim"
    );
    send_with(&chain, psio::to_pssz(&bare), vec![]).match_error(ONE_CLAIM)?;

    // Two, each with its proof.
    let two = with_claims(
        &chain,
        vec![redeem(&link, CAROL)],
        vec![
            chain.key_claim(&claimed(&temporary)),
            chain.key_claim(&claimed(&stranger)),
        ],
    );
    assert!(
        matches!(asked(&chain, &two), Err(said) if said.contains(ONE_CLAIM)),
        "asked about a transaction with two claims"
    );
    let packed = psio::to_pssz(&two);
    let hash = chain.signed_hash(&packed);
    send_with(
        &chain,
        packed,
        vec![sign(&temporary, &hash), sign(&stranger, &hash)],
    )
    .match_error(ONE_CLAIM)?;

    nothing_made(&chain, &invitation, CAROL, 0);
    Ok(())
}

/// The second door stands on the node's check of the claim's proof: what this service
/// reads of the transaction is that the claim is there.
#[psibase::test_case(packages("InviteRs"))]
fn a_transaction_the_claimed_key_did_not_sign_is_not_taken(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);

    // The temporary key's signature with one bit changed.
    let packed = psio::to_pssz(&sign_up(&chain, &link, CAROL));
    let mut proof = sign(&key(TEMPORARY), &chain.signed_hash(&packed));
    proof[40] ^= 1;
    let trace = send_with(&chain, packed, vec![proof]);
    assert!(trace.error.is_some(), "a proof with a changed bit was taken");

    // A signature of another key than the claim names.
    let packed = psio::to_pssz(&sign_up(&chain, &link, CAROL));
    let proof = sign(&key(STRANGER), &chain.signed_hash(&packed));
    let trace = send_with(&chain, packed, vec![proof]);
    assert!(trace.error.is_some(), "another key's proof was taken");

    // No proof at all.
    let packed = psio::to_pssz(&sign_up(&chain, &link, CAROL));
    let trace = send_with(&chain, packed, vec![]);
    assert!(trace.error.is_some(), "a claim with no proof was taken");

    nothing_made(&chain, &invitation, CAROL, 0);
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn the_transaction_is_signed_with_the_invitations_temporary_key(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);

    // Somebody who saw the invitation and its signature, and signs with a key of its own.
    let stranger = key(STRANGER);
    let theirs = transaction(&chain, vec![redeem(&link, CAROL)], &claimed(&stranger));
    send(&chain, &theirs, &stranger)
        .match_error("the transaction is not signed with the invitation's temporary key")?;
    nothing_made(&chain, &invitation, CAROL, 0);

    // The temporary key with its point compressed is the same key.
    let temporary = key(TEMPORARY);
    let same = transaction(
        &chain,
        vec![redeem(&link, CAROL)],
        &claimed_compressed(&temporary),
    );
    send(&chain, &same, &temporary).ok()?;
    assert!(exists(&chain, CAROL));
    Ok(())
}

// ---- the issuer's word ----------------------------------------------------------------

const NOT_SIGNED: &str = "the issuer did not sign this invitation";

#[psibase::test_case(packages("InviteRs"))]
fn a_changed_bit_of_the_issuers_signature_or_of_the_invitation_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let good = link(&invitation);

    // One bit of the signature: in r, in s, first and last.
    for at in [0usize, 31, 32, 63] {
        let mut bad = good.clone();
        bad.signature[at] ^= 1;
        use_link(&chain, &bad, CAROL).match_error(NOT_SIGNED)?;
    }
    // No signature; one byte short; one byte long.
    let mut long = good.signature.clone();
    long.push(0);
    for signature in [Vec::new(), good.signature[..63].to_vec(), long] {
        let bad = Link {
            statement: good.statement.clone(),
            signature,
        };
        use_link(&chain, &bad, CAROL).match_error(NOT_SIGNED)?;
    }
    // The invitation changed after it was signed: two uses where one was signed for.
    let mut more = invitation.clone();
    more.max_uses = 2;
    let bad = Link {
        statement: more.encode().unwrap().to_vec(),
        signature: good.signature.clone(),
    };
    use_link(&chain, &bad, CAROL).match_error(NOT_SIGNED)?;
    nothing_made(&chain, &invitation, CAROL, 0);

    use_link(&chain, &good, CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn an_invitation_of_another_issuers_key_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let stranger = key(STRANGER);

    // The stranger's own key named, and signed with it.
    let mut theirs = invitation.clone();
    theirs.issuer_key = point(&stranger);
    use_link(&chain, &link_signed_by(&theirs, &stranger), CAROL)
        .match_error("the invitation names another issuer's key")?;
    // The campaign's key named, and signed with the stranger's.
    use_link(&chain, &link_signed_by(&invitation, &stranger), CAROL).match_error(NOT_SIGNED)?;
    nothing_made(&chain, &invitation, CAROL, 0);

    // The sponsor names the stranger's key as the campaign's: the links the old key
    // signed are refused for as long as that stands, and the stranger's are taken.
    configure(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            issuerKey: point(&stranger).to_vec(),
            ..link_terms()
        },
    );
    use_link(&chain, &link(&invitation), CAROL)
        .match_error("the invitation names another issuer's key")?;
    use_link(&chain, &link_signed_by(&theirs, &stranger), CAROL).ok()?;
    Ok(())
}

// ---- whose the invitation is ----------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn an_invitation_for_another_chain_or_service_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let mut elsewhere = invitation(&chain);
    elsewhere.chain_id[31] ^= 1;
    refused(&chain, &elsewhere, "the invitation is for another chain");

    let mut other = invitation(&chain);
    other.invite_service = account!("invite2").value;
    refused(&chain, &other, "the invitation is for another invite service");
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn an_invitation_of_another_sub_account_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    // A second campaign of the same sponsor, with the same issuer's key.
    let second = sub(BOB, 2);
    Accounts::push_from(&chain, BOB)
        .newAccount(second, SERVICE, NewAccountMode::RequireNew)
        .get()?;
    configure(&chain, BOB, second, link_terms());

    // Made for `bob+2`, sent as `bob+1`.
    let mut theirs = invitation(&chain);
    theirs.child = second.value;
    refused(&chain, &theirs, "the invitation is for another sub-account");
    // Made for the same number under another sponsor.
    let mut alices = invitation(&chain);
    alices.parent = ALICE.value;
    refused(&chain, &alices, "the invitation names another sponsor");

    // Made for `bob+1`, sent as `bob+2`.
    let good = invitation(&chain);
    let link = link(&good);
    let temporary = key(TEMPORARY);
    let as_second = redeem_from(
        second,
        &link,
        CAROL,
        claimed(&key(OWNER)),
        claimed(&key(ACTIVE)),
    );
    let moved = transaction(&chain, vec![as_second], &claimed(&temporary));
    send(&chain, &moved, &temporary).match_error("the invitation is for another sub-account")?;
    nothing_made(&chain, &good, CAROL, 0);
    assert_eq!(campaign(&chain, second).unwrap().seatsUsed, 0);

    // Where it was made for, it is taken.
    use_link(&chain, &link, CAROL).ok()?;
    assert_eq!(campaign(&chain, second).unwrap().seatsUsed, 0);
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn revoke_voids_an_invitation_and_the_next_one_is_good(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let old = invitation(&chain);
    Invite::push_from(&chain, BOB).revoke(child()).get()?;
    chain.start_block();

    refused(&chain, &old, "the invitation was voided");
    // One that names a number the sub-account does not have yet is as little good.
    let mut early = invitation(&chain);
    early.auth_sequence += 1;
    refused(&chain, &early, "the invitation was voided");

    let new = invitation(&chain);
    assert_eq!(new.auth_sequence, old.auth_sequence + 1, "the number `revoke` moved");
    use_link(&chain, &link(&new), CAROL).ok()?;
    assert_eq!((uses(&chain, &new), uses(&chain, &old)), (1, 0));
    Ok(())
}

/// The sponsor may act as its sub-account, and so give it code, which moves the
/// sub-account's number past this service. The campaign's record then names a number the
/// sub-account no longer has, and no link of it is good until the sponsor states the
/// campaign again. (The test writes the number into the row itself.)
#[psibase::test_case(packages("InviteRs"))]
fn a_number_moved_past_the_service_voids_the_campaigns_links(
    mut chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let old = invitation(&chain);
    let mut row = account_row(&chain, child());
    row.authSequence += 1;
    write_account_row(&mut chain, &row);

    let temporary = key(TEMPORARY);
    let new = invitation(&chain);
    assert_eq!(new.auth_sequence, old.auth_sequence + 1);
    for made in [&old, &new] {
        let stale = sign_up(&chain, &link(made), CAROL);
        refused_at_both_doors(&chain, &stale, &temporary, "the campaign's links were voided");
        nothing_made(&chain, made, CAROL, 0);
    }

    configure(&chain, BOB, child(), link_terms());
    refused(&chain, &old, "the invitation was voided");
    use_link(&chain, &link(&new), CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn an_invitation_is_good_from_its_first_second_until_its_end(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);

    // Its end is the first second it is no longer good.
    let mut over = invitation(&chain);
    over.expires = now(&chain);
    refused(&chain, &over, "the invitation has expired");

    let mut early = invitation(&chain);
    early.valid_from = now(&chain) + 1;
    refused(&chain, &early, "the invitation is not good yet");

    // Good for this one second.
    let mut brief = invitation(&chain);
    brief.invite_id = [0x22; 16];
    brief.valid_from = now(&chain);
    brief.expires = now(&chain) + 1;
    use_link(&chain, &link(&brief), CAROL).ok()?;

    // Good now, and left until its time is over.
    let mut lasting = invitation(&chain);
    lasting.invite_id = [0x33; 16];
    lasting.expires = now(&chain) + 60;
    let link = link(&lasting);
    chain.start_block_after(MicroSeconds::from_ticks(61_000_000));
    assert!(now(&chain) >= lasting.expires, "the invitation's end has passed");
    use_link(&chain, &link, DAVE).match_error("the invitation has expired")?;
    assert!(!exists(&chain, DAVE));
    assert_eq!(uses(&chain, &lasting), 0);
    Ok(())
}

// ---- once, and for whom ---------------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn a_link_is_used_as_often_as_its_invitation_says_and_no_more(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let temporary = key(TEMPORARY);

    let once = invitation(&chain);
    let first = link(&once);
    let packed = psio::to_pssz(&sign_up(&chain, &first, CAROL));
    let proof = sign(&temporary, &chain.signed_hash(&packed));
    send_with(&chain, packed.clone(), vec![proof.clone()]).ok()?;
    // The same transaction again.
    send_with(&chain, packed, vec![proof]).match_error("duplicate transaction")?;
    // The same invitation in a new transaction, for another name.
    use_link(&chain, &first, DAVE).match_error("the invitation's uses are spent")?;
    assert!(!exists(&chain, DAVE));
    assert_eq!((uses(&chain, &once), seats_used(&chain)), (1, 1));

    // An invitation for two.
    let mut twice = invitation(&chain);
    twice.invite_id = [0x22; 16];
    twice.max_uses = 2;
    let second = link(&twice);
    use_link(&chain, &second, DAVE).ok()?;
    use_link(&chain, &second, ERIN).ok()?;
    use_link(&chain, &second, FRANK).match_error("the invitation's uses are spent")?;
    assert!(!exists(&chain, FRANK));
    assert_eq!((uses(&chain, &twice), seats_used(&chain)), (2, 3));

    // An invitation for nobody.
    let mut never = invitation(&chain);
    never.invite_id = [0x33; 16];
    never.max_uses = 0;
    use_link(&chain, &link(&never), FRANK).match_error("the invitation's uses are spent")?;

    // The campaign's sign-ups are one range of the receipts, in the order they were made.
    let made: Vec<(AccountNumber, u64, [u8; 16])> = chain
        .open::<_, ReceiptTable>()
        .get_index_by_child()
        .range((child(), 0)..=(child(), u64::MAX))
        .map(|receipt| (receipt.account, receipt.sequence, receipt.inviteId))
        .collect();
    assert_eq!(
        made,
        vec![
            (CAROL, 1, once.invite_id),
            (DAVE, 2, twice.invite_id),
            (ERIN, 3, twice.invite_id)
        ]
    );
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn the_temporary_key_is_no_key_of_the_new_account(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let temporary = key(TEMPORARY);
    let good = claimed(&key(OWNER));

    // As the owner key or as the active key, in either form of its point.
    for bad in [claimed(&temporary), claimed_compressed(&temporary)] {
        for (owner, active) in [(bad.clone(), good.clone()), (good.clone(), bad.clone())] {
            let action = redeem_from(child(), &link, CAROL, owner, active);
            let with_it = transaction(&chain, vec![action], &claimed(&temporary));
            send(&chain, &with_it, &temporary)
                .match_error("the link's temporary key cannot be a key of the new account")?;
        }
    }
    nothing_made(&chain, &invitation, CAROL, 0);

    use_link(&chain, &link, CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_name_that_is_an_account_is_not_made_again(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let before = account_row(&chain, ALICE).authService;

    for taken in [ALICE, BOB, child()] {
        use_link(&chain, &link, taken).match_error("the account exists already")?;
    }
    assert_eq!(account_row(&chain, ALICE).authService, before, "alice's auth service");
    assert!(
        ask!(
            chain,
            AuthSig::pack_from(ALICE).getRecord(ALICE),
            Option<AuthRecord>
        )
        .is_none(),
        "auth-sig has keys for alice"
    );
    assert_eq!((uses(&chain, &invitation), seats_used(&chain)), (0, 0));
    assert_eq!(receipt(&chain, ALICE), None);

    use_link(&chain, &link, CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn an_invitation_for_one_name_makes_no_other(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let mut named = invitation(&chain);
    named.optional_target = DAVE.value;
    refused(&chain, &named, "the invitation is for another account");
    use_link(&chain, &link(&named), DAVE).ok()?;
    assert_eq!(receipt(&chain, DAVE).map(|receipt| receipt.sequence), Some(1));
    Ok(())
}

// ---- who sends it ---------------------------------------------------------------------

/// The sponsor may run any action as its sub-account (`transact`'s `runAs` asks nobody
/// then). The use of a link is not among what that reaches: the claims of the
/// transaction are then the sponsor's.
#[psibase::test_case(packages("InviteRs"))]
fn nobody_uses_a_link_in_the_sub_accounts_name(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let temporary = key(TEMPORARY);

    Transact::push_from(&chain, BOB)
        .runAs(redeem(&link, CAROL), vec![])
        .match_error("the use of a link is an action of a transaction itself")?;
    chain.start_block();
    // Nobody stands behind the sub-account: another account's word runs nothing as it.
    // (First an action that nothing but that rule refuses; then the use of a link.)
    Transact::push_from(&chain, ALICE)
        .runAs(
            Accounts::pack_from(child()).setAuthServ(auth_any::SERVICE),
            vec![],
        )
        .match_error("runAs: caller is not authorized")?;
    chain.start_block();
    assert_eq!(account_row(&chain, child()).authService, SERVICE);
    Transact::push_from(&chain, ALICE)
        .runAs(redeem(&link, CAROL), vec![])
        .match_error("runAs: caller is not authorized")?;
    chain.start_block();
    // By the word of an owner: a sub-account has none.
    let as_owner = transaction(
        &chain,
        vec![Transact::pack_from(child()).asOwner(redeem(&link, CAROL))],
        &claimed(&temporary),
    );
    refused_at_both_doors(&chain, &as_owner, &temporary, "has no owner");
    nothing_made(&chain, &invitation, CAROL, 0);

    use_link(&chain, &link, CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn nobody_signs_in_as_the_sub_account(chain: psibase::Chain) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let temporary = key(TEMPORARY);
    // A sign-in to this service's own pages, and to another app's.
    for (app, nonce) in [(SERVICE, 1), (tokens::SERVICE, 2)] {
        let sign_in = transaction(
            &chain,
            vec![psibase::login_action(child(), app, "psibase.io", nonce)],
            &claimed(&temporary),
        );
        refused_at_both_doors(&chain, &sign_in, &temporary, ONLY_THE_USE);
    }
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_links_key_sends_nothing_else_as_the_sub_account(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let temporary = key(TEMPORARY);
    let others = [
        // an action of the same name at another service
        Action {
            sender: child(),
            service: tokens::SERVICE,
            method: MethodNumber::from("redeem"),
            rawData: Vec::new().into(),
        },
        // another auth service for the sub-account
        Accounts::pack_from(child()).setAuthServ(auth_any::SERVICE),
        // other actions of this very service
        Invite::pack_from(child()).close(child()),
        Invite::pack_from(child()).init(),
        // what the sponsor does as its sub-account
        Transact::pack_from(child()).runAs(Invite::pack_from(child()).init(), vec![]),
    ];
    for action in others {
        let other = transaction(&chain, vec![action], &claimed(&temporary));
        refused_at_both_doors(&chain, &other, &temporary, ONLY_THE_USE);
    }
    let sub = account_row(&chain, child());
    assert_eq!((sub.authService, sub.authSequence, sub.state), (SERVICE, 0, 0));
    assert_eq!(campaign(&chain, child()).unwrap().state, CAMPAIGN_OPEN);
    Ok(())
}

/// The sponsor acts as its sub-account, and so may give it another auth service. Whoever
/// that service lets send as the sub-account reaches `redeem` without this service having
/// been asked: `redeem` asks for itself. And the sub-account does not come back.
#[psibase::test_case(packages("InviteRs"))]
fn a_sub_account_taken_off_the_service_uses_no_link(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let temporary = key(TEMPORARY);
    Transact::push_from(&chain, BOB)
        .runAs(
            Accounts::pack_from(child()).setAuthServ(auth_any::SERVICE),
            vec![],
        )
        .get()?;
    chain.start_block();
    assert_eq!(account_row(&chain, child()).authService, auth_any::SERVICE);

    // The first door is another service's now, which lets everything through.
    let attempt = sign_up(&chain, &link, CAROL);
    assert_eq!(asked(&chain, &attempt), Ok(true), "auth-any answers for the sub-account");
    send(&chain, &attempt, &temporary)
        .match_error("the sub-account is not under the invite service")?;
    // With no key at all, as auth-any lets anybody send.
    let bare = with_claims(&chain, vec![redeem(&link, CAROL)], vec![]);
    send_with(&chain, psio::to_pssz(&bare), vec![])
        .match_error("the sub-account is not under the invite service")?;
    nothing_made(&chain, &invitation, CAROL, 0);

    Transact::push_from(&chain, BOB)
        .runAs(Accounts::pack_from(child()).setAuthServ(SERVICE), vec![])
        .match_error("no account moves onto the invite service")?;
    chain.start_block();
    assert_eq!(account_row(&chain, child()).authService, auth_any::SERVICE);
    Ok(())
}

/// The accounts service lets anybody make a new account on any auth service, and asks
/// the auth service nothing. One made on this service that is no sub-account has no
/// sponsor and takes no campaign: nothing is ever sent as it.
#[psibase::test_case(packages("InviteRs"))]
fn an_account_on_the_invite_service_that_is_no_sub_account_sends_nothing(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let lone = account!("lonesome");
    let made = Accounts::push_from(&chain, ALICE)
        .newAccount(lone, SERVICE, NewAccountMode::RequireNew)
        .get()?;
    assert!(made, "alice makes an account on the invite service");
    chain.start_block();
    assert_eq!(account_row(&chain, lone).authService, SERVICE);

    let temporary = key(TEMPORARY);
    let link = link(&invitation(&chain));
    let action = redeem_from(
        lone,
        &link,
        CAROL,
        claimed(&key(OWNER)),
        claimed(&key(ACTIVE)),
    );
    let as_it = transaction(&chain, vec![action], &claimed(&temporary));
    refused_at_both_doors(
        &chain,
        &as_it,
        &temporary,
        "a link is used as its sponsor's sub-account",
    );
    assert!(!exists(&chain, CAROL));
    // Nor does it take a campaign, by anybody's word.
    for sender in [ALICE, BOB] {
        configure_refused(&chain, sender, lone, link_terms(), "a campaign is on a sub-account");
    }
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn nobody_moves_onto_the_invite_service(chain: psibase::Chain) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let before = account_row(&chain, ALICE).authService;
    Accounts::push_from(&chain, ALICE)
        .setAuthServ(SERVICE)
        .match_error("no account moves onto the invite service")?;
    chain.start_block();
    assert_eq!(account_row(&chain, ALICE).authService, before);
    Ok(())
}

// ---- holds ----------------------------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn a_held_sub_account_signs_nobody_up(chain: psibase::Chain) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    let temporary = key(TEMPORARY);
    Accounts::push(&chain).freeze(vec![child()], None).get()?;
    chain.start_block();

    // The chain asks the accounts service about a held account, which says no.
    let held = sign_up(&chain, &link, CAROL);
    refused_at_both_doors(&chain, &held, &temporary, "is held");
    // This service, asked all the same, says no in its own words.
    let own = chain.run_action(
        RunMode::RPC,
        false,
        Invite::pack_from(ALICE).checkAuthSys(
            READ_ONLY_FLAG,
            child(),
            the_use_of_a_link(),
            held.claims.clone(),
        ),
    );
    assert!(
        own.error_text()
            .is_some_and(|said| said.contains("the sub-account is held")),
        "the service's own answer: {:?}",
        own.error_text()
    );
    // The sponsor runs nothing as it either.
    let by_sponsor = Transact::push_from(&chain, BOB).runAs(redeem(&link, CAROL), vec![]);
    assert!(
        by_sponsor.trace.error.is_some(),
        "the sponsor ran an action as its held sub-account"
    );
    chain.start_block();
    nothing_made(&chain, &invitation, CAROL, 0);

    // A hold voids nothing: once it is lifted the link is good.
    Accounts::push(&chain).unfreeze(vec![child()], None).get()?;
    chain.start_block();
    use_link(&chain, &link, CAROL).ok()?;
    Ok(())
}

/// The chain stops what a held account sends, and not what is sent as its sub-account:
/// that is this service's to refuse.
#[psibase::test_case(packages("InviteRs"))]
fn a_held_sponsor_signs_nobody_up(chain: psibase::Chain) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let link = link(&invitation);
    Accounts::push(&chain).freeze(vec![BOB], None).get()?;
    chain.start_block();

    let held = sign_up(&chain, &link, CAROL);
    refused_at_both_doors(&chain, &held, &key(TEMPORARY), "the sponsor is held");
    nothing_made(&chain, &invitation, CAROL, 0);

    Accounts::push(&chain).unfreeze(vec![BOB], None).get()?;
    chain.start_block();
    use_link(&chain, &link, CAROL).ok()?;
    Ok(())
}

// ---- what the campaign allows ---------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn a_transaction_larger_than_the_invitation_allows_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);

    // An invitation may not allow more than its campaign.
    let mut large = invitation(&chain);
    large.max_transaction_bytes = BYTES + 1;
    refused(
        &chain,
        &large,
        "the invitation allows a larger transaction than its campaign",
    );

    // The size of a sign-up does not change with the number an invitation states.
    let mut exact = invitation(&chain);
    let size = psio::to_pssz(&sign_up(&chain, &link(&exact), CAROL)).len() as u32;
    assert!(size < BYTES, "a sign-up of {size} bytes");
    exact.max_transaction_bytes = size - 1;
    refused(
        &chain,
        &exact,
        "the transaction is larger than the invitation allows",
    );
    exact.max_transaction_bytes = size;
    use_link(&chain, &link(&exact), CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_transaction_that_states_more_claim_gas_than_the_invitation_allows_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);

    let mut dear = invitation(&chain);
    dear.max_claim_gas = GAS + 1;
    refused(
        &chain,
        &dear,
        "the invitation allows more claim gas than its campaign",
    );

    // What a sign-up states, read as `transact` reads it for whoever bills: under the
    // limit of a chain that has not set one of its own.
    let mut exact = invitation(&chain);
    let pattern = sign_up(&chain, &link(&exact), CAROL).tapos.claimBudget;
    let stated = psibase::claim_gas::gas(psibase::claim_gas::DEFAULT_LIMIT, pattern);
    assert!(0 < stated && stated < GAS, "a sign-up states {stated}");
    exact.max_claim_gas = stated - 1;
    refused(
        &chain,
        &exact,
        "the transaction states more claim gas than the invitation allows",
    );
    exact.max_claim_gas = stated;
    use_link(&chain, &link(&exact), CAROL).ok()?;
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_campaign_with_no_seat_left_takes_nobody(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let seats = |seats: u32| CampaignTerms {
        seats,
        ..link_terms()
    };
    configure(&chain, BOB, child(), seats(1));
    let temporary = key(TEMPORARY);
    let mut first = invitation(&chain);
    first.invite_id = [1; 16];
    let mut second = invitation(&chain);
    second.invite_id = [2; 16];

    use_link(&chain, &link(&first), CAROL).ok()?;
    let late = sign_up(&chain, &link(&second), DAVE);
    refused_at_both_doors(&chain, &late, &temporary, "the campaign has no seat left");
    assert!(!exists(&chain, DAVE));
    assert_eq!((uses(&chain, &second), seats_used(&chain)), (0, 1));

    // One more seat: the seat used stays used, and the next is the last.
    configure(&chain, BOB, child(), seats(2));
    use_link(&chain, &link(&second), DAVE).ok()?;
    let mut third = invitation(&chain);
    third.invite_id = [3; 16];
    let late = sign_up(&chain, &link(&third), ERIN);
    refused_at_both_doors(&chain, &late, &temporary, "the campaign has no seat left");
    assert_eq!(seats_used(&chain), 2);
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_campaign_that_takes_no_link_refuses_at_both_doors(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    ground(&chain);
    let temporary = key(TEMPORARY);
    #[track_caller]
    fn refuses(chain: &Chain, words: &str) {
        let made = invitation(chain);
        let attempt = sign_up(chain, &link(&made), CAROL);
        refused_at_both_doors(chain, &attempt, &key(TEMPORARY), words);
        nothing_made(chain, &made, CAROL, 0);
    }

    // A sub-account nobody stated a campaign on.
    refuses(&chain, "the sub-account has no campaign");

    // A campaign with no issuer's key.
    configure(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            issuerKey: Vec::new(),
            ..link_terms()
        },
    );
    refuses(&chain, "the campaign takes no free link");

    // A campaign its sponsor closed, with no end stated.
    configure(&chain, BOB, child(), link_terms());
    Invite::push_from(&chain, BOB).close(child()).get()?;
    chain.start_block();
    refuses(&chain, "the campaign is closed");

    // A campaign past its end.
    let end = now(&chain) + 30;
    configure(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            expires: end,
            ..link_terms()
        },
    );
    let mut in_time = invitation(&chain);
    in_time.invite_id = [0x22; 16];
    let in_time = sign_up(&chain, &link(&in_time), DAVE);
    assert_eq!(asked(&chain, &in_time), Ok(true), "before the campaign's end");
    send(&chain, &in_time, &temporary).ok()?;
    chain.start_block_after(MicroSeconds::from_ticks(31_000_000));
    assert!(now(&chain) >= end, "the campaign's end has passed");
    {
        let made = invitation(&chain);
        let attempt = sign_up(&chain, &link(&made), CAROL);
        refused_at_both_doors(&chain, &attempt, &temporary, "the campaign is past its end");
        assert!(!exists(&chain, CAROL));
        assert_eq!(seats_used(&chain), 1);
    }

    // The same once anybody has closed it.
    Invite::push_from(&chain, ALICE).close(child()).get()?;
    chain.start_block();
    let made = invitation(&chain);
    let attempt = sign_up(&chain, &link(&made), CAROL);
    refused_at_both_doors(&chain, &attempt, &temporary, "the campaign is closed");
    assert!(!exists(&chain, CAROL));
    Ok(())
}

// ---- what is not built yet ------------------------------------------------------------

#[psibase::test_case(packages("InviteRs"))]
fn what_a_link_cannot_do_yet_is_refused(chain: psibase::Chain) -> Result<(), psibase::Error> {
    ground(&chain);
    // (A campaign that takes both flavors a campaign may take today.)
    configure(
        &chain,
        BOB,
        child(),
        CampaignTerms {
            flavors: 0b11,
            ..link_terms()
        },
    );

    let mut registered = invitation(&chain);
    registered.flags = invite_statement::flags::REGISTERED;
    refused(&chain, &registered, "a registered link is not taken yet");

    let with_funds: [fn(&mut Statement); 4] = [
        |made| made.billing = 1,
        |made| made.token = 1,
        |made| made.starter_fuel = 1,
        |made| made.gift = 1,
    ];
    for set in with_funds {
        let mut made = invitation(&chain);
        made.flavor = invite_statement::flavor::GIFT;
        set(&mut made);
        refused(&chain, &made, "a link with funds is not taken yet");
    }

    let mut into_an_app = invitation(&chain);
    into_an_app.app = tokens::SERVICE.value;
    refused(&chain, &into_an_app, "a link that names an app is not taken yet");
    let mut with_an_argument = invitation(&chain);
    with_an_argument.app_arg[0] = 1;
    refused(
        &chain,
        &with_an_argument,
        "a link that names an app is not taken yet",
    );

    // A flavor no campaign takes yet, and one that is no flavor.
    for flavor in [invite_statement::flavor::HOST, 8, 255] {
        let mut made = invitation(&chain);
        made.flavor = flavor;
        refused(&chain, &made, "the campaign does not take this flavor of link");
    }
    Ok(())
}

#[psibase::test_case(packages("InviteRs"))]
fn a_flavor_the_campaign_does_not_take_is_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    // The campaign takes flavor 0 only.
    let mut gift = invitation(&chain);
    gift.flavor = invite_statement::flavor::GIFT;
    refused(&chain, &gift, "the campaign does not take this flavor of link");
    Ok(())
}

/// Bytes that are no invitation of this version, signed by the campaign's issuer all the
/// same: the reading of the bytes refuses them, in the words the codec has.
#[psibase::test_case(packages("InviteRs"))]
fn bytes_that_are_no_invitation_are_refused(
    chain: psibase::Chain,
) -> Result<(), psibase::Error> {
    link_ground(&chain);
    let invitation = invitation(&chain);
    let good = invitation.encode().unwrap().to_vec();
    let issuer = key(ISSUER);
    // (The issuer signs whatever the bytes are, by the invitation's own digest where
    // they are as long as one: no signature makes them an invitation.)
    let signed = |statement: Vec<u8>| {
        let hash = match <[u8; invite_statement::STATEMENT_LEN]>::try_from(&statement[..]) {
            Ok(bytes) => invite_statement::digest(&bytes),
            Err(_) => psibase::sha256(&statement),
        };
        Link {
            signature: sign(&issuer, &hash),
            statement,
        }
    };
    let flag_at = invite_statement::FIELDS
        .iter()
        .take_while(|(name, _)| *name != "flags")
        .map(|(_, size)| size)
        .sum::<usize>();
    assert_eq!(good[flag_at], 0, "the flags of an invitation with none");
    let with_flags = |flags: u8| {
        let mut bytes = good.clone();
        bytes[flag_at] = flags;
        bytes
    };
    let mut long = good.clone();
    long.push(0);
    let cases = [
        (good[..319].to_vec(), "an invitation is exactly 320 bytes"),
        (long, "an invitation is exactly 320 bytes"),
        (Vec::new(), "an invitation is exactly 320 bytes"),
        (
            with_flags(invite_statement::flags::EXISTING_ACCOUNT),
            "the invitation has a flag that is not in use yet",
        ),
        (
            with_flags(4),
            "the invitation has a flag this version does not know",
        ),
    ];
    for (statement, words) in cases {
        use_link(&chain, &signed(statement), CAROL).match_error(words)?;
    }
    nothing_made(&chain, &invitation, CAROL, 0);
    Ok(())
}

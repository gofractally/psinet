//! The codec against the shared vector file, which the TypeScript codec reads too
//! (invite/ui/src/statement.vector.json; its own first entry says how to read it).

use invite_statement::{
    claim_key, digest, flags, signed_bytes, Refusal, Statement, DOMAIN_TAG, FIELDS, KEY_LEN,
    SIGNED_LEN, STATEMENT_LEN,
};
use serde_json::Value;

const VECTOR: &str = include_str!("../../ui/src/statement.vector.json");

fn vector() -> Value {
    serde_json::from_str(VECTOR).expect("the vector file is JSON")
}

fn hex(text: &str) -> Vec<u8> {
    assert!(text.len() % 2 == 0, "hex of odd length");
    (0..text.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&text[i..i + 2], 16).expect("hex"))
        .collect()
}

fn text<'a>(value: &'a Value, name: &str) -> &'a str {
    value[name]
        .as_str()
        .unwrap_or_else(|| panic!("the vector has no text `{name}`"))
}

fn bytes<const N: usize>(value: &Value, name: &str) -> [u8; N] {
    hex(text(value, name))
        .try_into()
        .unwrap_or_else(|_| panic!("`{name}` is not {N} bytes"))
}

fn u64_of(value: &Value, name: &str) -> u64 {
    text(value, name)
        .parse()
        .unwrap_or_else(|_| panic!("`{name}` is not a number"))
}

fn small(value: &Value, name: &str) -> u64 {
    value[name]
        .as_u64()
        .unwrap_or_else(|| panic!("the vector has no number `{name}`"))
}

// The fields as the vector file states them, each read by its name.
fn stated(fields: &Value) -> Statement {
    Statement {
        chain_id: bytes(fields, "chainId"),
        invite_service: u64_of(fields, "inviteService"),
        child: u64_of(fields, "child"),
        parent: u64_of(fields, "parent"),
        auth_sequence: u64_of(fields, "authSequence"),
        invite_id: bytes(fields, "inviteId"),
        issuer_key: bytes(fields, "issuerKey"),
        temporary_key: bytes(fields, "temporaryKey"),
        valid_from: u64_of(fields, "validFrom"),
        expires: u64_of(fields, "expires"),
        max_uses: small(fields, "maxUses").try_into().unwrap(),
        flavor: small(fields, "flavor").try_into().unwrap(),
        billing: u64_of(fields, "billing"),
        token: small(fields, "token").try_into().unwrap(),
        starter_fuel: u64_of(fields, "starterFuel"),
        gift: u64_of(fields, "gift"),
        max_transaction_bytes: small(fields, "maxTransactionBytes").try_into().unwrap(),
        max_claim_gas: u64_of(fields, "maxClaimGas"),
        optional_target: u64_of(fields, "optionalTarget"),
        flags: small(fields, "flags").try_into().unwrap(),
        app: u64_of(fields, "app"),
        app_arg: bytes(fields, "appArg"),
    }
}

fn cases(vector: &Value, list: &str) -> Vec<Value> {
    let cases = vector[list].as_array().expect("a list of cases").clone();
    assert!(!cases.is_empty(), "the vector's `{list}` is empty");
    cases
}

// The first valid case's bytes: what the tests below change.
fn good() -> [u8; STATEMENT_LEN] {
    bytes(&cases(&vector(), "valid")[0], "bytes")
}

// Where each field starts, from the crate's own table.
fn offsets() -> Vec<(&'static str, usize, usize)> {
    let mut at = 0;
    FIELDS
        .iter()
        .map(|(name, size)| {
            let start = at;
            at += size;
            (*name, start, *size)
        })
        .collect()
}

#[test]
fn the_vector_gives_the_same_fields_bytes_and_digest() {
    let vector = vector();
    assert_eq!(hex(text(&vector, "domainTag")), DOMAIN_TAG);
    assert_eq!(small(&vector, "statementLength"), STATEMENT_LEN as u64);
    let valid = cases(&vector, "valid");
    assert_eq!(valid.len(), 3);
    for case in &valid {
        let name = text(case, "name");
        let raw: [u8; STATEMENT_LEN] = bytes(case, "bytes");
        let fields = stated(&case["fields"]);
        assert_eq!(Statement::decode(&raw), Ok(fields.clone()), "reading: {name}");
        assert_eq!(fields.encode(), Ok(raw), "writing: {name}");
        let stated_digest: [u8; 32] = bytes(case, "digest");
        assert_eq!(digest(&raw), stated_digest, "digest: {name}");
        assert_eq!(fields.digest(), Ok(stated_digest), "digest of fields: {name}");
        let signed = signed_bytes(&raw);
        assert_eq!(signed.len(), SIGNED_LEN);
        assert_eq!(signed[..DOMAIN_TAG.len()], DOMAIN_TAG);
        assert_eq!(signed[DOMAIN_TAG.len()..], raw);
    }
    // The three cases are three different invitations.
    assert!(!stated(&valid[0]["fields"]).is_registered());
    assert!(stated(&valid[1]["fields"]).is_registered());
    assert_ne!(text(&valid[0], "digest"), text(&valid[1], "digest"));
    assert_ne!(text(&valid[1], "digest"), text(&valid[2], "digest"));
}

#[test]
fn the_fields_table_covers_the_statement_under_the_vectors_names() {
    let total: usize = FIELDS.iter().map(|(_, size)| size).sum();
    assert_eq!(total, STATEMENT_LEN);
    let vector = vector();
    let stated = cases(&vector, "valid")[0]["fields"]
        .as_object()
        .expect("fields")
        .keys()
        .cloned()
        .collect::<Vec<_>>();
    let mut own = FIELDS.iter().map(|(name, _)| name.to_string()).collect::<Vec<_>>();
    // (The file's own order is not kept by the reader: the names are compared sorted.)
    let mut stated = stated;
    stated.sort();
    own.sort();
    assert_eq!(own, stated);
}

#[test]
fn every_refusal_of_the_vector_is_refused_for_its_reason() {
    let vector = vector();
    let refused = cases(&vector, "refused");
    let mut reasons = Vec::new();
    let mut sizes = Vec::new();
    for case in &refused {
        let raw = hex(text(case, "bytes"));
        let reason = text(case, "reason");
        let answer = Statement::decode(&raw);
        assert_eq!(
            answer.as_ref().map_err(|refusal| refusal.reason()).err(),
            Some(reason),
            "{}",
            text(case, "name")
        );
        reasons.push(reason.to_string());
        sizes.push(raw.len());
    }
    // The file holds every kind of refusal, and the two sizes beside the right one.
    for refusal in [Refusal::Length, Refusal::UnknownFlag, Refusal::ReservedFlag] {
        assert!(reasons.iter().any(|reason| reason == refusal.reason()));
    }
    assert!(sizes.contains(&(STATEMENT_LEN - 1)) && sizes.contains(&(STATEMENT_LEN + 1)));
}

#[test]
fn one_byte_short_or_long_is_refused() {
    let good = good();
    assert!(Statement::decode(&good).is_ok());
    assert_eq!(Statement::decode(&good[..STATEMENT_LEN - 1]), Err(Refusal::Length));
    assert_eq!(Statement::decode(&good[1..]), Err(Refusal::Length));
    let mut long = good.to_vec();
    long.push(0);
    assert_eq!(Statement::decode(&long), Err(Refusal::Length));
    assert_eq!(Statement::decode(&[]), Err(Refusal::Length));
    assert_eq!(Statement::decode(&signed_bytes(&good)), Err(Refusal::Length));
}

#[test]
fn every_flag_byte_but_the_allowed_ones_is_refused() {
    let good = good();
    let at = offsets().iter().find(|(name, ..)| *name == "flags").unwrap().1;
    let mut fields = Statement::decode(&good).unwrap();
    let mut taken = 0;
    for value in 0..=255u8 {
        let mut raw = good;
        raw[at] = value;
        fields.flags = value;
        let expected = if value & !flags::KNOWN != 0 {
            Err(Refusal::UnknownFlag)
        } else if value & flags::EXISTING_ACCOUNT != 0 {
            Err(Refusal::ReservedFlag)
        } else {
            Ok(())
        };
        assert_eq!(Statement::decode(&raw).map(|_| ()), expected, "reading flags {value}");
        assert_eq!(fields.encode().map(|_| ()), expected, "writing flags {value}");
        assert_eq!(fields.digest().map(|_| ()), expected, "digest with flags {value}");
        taken += expected.is_ok() as u32;
    }
    // Two values are taken: no flag, and the registered link's.
    assert_eq!(taken, 2);
    assert_eq!(flags::ALLOWED, flags::REGISTERED);
}

#[test]
fn a_changed_byte_in_each_field_changes_the_digest() {
    let good = good();
    let original = digest(&good);
    let mut seen = vec![original];
    let fields = offsets();
    assert_eq!(fields.len(), 22);
    for (name, start, size) in fields {
        // The field's first byte and its last (one byte, for a field of one).
        let mut places = vec![start, start + size - 1];
        places.dedup();
        for place in places {
            let mut raw = good;
            raw[place] ^= 1;
            let changed = digest(&raw);
            assert!(!seen.contains(&changed), "{name}: byte {place} did not change the digest");
            seen.push(changed);
        }
    }
    // Every byte of the statement is under the digest, and so is the tag's version.
    for place in 0..STATEMENT_LEN {
        let mut raw = good;
        raw[place] ^= 0x80;
        assert_ne!(digest(&raw), original, "byte {place}");
    }
}

#[test]
fn a_key_takes_the_form_a_claim_holds() {
    let vector = vector();
    let keys = cases(&vector, "claimKeys");
    assert_eq!(keys.len(), 2);
    for key in &keys {
        let point: [u8; KEY_LEN] = bytes(key, "point");
        assert_eq!(claim_key(&point).to_vec(), hex(text(key, "claim")));
    }
    // The keys of the first valid case are these two.
    let first = stated(&cases(&vector, "valid")[0]["fields"]);
    assert_eq!(first.issuer_key.to_vec(), hex(text(&keys[0], "point")));
    assert_eq!(first.temporary_key.to_vec(), hex(text(&keys[1], "point")));
}

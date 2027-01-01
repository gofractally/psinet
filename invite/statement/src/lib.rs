//! The signed invitation, version 2: its byte layout and its digest.
//!
//! An invitation is 320 bytes of fixed layout (README.md has the table and a drawing).
//! Nothing in it has a length of its own and nothing is optional, so there is one way to
//! write a given invitation and one way to read given bytes.
//!
//! What is signed, and what a registered link's record keeps, is the DIGEST: sha256 over
//! the domain tag and then the 320 bytes. The tag names the version, so bytes signed as
//! another version never give this digest.
//!
//! This crate reads and writes the bytes and works out the digest. It does not judge an
//! invitation: whether it is in time, whose it is, what it may spend and whether its keys
//! are keys at all are the invite service's to decide, against the chain's state.
#![no_std]
#![forbid(unsafe_code)]

use sha2::{Digest, Sha256};

/// What goes in front of the bytes when they are hashed: the text and its ending zero.
pub const DOMAIN_TAG: [u8; 17] = *b"psibase/invite/2\0";

/// The size of an invitation in bytes. Every invitation has exactly this size.
pub const STATEMENT_LEN: usize = 320;

/// The size of what is hashed: the domain tag and the invitation.
pub const SIGNED_LEN: usize = DOMAIN_TAG.len() + STATEMENT_LEN;

/// The size of a key in an invitation: a point of P-256, not compressed (04, X, Y).
pub const KEY_LEN: usize = 65;

/// The size of a key of an invitation as a claim of a transaction holds it
/// ([`claim_key`]).
pub const CLAIM_KEY_LEN: usize = P256_KEY_HEAD.len() + KEY_LEN;

/// The bits of `flags`.
pub mod flags {
    /// The link is registered: the chain holds a record of it, made by a transaction of
    /// the sponsor, and the link is paid from that record's own funds. Without this bit
    /// the link is a free link: the invitation and its issuer's signature are all there
    /// is, and it is paid from its campaign's pool.
    pub const REGISTERED: u8 = 1 << 0;

    /// An account that exists already may accept the link. KEPT FOR LATER: the bit has
    /// its place so that the layout need not change, and until accepting is built an
    /// invitation with it is refused, here, for reading and for writing alike.
    pub const EXISTING_ACCOUNT: u8 = 1 << 1;

    /// The bits an invitation may have today.
    pub const ALLOWED: u8 = REGISTERED;

    /// The bits that have a meaning, in use or kept for later. Any other is refused.
    pub const KNOWN: u8 = REGISTERED | EXISTING_ACCOUNT;
}

/// The values of `flavor`. The codec carries the byte as it is; which flavors a campaign
/// takes is the invite service's to say.
pub mod flavor {
    /// The sponsor pays for the sign-up and gives nothing more.
    pub const PLAIN: u8 = 0;
    /// A gift for one person goes with the link.
    pub const GIFT: u8 = 1;
    /// The link was issued by an approved sign-up host.
    pub const HOST: u8 = 2;
}

/// Why bytes are not an invitation, or why an invitation is not written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refusal {
    /// Not exactly [`STATEMENT_LEN`] bytes.
    Length,
    /// `flags` has a bit outside [`flags::KNOWN`].
    UnknownFlag,
    /// `flags` has a bit that is kept for later ([`flags::EXISTING_ACCOUNT`]).
    ReservedFlag,
}

impl Refusal {
    /// The refusal in the words the shared vector file uses for it.
    pub const fn reason(self) -> &'static str {
        match self {
            Refusal::Length => "length",
            Refusal::UnknownFlag => "unknown flag",
            Refusal::ReservedFlag => "reserved flag",
        }
    }
}

impl core::fmt::Display for Refusal {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        f.write_str(match self {
            Refusal::Length => "an invitation is exactly 320 bytes",
            Refusal::UnknownFlag => "the invitation has a flag this version does not know",
            Refusal::ReservedFlag => "the invitation has a flag that is not in use yet",
        })
    }
}

/// An invitation's fields, in the order of the bytes. README.md says what each means.
/// Numbers are little-endian in the bytes. An account is its number.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Statement {
    pub chain_id: [u8; 32],
    pub invite_service: u64,
    pub child: u64,
    pub parent: u64,
    pub auth_sequence: u64,
    pub invite_id: [u8; 16],
    pub issuer_key: [u8; KEY_LEN],
    pub temporary_key: [u8; KEY_LEN],
    pub valid_from: u64,
    pub expires: u64,
    pub max_uses: u32,
    pub flavor: u8,
    pub billing: u64,
    pub token: u32,
    pub starter_fuel: u64,
    pub gift: u64,
    pub max_transaction_bytes: u32,
    pub max_claim_gas: u64,
    pub optional_target: u64,
    pub flags: u8,
    pub app: u64,
    pub app_arg: [u8; 32],
}

/// The fields' names, as the vector file and README.md spell them, and their sizes, in
/// the order of the bytes. The sizes add up to [`STATEMENT_LEN`].
pub const FIELDS: [(&str, usize); 22] = [
    ("chainId", 32),
    ("inviteService", 8),
    ("child", 8),
    ("parent", 8),
    ("authSequence", 8),
    ("inviteId", 16),
    ("issuerKey", KEY_LEN),
    ("temporaryKey", KEY_LEN),
    ("validFrom", 8),
    ("expires", 8),
    ("maxUses", 4),
    ("flavor", 1),
    ("billing", 8),
    ("token", 4),
    ("starterFuel", 8),
    ("gift", 8),
    ("maxTransactionBytes", 4),
    ("maxClaimGas", 8),
    ("optionalTarget", 8),
    ("flags", 1),
    ("app", 8),
    ("appArg", 32),
];

fn check_flags(flags: u8) -> Result<(), Refusal> {
    if flags & !flags::KNOWN != 0 {
        return Err(Refusal::UnknownFlag);
    }
    if flags & !flags::ALLOWED != 0 {
        return Err(Refusal::ReservedFlag);
    }
    Ok(())
}

// Reads the fields one after another. The fields' sizes add up to the whole, which
// `decode` checks when it has read the last.
struct Reader<'a> {
    rest: &'a [u8],
}

impl Reader<'_> {
    fn bytes<const N: usize>(&mut self) -> [u8; N] {
        let (head, rest) = self.rest.split_at(N);
        self.rest = rest;
        let mut out = [0u8; N];
        out.copy_from_slice(head);
        out
    }
    fn u8(&mut self) -> u8 {
        self.bytes::<1>()[0]
    }
    fn u32(&mut self) -> u32 {
        u32::from_le_bytes(self.bytes())
    }
    fn u64(&mut self) -> u64 {
        u64::from_le_bytes(self.bytes())
    }
}

struct Writer {
    out: [u8; STATEMENT_LEN],
    at: usize,
}

impl Writer {
    fn put(&mut self, bytes: &[u8]) {
        self.out[self.at..self.at + bytes.len()].copy_from_slice(bytes);
        self.at += bytes.len();
    }
}

impl Statement {
    /// Reads an invitation. Refused: any size but [`STATEMENT_LEN`]; a flag nobody knows;
    /// a flag kept for later.
    pub fn decode(bytes: &[u8]) -> Result<Statement, Refusal> {
        if bytes.len() != STATEMENT_LEN {
            return Err(Refusal::Length);
        }
        let mut r = Reader { rest: bytes };
        let statement = Statement {
            chain_id: r.bytes(),
            invite_service: r.u64(),
            child: r.u64(),
            parent: r.u64(),
            auth_sequence: r.u64(),
            invite_id: r.bytes(),
            issuer_key: r.bytes(),
            temporary_key: r.bytes(),
            valid_from: r.u64(),
            expires: r.u64(),
            max_uses: r.u32(),
            flavor: r.u8(),
            billing: r.u64(),
            token: r.u32(),
            starter_fuel: r.u64(),
            gift: r.u64(),
            max_transaction_bytes: r.u32(),
            max_claim_gas: r.u64(),
            optional_target: r.u64(),
            flags: r.u8(),
            app: r.u64(),
            app_arg: r.bytes(),
        };
        assert!(r.rest.is_empty());
        check_flags(statement.flags)?;
        Ok(statement)
    }

    /// Writes the invitation. Refused where [`Statement::decode`] would refuse the bytes:
    /// nothing is written that cannot be read.
    pub fn encode(&self) -> Result<[u8; STATEMENT_LEN], Refusal> {
        check_flags(self.flags)?;
        let mut w = Writer {
            out: [0u8; STATEMENT_LEN],
            at: 0,
        };
        w.put(&self.chain_id);
        w.put(&self.invite_service.to_le_bytes());
        w.put(&self.child.to_le_bytes());
        w.put(&self.parent.to_le_bytes());
        w.put(&self.auth_sequence.to_le_bytes());
        w.put(&self.invite_id);
        w.put(&self.issuer_key);
        w.put(&self.temporary_key);
        w.put(&self.valid_from.to_le_bytes());
        w.put(&self.expires.to_le_bytes());
        w.put(&self.max_uses.to_le_bytes());
        w.put(&[self.flavor]);
        w.put(&self.billing.to_le_bytes());
        w.put(&self.token.to_le_bytes());
        w.put(&self.starter_fuel.to_le_bytes());
        w.put(&self.gift.to_le_bytes());
        w.put(&self.max_transaction_bytes.to_le_bytes());
        w.put(&self.max_claim_gas.to_le_bytes());
        w.put(&self.optional_target.to_le_bytes());
        w.put(&[self.flags]);
        w.put(&self.app.to_le_bytes());
        w.put(&self.app_arg);
        assert!(w.at == STATEMENT_LEN);
        Ok(w.out)
    }

    /// The invitation's digest ([`digest`] of its bytes).
    pub fn digest(&self) -> Result<[u8; 32], Refusal> {
        Ok(digest(&self.encode()?))
    }

    /// Whether the link is registered ([`flags::REGISTERED`]).
    pub fn is_registered(&self) -> bool {
        self.flags & flags::REGISTERED != 0
    }
}

/// The bytes that are hashed: the domain tag, then the invitation.
pub fn signed_bytes(statement: &[u8; STATEMENT_LEN]) -> [u8; SIGNED_LEN] {
    let mut out = [0u8; SIGNED_LEN];
    out[..DOMAIN_TAG.len()].copy_from_slice(&DOMAIN_TAG);
    out[DOMAIN_TAG.len()..].copy_from_slice(statement);
    out
}

/// The digest of an invitation's bytes: sha256 over [`signed_bytes`]. It is what the
/// issuer of a free link signs and what the record of a registered link keeps. The bytes
/// are hashed as they are: whether they read as an invitation is [`Statement::decode`]'s
/// to say.
pub fn digest(statement: &[u8; STATEMENT_LEN]) -> [u8; 32] {
    let mut hash = Sha256::new();
    hash.update(DOMAIN_TAG);
    hash.update(statement);
    hash.finalize().into()
}

// SubjectPublicKeyInfo of a P-256 key, up to the point: SEQUENCE (89 bytes) of the
// algorithm (id-ecPublicKey, prime256v1) and a BIT STRING (66 bytes, none unused).
const P256_KEY_HEAD: [u8; 26] = [
    0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a,
    0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
];

/// A key of an invitation as a claim of a transaction holds it: the DER
/// SubjectPublicKeyInfo of the P-256 key whose point is `key`. The temporary key of an
/// invitation, in this form, is the key of the claim of the transaction that uses the
/// link; the issuer's key, in this form, is what the chain's key checker is asked about.
/// The 65 bytes are copied as they are: whether they are a point of the curve is the
/// checker's to say.
pub fn claim_key(key: &[u8; KEY_LEN]) -> [u8; CLAIM_KEY_LEN] {
    let mut out = [0u8; CLAIM_KEY_LEN];
    out[..P256_KEY_HEAD.len()].copy_from_slice(&P256_KEY_HEAD);
    out[P256_KEY_HEAD.len()..].copy_from_slice(key);
    out
}

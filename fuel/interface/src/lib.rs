//! What the account `fuel` writes for others to read: the records of its
//! events and of its answers, their constants, the kinds its escrows are
//! held under in the token service, and the tag of a named reserve.
//!
//! The service (../service) takes them from here. They were psibase's
//! library's (`psibase::services::virtual_server`, the file of the account
//! `vserver`); FROM.md, one folder up, says what was copied and how the
//! copy is checked. The bytes of the two UI events are held by the tests
//! below, and the client plugin (../client-plugin) reads them with code of
//! its own, whose tests hold the same bytes: the two change together.

use async_graphql::SimpleObject;

/// The three integers of the curve a stored row is counted by
/// (gofractally/psibase#2509; doc/consensus/storage-billing.md), as the
/// service's `get_storage_cost` and its query `storageCost` say them: with
/// `n = key + value`, a row is about `n + min(cap, base + n*n/divisor)`
/// bytes. They are fixed in the node's code and are not the chain's to
/// set.
///
/// THEY ARE INFORMATIVE: for a page to show. They do not define the
/// function (the rounding down, the last size the curve holds for and
/// what a sum beyond 64 bits does are not in them). Whoever computes
/// what a row costs calls [`psibase::storage_cost`] (the query `rowCost`
/// for a page), and does not work it out from these.
///
/// Each root action of a transaction is settled for the NET of the billed
/// bytes its rows add and remove: add up [`psibase::storage_cost`] of
/// every row it makes, take off that of every row it removes, and for a
/// row it replaces the difference of the two. A net increase uses disk
/// (the payer's reserved disk first, then the market: `diskQuote`); a net
/// decrease returns the bytes to the payer's reserved disk and pays no
/// tokens (gofractally/psibase#2445).
#[derive(
    Debug,
    Clone,
    Copy,
    PartialEq,
    Eq,
    SimpleObject,
    psio::GraphqlObject,
    psio::PsszPack,
    psio::PsszUnpack,
    psio::PsszView,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
pub struct StorageCost {
    /// What a row of no bytes is counted as.
    pub base: u32,
    /// What the square of a row's bytes is divided by.
    pub divisor: u32,
    /// The most a row is counted over its own bytes.
    pub cap: u32,
}

impl Default for StorageCost {
    /// The curve: there is no other.
    fn default() -> Self {
        StorageCost {
            base: psibase::STORAGE_COST_BASE as u32,
            divisor: psibase::STORAGE_COST_DIVISOR as u32,
            cap: psibase::STORAGE_COST_CAP as u32,
        }
    }
}

/// The bytes a disk price is quoted for: every price of disk this service
/// tells (spot price, surge fee, index) is the billing token's smallest
/// unit per MB.
pub const DISK_PRICE_BYTES: u64 = 1_000_000;

/// The floor of the network surge multiplier: at it the surge fee is
/// nothing. The fee on bytes from the market is the curve's price times
/// `(multiplier - SURGE_FLOOR) / SURGE_FLOOR`.
pub const SURGE_FLOOR: u64 = 1_000_000;

/// An account's disk (gofractally/psibase#2445): what `get_disk_account`
/// answers.
#[derive(
    Debug,
    Clone,
    Copy,
    Default,
    PartialEq,
    Eq,
    SimpleObject,
    psio::PsszPack,
    psio::PsszUnpack,
    psio::PsszView,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
pub struct DiskAccount {
    /// Billed bytes the account has paid for and not used.
    pub reserved: u64,
    /// BYTES PAID FOR: the net bytes of rows the account has itself paid
    /// for and that are still stored. A free credits the account's
    /// reservation up to this figure and no further.
    pub paid: u64,
    /// Bytes of the pool of freed bytes accrued to the account and not
    /// yet redeemed. They become reserved bytes, up to `paid`, at the
    /// start of the next transaction the account pays for.
    pub accrued: u64,
    /// The billing tokens the reservation stands for, in the token's
    /// smallest unit. A give-back pays a share of it, less the fee.
    pub cost_basis: u64,
    /// COST IN USE: the billing tokens the account's bytes paid for stand
    /// for: what its disk in use cost it (the curve's price, never a
    /// surge fee). A byte freed, or redeemed from the pool, returns to
    /// the reservation with its share of this: the account's own average
    /// cost, whatever the price has become.
    pub cost_in_use: u64,
    /// The account's own average of bytes it took from the market: the
    /// sum of what it took, each amount decayed by `1 - 1/window` a block
    /// since. Decayed to the block `last_block`.
    pub taken: u64,
    /// The block `taken` was last brought up to.
    pub last_block: u32,
}

/// The disk price index (gofractally/psibase#2445): what `get_disk_index`
/// answers. Prices are the billing token's smallest unit per MB.
///
/// `cumulative` is the sum, over every block since the service began, of
/// the spot price at the block's start, modulo 2^64. A service that wants
/// the average over a span of its own keeps the figure and the block at
/// the span's start and divides the (wrapping) difference by the blocks.
#[derive(
    Debug,
    Clone,
    Copy,
    Default,
    PartialEq,
    Eq,
    SimpleObject,
    psio::PsszPack,
    psio::PsszUnpack,
    psio::PsszView,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
pub struct DiskIndex {
    /// The spot price averaged over the trailing window: over the last
    /// `window_blocks` blocks, or the last 15/16 of them and up (the sum
    /// is kept at 16 points of the window), or over the life of the chain
    /// while that is shorter.
    pub index: u64,
    /// The spot price now.
    pub spot: u64,
    /// The running sum, to the block `block`.
    pub cumulative: u64,
    /// The last block whose price is in `cumulative`.
    pub block: u32,
    /// The window, in blocks.
    pub window_blocks: u32,
}

/// The parameters of disk reservations, the surge fee and the index
/// (gofractally/psibase#2445). `set_disk_params` sets them, all at once;
/// the defaults are what `init` sets.
#[derive(
    Debug,
    Clone,
    Copy,
    PartialEq,
    Eq,
    SimpleObject,
    psio::GraphqlObject,
    psio::PsszPack,
    psio::PsszUnpack,
    psio::PsszView,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
pub struct DiskParams {
    /// The fee on giving reserved disk back, in parts per million of its
    /// share of the cost basis.
    pub give_back_fee_ppm: u32,
    /// The target rate: the bytes a block the network means to let be
    /// taken from the market, net of what is given back.
    pub surge_target_rate: u64,
    /// The blocks the network's rate is averaged over: 1 to 255.
    pub surge_blocks_avg: u32,
    /// The network surge falls while the average rate is under this, in
    /// parts per million of the target rate.
    pub surge_idle_ppm: u32,
    /// The network surge rises while the average rate is over this, in
    /// parts per million of the target rate.
    pub surge_congested_ppm: u32,
    /// The time in which the surge multiplier doubles at one target rate
    /// over the threshold, in seconds.
    pub surge_doubling_sec: u32,
    /// The time in which the surge multiplier halves while the rate is
    /// under the idle threshold, in seconds: at most 4,545.
    pub surge_halving_sec: u32,
    /// The window of an account's own average: what it took decays by
    /// `1 - 1/window` a block.
    pub acct_window_blocks: u32,
    /// The account allowance: the level of an account's own average, in
    /// bytes, up to which it pays no account surge.
    pub acct_allowance: u64,
    /// The account surge factor, in parts per million: at twice the
    /// allowance, a byte costs the account this share of the curve's
    /// price more. (Half by default: 500000.)
    pub acct_factor_ppm: u32,
    /// The window of the disk price index, in blocks.
    pub index_window_blocks: u32,
}

impl Default for DiskParams {
    fn default() -> Self {
        DiskParams {
            give_back_fee_ppm: 100_000,
            surge_target_rate: 32_768,
            surge_blocks_avg: 60,
            surge_idle_ppm: 500_000,
            surge_congested_ppm: 1_000_000,
            surge_doubling_sec: 14_400,
            surge_halving_sec: 3_600,
            acct_window_blocks: 3_600,
            acct_allowance: 1024 * 1024 * 1024,
            acct_factor_ppm: 500_000,
            index_window_blocks: 86_400,
        }
    }
}

/// An account's choice of billing events (`set_billing_events`): a record
/// of each transaction's billing is kept in the history, and paid for. Off
/// unless the account turns it on.
pub const BILLING_HISTORY: u8 = 1;

/// An account's choice of billing events: none at all.
pub const BILLING_QUIET: u8 = 2;

/// The event bit of the billing UI event: the low 56 bits of the `type` of
/// the body a subscriber is sent (the kind, UI, is in the top 8).
pub const UI_EVENT_BILLED: u64 = 1;

/// The event bit of the per-block UI event ([`Summary`]).
pub const UI_EVENT_SUMMARY: u64 = 2;

/// What one transaction cost its payer and what it did to the payer's
/// disk: the data of the billing UI event, which this service emits to
/// the payer alone at the end of every transaction it is billed for
/// (gofractally/psibase#2408, gofractally/psibase#2445). It is stored
/// nowhere; a client that is listening keeps it. An account that asked
/// for it (`BILLING_HISTORY`) has the same figures kept in the history.
/// NOTHING ELSE IS EMITTED FOR DISK in a transaction.
///
/// On the wire: 201 bytes, the fields in this order, little-endian.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Billed {
    pub account: psibase::AccountNumber,
    /// Charged to one of the account's named reserves, and `credit` is
    /// that reserve's.
    pub reserve: bool,
    /// The transaction's size.
    pub net_bytes: u64,
    /// The time it ran.
    pub cpu_ns: u64,
    /// The net of the objective state it stored, in billed bytes
    /// (gofractally/psibase#2437): `disk_added - disk_removed`.
    pub disk_bytes: i64,
    /// What each of the three cost, in the billing token's smallest unit;
    /// for disk, what bytes taken from the market cost (the curve's price
    /// and the surge fee) less what giving reserved bytes back paid:
    /// negative when the transaction was paid more than it was charged.
    pub net_cost: u64,
    pub cpu_cost: u64,
    pub disk_cost: i64,
    /// What it cost in all: the three, the price of a record in the
    /// history where the account has one kept, less any discount.
    /// Negative when more was paid for disk given back than was charged.
    pub cost: i64,
    /// The fuel that remains. What waits in the fuel escrow is not in
    /// it.
    pub credit: u64,
    /// The billed bytes its writes added to objective state, and those
    /// they removed, as the node counted them.
    pub disk_added: u64,
    pub disk_removed: u64,
    /// The billed bytes it wrote to the write-only database (events).
    /// Recorded; not charged.
    pub write_only_bytes: u64,
    /// WHAT THE TRANSACTION DID TO THE ACCOUNT'S DISK, in billed bytes
    /// (gofractally/psibase#2445). Used from its reserved disk, at no
    /// cost:
    pub disk_from_reserve: u64,
    /// used beyond that, bought from the market;
    pub disk_from_market: u64,
    /// reserved (`buy_disk`), bought from the market;
    pub disk_bought: u64,
    /// given back to the market (`sell_disk`);
    pub disk_sold: u64,
    /// freed into its reserved disk (bytes it had paid for);
    pub disk_freed: u64,
    /// removed beyond what it had paid for: gone to the pool of freed
    /// bytes;
    pub disk_pooled: u64,
    /// and made its reserved disk from the pool, at the transaction's
    /// start.
    pub disk_redeemed: u64,
    /// What the bytes from the market (`disk_from_market` and
    /// `disk_bought`) cost: the curve's price,
    pub disk_curve: u64,
    /// and the surge fee. (What a give-back paid is these two less
    /// `disk_cost`.)
    pub disk_surge: u64,
    /// THE ACCOUNT'S DISK AFTER the transaction: bytes reserved, bytes
    /// paid for, the cost basis of the reservation and the cost in use.
    pub reserved: u64,
    pub paid: u64,
    pub cost_basis: u64,
    pub cost_in_use: u64,
}

impl Billed {
    pub const SIZE: usize = 201;

    pub fn pack(&self) -> [u8; Self::SIZE] {
        let mut out = [0u8; Self::SIZE];
        out[0..8].copy_from_slice(&self.account.value.to_le_bytes());
        out[8] = self.reserve as u8;
        let figures: [u64; 24] = [
            self.net_bytes,
            self.cpu_ns,
            self.disk_bytes as u64,
            self.net_cost,
            self.cpu_cost,
            self.disk_cost as u64,
            self.cost as u64,
            self.credit,
            self.disk_added,
            self.disk_removed,
            self.write_only_bytes,
            self.disk_from_reserve,
            self.disk_from_market,
            self.disk_bought,
            self.disk_sold,
            self.disk_freed,
            self.disk_pooled,
            self.disk_redeemed,
            self.disk_curve,
            self.disk_surge,
            self.reserved,
            self.paid,
            self.cost_basis,
            self.cost_in_use,
        ];
        for (i, figure) in figures.iter().enumerate() {
            out[9 + 8 * i..17 + 8 * i].copy_from_slice(&figure.to_le_bytes());
        }
        out
    }

    pub fn unpack(data: &[u8]) -> Option<Self> {
        if data.len() != Self::SIZE || data[8] > 1 {
            return None;
        }
        let u = |at: usize| u64::from_le_bytes(data[at..at + 8].try_into().unwrap());
        let f = |i: usize| u(9 + 8 * i);
        Some(Billed {
            account: psibase::AccountNumber::new(u(0)),
            reserve: data[8] == 1,
            net_bytes: f(0),
            cpu_ns: f(1),
            disk_bytes: f(2) as i64,
            net_cost: f(3),
            cpu_cost: f(4),
            disk_cost: f(5) as i64,
            cost: f(6) as i64,
            credit: f(7),
            disk_added: f(8),
            disk_removed: f(9),
            write_only_bytes: f(10),
            disk_from_reserve: f(11),
            disk_from_market: f(12),
            disk_bought: f(13),
            disk_sold: f(14),
            disk_freed: f(15),
            disk_pooled: f(16),
            disk_redeemed: f(17),
            disk_curve: f(18),
            disk_surge: f(19),
            reserved: f(20),
            paid: f(21),
            cost_basis: f(22),
            cost_in_use: f(23),
        })
    }
}

// The client plugin reads these bytes with code of its own
// (../client-plugin, `billed`), whose test has
// the same ones: the two change together.
#[test]
fn a_billing_event_is_these_bytes() {
    let event = Billed {
        account: psibase::AccountNumber::new(0x09178f0000000000),
        reserve: true,
        net_bytes: 113,
        cpu_ns: 1_500_000,
        disk_bytes: -92,
        net_cost: 226,
        cpu_cost: 15,
        disk_cost: -248,
        cost: -7,
        credit: 1,
        disk_added: 256,
        disk_removed: 348,
        write_only_bytes: 300,
        disk_from_reserve: 100,
        disk_from_market: 156,
        disk_bought: 4096,
        disk_sold: 512,
        disk_freed: 92,
        disk_pooled: 7,
        disk_redeemed: 64,
        disk_curve: 1234,
        disk_surge: 56,
        reserved: 5000,
        paid: 6000,
        cost_basis: 70000,
        cost_in_use: 80000,
    };
    let data = event.pack();
    let hex: String = data.iter().map(|b| format!("{b:02x}")).collect();
    assert_eq!(
        hex,
"00000000008f170901710000000000000060e3160000000000a4ffffffffffffffe2000000000000000f0000000000000008fffffffffffffff9ffffffffffffff010000000000000000010000000000005c010000000000002c0100000000000064000000000000009c00000000000000001000000000000000020000000000005c0000000000000007000000000000004000000000000000d20400000000000038000000000000008813000000000000701700000000000070110100000000008038010000000000"
    );
    assert_eq!(Billed::unpack(&data), Some(event));
    for cut in 0..data.len() {
        assert_eq!(Billed::unpack(&data[..cut]), None);
    }
}

/// THE NETWORK'S RESOURCES NOW: the data of the UI event this service
/// emits to everybody once in a block a transaction is billed in, with
/// the figures of the block's start
/// (gofractally/psibase#2445). It is stored nowhere and nothing on chain
/// depends on it: a page that is open follows the figures from it without
/// asking again. Disk figures are billed bytes; prices of disk are the
/// billing token's smallest unit per MB ([`DISK_PRICE_BYTES`]); `cpu_price`
/// and `net_price` are the price of one billable unit.
///
/// On the wire: 96 bytes, the fields in this order, little-endian.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Summary {
    pub block_num: u32,
    /// The block's time, in seconds since 1970.
    pub time_sec: u32,
    pub spot_price: u64,
    pub surge_fee: u64,
    pub surge_ppm: u64,
    pub disk_used: u64,
    pub disk_reserved: u64,
    pub disk_pool: u64,
    pub disk_unpaid: u64,
    pub disk_capacity: u64,
    pub disk_index: u64,
    pub cpu_price: u64,
    pub net_price: u64,
}

impl Summary {
    pub const SIZE: usize = 96;

    fn figures(&self) -> [u64; 11] {
        [
            self.spot_price,
            self.surge_fee,
            self.surge_ppm,
            self.disk_used,
            self.disk_reserved,
            self.disk_pool,
            self.disk_unpaid,
            self.disk_capacity,
            self.disk_index,
            self.cpu_price,
            self.net_price,
        ]
    }

    pub fn pack(&self) -> [u8; Self::SIZE] {
        let mut out = [0u8; Self::SIZE];
        out[0..4].copy_from_slice(&self.block_num.to_le_bytes());
        out[4..8].copy_from_slice(&self.time_sec.to_le_bytes());
        for (i, figure) in self.figures().iter().enumerate() {
            out[8 + 8 * i..16 + 8 * i].copy_from_slice(&figure.to_le_bytes());
        }
        out
    }

    pub fn unpack(data: &[u8]) -> Option<Self> {
        if data.len() != Self::SIZE {
            return None;
        }
        let f = |i: usize| u64::from_le_bytes(data[8 + 8 * i..16 + 8 * i].try_into().unwrap());
        Some(Summary {
            block_num: u32::from_le_bytes(data[0..4].try_into().unwrap()),
            time_sec: u32::from_le_bytes(data[4..8].try_into().unwrap()),
            spot_price: f(0),
            surge_fee: f(1),
            surge_ppm: f(2),
            disk_used: f(3),
            disk_reserved: f(4),
            disk_pool: f(5),
            disk_unpaid: f(6),
            disk_capacity: f(7),
            disk_index: f(8),
            cpu_price: f(9),
            net_price: f(10),
        })
    }
}

#[test]
fn a_summary_event_is_these_bytes() {
    let event = Summary {
        block_num: 1234,
        time_sec: 1765152000,
        spot_price: 1250000,
        surge_fee: 125,
        surge_ppm: 100,
        disk_used: 7000000,
        disk_reserved: 4096,
        disk_pool: 512,
        disk_unpaid: 6000000,
        disk_capacity: 499000000000,
        disk_index: 1249000,
        cpu_price: 3,
        net_price: 2,
    };
    let data = event.pack();
    let hex: String = data.iter().map(|b| format!("{b:02x}")).collect();
    assert_eq!(
        hex,
"d204000000153669d0121300000000007d000000000000006400000000000000c0cf6a000000000000100000000000000002000000000000808d5b000000000000beb72e74000000e80e13000000000003000000000000000200000000000000"
    );
    assert_eq!(Summary::unpack(&data), Some(event));
    assert_eq!(Summary::unpack(&data[..95]), None);
}

/// What a transaction did to its payer's disk, the account's disk after
/// it, and when: the `disk` of the history event `billed`. The figures are
/// those of [`Billed`] (`disk_from_reserve` and the rest), without the
/// prefix.
#[derive(
    Debug,
    Clone,
    Copy,
    Default,
    PartialEq,
    Eq,
    SimpleObject,
    psio::PsszPack,
    psio::PsszUnpack,
    psio::PsszView,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
pub struct DiskRecord {
    pub from_reserve: u64,
    pub from_market: u64,
    pub bought: u64,
    pub sold: u64,
    pub freed: u64,
    pub pooled: u64,
    pub redeemed: u64,
    pub curve: u64,
    pub surge: u64,
    pub reserved: u64,
    pub paid: u64,
    pub cost_basis: u64,
    pub cost_in_use: u64,
    /// The block the transaction was in, and that block's time in seconds
    /// since 1970.
    pub block_num: u32,
    pub time_sec: u32,
}

/// The resolutions of the bars of the network's resources, in seconds: 2
/// hours, 8 hours, a day and 4 days, so that a week, a month, a quarter
/// and a year are each under 100 bars (84, 90, 90 and 92).
pub const CANDLE_INTERVALS: [u32; 4] = [7_200, 28_800, 86_400, 345_600];

/// The most bars one read answers.
pub const CANDLE_MOST: u32 = 100;

/// One bar of the network's resources (gofractally/psibase#2445): prices
/// at the bucket's open, high, low and close, taken once in a block a
/// transaction is billed in, and how disk was allocated at its close. Prices of disk are the billing token's
/// smallest unit per MB; `cpu_*` and `net_*` are the price of one billable
/// unit. The bar that is open is a row of the service; a bar that has
/// closed is a history event (`candle2h`, `candle8h`, `candle1d`,
/// `candle4d`).
#[derive(
    Debug,
    Clone,
    Default,
    PartialEq,
    Eq,
    SimpleObject,
    psio::PsszPack,
    psio::PsszUnpack,
    psio::PsszView,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
pub struct Candle {
    /// The length of the bucket, in seconds.
    pub interval: u32,
    /// The second the bucket starts at: a multiple of `interval`.
    pub bucket: u32,
    pub spot_open: u64,
    pub spot_high: u64,
    pub spot_low: u64,
    pub spot_close: u64,
    pub surge_open: u64,
    pub surge_high: u64,
    pub surge_low: u64,
    pub surge_close: u64,
    pub cpu_open: u64,
    pub cpu_high: u64,
    pub cpu_low: u64,
    pub cpu_close: u64,
    pub net_open: u64,
    pub net_high: u64,
    pub net_low: u64,
    pub net_close: u64,
    /// At the close: bytes stored (the unpaid ones among them), bytes
    /// accounts hold reserved, bytes in the pool, bytes stored that
    /// nobody paid for, all there is, and the disk price index.
    pub disk_used: u64,
    pub disk_reserved: u64,
    pub disk_pool: u64,
    pub disk_unpaid: u64,
    pub disk_capacity: u64,
    pub disk_index: u64,
}

/// The escrow kind, of this service's own, of a named reserve of fuel
/// (`fuel.<owner>.<KIND_RESERVE>.<tag>`). Unlike an account's main fuel
/// ([`KIND_FUEL`]), a reserve is not kept when it is empty: there is one
/// per credential, and an emptied one leaves no row behind.
pub const KIND_RESERVE: psibase::services::tokens::Kind = psibase::services::tokens::Kind::own(16);

/// The escrow type, of this service's own, in which it holds the fees it has
/// collected for the fee receiver (`fuel.<fee_receiver>.<KIND_FEES>`). The
/// receiver withdraws from it to its own balance when it likes.
pub const KIND_FEES: psibase::services::tokens::Kind = psibase::services::tokens::Kind::own(17);

/// The escrow type, of this service's own, in which it holds the half of
/// an inviter's commission that is paid in tokens the inviter can spend,
/// where the inviter's balance would not take the payment at once
/// (`fuel.<inviter>.<KIND_COMMISSION>`). Only this service pays in; the
/// inviter withdraws, any part, when it likes.
pub const KIND_COMMISSION: psibase::services::tokens::Kind =
    psibase::services::tokens::Kind::own(18);

/// The tag of the named reserve `sub_account`: the first 8 bytes of the
/// sha-256 of the name, as a little-endian number; 1 where that is 0 (the
/// token service reads 0 as "no tag").
///
/// A reserve is one of ONE ACCOUNT'S, so two names need differ only among
/// that account's own reserves, and only the account (or a service it
/// lets act for it) names them. Two of an account's names give one tag
/// with odds of 1 in 2^64 for a pair: among a million reserves of one
/// account, about 3 in 100 million that any two meet. Two names that did
/// meet would be one reserve of that account, and nobody else's.
pub fn res_sub_tag(sub_account: &str) -> psibase::services::tokens::Tag {
    let hash = psibase::sha256(sub_account.as_bytes());
    let mut first = [0u8; 8];
    first.copy_from_slice(&hash[..8]);
    psibase::services::tokens::Tag(u64::from_le_bytes(first).max(1))
}

// STILL THE LIBRARY'S: the last two things this folder takes from
// psibase's file of the account `vserver`. The kind an account's fuel is
// held under, and the record `get_resources` answers. Neither names an
// account.
pub use psibase::services::virtual_server::{Fuel, KIND_FUEL};

#[test]
fn the_three_numbers_say_the_curve() {
    // The numbers the query tells are the function's own, and over the
    // sizes a row has they give what the node counts. (A test of the
    // numbers, not a second rule: nothing computes a cost from them.)
    let StorageCost { base, divisor, cap } = StorageCost::default();
    assert_eq!((base, divisor, cap), (12, 256, 136));
    for n in 0..4096u64 {
        let over = (u64::from(base) + n * n / u64::from(divisor)).min(u64::from(cap));
        assert_eq!(psibase::storage_cost(n, 0), n + over, "{n}");
        assert_eq!(psibase::storage_cost(0, n), n + over, "{n}");
    }
}

#[test]
fn a_reserves_tag_is_made_from_its_name_and_no_two_of_these_names_share_one() {
    use psibase::services::tokens::Tag;
    // The same name, the same tag; never "no tag".
    assert_eq!(res_sub_tag("games"), res_sub_tag("games"));
    assert!(!res_sub_tag("games").is_none() && !res_sub_tag("").is_none());
    // The first 8 bytes of the name's sha-256, little-endian.
    let hash = psibase::sha256(b"games");
    let first: [u8; 8] = hash[..8].try_into().unwrap();
    assert_eq!(res_sub_tag("games"), Tag(u64::from_le_bytes(first)));
    // The names in use: a credential's number in decimal digits (the
    // credentials service names one reserve for each), and words.
    let mut seen = std::collections::BTreeSet::new();
    for id in 0..100_000u32 {
        assert!(seen.insert(res_sub_tag(&id.to_string())), "{id}");
    }
    for name in ["games", "other", "Games", "games ", "g", "savings", "rent"] {
        assert!(seen.insert(res_sub_tag(name)), "{name}");
    }
}

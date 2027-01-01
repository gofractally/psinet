//! What the invite service keeps.
//!
//! Money is not in these rows. It is in escrows of the token service that this service
//! holds in trust for the sponsor (lib.rs, "Where the money is"), and what an escrow
//! holds is asked of the token service each time.

#[psibase::service_tables]
pub mod tables {
    use psibase::*;

    /// The service was started (`init`).
    #[table(name = "InitTable", index = 0)]
    #[derive(
        Debug,
        psio::PsszPack,
        psio::PsszUnpack,
        psio::PsszView,
        psio::ToPsszSchema,
        psio::JsonText,
        psio::Serde,
    )]
    pub struct InitRow {}
    impl InitRow {
        #[primary_key]
        fn pk(&self) {}
    }

    /// The limits the network sets for every campaign. One row; `setConfig` writes it,
    /// and only the service's own account sends that.
    #[table(name = "ConfigTable", index = 1)]
    #[derive(
        Debug,
        Clone,
        PartialEq,
        Eq,
        psio::PsszPack,
        psio::PsszUnpack,
        psio::PsszView,
        psio::ToPsszSchema,
        psio::JsonText,
        psio::Serde,
    )]
    #[allow(non_snake_case)]
    pub struct Config {
        /// The most seats one campaign may have.
        pub maxSeats: u32,
        /// The largest sign-up transaction a campaign may let a link pay for, in bytes.
        pub maxTransactionBytes: u32,
        /// The most claim gas a campaign may let a sign-up transaction state.
        pub maxClaimGas: u64,
    }
    impl Config {
        #[primary_key]
        fn pk(&self) {}
    }
    impl Default for Config {
        /// What a chain starts with, until its governance says otherwise.
        fn default() -> Self {
            Config {
                maxSeats: 10_000,
                maxTransactionBytes: 4096,
                maxClaimGas: 1 << 32,
            }
        }
    }

    /// A campaign is open: links of it may be used.
    pub const CAMPAIGN_OPEN: u8 = 0;
    /// A campaign was closed: its pool went back to the sponsor's deposit and nothing
    /// of it is used any more. `configure` starts a new one on the same sub-account.
    pub const CAMPAIGN_CLOSED: u8 = 1;

    /// A campaign: what one sub-account of a sponsor may sign people up with. The key
    /// is the sub-account. A sponsor's sub-accounts are consecutive numbers, so a
    /// sponsor's campaigns are one range of this table.
    #[table(name = "CampaignTable", index = 2)]
    #[derive(
        Debug,
        Clone,
        PartialEq,
        Eq,
        psio::PsszPack,
        psio::PsszUnpack,
        psio::PsszView,
        psio::ToPsszSchema,
        psio::JsonText,
        psio::Serde,
    )]
    #[allow(non_snake_case)]
    pub struct Campaign {
        /// The sponsor's sub-account that sends the sign-ups.
        pub child: AccountNumber,
        /// The key that signs the campaign's free links: a P-256 point of 65 bytes
        /// (04, X, Y). Empty: the campaign takes no free link.
        pub issuerKey: Vec<u8>,
        /// The sign-in sequence of `child` when the campaign was last configured or
        /// its links were last voided. An invitation is good only while it names this
        /// number and the sub-account still has it.
        pub authSequence: u64,
        /// The flavors of link the campaign takes: bit n set for flavor n.
        pub flavors: u8,
        /// How many sign-ups the campaign may pay for in all.
        pub seats: u32,
        /// How many it has paid for.
        pub seatsUsed: u32,
        /// The largest sign-up transaction a link of the campaign pays for, in bytes.
        pub maxTransactionBytes: u32,
        /// The most claim gas such a transaction may state.
        pub maxClaimGas: u64,
        /// The second (since 1970) from which the campaign takes no link and anybody
        /// may close it. 0: it has no end.
        pub expires: u64,
        /// `CAMPAIGN_OPEN` or `CAMPAIGN_CLOSED`.
        pub state: u8,
        /// The token the campaign's pool is in: the token resources were billed in
        /// when the pool was first funded. 0: the pool was never funded. Kept when the
        /// campaign is closed and when a new one starts, so that what a pool holds is
        /// always taken out in the token it is in.
        pub token: u32,
    }
    impl Campaign {
        #[primary_key]
        fn pk(&self) -> AccountNumber {
            self.child
        }
    }

    /// How often a free link was used. The key is the sub-account, the sign-in sequence
    /// the link's invitation names, and the link's id. An invitation is good only for
    /// the sequence it names, so a campaign whose links were voided counts from nothing
    /// for the links made after.
    #[table(name = "UseTable", index = 3)]
    #[derive(
        Debug,
        Clone,
        PartialEq,
        Eq,
        psio::PsszPack,
        psio::PsszUnpack,
        psio::PsszView,
        psio::ToPsszSchema,
        psio::JsonText,
        psio::Serde,
    )]
    #[allow(non_snake_case)]
    pub struct Use {
        pub child: AccountNumber,
        pub authSequence: u64,
        pub inviteId: [u8; 16],
        /// How many accounts the link has made.
        pub count: u32,
    }
    impl Use {
        #[primary_key]
        fn pk(&self) -> (AccountNumber, u64, [u8; 16]) {
            (self.child, self.authSequence, self.inviteId)
        }
    }

    /// The record of a sign-up: which link made the account. The key is the account, so
    /// an account has one. By `(child, sequence)` a campaign's sign-ups are one range,
    /// in the order they were made.
    #[table(name = "ReceiptTable", index = 4)]
    #[derive(
        Debug,
        Clone,
        PartialEq,
        Eq,
        psio::PsszPack,
        psio::PsszUnpack,
        psio::PsszView,
        psio::ToPsszSchema,
        psio::JsonText,
        psio::Serde,
    )]
    #[allow(non_snake_case)]
    pub struct Receipt {
        /// The account the link made.
        pub account: AccountNumber,
        /// The sub-account that sent the sign-up: the campaign. Its sponsor is the
        /// account it is a sub-account of.
        pub child: AccountNumber,
        /// The number of the sign-up among all this service has recorded, from 1.
        pub sequence: u64,
        /// The link's id within its campaign.
        pub inviteId: [u8; 16],
        /// The app the invitation named, and the app's own 32 bytes. The null account
        /// and zeros: none.
        pub app: AccountNumber,
        pub appArg: [u8; 32],
    }
    impl Receipt {
        #[primary_key]
        fn pk(&self) -> AccountNumber {
            self.account
        }
        #[secondary_key(1)]
        fn by_child(&self) -> (AccountNumber, u64) {
            (self.child, self.sequence)
        }
    }

    /// How many sign-ups the service has recorded: the number the last receipt has.
    #[table(name = "SignupCountTable", index = 5)]
    #[derive(
        Debug,
        Default,
        psio::PsszPack,
        psio::PsszUnpack,
        psio::PsszView,
        psio::ToPsszSchema,
        psio::JsonText,
        psio::Serde,
    )]
    pub struct SignupCount {
        pub count: u64,
    }
    impl SignupCount {
        #[primary_key]
        fn pk(&self) {}
    }
}

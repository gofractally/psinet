#[psibase::service(name = "claimtest")]
pub mod service {
    /// Return the number of bytes in this platform's PSSZ claim.
    #[action]
    fn measure(input: u8) -> u32 {
        claim_wire::claim(input).len() as u32
    }
}

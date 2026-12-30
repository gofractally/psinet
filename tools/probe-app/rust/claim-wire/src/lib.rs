// Both outputs use the selected platform's encoder and type layout.
pub fn claim(input: u8) -> Vec<u8> {
    let mut claim = psibase::Claim::default();
    claim.rawData = vec![input, 0x50, 0x53];
    psio::to_pssz(&claim)
}

#[no_mangle]
pub extern "C" fn claim_size(input: u32) -> u32 {
    claim_wire::claim(input as u8).len() as u32
}

#[no_mangle]
pub extern "C" fn claim_byte(input: u32, offset: u32) -> u32 {
    claim_wire::claim(input as u8)[offset as usize] as u32
}

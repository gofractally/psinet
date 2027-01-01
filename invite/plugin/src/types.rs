use serde::Deserialize;

#[allow(non_snake_case)]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FixedDetailsResponse {
    pub secret: String,
    pub expiryDate: String,
}

#[allow(non_snake_case)]
#[derive(
    psio::PsszPack,
    psio::PsszUnpack,
    psio::PsszView,
    psio::ToPsszSchema,
    psio::JsonText,
    psio::Serde,
)]
pub struct CurrentDetailsResponse {
    pub numAccounts: u16,
}

// (What this device KEEPS about invites, and its shapes, is in token.rs:
// `DeviceDetails`, `FixedDetails`, `CurrentDetails`.)

// (An invite's own answer, `inviteById`, is read by read.rs: one reader for
// `FixedDetailsResponse` and `CurrentDetailsResponse`, which tells "no such
// invite" from a read that failed.)

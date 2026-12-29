//! fuel's client plugin: `fuel`'s `/client/client-plugin.wasm`.
//!
//! THREE METHODS.
//!
//! - `init_billing(fee_receiver, token)` and `enable_billing()`: the two
//!   acts that set billing up. Each is ONE action of the service `fuel`,
//!   in a transaction of its own, sent by the account that is signed in.
//!   They are for this app's own view (in a terminal: `psicl call fuel
//!   <method>`, which asks as that view) and for nobody else.
//!   THE SERVICE TAKES BOTH FROM ONE SENDER ONLY, the account `fuel`
//!   itself (`service/src/lib.rs`: "Unauthorized"), so they come to
//!   something only for whoever is signed in as `fuel`. That rule is the
//!   service's and is written there alone: this plugin sends what it is
//!   asked to, and the chain answers.
//! - `billing()`: where billing stands (on or not, the token, who the
//!   fees are owed to), read from the service. No transaction, and
//!   nobody's own: answered to anybody, signed in or not.
//!
//! WHAT IS NOT HERE: `top_up(tx)`, which a client asks of the app that
//! keeps a payer's fuel up before it has a transaction signed (psibase's
//! own billing plugin has one). Filling a user's fuel is a transfer, and a
//! transfer is the wallet's action, added by the wallet's plugin; at
//! psinet's pin that plugin refills for the app `vserver` and no other
//! (psibase/packages/user/Tokens/client-plugin/src/plugin.rs, `refuel`).
//! So this plugin keeps nobody's fuel up and does not say that it does:
//! a terminal on psinet names no fuel app (`PSICL_FUEL_APP` empty).

use psibase_client_plugin::{self as pcp, envelope, host, interface, AccountNumber, Error, Result};
use psio::{JsonText, PsszPack, PsszUnpack, ToPsszSchema};

/// Where billing stands.
#[derive(Debug, Clone, Default, PartialEq, Eq, PsszPack, PsszUnpack, ToPsszSchema, JsonText)]
pub struct Billing {
    /// Whether transactions are billed.
    pub on: bool,
    /// The token fuel is bought with; 0 before `init_billing`.
    pub token: u32,
    /// The account the fees are owed to; empty before `init_billing`.
    pub fee_receiver: String,
}

interface! {
    pub trait Api = "fuel" {
        fn login(user: String, service: String, chain: String);
        /// Tells the service the token fuel is bought with and the account
        /// the fees are owed to: the service's `init_billing`, in one
        /// transaction, sent by the signed-in account. Billing is not on
        /// after it. For this app's own view. Answers the transaction's id.
        fn init_billing(fee_receiver: String, token: u32) -> String;
        /// Switches billing on: the service's `enable_billing`, in one
        /// transaction, sent by the signed-in account. For this app's own
        /// view. Answers the transaction's id.
        fn enable_billing() -> String;
        /// Where billing stands, read from the service now. Before
        /// `init_billing`: off, token 0, no fee receiver. Nobody's own.
        fn billing() -> Billing;
    }
}

/// The one query this plugin makes of its service.
pub const BILLING_QUERY: &str = "query { getBillingConfig { enabled token feeReceiver } }";

/// A command is this app's own view's to give.
fn own_view() -> Result<()> {
    if host::origin() != host::service() || !envelope::is_view(&host::sender()) {
        return Err(Error::new("this is for fuel's own view"));
    }
    if host::user().is_empty() {
        return Err(Error::of(pcp::kind::NOT_SIGNED_IN, "sign in first"));
    }
    Ok(())
}

/// The packed arguments of the service's
/// `init_billing(fee_receiver: AccountNumber, token: u32)`.
pub fn init_billing_data(fee_receiver: &str, token: u32) -> Result<Vec<u8>> {
    let account = AccountNumber::from_text(fee_receiver)
        .ok_or_else(|| Error::new(format!("'{fee_receiver}' is not an account's name")))?;
    Ok(psio::to_pssz(&(account.value, token)))
}

/// What the service answered [`BILLING_QUERY`], read.
pub fn billing_of(answer: &str) -> Result<Billing> {
    let value: serde_json::Value =
        serde_json::from_str(answer).map_err(|e| Error::new(format!("fuel's answer: {e}")))?;
    if let Some(error) = value["errors"].get(0) {
        return Err(Error::new(format!(
            "fuel: {}",
            error["message"].as_str().unwrap_or("refused the query")
        )));
    }
    let lacks = |what: &str| Error::new(format!("fuel's answer has no {what}"));
    let config = value["data"]
        .get("getBillingConfig")
        .ok_or_else(|| lacks("getBillingConfig"))?;
    // Before `init_billing` the service holds no such record.
    if config.is_null() {
        return Ok(Billing::default());
    }
    Ok(Billing {
        on: config["enabled"].as_bool().ok_or_else(|| lacks("enabled"))?,
        token: config["token"]
            .as_u64()
            .and_then(|token| u32::try_from(token).ok())
            .ok_or_else(|| lacks("token"))?,
        fee_receiver: config["feeReceiver"]
            .as_str()
            .ok_or_else(|| lacks("feeReceiver"))?
            .to_string(),
    })
}

struct Fuel;

impl ApiHandler for Fuel {
    async fn login(&self, _user: String, _service: String, _chain: String) -> Result<()> {
        Ok(())
    }

    async fn init_billing(&self, fee_receiver: String, token: u32) -> Result<String> {
        own_view()?;
        let data = init_billing_data(&fee_receiver, token)?;
        let mut transaction = host::transaction();
        transaction.add("init_billing", data);
        Ok(transaction.submit().await?.id)
    }

    async fn enable_billing(&self) -> Result<String> {
        own_view()?;
        let mut transaction = host::transaction();
        transaction.add("enable_billing", psio::to_pssz(&()));
        Ok(transaction.submit().await?.id)
    }

    async fn billing(&self) -> Result<Billing> {
        billing_of(&host::query(BILLING_QUERY).await?)
    }
}

psibase_client_plugin::export! {
    interfaces: [api::Tag],
    tables: [],
    dispatch: |m: psibase_client_plugin::Incoming| async move {
        api_dispatch(&Fuel, &m.method, &m.body).await
    },
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The bytes a psinet chain took: the arguments of `fuel.init_billing`
    /// with the fee receiver `psi` and the token 1, as psibase's own tool
    /// packed them from the service's schema in the transaction that
    /// tools/demo-fuel.sh sends (stage B, step 3: these 13 bytes are the
    /// action's arguments in the packed transaction of that step's
    /// record). `enable_billing` has no arguments: in the record of step 6
    /// that is the one byte 0.
    #[test]
    fn the_arguments_are_packed_as_the_chain_took_them() {
        assert_eq!(
            init_billing_data("psi", 1).unwrap(),
            [0x0c, 0, 0, 0, 0, 0, 0x80, 0xf4, 0x62, 1, 0, 0, 0]
        );
        assert_eq!(psio::to_pssz(&()), [0]);
        assert!(init_billing_data("Not A Name", 1).is_err());
        assert!(init_billing_data("", 1).is_err());
    }

    /// The answer has the names and kinds the service's own schema gives
    /// the record (in the package: `service/fuel.query.graphql`).
    #[test]
    fn the_services_answer_is_read() {
        assert_eq!(
            billing_of(
                r#"{"data":{"getBillingConfig":{"enabled":true,"token":1,"feeReceiver":"psi"}}}"#
            )
            .unwrap(),
            Billing {
                on: true,
                token: 1,
                fee_receiver: "psi".to_string()
            }
        );
        assert_eq!(
            billing_of(r#"{"data":{"getBillingConfig":null}}"#).unwrap(),
            Billing::default()
        );
        assert!(billing_of(r#"{"errors":[{"message":"no such field"}]}"#)
            .unwrap_err()
            .text()
            .contains("no such field"));
        assert!(billing_of(r#"{"data":{}}"#).is_err());
        assert!(billing_of(r#"{"data":{"getBillingConfig":{"enabled":true}}}"#).is_err());
        assert!(billing_of("not json").is_err());
    }
}

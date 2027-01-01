#![allow(non_snake_case)]

use invite_service_api as Invite;

#[allow(warnings)]
mod bindings;

mod errors;
use errors::ErrorTypes::*;

mod types;
use chrono::{DateTime, Utc};
use types::*;

mod db;
use db::*;

mod active;
mod read;
mod token;

use bindings::exports::{
    invite::{self},
    transact_hook_actions_sender::Guest as HookActionsSender,
};
use bindings::{
    aes::plugin as aes, credentials::plugin as credentials, transact::plugin as transact,
};
use invite::plugin::{
    authorized::Guest as Authorized,
    invitee::Guest as Invitee,
    inviter::Guest as Inviter,
    redemption::Guest as Redemption,
};
use psibase::{services::credentials::CREDENTIAL_SENDER, AccountNumber, MethodNumber};
use transact::hooks::*;

use psibase_plugin::Error;
use psibase_plugin::{
    trust::{self, *},
    *,
};

struct InvitePlugin;

impl TrustConfig for InvitePlugin {
    fn capabilities() -> Capabilities {
        Capabilities {
            low: &["Delete previously created invites", "Reject active invites"],
            medium: &[""],
            high: &[""],
        }
    }
}

/// WHAT THE EXPORTS THAT ASK ABOUT THE ACTIVE INVITE, OR ACT ON IT, ASK OF
/// THIS PLUGIN (active.rs has what they answer and the order they act in):
/// this device's token table, the host's keys and the transaction being
/// made. A failure here is the plugin's error, handed up: nothing stops.
struct Live;

impl From<active::Refused> for Error {
    fn from(refused: active::Refused) -> Self {
        match refused {
            active::Refused::NoActiveInvite => NoActiveInvite.into(),
            active::Refused::CannotCreateAccount => CannotCreateAccount.into(),
            active::Refused::InvalidAccountName => InvalidAccountName.into(),
        }
    }
}

/// What a link's text, or the invite it names, can bring about (token.rs):
/// the plugin's error, and no stop.
impl From<token::Refused> for Error {
    fn from(refused: token::Refused) -> Self {
        match refused {
            token::Refused::TokenNotRead => TokenNotRead.into(),
            token::Refused::TokenDoesNotOpen => TokenDoesNotOpen.into(),
            token::Refused::InviteNotRead(why) => QueryError(why).into(),
            token::Refused::NoActiveInvite => NoActiveInvite.into(),
        }
    }
}

impl active::Invites for Live {
    type Failed = Error;

    fn active_id(&mut self) -> Result<Option<u32>, Error> {
        InviteTokensTable::active_invite_id()
    }

    fn can_create(&mut self) -> Result<bool, Error> {
        InviteTokensTable::active_can_create_account()
    }

    fn is_account_name(&self, account: &str) -> bool {
        psibase::is_account_name(account) && AccountNumber::from_exact(account).is_ok()
    }

    fn use_credential(&mut self) -> Result<(), Error> {
        // (The key is read first: a read that failed has hooked nothing.)
        let credential_key = InviteTokensTable::active_credential_key()?;
        hook_actions_sender();
        credentials::api::use_p256_credential(&credential_key);
        Ok(())
    }

    fn add_creation(&mut self, account: &str) -> Result<String, Error> {
        let new_account_keys = host::crypto::generate_unmanaged_keypair()?;
        let new_acc_pubkey = host::crypto::import_key(&new_account_keys.private_key)?;
        let key = host::crypto::to_der(&new_acc_pubkey)?.into();

        let id = AccountNumber::from_exact(account).map_err(|_| InvalidAccountName)?;
        if id.is_hashed() {
            let spec = psibase::services::auth_sig::KeySpec::of(key);
            Invite::Wrapper::add_to_tx().newNamed(account.to_string(), spec.clone(), spec);
        } else {
            Invite::Wrapper::add_to_tx().createAccount(id, key);
        }

        Ok(new_account_keys.private_key)
    }

    fn note_created(&mut self) -> Result<(), Error> {
        InviteTokensTable::account_created()
    }

    fn add_acceptance(&mut self, id: u32) {
        Invite::Wrapper::add_to_tx().accept(id);
    }

    fn note_accepted(&mut self) -> Result<(), Error> {
        InviteTokensTable::accepted()
    }
}

impl Invitee for InvitePlugin {
    #[psibase_plugin::authorized(None)]
    fn import_invite_token(token: String) -> Result<u32, Error> {
        // (An invite that could not be read is that failure, and is not
        // "no longer valid or expired".)
        match InviteTokensTable::import(&token)? {
            Some(invite_id) => Ok(invite_id),
            None => Err(InviteNotValid.into()),
        }
    }

    /// Returns whether or not an invite from someone is active for the caller
    /// application
    #[psibase_plugin::authorized(None)]
    fn is_active_invite() -> Result<bool, Error> {
        active::is_active(&mut Live)
    }

    /// If there is an active invite, reject it. (A caller that is not allowed
    /// to, and a read of the invite that failed, are each the error: nothing
    /// is rejected.)
    fn reject_active_invite() -> Result<(), Error> {
        let app = host::client::get_active_app();
        let auth = trust::authorized_with_whitelist::<Self>(
            TrustLevel::Low,
            "reject_active_invite",
            &[app.as_str()],
        )?;
        if !auth {
            return Err(trust::unauthorized_error("reject_active_invite"));
        }

        InviteTokensTable::reject_active()
    }
}

impl Redemption for InvitePlugin {
    fn get_active_invite() -> Result<Option<bool>, Error> {
        assert!(host::client::get_sender() == "host");

        active::active_invite(&mut Live)
    }

    fn create_new_account(account: String) -> Result<String, Error> {
        assert!(host::client::get_sender() == "host");

        active::create_new_account(&mut Live, &account)
    }

    fn accept() -> Result<(), Error> {
        assert!(host::client::get_sender() == "host");

        active::accept(&mut Live)
    }
}

impl Inviter for InvitePlugin {
    #[psibase_plugin::authorized(Low)]
    fn delete_invite(token: String) -> Result<(), Error> {
        let invite_id = InviteTokensTable::invite_id_of(&token)?;
        Invite::Wrapper::add_to_tx().delInvite(invite_id);

        Ok(())
    }
}

impl HookActionsSender for InvitePlugin {
    fn on_actions_sender(service: String, method: String) -> Result<Option<String>, Error> {
        let allowed = [
            <Invite::action_structs::createAccount as psio::interface::Method>::NAME,
            <Invite::action_structs::newNamed as psio::interface::Method>::NAME,
        ];
        if service == Invite::SERVICE.to_string()
            && allowed
                .map(MethodNumber::from)
                .contains(&MethodNumber::from(method.as_str()))
        {
            return Ok(Some(CREDENTIAL_SENDER.to_string()));
        }

        Ok(None)
    }
}

impl Authorized for InvitePlugin {
    #[psibase_plugin::authorized(None)]
    fn graphql(query: String) -> Result<String, Error> {
        host::server::post_graphql_get_json(&query)
    }
}

bindings::export!(InvitePlugin with_types_in bindings);

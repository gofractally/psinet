//! `top_up()`: what the client asks this plugin before it has a
//! transaction of the person's signed. psinet's own test, and no copy: the
//! source's tests hold the rule of a refill (`refill`, in `src/lib.rs`) and
//! not what `top_up` asks of whom.
//!
//! The host is played by the source's own test host (`live_host`): the
//! node's answers and the wallet's are given here, so every message the
//! plugin sends for a refill is seen. WHAT THIS DOES NOT SHOW: that a
//! wallet takes the refill from this app. The wallet's plugin answers
//! `refuel` and `first_fuel` to one app only, which it names itself; here
//! the wallet is played and answers.

mod live_host;

use live_host::*;
use psibase_client_plugin::envelope::{ERROR, HOST, OK};
use psibase_client_plugin::host::api::args;
use psibase_client_plugin::rt::testing as broker;

/// The memo of the transfer a refill adds, AS THE BROWSER'S HOST HOLDS IT
/// (psibase: `FUEL_MEMO`, packages/user/Supervisor/ui/src/host/consent.ts):
/// a refill with any other memo is refused there before it is signed. It
/// is written out here, and is not this crate's own constant, so that a
/// change of the plugin's text fails this test.
const MEMO: &str = "Refilling resource buffer";

const BILLING: &str = r#""getBillingConfig":{"enabled":true,"token":1}"#;

/// The broker associates the transaction with this request.
fn asked_by(from: &str, request: u64) {
    broker::request(
        fuel_client_plugin::__dispatcher,
        from,
        request,
        "top_up",
        psio::to_pssz(&()),
    );
    settle();
}

/// Plays the node and the wallet's `first_fuel` until the plugin asks
/// nothing more of them: billing is on in token 1, the account's first
/// fuel was 100.0000, its fuel now is `fuel`. Returns the queries asked.
fn serve(fuel: &str) -> Vec<String> {
    let mut asked = Vec::new();
    for _ in 0..12 {
        let mut any = false;
        for e in asked_wallet("first_fuel") {
            any = true;
            reply(e.request, OK, psio::to_pssz(&"1000000".to_string()));
        }
        for (request, query) in queries() {
            any = true;
            if query.contains("userResources(account") {
                reply(
                    request,
                    OK,
                    data(&format!(
                        r#""userResources":{{"balance":"{fuel}","escrow":"0.0000"}},"newAccountFuel":"10.0000""#
                    )),
                );
            } else if query.contains("getBillingConfig") {
                reply(request, OK, data(BILLING));
            } else {
                reply(
                    request,
                    ERROR,
                    psio::to_pssz(&format!("the test's node has no answer to {query}")),
                );
            }
            asked.push(query);
        }
        if !any {
            break;
        }
    }
    asked
}

/// What the plugin answered the client's request `request`: its words.
fn answered(request: u64) -> Option<String> {
    take(OK)
        .into_iter()
        .find(|e| e.in_reply_to == Some(request))
        .map(|e| psio::from_pssz::<String>(&e.body).unwrap())
}

/// The faults this catches: a refill asked of another app than the wallet
/// (`tokens`), for another token or amount than what is
/// missing to the level, or WITH ANOTHER MEMO than the one the browser's
/// host signs a refill by; this service's `refresh_res` left out, added
/// before the wallet said what it added, added to another transaction, or
/// under another name.
#[test]
fn a_refill_is_the_wallets_transfer_with_the_hosts_memo_and_then_refresh_res() {
    start("alice");
    asked_by(HOST, 50);
    // With nothing kept on the device: on, below 20 percent, up to the
    // first fuel (100.0000). The fuel is 10.0000: 90.0000 are missing.
    let read = serve("10.0000");
    assert!(
        read.iter()
            .any(|q| q.contains(r#"userResources(account: "alice")"#)),
        "{read:?}"
    );
    let refuel = asked_wallet("refuel");
    assert_eq!(refuel.len(), 1, "one refill, asked of the wallet's plugin");
    let refill: tokens_client_api::api::args::refuel = psio::from_pssz(&refuel[0].body).unwrap();
    assert_eq!((refill.token, refill.at_most_units.as_str()), (1, "900000"));
    assert_eq!(refill.memo, MEMO);
    assert!(
        take("tx_add").is_empty(),
        "nothing of this service's is added before the wallet says what it added"
    );
    assert_eq!(answered(50), None);

    // The wallet added the transfer: all that was missing.
    reply(refuel[0].request, OK, psio::to_pssz(&"900000".to_string()));
    let callers = take("tx_callers");
    assert_eq!(callers.len(), 1);
    assert_eq!(callers[0].to, HOST);
    assert!(take("tx_add").is_empty());
    reply(callers[0].request, OK, psio::to_pssz(&Some(77u64)));
    let added = take("tx_add");
    assert_eq!(added.len(), 1);
    assert_eq!(added[0].to, HOST);
    let add = psio::from_pssz::<args::tx_add>(&added[0].body).unwrap();
    assert_eq!(add.handle, 77);
    assert_eq!(add.actions.len(), 1);
    assert_eq!(
        add.actions[0].method,
        psibase_client_plugin::method!("refresh_res")
    );
    assert_eq!(add.actions[0].data, psio::to_pssz(&()));
    // (A call that returns nothing is answered with no bytes.)
    reply(added[0].request, OK, Vec::new());
    assert_eq!(
        answered(50).as_deref(),
        Some("refilled 900000 units of token 1 of fuel")
    );
    assert!(asked_wallet("refuel").is_empty() && take("tx_add").is_empty());
}

#[test]
fn top_up_cannot_choose_another_transaction_if_its_caller_has_none() {
    start("alice");
    asked_by(HOST, 50);
    serve("10.0000");
    let refuel = asked_wallet("refuel");
    assert_eq!(refuel.len(), 1);
    reply(refuel[0].request, OK, psio::to_pssz(&"900000".to_string()));
    let callers = take("tx_callers");
    assert_eq!(callers.len(), 1);
    reply(callers[0].request, OK, psio::to_pssz(&None::<u64>));
    assert!(take("tx_add").is_empty());
    assert!(take(ERROR).iter().any(|e| e.in_reply_to == Some(50)));
}

/// The faults this catches: a refill added where none is due (the fuel is
/// at the threshold), this service's action added though the wallet added
/// nothing (the person has none of the token), and `top_up` answered to a
/// view or to another app's plugin (anybody could then have a refill put
/// into a transaction).
#[test]
fn nothing_is_added_where_no_refill_is_due_and_only_the_client_asks() {
    // At 20 percent of the level: nothing is missing yet.
    start("alice");
    asked_by(HOST, 50);
    serve("20.0000");
    assert!(asked_wallet("refuel").is_empty() && take("tx_add").is_empty());
    assert_eq!(answered(50).as_deref(), Some(""));

    // Below it, and the wallet has nothing to add. (Another account signs
    // in at the same client: what the plugin read of the one before is
    // good for ten seconds, and is nobody's now.)
    login("bob");
    asked_by(HOST, 51);
    let read = serve("19.9999");
    assert!(
        read.iter()
            .any(|q| q.contains(r#"userResources(account: "bob")"#)),
        "{read:?}"
    );
    let refuel = asked_wallet("refuel");
    assert_eq!(refuel.len(), 1);
    reply(refuel[0].request, OK, psio::to_pssz(&"0".to_string()));
    assert!(take("tx_add").is_empty());
    assert_eq!(answered(51).as_deref(), Some(""));

    // This app's own view, another app's view, another app's plugin.
    for (n, from) in ["fuel/view", "shop/view", "shop"].into_iter().enumerate() {
        let request = 60 + n as u64;
        asked_by(from, request);
        assert!(
            ended(request).is_some_and(|why| why.contains("the client asks this")),
            "{from}: {:?}",
            ended(request)
        );
        assert!(
            queries().is_empty()
                && asked_wallet("first_fuel").is_empty()
                && asked_wallet("refuel").is_empty()
                && take("tx_add").is_empty(),
            "{from} had the plugin ask for something"
        );
    }
}

/// The fault this catches: the module published under the source's name.
/// A client reads a plugin's calls from the schema the module gives
/// (`psicl describe`, the broker's `reflect`): every interface of this one
/// is `fuel`'s, and the calls a refill needs are among its methods.
#[test]
fn the_module_says_its_calls_are_fuels() {
    let said = psibase_broker::reflect::Reflect::new("fuel", &fuel_client_plugin::__schema())
        .expect("the module's schema");
    let names: Vec<&str> = said
        .schema
        .interfaces
        .iter()
        .map(|i| i.name.as_str())
        .collect();
    assert_eq!(names, ["fuel", "fuel.events"]);
    for method in ["top_up", "set_auto_fill", "auto_fill", "fill", "fuel"] {
        assert_eq!(
            said.func(method, false).map(|(interface, _)| interface),
            Some("fuel"),
            "{method}"
        );
    }
    assert_eq!(
        said.func("billed", true).map(|(interface, _)| interface),
        Some("fuel.events")
    );
    assert_eq!(fuel_client_plugin::SERVICE, "fuel");
}

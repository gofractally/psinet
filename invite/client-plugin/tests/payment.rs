//! An invitation with too little on deposit asks the wallet to join the
//! current transaction. A declined payment must leave no usable invitation.
#![cfg(not(target_arch = "wasm32"))]

use invite_client_plugin::{__dispatcher as plugin, api::api::args::create};
use psibase_client_plugin::envelope::{Envelope, ERROR, HOST, OK};
use psibase_client_plugin::host::api::args;
use psibase_client_plugin::rt::{self, testing as broker};

#[test]
fn wallet_receives_the_shortfall_and_declining_drops_the_open_transaction() {
    broker::reset();
    broker::login(plugin, "alice", "invite", "c0ffee");
    broker::sent();
    rt::deliver(
        Envelope {
            instance: rt::instance(),
            from: "invite/view".into(),
            origin: Some("invite".into()),
            request: 50,
            method: "create".into(),
            body: psio::to_pssz(&create {
                id: 42,
                fingerprint: "ab".repeat(32),
                sealed: "sealed".into(),
                secret: "key".into(),
                fuel: "2".into(),
                gift: "1".into(),
                back: "/".into(),
                whom: "private note".into(),
            }),
            ..Default::default()
        },
        plugin,
    );

    let mut calls = vec![];
    for _ in 0..12 {
        let messages = broker::sent();
        if messages.is_empty() {
            break;
        }
        for msg in messages {
            if msg.in_reply_to == Some(50) {
                assert_eq!(msg.method, ERROR);
                assert!(psio::from_pssz::<String>(&msg.body)
                    .unwrap()
                    .contains(invite_client_plugin::words::DECLINED));
                calls.push("declined".to_string());
                continue;
            }
            if msg.request == 0 {
                continue;
            }
            calls.push(msg.method.clone());
            let answer = match (msg.to.as_str(), msg.method.as_str()) {
                (HOST, "query") => {
                    let query: args::query = psio::from_pssz(&msg.body).unwrap();
                    assert_eq!(query.request.content_type, psibase_client_plugin::host::PQL);
                    let data = psio::to_pssz(&((0u8, true, 7u32, 2u8, "psi", "0.50", "50", "1.25", "125", 100u64),));
                    let mut reply = vec![0];
                    reply.extend_from_slice(&(data.len() as u32).to_le_bytes());
                    reply.extend_from_slice(&data);
                    psio::to_pssz(&reply)
                }
                (HOST, "tx_open") => psio::to_pssz(&77_u64),
                (HOST, "tx_add") => {
                    let add: args::tx_add = psio::from_pssz(&msg.body).unwrap();
                    assert_eq!(add.handle, 77);
                    assert_eq!(add.actions.len(), 1);
                    assert_eq!(add.actions[0].method, psibase::MethodNumber::from("openDeposits"));
                    Vec::new()
                }
                ("tokens", "request_payment") => {
                    // Use the actual wallet API to check the binary call shape.
                    let pay: tokens_client_api::api::args::request_payment =
                        psio::from_pssz(&msg.body).unwrap();
                    assert_eq!((pay.token, pay.amount.as_str()), (7, "2.25"));
                    assert_eq!(pay.to.trustee, "invite");
                    assert_eq!(pay.to.beneficiary, "alice");
                    assert_eq!(pay.to.kind, invite_service_api::KIND_DEPOSIT.value());
                    assert_eq!(pay.memo, "invite");
                    psio::to_pssz(&false)
                }
                (HOST, "tx_drop") => {
                    let dropped: args::tx_drop = psio::from_pssz(&msg.body).unwrap();
                    assert_eq!(dropped.handle, 77);
                    Vec::new()
                }
                other => panic!("unexpected call {other:?}"),
            };
            broker::reply(plugin, msg.request, OK, answer);
        }
    }
    assert_eq!(
        calls,
        [
            "query",
            "tx_open",
            "tx_add",
            "request_payment",
            "tx_drop",
            "declined"
        ]
    );
}

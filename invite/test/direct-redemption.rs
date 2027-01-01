// Integration case for psinode-native's system_services harness. Provide the
// freshly built Invite Wasm via INVITE_SERVICE_WASM. Only event indexing and
// NFT auto-debit are stubs. There is no resource provider in this test.
#[test]
fn direct_invites() {
    let mut chain = Chain::with_services(
        "direct-invites",
        transact_wasm(),
        true,
        vec![
            ("credential", 0, CREDENTIALS_WASM.to_vec()),
            ("nft", 0, answers(None)),
            ("events", 0, answers(None)),
            (
                "invite",
                0,
                std::fs::read(std::env::var("INVITE_SERVICE_WASM").unwrap()).unwrap(),
            ),
        ],
        |bc| {
            let boot = Tapos {
                expiration: TimePointSec::from_ticks(3),
                ..Default::default()
            };
            let new = |by: &str, name: &str, auth: &str| {
                action(
                    by,
                    "accounts",
                    "newAccount",
                    psio::to_pssz(&(account(name), account(auth), NewAccountMode::RequireNew)),
                )
            };
            let label = |by: &str, child: &str| {
                action(
                    by,
                    "accounts",
                    "setSubName",
                    psio::to_pssz(&(account(child), "invites".to_string())),
                )
            };
            push(
                bc,
                boot,
                vec![
                    action("accounts", "accounts", "init", Vec::new()),
                    new("accounts", "alice", "auth-any"),
                    new("accounts", "bob", "auth-any"),
                    new("accounts", "cred-sys", "credential"),
                    action("credential", "credential", "init", Vec::new()),
                    action("invite", "invite", "init", Vec::new()),
                    new("alice", "alice+3", "invite"),
                    label("alice", "alice+3"),
                    new("bob", "bob+5", "invite"),
                    label("bob", "bob+5"),
                    action("transact", "transact", "finishBoot", Vec::new()),
                ],
            )
            .unwrap();
        },
    );
    let mut nonce = 0;
    let mut now = seconds(status(&chain).head.unwrap().header.time);
    let mut send = |a, keys: &[&Key]| {
        let (checked, answer) = run_naming(
            &mut chain,
            &mut now,
            &mut nonce,
            checker(VERIFY_K1_WASM),
            a,
            keys,
        );
        checked.unwrap();
        answer
    };
    let issue = |method: &str, key: &Key, id: u32| {
        use psibase::services::token_types::Quantity;
        let payload = psio::to_pssz(&(psibase::sha256(&key.spki).to_vec(), String::new()));
        action(
            "alice",
            "invite",
            method,
            psio::to_pssz(&(id, payload, Quantity::new(0), Quantity::new(0))),
        )
    };
    let gift = |key, id| issue("giftInvite", key, id);
    let create = |who, name| {
        action(
            who,
            "invite",
            "newAccount",
            psio::to_pssz(&(account(name), k1_key(41).spec(), k1_key(42).spec())),
        )
    };
    let key = k1_key(31);
    let read = |id: u32| action("alice", "invite", "redemption", psio::to_pssz(&(id,)));
    send(gift(&key, 1), &[]).unwrap();
    let sender: AccountNumber = psio::from_pssz(&send(read(1), &[]).unwrap()).unwrap();
    assert_eq!(sender, account("alice+3"));
    let refused = |r: Result<Vec<u8>, String>, why: &str| {
        let msg = r.unwrap_err();
        assert!(msg.contains(why), "expected {why}, got {msg}");
    };
    refused(
        send(create("bob+5", "other"), &[&key]),
        "Wrong invitation sender",
    );
    refused(
        send(
            action("alice+3", "invite", "delInvite", psio::to_pssz(&(1u32,))),
            &[&key],
        ),
        "only authorizes redemption",
    );
    refused(
        send(
            action(
                "alice+3",
                "accounts",
                "exists",
                psio::to_pssz(&(account("bob"),)),
            ),
            &[&key],
        ),
        "only authorizes redemption",
    );
    refused(
        send(create("alice+3", "other"), &[&k1_key(32)]),
        "credential",
    );
    refused(send(create("cred-sys", "other"), &[&key]), "not allowed");
    send(create("alice+3", "newfriend"), &[&key]).unwrap();
    let made = send(
        action(
            "alice",
            "accounts",
            "exists",
            psio::to_pssz(&(account("newfriend"),)),
        ),
        &[],
    )
    .unwrap();
    assert!(psio::from_pssz::<bool>(&made).unwrap());
    refused(send(create("alice+3", "replay"), &[&key]), "account");
    let second = k1_key(33);
    send(gift(&second, 2), &[]).unwrap();
    send(
        action("alice", "invite", "delInvite", psio::to_pssz(&(2u32,))),
        &[],
    )
    .unwrap();
    refused(
        send(create("alice+3", "cancelled"), &[&second]),
        "credential",
    );

    let provider = k1_key(34);
    send(issue("hostInvite", &provider, 3), &[]).unwrap();
    send(create("alice+3", "hostfriend"), &[&provider]).unwrap();
    let unmoved = k1_key(35);
    send(gift(&unmoved, 4), &[]).unwrap();
    send(
        action(
            "alice",
            "accounts",
            "setSubName",
            psio::to_pssz(&(account("alice+3"), "former".to_string())),
        ),
        &[],
    )
    .unwrap();
    send(
        action(
            "alice",
            "accounts",
            "newAccount",
            psio::to_pssz(&(
                account("alice+4"),
                account("invite"),
                NewAccountMode::RequireNew,
            )),
        ),
        &[],
    )
    .unwrap();
    send(
        action(
            "alice",
            "accounts",
            "setSubName",
            psio::to_pssz(&(account("alice+4"), "invites".to_string())),
        ),
        &[],
    )
    .unwrap();
    for sender in ["alice+3", "alice+4"] {
        refused(
            send(create(sender, "moved"), &[&unmoved]),
            "Invitation authority changed",
        );
    }
    let fresh = k1_key(36);
    send(gift(&fresh, 5), &[]).unwrap();
    send(create("alice+4", "rightful"), &[&fresh]).unwrap();
}

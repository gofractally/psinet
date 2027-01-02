//! Exercise the deployed Contacts, Coinopoly and Chat services on a disposable local chain.
//! The wallet is simulated only by a fresh in-memory root and two app-specific keys.
//! The generated query comes directly from the Chat client plugin at the network pin.
include!("app-room.inc");
use contacts_client_api::directory::{chain_id, keys};
use psibase::AccountNumber;
use serde_json::json;
use std::io::{Read, Write};
use std::process::{Command, Stdio};

fn pipe(command: &mut Command, body: &[u8]) -> Vec<u8> {
    let mut child = command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child.stdin.take().unwrap().write_all(body).unwrap();
    let response = child.wait_with_output().unwrap();
    assert!(
        response.status.success(),
        "{}",
        String::from_utf8_lossy(&response.stdout)
    );
    response.stdout
}

fn local_host(host: &str) -> bool {
    host.strip_suffix(".localhost").is_some_and(|name| {
        (1..=63).contains(&name.len())
            && !name.starts_with('-')
            && !name.ends_with('-')
            && name
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    })
}

fn main() {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    let [mode, socket, expected, psibase] = &args[..] else {
        panic!("Expected --disposable-playtest SOCKET CHAIN_ID PSIBASE");
    };
    assert_eq!(mode, "--disposable-playtest");
    let expected = chain_id(expected).expect("expected chain ID");
    let host = std::env::var("PSINET_HOST").unwrap_or_else(|_| "playtest.localhost".into());
    assert!(
        local_host(&host),
        "PSINET_HOST must be a single host under .localhost"
    );
    let api = format!("http://{host}/");
    let query = |service: &str, path: &str, kind: &str, body: &[u8]| {
        let mut cmd = Command::new("curl");
        cmd.args([
            "-q",
            "--noproxy",
            "*",
            "--max-time",
            "20",
            "--fail-with-body",
            "-sS",
            "-H",
            "x-psibase-local: 1",
            "--unix-socket",
            socket,
        ]);
        if !kind.is_empty() {
            cmd.args([
                "-H",
                &format!("Content-Type: {kind}"),
                "--data-binary",
                "@-",
            ]);
        }
        pipe(cmd.arg(format!("http://{service}.{host}/{path}")), body)
    };
    let check_chain = || {
        let id: String =
            serde_json::from_slice(&query("contacts", "common/chainid", "", &[])).unwrap();
        assert_eq!(chain_id(&id), Some(expected), "different chain");
    };
    check_chain();
    assert!(std::os::unix::fs::FileTypeExt::is_socket(
        &std::fs::metadata(socket).unwrap().file_type()
    ));
    let mut entropy = std::fs::File::open("/dev/urandom").unwrap();
    let mut nonce = [0u8; 4];
    entropy.read_exact(&mut nonce).unwrap();
    let name = format!(
        "mr{}",
        nonce
            .map(|b| char::from(b'a' + b % 26))
            .iter()
            .collect::<String>()
    );
    let account = AccountNumber::from_exact(&name).unwrap();
    let app = psibase::account!("oply");
    let push = |actions: serde_json::Value| {
        check_chain();
        pipe(
            Command::new(psibase).args([
                "push",
                "-",
                "--api",
                &api,
                "--proxy",
                &format!("unix:{socket}"),
            ]),
            &serde_json::to_vec(&actions).unwrap(),
        );
    };

    // This test creates its account directly, so the signup provider does
    // not supply its fuel. Only use Playground's local test token.
    let graphql = |service: &str, body: &[u8]| -> serde_json::Value {
        let result = query(service, "graphql", "application/graphql", body);
        let response: serde_json::Value = serde_json::from_slice(&result).unwrap();
        response["data"].clone()
    };
    assert_eq!(
        graphql("transact", b"{billingService}")["billingService"],
        "fuel"
    );
    let config = graphql("fuel", b"{getBillingConfig{enabled token feeReceiver}}");
    let billing = &config["getBillingConfig"];
    let token: u32 =
        std::fs::read_to_string(std::path::Path::new(socket).with_file_name("psi-token"))
            .expect("missing Playground test token")
            .trim()
            .parse()
            .unwrap();
    assert_eq!(billing["enabled"], true);
    assert_eq!(billing["feeReceiver"], "psi");
    assert!(billing["token"] == token || billing["token"] == token.to_string());
    let signup: serde_json::Value =
        serde_json::from_slice(&query("x-signup", "status", "", &[])).unwrap();
    assert_eq!(signup["open"], true);
    assert_eq!(signup["invite_service"], "invite");

    let room = "lobby";
    let read = || {
        let vars = app_room::Variables {
            owner: app.value,
            room: room.to_string(),
        };
        let answer = query(
            "chat",
            "pql",
            "application/x-pql",
            &vars.request(true).unwrap(),
        );
        use psio::graphql::prepared::{read, Answer};
        let response = read::<app_room::EnhancedData>(&answer).unwrap();
        match response {
            Answer::Data {
                data: Some(page),
                errors,
                ..
            } if errors.is_empty() => page.app_room,
            other => panic!("Query error {other:?}"),
        }
    };
    let before = read();
    assert!(!before.closed);
    eprintln!(
        "Confirmed live Chat PQL. Room exists {}, {} prior messages",
        before.exists,
        before.messages.len()
    );
    eprintln!("Creating disposable account {name}");
    push(
        json!([{"sender":"accounts","service":"accounts","method":"newAccount","data":{
            "name":name,"authService":"auth-any","mode":"requireNew"
        }},{"sender":"prod","service":"tokens","method":"transfer","data":{
            "token_id":token,
            "from":{"trustee":"prod","beneficiary":"prod","kind":0,"tag":"0"},
            "to":{"trustee":"fuel","beneficiary":name,"kind":31,"tag":"0"},
            "amount":{"value":1000000},"memo":"Signed room test fuel","data":"","flags":0,"terms":0
        }}]),
    );

    let previous_id = before.messages.last().map_or(0, |post| post.id);
    let mut seed = [0u8; 32];
    entropy.read_exact(&mut seed).unwrap();
    let enc = keys::root_private(&seed, &expected, account.value, keys::KIND_ENC).unwrap();
    let sig = keys::root_private(&seed, &expected, account.value, keys::KIND_SIG).unwrap();
    let public = |root: &keys::Xprv| psio::hex::to_hex_lower(&root.public().unwrap().encode());
    push(
        json!([{"sender":name,"service":"contacts","method":"set","data":{
            "expectVersion":0,"suite":keys::SUITE,"encRoot":public(&enc),"sigRoot":public(&sig)
        }}]),
    );

    let version = 1u32;
    let mut sign = |via: AccountNumber, target: u64, text: &str| {
        let mut nonce = [0u8; 16];
        entropy.read_exact(&mut nonce).unwrap();
        let payload = psio::to_pssz(&(
            app.value,
            room,
            account.value,
            via.value,
            target,
            nonce,
            text,
        ));
        let digest = keys::sha256(&psio::to_pssz(&(version, payload)));
        let key = keys::app_private(&sig, via.value).unwrap();
        let scope = keys::Scope {
            chain_id: expected,
            account: account.value,
            app: via.value,
        };
        let context = b"chat.public-message.v1";
        let proof = keys::sign_for(&key, &scope, context, &digest).unwrap();
        let statement = psio::to_pssz(&(
            account,
            via,
            version,
            context.to_vec(),
            digest,
            proof.to_vec(),
        ));
        let result = query(
            "contacts",
            "verify-app",
            "application/x-psibase-verify-app",
            &statement,
        );
        assert_eq!(
            psio::from_pssz::<u8>(&result).unwrap(),
            1,
            "Contacts did not verify the current app key"
        );
        let mut signed = nonce.to_vec();
        signed.extend_from_slice(&version.to_le_bytes());
        signed.extend_from_slice(&proof);
        assert_eq!(signed.len(), 84);
        psio::hex::to_hex_lower(&signed)
    };
    let verify_post = |via: AccountNumber, target: u64, text: &str| {
        for _ in 0..40 {
            let page = read();
            if let Some(post) = page.messages.iter().find(|p| {
                p.author == account.value
                    && p.via == via.value
                    && p.text == text
                    && p.reply_to == target
            }) {
                assert!(page.exists && post.sent > 0 && post.id > target && post.id > previous_id);
                eprintln!(
                    "Confirmed id={} sent={} author={} via={} target={} text={:?}",
                    post.id, post.sent, name, via, target, post.text
                );
                return post.id;
            }
            std::thread::sleep(std::time::Duration::from_millis(250));
        }
        panic!("PQL timeline missing signed post");
    };
    let text = "Playground lobby test";
    let proof = sign(app, 0, text);
    push(
        json!([{"sender":name,"service":"oply","method":"postRoom","data":{"room":room,"text":text,"proof":proof}}]),
    );
    let target = verify_post(app, 0, text);
    std::thread::sleep(std::time::Duration::from_secs(4));
    let chat = psibase::account!("chat");
    let text = "Playground reply test";
    let proof = sign(chat, target, text);
    push(
        json!([{"sender":name,"service":"chat","method":"replyRoom","data":{"owner":"oply","room":room,"text":text,"target":target,"proof":proof}}]),
    );
    let reply = verify_post(chat, target, text);
    println!("Signed lobby post {target} and reply {reply} confirmed for @{name}.");
}

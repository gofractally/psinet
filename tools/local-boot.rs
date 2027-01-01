//! Local launch of a verified psinet set. The pinned Rust library owns package
//! resolution, the genesis actions, serialization and transaction submission.
//! Set a budget for the whole boot, following the same pin's
//! packages/local/XAdmin/ui/wasm/src/lib.rs for why expiration is fixed up front.
use anyhow::{ensure, Context, Result};
use clap::Parser;
use psibase::{
    account, as_json, create_boot_transactions_as, get_schemas, push_transaction_optimistic,
    AccountName, ActionFormatter, AnyPublicKey, ChainUrl, DirectoryRegistry, EssentialServices,
    FileSetRegistry, JointRegistry, NullSchemaFetcher, PackageRegistry, ProducerAccount,
    TimePointSec, TraceFormat, TransactionTrace,
};
use reqwest::Url;
use std::{ffi::OsString, fs, path::PathBuf};

// Exactly the arguments used by the pin's tools/page-load/boot-chain.sh.
#[derive(Parser)]
struct Args {
    #[arg(short = 'a', long)]
    api: Url,
    #[arg(long)]
    proxy: String,
    #[arg(short = 'p', long)]
    producer: AccountName,
    #[arg(short = 'k', long)]
    account_key: Option<AnyPublicKey>,
    #[arg(long)]
    block_key: Option<AnyPublicKey>,
    #[arg(long)]
    package_source: PathBuf,
    #[arg(required = true)]
    services: Vec<OsString>,
}

fn window(bytes: u64) -> i64 {
    // The builder groups about 1 MiB at a time. The client waits for
    // confirmation of every group, typically one block each. Reserve time
    // for cold compilation and allow four seconds per MiB, up to one day
    // (the x-admin budget). This affects boot transactions only.
    (180 + 4 * bytes.div_ceil(1 << 20)).min(24 * 60 * 60) as i64
}

// The mobile signup walk uses the Rust test node's supported sibling
// origins. This is an HTTP Host value only. All requests use the test
// node's Unix socket and redirects are disabled.
fn test_host(host: &str) -> bool {
    host.ends_with(".localhost") || matches!(host, "journey.lvh.me" | "journey-ci.lvh.me")
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<()> {
    let args = Args::parse();
    let socket = args
        .proxy
        .strip_prefix("unix:")
        .context("expected the test node's Unix socket")?;
    ensure!(
        args.api.scheme() == "http" && args.api.host_str().is_some_and(test_host),
        "local test chains only"
    );
    ensure!(
        args.account_key.is_none() || args.block_key.is_some(),
        "a keyed test producer requires its block key"
    );
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .unix_socket(socket)
        .build()?;
    let mut registry = JointRegistry::new();
    let (files, names) = FileSetRegistry::from_files(&args.services)?;
    registry.push(files)?;
    registry.push(DirectoryRegistry::new(args.package_source.clone()))?;
    let essential = EssentialServices::with_key(&args.block_key);
    let mut packages = registry.resolve(&names, false, &essential).await?;
    ensure!(
        packages.iter().any(|p| p.name() == "AuthAny") == args.account_key.is_none(),
        "AuthAny must match the unsigned test producer"
    );
    let mut bytes = 0u64;
    for entry in fs::read_dir(&args.package_source)? {
        let entry = entry?;
        if entry.path().extension().is_some_and(|s| s == "psi") {
            bytes = bytes
                .checked_add(entry.metadata()?.len())
                .context("set size overflow")?;
        }
    }
    let seconds = window(bytes);
    let expires = TimePointSec::from_ticks(chrono::Utc::now().timestamp() + seconds);
    let (initial, groups) = create_boot_transactions_as(
        &args.block_key,
        ProducerAccount::of_key(&args.account_key),
        args.producer,
        true,
        expires,
        &mut packages,
        &essential,
        11, // Legacy data/ only. Files keeps site/ bytes and SetCode has its own encoder.
    )?;
    let formatter = ActionFormatter::with_schemas(get_schemas(&packages), NullSchemaFetcher);
    let n: usize = groups.iter().map(|group| group.1.len()).sum();
    eprintln!(
        "Local boot of {bytes} bytes has {n} ordered transactions and a {seconds}s validity window"
    );
    let initial_url = account!("x-admin")
        .url(&args.api)?
        .join("native/admin/push_boot")?;
    let trace: TransactionTrace =
        as_json(client.post(initial_url).body(psio::to_pssz(&initial))).await?;
    TraceFormat::Error
        .error_for_trace(trace, None, &formatter)
        .await
        .context("initializing chain")?;
    let mut i = 0;
    for (label, txs, _) in groups {
        for trx in txs {
            i += 1;
            eprintln!("Boot {i}/{n} {label}");
            push_transaction_optimistic(
                &args.api,
                client.clone(),
                psio::to_pssz(&trx),
                TraceFormat::Error,
                false,
                None,
                &formatter,
            )
            .await
            .with_context(|| format!("boot transaction {i}/{n}"))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{test_host, window};

    #[test]
    fn local_signup_hosts() {
        assert!(test_host("devchain.localhost"));
        assert!(test_host("journey.lvh.me"));
        assert!(test_host("journey-ci.lvh.me"));
        for name in [
            "journey.test",
            "other.lvh.me",
            "journey.lvh.me.example",
            "journey-ci.lvh.me.example",
            "journey-ci2.lvh.me",
            "example.net",
        ] {
            assert!(!test_host(name));
        }
    }

    #[test]
    fn cover_a_large_set_and_cap_the_window() {
        assert!(window(1) >= 120);
        assert!(window(340 << 20) >= 2 * 340);
        assert!(window(340 << 20) > window(32 << 20));
        assert_eq!(window(u64::MAX), 24 * 60 * 60);
    }
}

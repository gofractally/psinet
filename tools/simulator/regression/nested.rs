// Test-only registration. The runtime itself never accepts a new
// verifier through this path, and its shipped manifest stays unchanged.
#[cfg(test)]
mod nested {
    use super::*;
    use psibase::{CodeByHashRow, CodeRow};
    fn read(name: &str) -> Vec<u8> {
        let dir = std::env::var("PROOF_TEST_INPUTS").unwrap();
        std::fs::read(std::path::Path::new(&dir).join(name)).unwrap()
    }
    fn runtime(suffix: &str, stored: Vec<u8>, raw: Vec<u8>) -> (Rc<Runtime>, Chain, [u8; 32]) {
        let mut parent_hash = [0u8; 32];
        let (_, _, mut state) = crate::baseline().unwrap();
        let mut runtime = Runtime::new(&[]).unwrap();
        for (account, stored, raw) in [
            (account!("verify-rly"), stored, raw),
            (
                account!("verify-k1"),
                read("verify-k1.br"),
                read("verify-k1.wasm"),
            ),
        ] {
            let vm = Rc::get_mut(&mut runtime).unwrap();

            let code = CodeByHashRow::of_code(stored, raw.len() as u32, 0, 0);
            assert_eq!(raw, code.module().unwrap());
            let module = wasmi::Module::new(&vm.engine, kit::expose_memory(&raw).unwrap()).unwrap();
            if account == account!("verify-rly") {
                parent_hash.copy_from_slice(&code.codeHash);
                println!("{suffix}/stored hash {}", psio::to_hex_lower(code.codeHash));
            }
            vm.verifiers.insert(code.codeHash, account);
            vm.modules.insert(account.value, module);
            let row = CodeRow {
                codeNum: account,
                codeHash: code.codeHash,
                vmVersion: 0,
                vmType: 0,
                flags: CodeRow::IS_VERIFY,
            };
            state.rows.insert(
                (2, psio::to_key(&psibase::code_key(account))),
                psio::to_pssz(&row),
            );
        }

        (runtime, state, parent_hash)
    }
    #[test]
    fn six_signatures() {
        let mut runs = vec![("pin", read("verify-rly.br"), read("pin-verify-rly.wasm"))];
        if let Some(path) = std::env::var_os("RLY_LINKED_WASM") {
            let wasm = std::fs::read(path).unwrap();
            runs.push(("linked", psibase::compress_code(&wasm), wasm));
        }
        let mut accepted = Vec::new();
        let mut environments = Vec::new();
        for (suffix, stored, raw) in runs {
            let (runtime, mut state, parent_hash) = runtime(suffix, stored, raw);
            for (fixture, calls) in [
                ("valid", 6),
                ("invalid-first", 1),
                ("invalid", 6),
                ("wrong", 0),
            ] {
                let body = read(&format!("{fixture}-pin.bin"));
                let (digest, mut claim, proof): ([u8; 32], psibase::Claim, Vec<u8>) =
                    psio::from_pssz(&body[32..]).unwrap();
                assert_eq!(psibase::make_verify(&digest, &claim, &proof).rawData, body);
                if suffix == "pin" {
                    assert_eq!(claim.verifier, parent_hash);
                }
                claim.verifier = parent_hash;
                let root = psibase::make_verify(&digest, &claim, &proof);
                let before = state.rows.clone();
                let outcome = runtime.transact(&mut state, std::slice::from_ref(&root));
                assert_eq!(state.rows, before);
                let report = match outcome {
                    Err(err) if fixture == "wrong" => {
                        println!("{suffix}/{fixture} rejected {err}");
                        assert!(err.contains("Unknown proof verifier"));
                        continue;
                    }
                    Err(err) => panic!("{suffix}/{fixture} {err}"),
                    Ok(report) => report,
                };
                println!(
                    "{suffix}/{fixture}: trace {:?} refused {:?}, value {:?}",
                    report.trace, report.rejected, report.rets
                );
                assert!(report.events.is_empty());
                assert_eq!(report.trace[0], "verify-rly.verifysys");
                assert!(report.trace[1..].iter().all(|v| v == "verify-k1.verifysys"));
                assert_eq!(report.trace.len(), calls + 1);
                if fixture == "valid" {
                    assert_eq!(report.rejected, None);
                    assert_eq!(report.rets, vec![vec![1u8]]);
                    println!(
                        "{suffix}/accepted dispatch {}",
                        psio::to_hex_lower(psibase::sha256(&root.rawData))
                    );
                    accepted.push((suffix, root));
                } else {
                    assert_eq!(
                        report.rejected.as_deref(),
                        Some("the claim's code did not accept the proof")
                    );
                    assert!(report.rets.is_empty());
                }
            }
            environments.push((suffix, runtime, state, parent_hash));
        }

        // Replay each accepted action verbatim in the other environment.
        // The same service name must not substitute for a missing stored hash.
        assert_eq!(accepted.len(), environments.len());
        for (target, vm, mut state, installed) in environments {
            let row = crate::checker_row(&state, account!("verify-rly")).unwrap();
            assert_eq!(row.codeHash, installed);
            for (source, root) in &accepted {
                if *source == target {
                    continue;
                }
                let (requested, _) = psibase::verify_run_names(root).unwrap();
                let before = state.rows.clone();
                let result = vm.transact(&mut state, std::slice::from_ref(root));
                assert_eq!(state.rows, before);
                let dispatch = psio::to_hex_lower(psibase::sha256(&root.rawData));
                if requested == installed {
                    let report = result.expect("an identical stored verifier must work");
                    assert_eq!(report.rejected, None);
                    assert_eq!(report.rets, vec![vec![1u8]]);
                    assert_eq!(report.trace.len(), 7);
                    assert!(report.trace[1..].iter().all(|v| v == "verify-k1.verifysys"));
                    println!("{source} -> {target} dispatch {dispatch} accepted");
                } else {
                    assert!(!vm.verifiers.contains_key(&requested));
                    let error = result.err().expect("the other verifier was substituted");
                    assert_eq!(error, "Unknown proof verifier");
                    println!("{source} -> {target} dispatch {dispatch} refused: {error}");
                }
            }
        }
    }

    #[test]
    fn caller_boundaries() {
        let raw = read("controls.wasm");
        let (runtime, mut state, parent_hash) =
            runtime("controls", psibase::code_not_compressed(&raw), raw);
        let before = state.rows.clone();
        let root = |mode: u8, name: &str| {
            let action = read(name);
            psibase::action_by_hash(
                &parent_hash,
                Method::from_name("verifySys"),
                &[&[mode], &action[..]].concat(),
            )
        };
        let valid = || root(0, "valid-ask-0.bin");
        let accepted = runtime.transact(&mut state, &[valid(), valid()]).unwrap();
        assert!(accepted.rejected.is_none());
        assert_eq!(accepted.rets, vec![vec![1u8], vec![1u8]]);
        assert!(accepted.events.is_empty());
        assert_eq!(accepted.trace.len(), 4);
        assert_eq!(state.rows, before);
        println!("Two fresh roots with the same verifier passed.");
        for (mode, expected) in [
            (1, "sender 0"),
            (2, "service 0"),
            (3, "Unrecognized proof verifier"),
            (4, "32-byte hash"),
            (5, "invalid nested call"),
            (6, "database operation in allocator or verifier"),
            (7, "checker cannot emit events"),
            (8, "checker cannot allocate sequence"),
        ] {
            let msg = runtime
                .transact(&mut state, &[root(mode, "valid-ask-0.bin")])
                .err()
                .unwrap();
            assert!(msg.contains(expected), "{mode}: {msg}");
            assert_eq!(state.rows, before);
            println!("mode {mode} refused: {msg}");
        }
        let rejected = runtime
            .transact(&mut state, &[root(0, "invalid-ask-5.bin")])
            .unwrap();
        assert!(rejected.events.is_empty());
        assert!(rejected.rets.is_empty());
        assert_eq!(rejected.rejected.as_deref(), Some("signature invalid"));
        assert_eq!(state.rows, before);
        println!("Parent cannot suppress K1 abort.");
    }
}

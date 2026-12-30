#[test]
fn build_nested_vectors() {
    use k256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
    use psibase::{exact_pssz, sha256};
    use psio::to_pssz;
    // The vector in Relay uses only the public synthetic signers defined
    // by its tests. Confirm their original preimages before adding one event.
    let d = std::path::PathBuf::from(std::env::var_os("PROOF_TEST_INPUTS").unwrap());
    let wr = |file: &str, bytes: &[u8]| std::fs::write(d.join(file), bytes).unwrap();
    let stage = |module: &str, file: &str| {
        let raw = std::fs::read(d.join(module)).unwrap();
        let stored = psibase::compress_code(&raw);
        wr(&format!("{file}.br"), &stored);
        sha256(&stored)
    };
    let real = stage("verify-k1.wasm", "verify-k1");
    let pin = stage("pin-verify-rly.wasm", "verify-rly");
    #[derive(psio::PsszPack, psio::PsszUnpack)]
    struct Vector {
        header: Vec<u8>,
        id: Checksum256,
        consensus: Vec<u8>,
        confirm: Vec<u8>,
        preimages: Vec<Vec<u8>>,
    }
    let v: Vector = exact_pssz(include_bytes!("../../vectors/relay-confirm.bin")).unwrap();
    let original: BlockHeader = exact_pssz(&v.header).unwrap();
    let original_state: psibase::JointConsensus = exact_pssz(&v.consensus).unwrap();
    let original_confirm: BlockConfirm = exact_pssz(&v.confirm).unwrap();
    assert_eq!(original_state.current.services[0].codeHash, real);
    assert_eq!(original.eventMerkleRoot, [0; 32]);
    assert_eq!(psibase::block_id(&original), v.id);
    let old = read_header(&v.header).unwrap();
    assert_eq!(
        check_confirm(&original_state, &old, &original_confirm)
            .unwrap()
            .len(),
        6
    );
    let root = sha256(b"checkpoint 42 event range");
    let partition = range_root_leaf_hash(42, &root);
    let q = EventPath {
        event: 0,
        partition: 0,
        count: 1,
        siblings: vec![],
    };
    let mut wrong = real;
    wrong[31] ^= 1;
    for (label, checker, flip) in [
        ("valid", real, None),
        ("invalid", real, Some(5)),
        ("invalid-first", real, Some(0)),
        ("wrong", wrong, None),
    ] {
        let mut state = original_state.clone();
        let mut header = original.clone();
        let mut confirmation = original_confirm.clone();
        let change = |consensus: &mut psibase::Consensus| {
            consensus.services[0].codeHash = checker;
            if let psibase::ConsensusData::BftConsensus(ref mut c) = consensus.data {
                for p in &mut c.producers {
                    p.auth.verifier = checker;
                }
            } else {
                panic!()
            }
        };
        change(&mut state.current);
        change(&mut state.next.as_mut().unwrap().consensus);
        header.newConsensus = Some(state.next.as_ref().unwrap().consensus.clone());
        header.consensusState = sha256(&to_pssz(&state));
        header.eventMerkleRoot = event_root(&[partition]).unwrap();
        let id = psibase::block_id(&header);
        let mut serial = 0usize;
        for (consensus, confirmed) in [
            (&state.current, &mut confirmation.commits),
            (
                &state.next.as_ref().unwrap().consensus,
                confirmation.nextCommits.as_mut().unwrap(),
            ),
        ] {
            for c in confirmed {
                let p = consensus
                    .data
                    .producers()
                    .iter()
                    .find(|p| p.name == c.producer)
                    .unwrap();
                let seed = 1 + ["alice", "bob", "carol", "dave", "eve", "frank", "gina"]
                    .iter()
                    .position(|name| *name == p.name.to_string())
                    .unwrap() as u8;
                let key = SigningKey::from_slice(&[seed; 32]).unwrap();
                let sign = |digest: &[u8]| {
                    let sig: Signature = key.sign_prehash(digest).unwrap();
                    sig.normalize_s().unwrap_or(sig).to_bytes().to_vec()
                };
                // Match the original Rust node serializer's signature before re-signing.
                assert_eq!(c.signature, sign(&sha256(&v.preimages[serial])));
                let digest = commit_signing_hash(&id, p.name, &p.auth);
                c.signature = sign(&digest);
                if flip == Some(serial) {
                    c.signature[63] ^= 1;
                }
                let action = psibase::make_verify(&digest, &p.auth, &c.signature);
                if (label == "valid" && serial == 0) || (label == "invalid" && serial == 5) {
                    wr(&format!("{label}-ask-{serial}.bin"), &action.rawData);
                }
                serial += 1;
            }
        }
        assert_eq!(serial, 6);
        let current = settled(&state.current);
        let claim = CheckpointClaim {
            chain: hash(1),
            fromConsensus: current,
            toConsensus: current,
            changes: 0,
            checkpoint: 42,
            rangeRoot: root,
        };
        let proof = CheckpointProof {
            changes: vec![],
            consensus: to_pssz(&state),
            headers: vec![to_pssz(&header)],
            confirm: confirmation,
            partitionRoots: vec![partition],
            path: q.clone(),
            from: None,
        };
        assert_eq!(check_checkpoint(&claim, &proof).unwrap().len(), 6);
        let claim = RelayClaim::Checkpoint(claim);
        let packed = ClaimProof::pack(&claim, &RelayProof::Checkpoint(proof));
        let root = psibase::make_verify(&hash(3), &claim.to_claim(&pin), &packed);
        wr(&format!("{label}-pin.bin"), &root.rawData);
    }
}

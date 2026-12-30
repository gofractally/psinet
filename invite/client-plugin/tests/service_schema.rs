//! Compare the client/query declarations with the generated C++ service schema.
//! Set INVITE_SERVICE_METADATA to the package's service/invite.json and run
//! cargo test --locked --test service_schema -- --ignored.
use psibase::{ServiceInfo, ToServiceSchema};
use psio::pssz::{dynamic, schema_ir::AnyType};

#[test]
#[ignore = "requires the generated service/invite.json from InviteService.psi"]
fn client_and_service_agree_on_all_actions_and_events() {
    let path = std::env::var_os("INVITE_SERVICE_METADATA").expect("INVITE_SERVICE_METADATA");
    let metadata: ServiceInfo = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    let service = metadata.schema.expect("missing Invite service schema");
    let client = invite_service_api::Wrapper::schema();
    assert_eq!(service.service, client.service);
    let compare = |name: &str, a: &AnyType, b: &AnyType| {
        let result = dynamic::equivalent(
            &service.types,
            a,
            &client.types,
            b,
            dynamic::Compare::Contract,
        );
        assert!(result.ok, "{name} at {}: {}", result.path, result.reason);
    };

    assert_eq!(service.actions.len(), client.actions.len());
    for (name, action) in &service.actions {
        let declared = &client.actions[name];
        compare(name, &action.params, &declared.params);
        match (&action.result, &declared.result) {
            (Some(a), Some(b)) => compare(name, a, b),
            (None, None) => (),
            _ => panic!("return type mismatch for {name}"),
        }
    }
    for (actual, declared) in [
        (&service.history, &client.history),
        (&service.merkle, &client.merkle),
    ] {
        assert_eq!(actual.len(), declared.len());
        for (name, event) in actual {
            compare(name, &event.r#type, &declared[name].r#type);
            assert_eq!(event.access, declared[name].access, "visibility of {name}");
        }
    }
}

// THE DOCK'S QUESTION FOR THE APP THAT BILLS AS THE BUILD PREPARED IT (queries/transact/who-bills.graphql, against
// the schema the transaction service publishes: pql-prepared.vite.ts), with psio's maker of its request's bytes and
// reader of its answers' bytes (`loadPrepared`). It takes nothing, so the request is the same bytes whoever asks.
//
// A PART OF THE PAGE BY ITSELF, as the network's profile is (brand-query.ts): billing.ts fetches it when it asks, so
// the page a person waits for carries neither the query nor psio's reader.
//
// The bytes of packages/system/Transact/test/vectors/transact-pql.json hold both halves (billing.test.ts).
import { loadPrepared } from "../../../../../external/psio/js/src/pql-prepared";
import whoBillsQuery from "./queries/transact/who-bills.graphql";

/** `billingService`: the account of the app that bills; null: the chain names none. */
export const WHO_BILLS = loadPrepared<object, { billingService?: unknown }>(whoBillsQuery);

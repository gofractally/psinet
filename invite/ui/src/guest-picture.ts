import { list, record, u32, utf8 } from "../../../../../external/psio/js/src/index";
import { Broker } from "../../../Supervisor/ui/src/host/broker";
import { startPlugin } from "../../../Supervisor/ui/src/host/wasm-module";

// A signed-out sketch uses only the public Accounts plugin. No session,
// credentials, storage, query or host callbacks are provided to this broker.
async function publicModule(url: string) {
    const response = await fetch(url, { credentials: "omit", redirect: "error" });
    if (!response.ok) throw new Error("Account preview unavailable");
    return WebAssembly.compile(await response.arrayBuffer());
}

async function open(host: (app: string) => string) {
    const [supervisor, accounts] = await Promise.all([
        publicModule(host("supervisor") + "/supervisor.wasm"),
        publicModule(host("supervisor") + "/guest/accounts.wasm"),
    ]);
    const broker = await Broker.start(supervisor, "", "00".repeat(32), () => {});
    const plugin = await startPlugin("accounts", accounts, () => {});
    const added = broker.addPlugin("accounts", plugin, Date.now());
    if (added.error || added.hostCalls.length) throw new Error("Account preview cannot start");
    return broker;
}

const pictures = record("pictures", { accounts: list(utf8), size: u32 });
const images = list(utf8);
let guest: Promise<Broker> | undefined;
export async function picture(name: string, host: (app: string) => string) {
    const broker = await (guest ??= open(host).catch((error) => { guest = undefined; throw error; }));
    const result = broker.pageCall("accounts", "pictures", pictures.encode({ accounts: [name], size: 64 }), Date.now());
    const reply = result.outside.find((r) => r.from === "accounts" && r.method === "ok");
    if (result.error || result.hostCalls.length || !reply?.packed) return;
    const [svg] = images.view(reply.packed);
    if (typeof svg === "string" && svg.startsWith("<svg")) return "data:image/svg+xml," + encodeURIComponent(svg);
}

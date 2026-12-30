const host = globalThis as typeof globalThis & {
    __psideArtifacts?: Record<string, Uint8Array<ArrayBuffer>>;
    __psideTests?: unknown;
    __psideFilter?: [string, string][];
    __psideDiscover?: boolean;
};
const name = "Psibase platform";
const test = "PSSZ encodes the expected claim header and payload";
const selected = !host.__psideFilter || host.__psideFilter.some(([suite, label]) => suite === name && label === test);
const errors: string[] = [];
let assertions = 0;
if (selected && !host.__psideDiscover) {
    try {
        const bytes = host.__psideArtifacts?.["site/claim.wasm"];
        if (!bytes) throw Error("Build the project first to provide site/claim.wasm");
        const module = await WebAssembly.compile(bytes);
        const imports: WebAssembly.Imports = {};
        for (const item of WebAssembly.Module.imports(module)) {
            if (item.kind !== "function") throw Error("Unexpected worker import");
            (imports[item.module] ??= {})[item.name] = () => { throw Error("Unexpected host call " + item.name); };
        }
        const worker = (await WebAssembly.instantiate(module, imports)).exports as unknown as {
            claim_size(input: number): number;
            claim_byte(input: number, offset: number): number;
        };
        for (const input of [29, 153]) {
            const size = worker.claim_size(input);
            if (size !== 19 && size !== 43) throw Error("Unexpected claim size " + size);
            ++assertions;
            const actual = Array.from({ length: size }, (_, i) => worker.claim_byte(input, i));
            const expected = [size - 7, ...Array(size - 4).fill(0), input, 0x50, 0x53];
            expected[size - 7] = size - 7;
            if (actual.some((value, i) => value !== expected[i])) throw Error("Incorrect claim bytes");
            ++assertions;
        }
    } catch (error) { errors.push(String(error)); }
}
const total = Number(selected), failed = errors.length, passed = host.__psideDiscover ? 0 : total - failed;
const checks = selected ? [{name: test, assertions, error: errors[0] ?? ""}] : [];
host.__psideTests = {status: failed ? "failed" : "passed", passed, failed, total, assertions,
    suites: [{name, checks, passed, total, assertions, ms: 0}], errors, ms: 0};

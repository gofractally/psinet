// Check the packaged bytes with the same loader that runs a page's plugin.
// Both the PSSZ client and the terminal view must start without browser glue.
import { readFileSync } from "node:fs";
import { compilePlugin, startPlugin } from "../psibase/packages/user/Supervisor/ui/src/host/wasm-module.ts";

const name = process.argv[2];
const compiled = await compilePlugin(name, readFileSync(0));
const plugin = await startPlugin(name, compiled, (line) => console.error(line));
if (plugin.schema().byteLength === 0) throw new Error(name + " has an empty schema");

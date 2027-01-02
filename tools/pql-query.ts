// Compiled queries to the services of the local test node, over the node's socket.
//
// A query's GraphQL text is compiled here against the schema the service itself serves
// (GET /pql-schema), sent to the service's /pql, and the answer is written as the JSON a
// GraphQL answer is. This is what the base's Supervisor does for every app in the browser
// (psibase packages/user/Supervisor/ui/src/host/pql.ts): the compiler is PSIO's and the
// table of leaf types (an account's name, a token's name, a content id) is the base's own,
// both taken from the pinned sources when tools/playground.py bundles this file. Nothing
// is sent to /graphql, and a service that serves no schema is not asked another way.
//
//   node pql-query.mjs SOCKET HOST
//   standard input, a question a line:   {"account": "fuel", "query": "{proofPages}"}
//   standard output, an answer a line:   {"data": {"proofPages": 32}}   or   {"refused": "..."}
import { request } from "node:http";
import { createInterface } from "node:readline";
import * as psio from "PSIO/index";
import { leafTypes } from "BASE/packages/user/Supervisor/ui/src/host/pql";

const [socketPath, host] = process.argv.slice(2);
if (!socketPath || !host) {
    console.error("pql-query: expected SOCKET HOST");
    process.exit(64);
}

const ask = (at: string, path: string, body?: Uint8Array): Promise<Uint8Array> =>
    new Promise((resolve, reject) => {
        const req = request({
            socketPath, path, method: body ? "POST" : "GET", signal: AbortSignal.timeout(30000),
            headers: { Host: at, ...(body && { "Content-Type": "application/x-pql", "Content-Length": body.byteLength }) },
        }, (res) => {
            const chunks: Buffer[] = [];
            res.on("error", reject);
            res.on("data", (chunk: Buffer) => chunks.push(chunk));
            res.on("end", () => res.statusCode === 200 ? resolve(Buffer.concat(chunks))
                : reject(Error(`${at}${path} answered ${res.statusCode}`)));
        });
        req.on("error", reject);
        req.end(body);
    });

// A service's schema is asked once a run: the node under test does not change its code meanwhile.
const schemas = new Map<string, Promise<psio.PqlSchema>>();
const schemaOf = (at: string) => {
    if (!schemas.has(at)) schemas.set(at, ask(at, "/pql-schema").then(psio.loadSchema));
    return schemas.get(at)!;
};

const answer = async (line: string): Promise<string> => {
    const { account, query } = JSON.parse(line) as { account: string; query: string };
    const at = `${account}.${host}`;
    const schema = await schemaOf(at);
    const made = psio.compileQuery(schema, query, { handlers: leafTypes });
    return psio.readAnswer(schema, made, await ask(at, "/pql", made.request), { handlers: leafTypes, plain: true });
};

for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    const said = await answer(line).catch((e) => JSON.stringify({ refused: String(e?.message ?? e) }));
    process.stdout.write(said.replace(/\n/g, " ") + "\n");
}

// A WALK ON A CHAIN OF THIS TREE'S PACKAGES ALONE, WITH ONE ACCOUNT HELD BY A KEY FILE, UNDER ONE PROCESS: a TEST node
// (`--insecure-test-mode`) of a build folder, started here with a certificate of a CA made here and booted over its
// own socket by the build's psibase, as client-host-chain.mjs beside this file does it for its bare chain; then ONE
// account, made by that psibase and held by a key made here; then the identity gate on (or, with GATE=off, left off
// as a test node has it); then a walk on that chain; then the node ended and the run folder removed.
//
// WHY THE ACCOUNT IS MADE HERE: these packages have no sign-up, so no page makes a visitor an account. A chain booted
// with no key takes what is sent as its producers' from anybody on the node's own socket, and `psibase create` is
// sent as `root`. The account is held by a key file, which the sign-in page takes ("Sign in with a key file").
//
//   node key-account-chain.mjs <build folder> <https port>
//     PSIBASE_HOST     the network's name (default keyaccount.localhost): one name under .localhost or under lvh.me,
//                      both of which a test node takes. A name under .localhost a browser finds on this machine with
//                      no name server asked. A name under lvh.me is for a browser that keeps each name under
//                      .localhost apart: a name server is asked for it, and answers 127.0.0.1 for every name there.
//                      This program resolves neither: it asks the node over its socket, and the node's port at
//                      127.0.0.1 with the name said.
//     WALK             the walk run on the chain (default: visitor-first.mjs beside this file), started as
//                      `node <WALK> <https port>`
//     PLAYWRIGHT_CORE  a directory that holds node_modules/playwright-core, as the walk takes it
//     KEEP=<folder>    where the logs of a run that was not green are copied before the run folder goes: the node's
//                      log and what each tool said. Nothing is copied over a file that is there, none of it is
//                      printed, and the folder of the account's key is never copied.
//     GATE=off         the identity gate is left as a test node has it, off: a visitor nobody knows is served an app's
//                      page. Without it the gate is turned on, as it is on a deployment. What the node goes by is read
//                      back either way.
//     SECOND=1         a second account is made the same way, held by a key of its own, and the walk is given
//                      KEY_ACCOUNT_B and KEY_FILE_B for it.
//     WIRE_PORT=<port> THE WIRE'S DELAY: a relay on this machine's own address at that port, in front of the node's
//                      https port, and the walk is given the relay's port in place of the node's. What the browser
//                      sends goes on to the node at once; what the node sends is passed on WIRE_MS later (default
//                      100), in the order it came, and so is the end of a connection. The bytes are TLS as the two
//                      ends make them: none is read, none is changed, and no plain request is on any port. It stands
//                      for a network's answer leg. Its time is a model, and the one fixed time of the run: no
//                      condition is waited for by it. Without WIRE_PORT there is no relay.
//   The rest of the environment is passed on to the walk as it is (CHROME, SHOTS, GATE, ...).
//
// TWO MORE WAYS TO RUN IT, each said where its lines are, below: `keys` makes two key pairs and nothing else, for two
// accounts that whoever holds another chain makes from their public halves; `on-chain` runs a walk as those two
// accounts on that chain, which runs already and of which nothing is started, stopped or asked here.
//
// THE BUILD FOLDER holds rust/rust-node-target/release/psinode-rs, rust/release/psibase and share/psibase/packages
// (DevDefault).
//
// THE WALK IS GIVEN: PSIBASE_HOST, PSIBASE (the build's psibase), CHAIN_DIR (the chain's folder: its socket),
// PSIBASE_CA (the run CA's folder), NODE_EXTRA_CA_CERTS (that CA's certificate), TMPDIR (a folder in the run folder:
// what is left in the temporary directory goes with the run), KEY_ACCOUNT (the account's name) and KEY_FILE (the file
// of its private key, as `psibase key generate` writes it).
//
// WHAT IT MAKES AND REMOVES: one folder, /tmp/key-account-chain-XXXXXX, with everything of the run in it. It is made
// here and removed here, on any end this program can act at (the walk passed or failed, something thrown, a signal),
// once the node, this program's own child, has ended. The node is ended through its child handle and through nothing
// else; no process is looked for and nothing else is ever removed. THE LAST LINES SAY WHAT IS LEFT, if anything: the
// node (its pid), the folder.
//
// NO KEY IS IN THIS FILE, and none in the tree is used. The run CA's key and the key of the node's certificate are
// made in the run folder and go with it. The node is given no admin password: a test node's socket is its
// administrator. Nothing signs for `prod`: a boot with no key leaves it on auth-any. THE ACCOUNT'S KEY is made by
// `psibase key generate` into a file of the run folder that only its owner reads; this program reads its PUBLIC half
// alone, for the account's creation, and prints neither half; the walk is told the file.
//
// THE NODE'S LOG is as a node writes it: no config file is written here, so no line of it says what a request asked.
//
// IT HOLDS NOTHING OF ITS OWN: every "ok" and "FAIL" is the walk's. Its status is the walk's, and 1 where the walk
// was not run, was ended by a signal, or something is left.
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Where a run folder is made, and the only beginning of a path this program removes. */
const RUN_PREFIX = "/tmp/key-account-chain-";
/** How the name of a folder of key pairs begins: `keys` makes no folder of another name. */
const PAIRS_PREFIX = "key-pairs-";
/** What `keys` writes into a folder of key pairs, and all it writes there: one private key each for A and B, and their names. */
const PAIRS = { keys: { a: "a.key", b: "b.key" }, names: "names" };

const given = process.argv.slice(2);
/** THE MODE: `keys` or `on-chain` where the first word says so; else a chain of this program's own, as the first lines say. */
const mode = given[0] === "keys" || given[0] === "on-chain" ? given.shift() : "boot";
const USAGE =
    "usage: node key-account-chain.mjs <build folder> <https port>\n       (there is no default port: a default would be somebody's chain)\n       node key-account-chain.mjs keys <build folder> <pairs folder> <public folder>\n       node key-account-chain.mjs on-chain <pairs folder> <https port>   (PSIBASE_HOST says whose chain; PSIBASE_CA the folder of its CA, where the machine does not trust that CA already)";

// TWO KEY PAIRS AND NOTHING ELSE (`keys`), for two accounts, A and B, that are made by whoever holds the chain they
// are for: an account is created with a PUBLIC key, so the one who makes it needs no more than that. No node is
// started and no chain is asked. The pairs folder is made here (it is refused where it is there, and where its name
// does not begin as PAIRS_PREFIX says), for its owner alone; each private key is written into it by the build's
// psibase and is read by nothing here but that psibase, which prints its public half; that half is written to
// `<name>.pub` in the public folder, in the form `psibase create -k` takes, never over a file that is there. The two
// names are made here, each one whose number reads back as the name, and are kept beside the private keys. WHAT IS
// PRINTED: the two names and where each public half is. Neither half of a key is printed, and nothing a tool said.
if (mode === "keys") {
    const [buildOf, pairsGiven, publicGiven, ...rest] = given;
    if (!buildOf || !pairsGiven || !publicGiven || rest.length) {
        console.error(USAGE);
        process.exit(2);
    }
    const stop = (why) => {
        console.error(`key-account-chain.mjs keys: ${why}`);
        process.exit(2);
    };
    const psibaseOf = path.join(path.resolve(buildOf), "rust/release/psibase");
    const pairs = path.resolve(pairsGiven);
    const publicDir = path.resolve(publicGiven);
    if (!fs.existsSync(psibaseOf)) stop(`the build's psibase is not there: ${psibaseOf}. Nothing was made.`);
    if (!path.basename(pairs).startsWith(PAIRS_PREFIX) || path.basename(pairs).length === PAIRS_PREFIX.length) stop(`the pairs folder's name does not begin with ${PAIRS_PREFIX} and go on: ${pairs}. Nothing was made.`);
    if (fs.existsSync(pairs)) stop(`the pairs folder is there already: ${pairs}. Nothing was made.`);
    if (!fs.statSync(publicDir, { throwIfNoEntry: false })?.isDirectory()) stop(`the public folder is not a folder that is there: ${publicDir}. Nothing was made.`);
    // (A name whose number reads back as the name: the tree's own file, which asks the tree's account coder.)
    const { readableName } = await import(new URL("../../../Tokens/ui/e2e/names.mjs", import.meta.url).href);
    /** The build's psibase, run to its end with an argument array and no shell: its standard output. Of a failure its status alone is said. */
    const said = (what, args) =>
        new Promise((resolve, reject) => {
            const child = execFile(psibaseOf, args, { maxBuffer: 1 << 20 }, (error, stdout) => (error ? reject(new Error(`${what} failed (${error.signal ? `ended by ${error.signal}` : `status ${error.code}`})`)) : resolve(stdout)));
            child.stdin?.on("error", () => undefined);
            child.stdin?.end("");
        });
    fs.mkdirSync(pairs, { mode: 0o700 });
    try {
        const names = [];
        for (const who of ["a", "b"]) {
            const name = readableName(`k${who}1`);
            const keyFile = path.join(pairs, PAIRS.keys[who]);
            await said(`the key of ${who.toUpperCase()}`, ["key", "generate", "-o", keyFile]);
            fs.chmodSync(keyFile, 0o600);
            const half = await said(`the public half of the key of ${who.toUpperCase()}`, ["key", "show", keyFile]);
            // (What goes out of the pairs folder is a public key and nothing else: anything that names a private one stays in.)
            if (!/PUBLIC KEY/.test(half) || /PRIVATE/.test(half)) throw new Error(`what the build's psibase shows of the key of ${who.toUpperCase()} is not a public key alone: nothing of it was written`);
            const publicFile = path.join(publicDir, `${name}.pub`);
            fs.writeFileSync(publicFile, half, { flag: "wx" });
            names.push(`${who} ${name}`);
            console.log(`${who.toUpperCase()}: the account's name is ${name}; its public key, as \`psibase create -k\` takes it, is in ${publicFile}`);
        }
        fs.writeFileSync(path.join(pairs, PAIRS.names), `${names.join("\n")}\n`, { flag: "wx", mode: 0o600 });
    } catch (e) {
        console.error(`key-account-chain.mjs keys: ${String(e?.message ?? e).split("\n")[0]}. LEFT AS IT IS: ${pairs}, and what is named above.`);
        process.exit(1);
    }
    console.log(`the private keys and the two names are in ${pairs}, which only its owner reads; neither half of a key was printed`);
    process.exit(0);
}

// A WALK ON A CHAIN THAT RUNS ALREADY AND IS SOMEBODY ELSE'S (`on-chain`), as the two accounts of a pairs folder
// (`keys`, above), which whoever holds that chain has made from their public keys. NOTHING OF THE CHAIN IS THIS
// PROGRAM'S: it starts no node, stops none, boots nothing, makes no account, turns no gate, and asks the chain
// nothing itself; whether the chain is there under the CA named is the walk's own first look (signin-lib.mjs), and a
// walk that finds none ends with status 2 before a browser is started. PSIBASE_HOST is the network's name there (any
// host name: the walk's browser is told that it is this machine), PSIBASE_CA the folder of the CA its certificate is
// under (the one that holds ca.pem), the port the node's https port. PSIBASE_CA MAY BE LEFT OUT, where the chain's
// certificate is under a CA the machine trusts already: the walk is then told of no CA, and its browser takes the
// certificate as the machine's own trust does. THE WALK IS GIVEN: PSIBASE_HOST, PSIBASE_CA and NODE_EXTRA_CA_CERTS
// (where a CA is named), TMPDIR (a folder of the run folder), KEY_ACCOUNT and KEY_FILE (A), KEY_ACCOUNT_B and
// KEY_FILE_B (B), and KEYS_SPENT (the path of a file the walk writes a word into: `push` as the transaction that
// changes A's signing key is sent, `end` as the walk has run to its end). WHAT IT REMOVES: the run folder, as ever;
// and THE PAIRS FOLDER, ONCE THE KEYS ARE SPENT: A's key file can make that change once, so a walk in which the push
// was sent cannot be walked again with the same accounts, and a walk that ran to its end has no more use for them.
// Then its two key files and its names go, each by its own fixed name, and the folder, which goes only if it is
// empty by then. WHERE THE WALK ENDED BEFORE THAT PUSH AND NOT AT ITS OWN END (the chain was not there, the walk
// could not be started, the machine stopped it) THE PAIRS FOLDER STAYS AS IT IS: the same accounts can be walked
// again. The last lines say which of the two it was, and by which word.
const [firstGiven, port, ...more] = given;
if (!firstGiven || !/^\d+$/.test(port ?? "") || more.length) {
    console.error(USAGE);
    process.exit(2);
}
const onChain = mode === "on-chain";
const here = path.dirname(fileURLToPath(import.meta.url));
const build = onChain ? undefined : path.resolve(firstGiven);
/** `on-chain`: the pairs folder, and the folder of the CA the chain's certificate is under. */
const pairs = onChain ? path.resolve(firstGiven) : undefined;
const caGiven = onChain && process.env.PSIBASE_CA ? path.resolve(process.env.PSIBASE_CA) : undefined;
const host = process.env.PSIBASE_HOST ?? (onChain ? "" : "keyaccount.localhost");
const walkFile = path.resolve(process.env.WALK ?? path.join(here, "visitor-first.mjs"));
const tools = onChain ? {} : { node: path.join(build, "rust/rust-node-target/release/psinode-rs"), psibase: path.join(build, "rust/release/psibase"), packages: path.join(build, "share/psibase/packages") };
// The node's head is one packed record: it is read by the shared library's own reader, from its source, which imports
// nothing (client-host-chain.mjs beside this file takes it the same way).
const { readSigningHead } = await import(new URL("../../../CommonApi/common/packages/common-lib/src/transaction-bytes.ts", import.meta.url).href);
// (A name whose number reads back as the name: the tree's own file, which asks the tree's account coder.)
const { readableName } = await import(new URL("../../../Tokens/ui/e2e/names.mjs", import.meta.url).href);

// (Whatever is missing is said before anything is made or started.)
const refuse = (why) => {
    console.error(`key-account-chain.mjs: ${why}. Nothing was made or started.`);
    process.exit(2);
};
if (onChain ? !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host) : !/^[a-z][a-z0-9-]*\.(localhost|lvh\.me)$/.test(host)) refuse(onChain ? `PSIBASE_HOST is not a host name: "${host}"` : `PSIBASE_HOST is not one name under .localhost or .lvh.me: ${host}`);
/** THE WIRE'S DELAY: the relay's port, where there is one, and how much later the node's bytes are passed on. */
const wirePort = process.env.WIRE_PORT;
const WIRE_MS = Math.max(0, Number(process.env.WIRE_MS ?? 100) || 0);
if (wirePort !== undefined && (!/^\d+$/.test(wirePort) || wirePort === port)) refuse(`WIRE_PORT is not a port of its own: ${wirePort}`);
if (onChain && wirePort !== undefined) refuse("WIRE_PORT is for a chain made here: a chain that is somebody else's gets no relay");
for (const [what, file] of onChain
    ? [["the walk", walkFile], ...(caGiven ? [["the certificate of the CA (PSIBASE_CA names its folder)", path.join(caGiven, "ca.pem")]] : []), ...[PAIRS.keys.a, PAIRS.keys.b, PAIRS.names].map((name) => [`the pairs folder's ${name}`, path.join(pairs, name)])]
    : [["the walk", walkFile], ["the build's node", tools.node], ["the build's psibase", tools.psibase], ["the build's packages", tools.packages]])
    if (!fs.existsSync(file)) refuse(`${what} is not there: ${file}`);
if (onChain && (!path.basename(pairs).startsWith(PAIRS_PREFIX) || path.basename(pairs).length === PAIRS_PREFIX.length)) refuse(`the pairs folder's name does not begin with ${PAIRS_PREFIX} and go on: ${pairs}`);
/** `on-chain`: the two names, as `keys` kept them beside the private keys. Read here, printed nowhere. */
const pairNames = onChain ? Object.fromEntries(fs.readFileSync(path.join(pairs, PAIRS.names), "utf8").split("\n").map((line) => line.trim().split(" ")).filter(([who, name, ...rest]) => (who === "a" || who === "b") && /^[a-z][a-z0-9-]{0,17}$/.test(name ?? "") && rest.length === 0)) : undefined;
if (onChain && !(pairNames.a && pairNames.b)) refuse(`the pairs folder's ${PAIRS.names} does not name A and B`);

const started = Date.now();
const run = fs.mkdtempSync(RUN_PREFIX);
const dirs = { ca: path.join(run, "ca"), tls: path.join(run, "tls"), chain: path.join(run, "chain"), log: path.join(run, "log"), tmp: path.join(run, "tmp"), key: path.join(run, "key") };
for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { mode: 0o700 });
const socket = path.join(dirs.chain, "socket");
/**
 * `on-chain`: THE WALK'S WORD THAT THE KEYS ARE SPENT. The walk is told this path (KEYS_SPENT) and writes a line
 * into the file: `push` as the transaction that changes A's signing key is sent, `end` as it has run to its end. A
 * walk that came to neither writes none, and so does a walk that does not know of the file.
 */
const spentFile = path.join(dirs.log, "keys-spent");
/** The words of that file, as it stands: which of the two the walk wrote. */
const spentSaid = () => {
    let lines = [];
    try {
        lines = fs.readFileSync(spentFile, "utf8").split("\n").map((line) => line.trim());
    } catch {
        // (No file: the walk wrote no word.)
    }
    return { push: lines.includes("push"), end: lines.includes("end") };
};
// (The CA a visitor's program takes the node's certificate under: the run's own; `on-chain`, the one named, and none where none is named.)
const caPem = onChain ? (caGiven ? path.join(caGiven, "ca.pem") : undefined) : path.join(dirs.ca, "ca.pem");
console.log(`started ${new Date(started).toISOString()}; the run folder: ${run}`);

/** `node`, `tool`, `walk`: this program's own children, as it last had them. `red`: why the run is not green. `spent` (`on-chain`): the walk's word that the keys are spent, once read. */
const state = { node: undefined, nodeWhy: undefined, tool: undefined, walk: undefined, relay: undefined, red: [], kept: false, finished: false, finishing: undefined, spent: undefined };
/** `on-chain`: whether the pairs folder is to go, by the walk's word as last read. */
const keysSpent = () => !!state.spent && (state.spent.push || state.spent.end);
/** Whether a child of this program's is still there, by its own handle. */
const running = (child) => !!child && child.pid !== undefined && child.exitCode === null && child.signalCode === null;
/** Whether a process of that id is there: asked of the system with NO signal sent. */
const alive = (pid) => {
    try {
        process.kill(pid, 0);
        return true;
    } catch (e) {
        return e.code === "EPERM";
    }
};
/** A child's end, awaited for at most `ms`: whether it came. */
const ended = (child, ms) =>
    new Promise((resolve) => {
        if (!running(child)) return void resolve(true);
        const timer = setTimeout(() => resolve(false), ms);
        child.once("exit", () => {
            clearTimeout(timer);
            resolve(true);
        });
    });
/** Ends a child of this program's through its handle: asked to stop, and stopped outright if it has not ended in 20 s. */
const end = async (child) => {
    if (!running(child)) return;
    child.kill("SIGTERM");
    if (await ended(child, 20000)) return;
    child.kill("SIGKILL");
    await ended(child, 10000);
};
/** The logs, copied to KEEP: never over a file that is there. Once. (The node's log and the tools' words: the key's folder is no part of it.) */
const keep = () => {
    const to = process.env.KEEP;
    if (state.kept || !to) return;
    state.kept = true;
    const said = [];
    try {
        fs.mkdirSync(to, { recursive: true });
        const from = [path.join(dirs.chain, "node.log"), ...fs.readdirSync(dirs.log).map((name) => path.join(dirs.log, name))].filter((file) => fs.existsSync(file));
        for (const file of from) {
            try {
                fs.copyFileSync(file, path.join(to, path.basename(file)), fs.constants.COPYFILE_EXCL);
                said.push(path.basename(file));
            } catch (e) {
                said.push(`(${path.basename(file)} was not copied: ${e.code ?? e.message})`);
            }
        }
    } catch (e) {
        said.push(`(nothing could be copied: ${e.message})`);
    }
    console.log(`the logs of the run are kept in ${to}: ${said.join(", ") || "there was nothing to keep"}`);
};
/**
 * Ends the relay, where there is one: it listens no more, and every connection through it is ended at both ends. It
 * is of this process: nothing of it outlives the run.
 */
const endRelay = () => {
    const relay = state.relay;
    if (!relay) return;
    state.relay = undefined;
    relay.server.close();
    for (const side of relay.ends) side.destroy();
};
/** What is still there of this run: the node, the relay while it listens, the folder; `on-chain`, the pairs folder once the keys are spent. */
const left = () => [
    ...(running(state.node) && alive(state.node.pid) ? [`the node, pid ${state.node.pid}`] : []),
    ...(state.relay?.server.listening ? [`the relay on port ${wirePort}`] : []),
    ...(fs.existsSync(run) ? [`the run folder ${run}`] : []),
    ...(onChain && keysSpent() && fs.existsSync(pairs) ? [`the pairs folder ${pairs}`] : []),
];
/**
 * `on-chain`: THE PAIRS FOLDER GOES, once the walk has said that the keys are spent. Its two key files and its names are removed,
 * each a file by its own fixed name; then the folder, which goes only if it is empty by then. Nothing else is removed,
 * and nothing by a name read from anywhere.
 */
const emptyPairs = () => {
    for (const name of [PAIRS.keys.a, PAIRS.keys.b, PAIRS.names]) fs.rmSync(path.join(pairs, name), { force: true });
    fs.rmdirSync(pairs);
};
/**
 * THE END, once, whichever way the run went: this program's children are ended (the walk, a tool that is running, the
 * node) and the relay, where there is one, after the walk; the logs of a run that was not green are copied out, and
 * the run folder, made above, is removed, if the node is gone and the path is a folder directly under /tmp that begins
 * as every run folder's does.
 */
const finish = () =>
    (state.finishing ??= (async () => {
        await end(state.walk);
        endRelay();
        for (const child of [state.tool, state.node]) await end(child);
        if (state.red.length) keep();
        // (`on-chain`: whether the keys are spent is the walk's own word, read once the walk has ended and before its file goes with the run folder.)
        if (onChain) state.spent ??= spentSaid();
        if (onChain && keysSpent()) {
            try {
                emptyPairs();
            } catch (e) {
                state.red.push(`the pairs folder could not be removed: ${e.code ?? String(e?.message ?? e).split("\n")[0]}`);
            }
        }
        if (!running(state.node) && run.startsWith(RUN_PREFIX) && run.length > RUN_PREFIX.length && path.dirname(run) === path.dirname(RUN_PREFIX)) fs.rmSync(run, { recursive: true, force: true });
        state.finished = true;
    })());
// THE LAST LINES, on every end. (An end that did not pass through `finish`: the children are stopped outright, which
// cannot be waited for here, and what is left then is said.)
process.on("exit", () => {
    if (!state.finished) {
        state.red.push("the run ended before its own end was made");
        for (const child of [state.walk, state.tool, state.node]) if (running(child)) child.kill("SIGKILL");
        endRelay();
        try {
            keep();
        } catch {
            /* said by `keep` where it can be */
        }
    }
    for (const why of state.red) console.log(`NOT GREEN: ${why}`);
    const there = left();
    console.log(`ended ${new Date().toISOString()}, ${Math.round((Date.now() - started) / 1000)} s after its start`);
    const nothing = onChain
        ? `nothing of this run is left: no node was started here, and ${run} is removed; ${
              keysSpent()
                  ? `THE PAIRS FOLDER IS REMOVED, by the walk's word: the push that changes A's signing key was sent: ${state.spent.push ? "yes" : "no"}; the walk ran to its end: ${state.spent.end ? "yes" : "no"}`
                  : `THE PAIRS FOLDER STAYS AS IT IS (the walk said neither that the push that changes A's signing key was sent nor that it ran to its end): ${pairs}`
          }`
        : `nothing is left: the node is stopped and ${run} is removed`;
    console.log(there.length ? `LEFT BEHIND: ${there.join("; ")}` : nothing);
    if (there.length && !process.exitCode) process.exitCode = 1;
});
// A SIGNAL THIS PROGRAM CAN CATCH: a walk that is running, its own child, is passed the signal and the run goes on to
// its end from there; with none running, the end is made at once.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.on(signal, () => {
        state.red.push(`ended by ${signal}`);
        if (running(state.walk)) return void state.walk.kill(signal);
        void finish()
            .catch(() => undefined)
            .then(() => process.exit(1));
    });
// (A fault of this program's own that nothing catches: the same end.)
for (const kind of ["uncaughtException", "unhandledRejection"])
    process.on(kind, (e) => {
        state.red.push(`the run itself: ${String(e?.message ?? e).split("\n")[0]}`);
        console.log(`FAIL the run itself stopped: ${e?.stack ?? e}`);
        void finish()
            .catch(() => undefined)
            .then(() => process.exit(1));
    });

let toolsRun = 0;
/**
 * A program run to its end: an argument array, no shell. What it said goes to a file of the run folder's `log` (not
 * with `quiet`), and none of it is printed but the last lines of its complaint where it failed. Its standard output.
 */
const tool = (what, file, args, { input, quiet = false } = {}) =>
    new Promise((resolve, reject) => {
        const name = `${String(++toolsRun).padStart(2, "0")}-${path.basename(file)}-${args[0].replace(/[^a-z0-9]/gi, "")}.log`;
        const child = execFile(file, args, { maxBuffer: 1 << 26 }, (error, stdout, stderr) => {
            state.tool = undefined;
            try {
                if (!quiet) fs.writeFileSync(path.join(dirs.log, name), `${stdout}${stderr}`);
            } catch {
                /* the run folder is gone: the run is ending */
            }
            if (!error) return void resolve(stdout);
            reject(new Error(`${what} failed (${error.signal ? `ended by ${error.signal}` : `status ${error.code}`}): ${String(stderr).trim().split("\n").slice(-5).join(" | ").slice(0, 600)}`));
        });
        state.tool = child;
        // (A program that does not read what it is given ends first: that is not a failure of its own.)
        child.stdin?.on("error", () => undefined);
        child.stdin?.end(input ?? "");
    });
/** The build's psibase, over the node's socket. */
const psibase = (what, args, options) => tool(what, tools.psibase, [...args, "-a", `http://${host}/`, "--proxy", `unix:${socket}`], options);
const read = (reply, resolve) => {
    const chunks = [];
    reply.on("data", (c) => chunks.push(c));
    reply.on("end", () => resolve({ status: reply.statusCode, bytes: Buffer.concat(chunks), text: Buffer.concat(chunks).toString() }));
};
/**
 * A request over the node's own socket, which on a test node (and on no other) is its administrator's: plain http on
 * the socket, the service named by Host. A body is JSON unless its headers say otherwise.
 */
const ask = (name, target, { method = "GET", headers = {}, body } = {}) =>
    new Promise((resolve, reject) => {
        const sized = body === undefined ? {} : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) };
        const request = http.request({ socketPath: socket, path: target, method, agent: false, headers: { Host: name, ...sized, ...headers } }, (reply) => read(reply, resolve));
        request.on("error", reject);
        request.setTimeout(15000, () => request.destroy(new Error("no answer in 15 s")));
        request.end(body);
    });
/**
 * A request to the node's https port (or, with `at`, to the relay's in front of it) as a visitor's program on this
 * machine makes it, taking only a certificate under the run CA.
 */
const askPort = (name, target, headers = {}, at = port) =>
    new Promise((resolve, reject) => {
        const request = https.request({ host: "127.0.0.1", port: Number(at), servername: name, path: target, agent: false, ca: fs.readFileSync(caPem), headers: { Host: `${name}:${at}`, ...headers } }, (reply) => read(reply, resolve));
        request.on("error", reject);
        request.setTimeout(15000, () => request.destroy(new Error("no answer in 15 s")));
        request.end();
    });
/**
 * WAITS FOR WHAT IS AWAITED, never for a length of time: `look` is asked again, a quarter of a second after each "not
 * yet" (it answered nothing, or threw), until it answers; when `seconds` have passed its last words are the failure's,
 * and a node that has ended is the failure at once.
 */
const until = async (what, seconds, look) => {
    const deadline = Date.now() + seconds * 1000;
    for (let last = "not yet"; ; ) {
        if (state.node && !running(state.node)) throw new Error(`${what}: the node is gone (${state.nodeWhy ?? "it did not start"}); what it said is in its node.log, which KEEP=<folder> keeps`);
        try {
            const got = await look();
            if (got !== undefined && got !== false) return got;
        } catch (e) {
            last = String(e?.message ?? e).split("\n")[0];
        }
        if (Date.now() > deadline) throw new Error(`${what}: not in ${seconds} s (${last})`);
        await new Promise((again) => setTimeout(again, 250));
    }
};
/** The number of the chain's head block. */
const headNum = async () => {
    const reply = await ask(`transact.${host}`, "/common/tapos/head", { headers: { Accept: "application/octet-stream" } });
    if (reply.status !== 200) throw new Error(`the chain's head: ${reply.status} ${reply.text.slice(0, 120)}`);
    return readSigningHead(new Uint8Array(reply.bytes)).headNum;
};
/** Waits until the chain has made `n` more blocks than it has now. */
const blocks = async (what, n) => {
    const from = await until(`${what}: the chain's head`, 60, headNum);
    await until(`${what}: ${n} blocks after block ${from}`, 60, async () => (await headNum()) >= from + n);
};
/** One part of making the chain ready, said when it is done with how long it took. */
const stage = async (what, make) => {
    const from = Date.now();
    const said = await make();
    console.log(`chain: ${what}${said ? ` (${said})` : ""}, ${((Date.now() - from) / 1000).toFixed(1)} s`);
};

/**
 * A CA of this run's own and the node's certificate under it, by openssl, THE DIGEST NAMED in every signature (an
 * openssl that is left to choose may sign with SHA-1, which Node refuses). What the node presents is its certificate
 * AND the CA's after it: the walk's browser trusts the CA by its key, which it finds in what the node sends.
 */
const certificates = async () => {
    const caKey = path.join(dirs.ca, "ca.key");
    const caCnf = path.join(dirs.ca, "ca.cnf");
    fs.writeFileSync(caCnf, "[req]\ndistinguished_name = dn\nprompt = no\nx509_extensions = v3_ca\n[dn]\nCN = key-account walk, the CA of one run\n[v3_ca]\nbasicConstraints = critical, CA:TRUE, pathlen:0\nkeyUsage = critical, keyCertSign\nsubjectKeyIdentifier = hash\n");
    await tool("the run CA's key", "openssl", ["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", caKey]);
    fs.chmodSync(caKey, 0o600);
    await tool("the run CA's certificate", "openssl", ["req", "-x509", "-new", "-sha256", "-key", caKey, "-days", "2", "-config", caCnf, "-out", caPem]);
    const [key, cnf, csr, leaf, cert] = ["tls.key", "tls.cnf", "tls.csr", "tls.leaf.pem", "tls.pem"].map((name) => path.join(dirs.tls, name));
    fs.writeFileSync(cnf, `[req]\ndistinguished_name = dn\nprompt = no\n[dn]\nCN = ${host}\n[v3_leaf]\nbasicConstraints = critical, CA:FALSE\nkeyUsage = critical, digitalSignature\nextendedKeyUsage = serverAuth\nsubjectAltName = DNS:${host}, DNS:*.${host}\nauthorityKeyIdentifier = keyid\n`);
    await tool("the key of the node's certificate", "openssl", ["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", key]);
    fs.chmodSync(key, 0o600);
    await tool("the request for the node's certificate", "openssl", ["req", "-new", "-sha256", "-key", key, "-config", cnf, "-out", csr]);
    await tool("the node's certificate", "openssl", ["x509", "-req", "-sha256", "-in", csr, "-CA", caPem, "-CAkey", caKey, "-CAserial", path.join(dirs.tls, "tls.srl"), "-CAcreateserial", "-days", "2", "-extfile", cnf, "-extensions", "v3_leaf", "-out", leaf]);
    fs.writeFileSync(cert, fs.readFileSync(leaf, "utf8") + fs.readFileSync(caPem, "utf8"));
    return { cert, key };
};
/** The node, started as this program's own child: a test node, its https port on this machine only, its socket, no admin password. */
const startNode = async (tls) => {
    const out = fs.openSync(path.join(dirs.chain, "node.log"), "a");
    const env = { ...process.env, PSINODE_RS_PREFIX: build };
    delete env.PSIBASE_ADMIN_ENROLL_PASSWORD;
    state.node = spawn(tools.node, [dirs.chain, "--producer", "prod", "--host", host, "--listen", `https://127.0.0.1:${port}`, "--listen", socket, "--tls-cert", tls.cert, "--tls-key", tls.key, "--insecure-test-mode"], { stdio: ["ignore", out, out], env });
    fs.closeSync(out);
    state.node.on("error", (e) => (state.nodeWhy = `it could not be started: ${e.message}`));
    state.node.on("exit", (code, signal) => (state.nodeWhy = signal ? `it was ended by ${signal}` : `it ended with status ${code}`));
    await until("the node's socket", 60, () => fs.existsSync(socket));
    await until("the node's answer on its socket", 60, async () => {
        const reply = await ask(`x-admin.${host}`, "/native/admin/status");
        if (reply.status !== 200) throw new Error(`x-admin's /native/admin/status: ${reply.status}`);
        return true;
    });
    return `pid ${state.node.pid}, https://${host}:${port}`;
};
/**
 * THE WIRE'S DELAY: the relay, of this process, on this machine's own address. Each connection the browser makes to
 * it gets one of its own to the node's https port. What the browser sends goes on to the node as it comes; what the
 * node sends is passed on to the browser WIRE_MS after it came, in the order it came, and the end of the node's side
 * after it. Nothing of the bytes is read and nothing is changed: they are TLS between the browser and the node.
 */
const startRelay = () =>
    new Promise((resolve, reject) => {
        const ends = new Set();
        const server = net.createServer({ allowHalfOpen: true }, (near) => {
            const far = net.connect({ host: "127.0.0.1", port: Number(port), allowHalfOpen: true });
            for (const side of [near, far]) {
                ends.add(side);
                side.on("close", () => ends.delete(side));
            }
            // What the node sent, each with the time it is due at the browser: passed on one by one, in that order.
            const due = [];
            let passing = false;
            const pass = () => {
                const next = due[0];
                if (!next) return void (passing = false);
                passing = true;
                setTimeout(() => {
                    due.shift();
                    if (!near.destroyed) next.make();
                    pass();
                }, Math.max(0, next.at - Date.now()));
            };
            const later = (make) => {
                due.push({ at: Date.now() + WIRE_MS, make });
                if (!passing) pass();
            };
            near.on("data", (bytes) => void (far.destroyed || far.write(bytes)));
            near.on("end", () => void (far.destroyed || far.end()));
            far.on("data", (bytes) => later(() => near.write(bytes)));
            far.on("end", () => later(() => near.end()));
            // A connection that broke at one end is ended at the other; the node's breaking reaches the browser as late
            // as its bytes do.
            near.on("error", () => far.destroy());
            near.on("close", () => far.destroy());
            far.on("error", () => later(() => near.destroy()));
            far.on("close", () => later(() => near.end()));
        });
        server.once("error", reject);
        server.listen(Number(wirePort), "127.0.0.1", () => {
            server.on("error", (e) => void state.red.push(`the relay: ${e.message}`));
            state.relay = { server, ends };
            resolve();
        });
    });
/**
 * THE ONE ACCOUNT, held by a key made here. The key is made by the build's psibase into a file only its owner reads;
 * its public half, which that psibase prints from the file, is what the account is created with, as its owner key
 * and its active key; the private half is read by nothing here. The account is there for a walk once auth-sig's own
 * query names it: that is awaited.
 */
const makeAccount = async (account, keyFile, publicName = "account.pub") => {
    await tool("the account's key", tools.psibase, ["key", "generate", "-o", keyFile], { quiet: true });
    const publicFile = path.join(dirs.key, publicName);
    fs.writeFileSync(publicFile, await tool("the public half of the account's key", tools.psibase, ["key", "show", keyFile], { quiet: true }));
    await psibase("creating the account", ["create", "-k", publicFile, account]);
    await until("the account's key record on the chain", 60, async () => {
        const reply = await ask(`auth-sig.${host}`, "/graphql", { method: "POST", headers: { "Content-Type": "application/graphql" }, body: `{ account(name: ${JSON.stringify(account)}) { state } }` });
        if (reply.status !== 200) throw new Error(`auth-sig's /graphql: ${reply.status} ${reply.text.slice(0, 120)}`);
        return JSON.parse(reply.text).data?.account ? true : undefined;
    });
};

/** The walk's status: undefined while it has not ended with one. `ready`: the chain was made ready and the walk was started on it. */
let status;
let ready = false;
/** A chain of this program's own, made ready: the port the walk is given, and what the walk is told. */
const chainMadeHere = async () => {
    let tls;
    await stage("a CA of this run and the node's certificate under it, SHA-256 named", async () => void (tls = await certificates()));
    await stage("the node, a test node and this program's own child", () => startNode(tls));
    await stage("booted with DevDefault, and two blocks made after it", async () => {
        await psibase("the boot", ["boot", "-p", "prod", "--package-source", tools.packages, "DevDefault"]);
        await blocks("after the boot", 2);
    });
    const account = readableName("ka1");
    const keyFile = path.join(dirs.key, "account.key");
    await stage("one account made by the build's psibase, held by a key made here", () => makeAccount(account, keyFile));
    // (A SECOND ACCOUNT, where one is asked for: made the same way, held by a key of its own in the same folder.)
    const second = process.env.SECOND === "1" ? { account: readableName("kb1"), keyFile: path.join(dirs.key, "second.key") } : undefined;
    if (second) await stage("a second account made the same way, held by a key of its own", () => makeAccount(second.account, second.keyFile, "second.pub"));
    // (Asked as a visitor would, through the port, with what a browser sends: what the node presents there is taken by
    // Node under the run CA. The chain's head is asked for, and its status alone is read.)
    await stage("the https port answers a visitor with a certificate under the run CA", async () => {
        const reply = await askPort(`transact.${host}`, "/common/tapos/head", { Accept: "application/octet-stream", "Accept-Encoding": "br" });
        if (reply.status !== 200) throw new Error(`https://transact.${host}:${port}/common/tapos/head: ${reply.status}`);
    });
    // (With the gate on, a signed-out visit to an app is sent to the sign-in page, as it is on a deployment. A test node
    // has the gate off until it is told, and GATE=off leaves it so. What the node goes by is read back either way.)
    const gateOn = process.env.GATE !== "off";
    await stage(`the identity gate ${gateOn ? "on" : "left off"}, as the node says it`, async () => {
        const gate = `x-http.${host}`;
        if (gateOn) {
            const put = await ask(gate, "/identity_gate", { method: "PUT", body: JSON.stringify({ required: true }) });
            if (put.status < 200 || put.status > 299) throw new Error(`x-http's /identity_gate was not taken: ${put.status} ${put.text.slice(0, 200)}`);
        }
        const got = await ask(gate, "/identity_gate");
        if (got.status !== 200 || JSON.parse(got.text).required !== gateOn) throw new Error(`x-http's /identity_gate says: ${got.status} ${got.text.slice(0, 200)}`);
    });
    // THE WIRE'S DELAY, where it is asked for: the relay, and a visitor's request through it as the walk's browser
    // makes them. The walk is then given the relay's port, so that every address it asks for goes through it.
    if (wirePort !== undefined) {
        await stage(
            `a relay on this machine's port ${wirePort}, in front of the node's ${port}: what the browser sends goes on at once, what the node sends is passed on ${WIRE_MS} ms later, in order (TLS as the two ends make it: nothing read, nothing changed). It stands for a network's answer leg, and its ${WIRE_MS} ms are the one fixed time of the run: a model, and no wait for a condition`,
            startRelay,
        );
        await stage("the relay's port answers a visitor as the node's own does", async () => {
            const from = Date.now();
            const reply = await askPort(`transact.${host}`, "/common/tapos/head", { Accept: "application/octet-stream", "Accept-Encoding": "br" }, wirePort);
            if (reply.status !== 200) throw new Error(`https://transact.${host}:${wirePort}/common/tapos/head, through the relay: ${reply.status}`);
            return `its answer came ${Date.now() - from} ms after it was asked for`;
        });
    }
    console.log(`chain: ready ${Math.round((Date.now() - started) / 1000)} s after the start (a test node, booted by the build's psibase; ${second ? "two accounts, each" : "one account"} held by a key file; the gate ${gateOn ? "on" : "off"}${wirePort !== undefined ? `; the relay in front of it` : ""})`);
    return { walkPort: wirePort ?? port, env: { ...process.env, PSIBASE_HOST: host, PSIBASE: tools.psibase, CHAIN_DIR: dirs.chain, PSIBASE_CA: dirs.ca, NODE_EXTRA_CA_CERTS: caPem, TMPDIR: dirs.tmp, KEY_ACCOUNT: account, KEY_FILE: keyFile, ...(second ? { KEY_ACCOUNT_B: second.account, KEY_FILE_B: second.keyFile } : {}) } };
};
/**
 * `on-chain`: NO CHAIN IS MADE. The port given is the walk's, and the walk is told the network's name, the CA's
 * folder, and the two accounts of the pairs folder with the file of each one's private key. Nothing of a chain made
 * here is told to it, there being none.
 */
const chainOfAnother = () => {
    console.log(`chain: none is made here. The walk goes to a chain that runs already, at the https port given, as the two accounts of the pairs folder; this program starts no node and asks that chain nothing. ${caGiven ? "The chain's certificate is taken under the CA named (PSIBASE_CA)" : "NO CA IS NAMED (PSIBASE_CA): the walk's browser takes the chain's certificate as the machine's own trust does, and no certificate is read here"}`);
    const env = { ...process.env, PSIBASE_HOST: host, TMPDIR: dirs.tmp, KEY_ACCOUNT: pairNames.a, KEY_FILE: path.join(pairs, PAIRS.keys.a), KEY_ACCOUNT_B: pairNames.b, KEY_FILE_B: path.join(pairs, PAIRS.keys.b), KEYS_SPENT: spentFile };
    delete env.PSIBASE;
    delete env.CHAIN_DIR;
    // (A CA named is told to the walk; where none is, nothing of a CA that this program's own environment held is.)
    delete env.PSIBASE_CA;
    delete env.NODE_EXTRA_CA_CERTS;
    if (caGiven) Object.assign(env, { PSIBASE_CA: caGiven, NODE_EXTRA_CA_CERTS: caPem });
    return { walkPort: port, env };
};
try {
    const { walkPort, env } = onChain ? chainOfAnother() : await chainMadeHere();
    console.log(`the walk on that chain: node ${path.basename(walkFile)} ${walkPort}\n`);
    ready = true;
    const walked = await new Promise((resolve) => {
        state.walk = spawn(process.execPath, [...process.execArgv, walkFile, String(walkPort)], { stdio: "inherit", env });
        state.walk.on("error", (e) => resolve({ why: `it could not be started: ${e.message}` }));
        state.walk.on("exit", (code, signal) => resolve(signal ? { why: `it was ended by ${signal}` } : { code, why: code === 0 ? undefined : `it ended with status ${code}` }));
    });
    state.walk = undefined;
    status = walked.code;
    if (walked.why) state.red.push(`the walk on the chain: ${walked.why}`);
} catch (e) {
    state.red.push(`${ready ? "the walk on the chain could not be run" : "the chain was not made ready, and no walk was run on it"}: ${String(e?.message ?? e).split("\n")[0]}`);
}
await finish().catch((e) => state.red.push(`the end itself: ${String(e?.message ?? e).split("\n")[0]}`));
// (The walk's status; 1 where it has none, and where it passed but the run is not green or something is left.)
process.exit(state.red.length === 0 && left().length === 0 ? (status ?? 1) : status || 1);

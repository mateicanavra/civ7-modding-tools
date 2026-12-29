# Replay the Habitat discovery probes

The first three experiments belong to [Session 01](habitat-migration-discovery.md).
The [managed CLI comparison](#compare-managed-cli-discovery) uses the later
workspace stack. These are experiments, not product code or an upgrade
script. Use isolated fixtures or disposable worktrees.
Never point these probes at a live game, existing checkout or shared hook
configuration. Keep the tools and versions in the analysis fixed for comparison.

## Read through Studio

Use separate copies of `f56f6f5dc` with the official resource gitlink
`9f6b93e129d4` available. Use Bun 1.3.14, disable Nx Cloud and the Nx daemon,
set `HUSKY=0`, and run `bun install --frozen-lockfile --ignore-scripts`.
Run the original before upgrading the other copy. For the second, select
the exact CLI via Nx and install as in the discovery record. Do not apply
the preset. Repeat the read a third time on the checks-only fixture at
`834722a95` with Nx 24.1.1 after the eight project overrides and root
boundary repair. Use Node 22.22.0 for the original host build and 24.19.0
for the trials. These are before/after observations, not a benchmark.
For API verification, use the real pinned submodule layout: a clone with
an embedded Git directory introduces extra files in the snapshot walk.

Run `nx run control-studio-server:build --skip-nx-cache`. In that worktree
only, use the following as `apps/mapgen-studio/discovery-status.ts`, followed
by the two unchanged fixture functions `playableStatusFixture` and `probe`
from [handler.test.ts](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/test/handler.test.ts)
(lines 1629-1702 on the pinned revision). Run
`bun --no-env-file apps/mapgen-studio/discovery-status.ts` from the root.
This is a transpile-only harness; it supplies the browser origin, not a DOM.
The unused app ports are deliberately inert. Each request must yield one
HTTP result. Compare the four records and the peer counts before the
fixture forcibly closes any remaining sockets. Delete the probe afterwards.

```ts
import { createServer } from "node:net";
import { once } from "node:events";
import { encodeCiv7TunerRequest, parseCiv7TunerFrame } from "@civ7/direct-control";
import { createStudioRpcHandler } from "@civ7/studio-server";
import { safe, isDefinedError, ORPCError } from "@orpc/client";
import { orpcClient } from "./src/lib/orpc";

const host = "127.0.0.1";
let mode = "";
let opened = 0, ended = 0, closed = 0;
const sockets = new Set();
const tuner = createServer(socket => {
  opened++;
  sockets.add(socket);
  socket.on("end", () => ended++);
  socket.on("close", () => { closed++; sockets.delete(socket); });
  let bytes = Buffer.alloc(0);
  socket.on("data", chunk => {
    bytes = Buffer.concat([bytes, chunk]);
    for (;;) {
      const packet = parseCiv7TunerFrame(bytes);
      if (!packet) return;
      bytes = bytes.subarray(packet.bytesRead);
      const msg = packet.frame.parts.join("\0");
      const response = playableStatusTunerResponse(msg);
      socket.write(encodeCiv7TunerRequest(packet.frame.listenerId, response.join("\0")));
    }
  });
});
tuner.listen(0,host);
await once(tuner, "listening");
Object.assign(process.env, { CIV7_TUNER_HOSTS: host, CIV7_TUNER_HOST: host, CIV7_TUNER_PORT: String(tuner.address().port) });
const unexpected = async () => { throw new Error("unexpected port"); };
const handler = createStudioRpcHandler({
  viteCommand:"serve", loadSetupCatalog: unexpected, recipeDagService:{ getRecipeDag: unexpected },
  civ7Control: { directControl:{}, directLifecycle:{}, timeoutMs: 1000 }, operationRuntime:{}
});
const http = [];
const rpc = Bun.serve({hostname:host,port:0, async fetch(req) {
  const { response } = await handler.handle(req,{ prefix:"/rpc" });
  http.push([new URL(req.url).pathname, response?.status]);
  return response ?? new Response(null,{status:404});
}});
globalThis.window = {location:{origin:rpc.url.origin}};
try {
  for (mode of ["ready","wrong-game","shell","unavailable"]) {
    const before = performance.now();
    const {error,data} = await safe(orpcClient.civ7.status({}));
    const ms = +(performance.now()-before).toFixed(2);
    console.log(JSON.stringify({ mode, ms, http: http.splice(0), opened, ended, closed,
      result:error ? {orpc:error instanceof ORPCError,defined:isDefinedError(error),code:error.code,status:error.status,keys:Object.keys(error.data ?? {})}
      : {ok:data.ok,readiness:data.status.readiness,playable:data.status.playable,hash:data.status.appUi.snapshot.game.hash.value}
    }));
  }
} finally {
  await rpc.stop(true);
  const before=performance.now();
  await handler.dispose();
  const disposed=performance.now();
  for(let i=0;i<100 && sockets.size;i++) await Bun.sleep(5);
  console.log(JSON.stringify({opened,ended,closed,disposeMs:+(disposed-before).toFixed(2),peerCheckMs:+(performance.now()-before).toFixed(2)}));
  for (const socket of sockets) socket.destroy();
  tuner.close();
}

// Same probe shape as packages/studio-server/test/handler.test.ts.
function playableStatusTunerResponse(message: string): ReadonlyArray<string> {
  if (message === "LSQ:") return ["65535", "App UI", "1", "Tuner"];
  if (message.includes("network: {")) {
    if (mode === "unavailable") return ["invalid-json"];
    const snapshot = playableStatusFixture().appUi.snapshot;
    if (mode === "wrong-game") snapshot.game.hash = probe(123456789);
    if (mode === "shell") {
      snapshot.ui.inGame = probe(false);
      snapshot.ui.inShell = probe(true);
      snapshot.game.turn = -1;
    }
    return [JSON.stringify(snapshot)];
  }
  if (message.includes("snapshot.ready")) {
    return [
      JSON.stringify({
        evalOk: 2,
        ready: mode !== "shell",
        globals: {
          Game: "object",
          Autoplay: "object",
          GameplayMap: "object",
          Players: "object",
          Network: "object",
        },
        turn: probe(12),
        turnDate: probe("4000 BCE"),
        width: probe(mode === "shell" ? 0 : 84),
        height: probe(54),
        aliveIds: probe([0]),
        aliveHumanIds: probe([0]),
        autoplayActive: probe(false),
      }),
    ];
  }
  return ["null"];
}
```

For the separate baseline type probe, use a temporary consumer in the
same app directory with TypeScript 6.0.3, `--ignoreConfig --strict --noEmit
--skipLibCheck --module esnext --moduleResolution bundler --target es2022`.
Check the result of `await safe(orpcClient.civ7.status({}))`. With
`isDefinedError(error)`, assign the code to the literal
`"CIV7_STATUS_UNAVAILABLE"` and expect a type error assigning it to
`"WRONG_TARGET"`. In the success case check that `data.ok` is boolean
and expect a type error assigning `data.status.readiness` to string.

## Distinguish an in-process service from transport

In a separate candidate fixture with Grit installed, generate the default
service. A generator may install packages: inspect the trusted hooks,
disable Husky and use an isolated checkout. Do not run full preset init.

```sh
nx generate @habitat-ai/cli:service --name=realm-probe --directory=services/realm-probe --module=identity --operation=ping --no-interactive
node node_modules/@getgrit/cli/install.js
bun habitat check --owner realm-probe --json
nx run-many -t typecheck build -p realm-probe --skip-nx-cache
```

In `services/realm-probe` run this as a Node 24 ES module with
`esbuild@0.28.1` resolvable from the fixture (the discovery used the
existing Bun isolated installation). No platform shims or externals.

```js
import { buildSync } from "../../node_modules/.bun/esbuild@0.28.1/node_modules/esbuild/lib/main.js";
import vm from "node:vm";
for (const contents of [
  'import {createClient} from "realm-probe/client";globalThis.p=createClient({deps:{identity:{}},scope:{},config:{}}).identity.ping({})',
  'import {contract} from "realm-probe/client";globalThis.p=Object.keys(contract)',
]) {
  const result = buildSync({
    stdin: { contents, resolveDir: process.cwd() }, bundle: true,
    platform: "browser", format: "iife", metafile: true, write: false
  });
  const bundle = result.outputFiles[0];
  const out = Object.values(result.metafile.outputs)[0];
  console.log(bundle.contents.length, out.imports, Object.entries(out.inputs)
    .filter(([p, v]) => v.bytesInOutput > 0 &&
      (p.includes("router/ping") || p.includes("hash.mjs"))));
  for (const context of [{}, { TextEncoder }]) {
    try {
      vm.runInNewContext(bundle.text, context);
      console.log(await context.p);
    } catch (e) { console.log(e.message); }
  }
}
```

### Historical negative comparison only

The proposed supplemental client was rejected. Stop above for the native
local client probe. The following reproduces why a passing lineage check
alone cannot establish that an extra public API is warranted. Never add
this helper to a product service.

Keep the generated local factory. For the second case add the direct
dependency `@orpc/client@2.0.0-beta.54` to the fixture service and add this
alongside the generated factory in `src/client.ts`:

```ts
import { createORPCClient, type ClientLink, type InferClientContext } from "@orpc/client";

export function bindClient(link: ClientLink<InferClientContext<Client>>): Client {
  return createORPCClient<Client>(link);
}
```

Reinstall and rerun owner checks, typecheck and build. On the host import
`bindClient` from the built package. Supply a recording link whose async
`call(path, input)` accepts only `["identity","ping"]`, serializes the input,
invokes the local factory's ping inside the VM and serializes the result
back. Check one dispatch per call and result `{}`. Reject a request with an extra
field. A thrown JS error crossing the VM directly is not a wire error test.
For the negative control, rename the local factory to `createLocalClient`
and the linked one to `createClient`, adjust the two imports/calls and
repeat. Do not change the generated contract or the policy.

## Check the graph independently of build failures

Compare the graph from `nx run-many -t check --graph=.nx/cache/checks.json`
with the same graph in the other worktree. Use `tasks.tasks` keys and
`tasks.dependencies`, not just the printed number of tasks. In particular:

```js
const { tasks } = require("./.nx/cache/checks.json");
const deps = tasks.dependencies["habitat:check"];
console.log(deps, deps.some(({ id }) => id === "habitat:lint"));
```

To reproduce the **diagnostic only** against 0.28.2, the following isolated
Node module exercises the installed verifier with serialized graph data.
This is a private, version-specific test interface. Never use it in CI,
as an approval or instead of the real caller. The fixture uses its own
empty scratch directory and does not publish a verification receipt.

```js
import verify from "./node_modules/@habitat-ai/cli/dist/executors/verify-checks.js";
import fs from "node:fs";
const read = p => JSON.parse(fs.readFileSync(p, "utf8"));
const { graph, tasks } = read(".nx/cache/checks.json");
for (const drop of [false, true]) {
  const taskGraph = structuredClone(tasks);
  const edges = taskGraph.dependencies;
  if (drop) edges["mapgen-studio:check"] = edges["mapgen-studio:check"]
    .filter(edge => edge.id !== "mapgen-studio:check:policy");
  const dir = fs.mkdtempSync(".nx/cache/fixture-");
  process.env.HABITAT_WORKSPACE_CHECK_DIR = dir;
  try {
    console.log(await verify({}, {
      root: process.cwd(), projectGraph: graph, taskGraph,
      nxJsonConfiguration: read("nx.json")
    }));
  } finally {
    delete process.env.HABITAT_WORKSPACE_CHECK_DIR;
    fs.rmSync(dir, { recursive: true });
  }
}
```

Only the complete Nx 24 graph is expected to pass the first case. The
second must name Studio's missing policy edge. A real upgrade still needs
the installed wrapper and a clean, uncached execution of the whole graph.

## Compare managed CLI discovery

Use this only to [qualify the managed host](workspace-qualification.md#managed-cli-qualification).
It reads **trusted built command modules** and keeps their real parser definitions.
It never calls a Civ command body. Effects report which command was admitted.
The five topic packages in the temporary host contain only help metadata.
There is one command table, derived by Habitat.

Open a disposable shell. Start at the Civ workspace root on the qualification stack. Use the Bun
version pinned by the project and the CLI/SDK pair under test. Keep the
existing source-to-manifest check as an independent control. Do not run
a real deploy or publish from this fixture.

```bash
bunx --no-install nx run civ7-cli:test
export CIV_SOURCE="$PWD"
export BUN_BIN="$(bun -e 'console.log(process.execPath)')"
mkdir -p .scratch
mktemp -d "$CIV_SOURCE/.scratch/cli-proof.XXXXXXXX"
```

In the new empty directory, create the three files below. Use a temporary
home for all probes. Keep the real Bun path to avoid package-manager
shims attempting an install in the empty home.

### setup.mjs

```js
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const src = process.env.CIV_SOURCE;
const from = dir => createRequire(join(dir, "package.json"));
const read = from(src);
const host = createRequire(read.resolve("@habitat-ai/cli/package.json"));
const app = read("./apps/cli/package.json");
const pkg = { name: app.name, version: app.version, description: app.description, private: true,
  type: "module", dependencies: { ...app.dependencies }, oclif: { ...app.oclif,
    commands: { strategy: "explicit", target: "./cli.js", identifier: "COMMANDS" },
    hooks: { finally: { target: "./cli.js", identifier: "FINALLY_HOOK" } },
  },
};
const save = (path, val) => writeFileSync(path, JSON.stringify(val), { flag: "wx" });
const version = host("@habitat-ai/cli/package.json").version;
assert.equal(host("@habitat-ai/sdk/package.json").version, version);
console.log("Habitat pair:", version);
for (const name of app.oclif.plugins) {
  const target = join("node_modules", name);
  mkdirSync(dirname(target), { recursive: true });
  if (name === "@oclif/plugin-help") {
    symlinkSync(dirname(from(join(src, "apps/cli")).resolve(name + "/package.json")), target, "dir");
  } else {
    const real = read("./plugins/cli/topics/" + name.slice("@civ7/cli-".length) + "/package.json");
    assert.equal(real.name, name);
    mkdirSync(target);
    save(join(target, "package.json"), { name, version: real.version, oclif: { topics: real.oclif.topics } });
  }
}
save("package.json", pkg);
```

### cli.js

```js
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { appendFileSync } from "node:fs";

const src = process.env.CIV_SOURCE;
const root = process.cwd();
const from = dir => createRequire(join(dir, "package.json"));
const workspace = from(src);
const habitat = createRequire(workspace.resolve("@habitat-ai/cli/package.json"));
const { createOclifSourceBundle, createOclifHost, FINALLY_HOOK } = habitat("@habitat-ai/cli/host");
const { defineApp, defineProcessCatalog, defineEntrypoint, startApp } = habitat("@habitat-ai/sdk/app");
const { defineRuntimeProfile } = habitat("@habitat-ai/sdk/runtime/profiles");
const { deriveRuntimeArtifacts } = habitat("@habitat-ai/sdk/runtime/derivation");
const { defineCliTopicPlugin } = habitat("@habitat-ai/sdk/plugins/cli");
const { createOclifCommand } = habitat("@habitat-ai/sdk/plugins/cli/oclif");
const { Effect } = habitat("effect");
const { Config, settings } = habitat("@oclif/core");
const expected = new Map();
const note = key => appendFileSync(join(root, "events"), key + "\n");
const topics = ["data", "docs", "game", "git-mod", "mapgen"].map(capability => {
  const dir = join(src, "plugins/cli/topics", capability);
  const manifest = from(dir)("./oclif.manifest.json");
  const commands = Object.values(manifest.commands).map(row => {
    const { id } = row;
    assert(!expected.has(id));
    const command = from(dir)(join(dir, ...row.relativePath)).default;
    expected.set(id, { capability, row });
    const metadata = Object.fromEntries([
      "aliases", "hiddenAliases", "description", "summary", "examples", "usage", "hidden", "strict",
      "enableJsonFlag"
    ].map(key => [key, command[key]]));
    return createOclifCommand({
      id, ...metadata, args: command.args ?? {}, flags: command.flags ?? {},
      effect: ({ args, flags }) => Effect.scoped(Effect.gen(function*() {
        yield* Effect.acquireRelease(Effect.sync(() => note(id)), () => Effect.sync(() => note("release")));
        if (process.env.PROBE_FAIL === '1') return yield* Effect.die(new Error("inert failure"));
        if (process.env.PROBE_HOLD === '1') return yield* Effect.sleep("30 seconds");
        return { id, args, flags };
      })),
      present: (value, cli) => {
        note("present");
        cli.log(JSON.stringify({ via: "presenter", value }));
      },
    });
  });
  return defineCliTopicPlugin({ capability, commands, services: {} });
});
const harnessId = "civ7.oclif";
const profile = defineRuntimeProfile({ id: "local", providers: [], configSources: [], harnesses: [harnessId] });
const catalog = defineProcessCatalog({ cli: { id: "cli", roles: ["cli"], harness: harnessId } });
const app = defineApp({ id: "civ7", plugins: topics.filter(p => p.capability !== process.env.PROBE_OMIT) });
const entrypoint = defineEntrypoint({
  id: "civ7.cli", app, profile, process: catalog.cli,
  identity: { app: app.id, process: "cli", entrypoint: "civ7.cli", deployment: "local", source: "cli" },
});
const artifacts = deriveRuntimeArtifacts({ entrypoint, profileId: profile.id });
const sourceBundle = createOclifSourceBundle(artifacts);
export const COMMANDS = process.env.PROBE_MISMATCH
  ? Object.fromEntries(Object.entries(sourceBundle.COMMANDS).filter(([id]) => id !== "docs:serve"))
  : sourceBundle.COMMANDS;
export { FINALLY_HOOK };

export async function compare() {
  const opts = { userPlugins: false, devPlugins: false };
  const before = await Config.load({ root: join(src, "apps/cli"), ...opts });
  const after = await Config.load({ root, ...opts });
  const owners = new Map(artifacts.graph.plugins.map(p => [p.ownerId, p.capability]));
  assert.equal(expected.size, 96);
  assert.equal(owners.size, 5);
  assert.deepEqual([...before.commandIDs].sort(), [...after.commandIDs].sort());
  assert.equal(after.commandIDs.length, 122);
  assert.equal(sourceBundle.entries.length, expected.size);
  const { Help } = habitat("@oclif/core");
  async function render(config, id) {
    const help = new Help(config);
    const lines = [];
    help.log = (...args) => lines.push(args.join(" "));
    await help.showHelp(id ? id.split(":") : []);
    return lines.join("\n");
  }
  const changedHelp = [], changedMetadata = [];
  const fields = ["args", "flags", "strict", "description", "summary", "usage",
    "examples", "hidden", "aliases", "hiddenAliases", "enableJsonFlag"];
  const metadata = cmd => JSON.parse(JSON.stringify(fields.map(k => cmd[k])));
  const names = new Set(["", ...before.commandIDs, ...before.topics.map(t => t.name)]);
  for (const name of names) {
    if (await render(before, name) !== await render(after, name)) changedHelp.push(name);
    const a = before.findCommand(name);
    if (!a) continue;
    const b = after.findCommand(name);
    try { assert.deepEqual(metadata(a), metadata(b)); }
    catch { changedMetadata.push(name); }
  }
  const drift = { extraJson: [], lostJson: [], missingNative: [] };
  for (const { capability } of topics) {
    const dir = join(src, "plugins/cli/topics", capability);
    const labels = from(dir)("./package.json").oclif.topics;
    for (const [name, topic] of Object.entries(labels)) {
      assert.equal(after.findTopic(name)?.description, topic.description);
    }
  }
  for (const { ref } of sourceBundle.entries) {
    const id = ref.commandId;
    const { capability, row } = expected.get(id);
    assert.equal(owners.get(ref.ownerId), capability);
    for (const name of [id, ...row.aliases, ...row.hiddenAliases]) {
      const selected = after.findCommand(name);
      assert.equal(await selected.load(), COMMANDS[id]);
      assert.equal(!!selected.hidden, !!before.findCommand(name).hidden);
    }
    const current = after.findCommand(id);
    if (!row.flags.json && current.flags.json) drift.extraJson.push(id);
    if (row.flags.json && !current.flags.json) drift.lostJson.push(id);
    if (!!row.enableJsonFlag !== !!current.enableJsonFlag) drift.missingNative.push(id);
    const ordinary = flags => Object.keys(flags).filter(k => k !== "json").sort();
    assert.deepEqual(ordinary(current.flags), ordinary(row.flags));
  }
  console.log(JSON.stringify({ ...drift, changedHelp, changedMetadata }));
  if (changedHelp.length || changedMetadata.length) process.exitCode = 1;
  if (Object.values(drift).some(ids => ids.length)) process.exitCode = 1;
}

export async function run() {
  settings.enableAutoTranspile = false;
  const host = createOclifHost({ root, harnessId, sourceBundle });
  return host[process.env.PROBE_READER === "1" ? "run" : "execute"](() => {
    note("start");
    return startApp(entrypoint, {
      sources: { appRoot: root }, integrations: [host.integration],
      finalization: { policy: "waitForNativeStop", deadlineMs: 1000 },
    });
  });
}
```

### entry.js

```js
import { compare, run } from "./cli.js";
if (process.argv[2] === "compare") await compare();
else {
  const result = await run();
  if (process.env.PROBE_READER === "1") console.error("reader", JSON.stringify(result));
}
```

### Acceptance

```bash
export HOME="$PWD/home"
mkdir -p "$HOME"
export XDG_CONFIG_HOME="$HOME" XDG_DATA_HOME="$HOME" XDG_CACHE_HOME="$HOME"
export CI=1 NO_COLOR=1
"$BUN_BIN" setup.mjs
"$BUN_BIN" entry.js compare
PROBE_OMIT=docs "$BUN_BIN" entry.js compare
PROBE_MISMATCH=1 "$BUN_BIN" entry.js docs serve --no-open
"$BUN_BIN" entry.js --help
"$BUN_BIN" entry.js mod manage deploy -i absent -m dummy --json
"$BUN_BIN" entry.js mod git status --json
"$BUN_BIN" entry.js link list --json
PROBE_READER=1 "$BUN_BIN" entry.js link list --json
"$BUN_BIN" entry.js game play notifications --json
PROBE_FAIL=1 "$BUN_BIN" entry.js docs serve --no-open
"$BUN_BIN" entry.js docs serve --no-open
```

Run one command at a time. The `events` file is append-only in the fixture.
Compare the new lines after each call. No file means no invocation yet.

| Case | Required evidence |
| --- | --- |
| Compare | Exit 0, empty differences. The 0.34.0 negative control exits 1 with 28 extra flags and four missing native modes. Inspect the supported descriptor metadata again on a new release. |
| Omit Docs | Comparison fails even though the host can derive a smaller bundle. Removing the variable restores the earlier result. |
| Mismatch | With all five topics selected, omitting a discovery entry fails before startup. |
| Help | No start or invocation. Compare with the production launcher's help, not just the number of commands. |
| Deploy with undeclared flag | Exit 2 before start. An inert deployment receipt means the real host would have admitted the operation. |
| Status without a slug | Exit 2 with a native JSON error on stdout. No effect or presentation. |
| Native list | One JSON object with the command ID, not the presenter marker. In reader mode only the fixture writes the return value to stderr. |
| Notifications alias | One presenter object. Select `game:play:notifications:list` once with `json: true`. |
| Forced failure, then repair | Release once, no presentation on failure. The repaired run selects `docs:serve`, releases once and presents once. |

**Compare call sites too.** A manifest cannot show that a body passed a
partial parser definition. In the comparison loop, instantiate each old
and new class with its own config. Invoke only `parse`, never `run`.
On the old side supply the options the body passes, including inherited
arguments. On the new side pass the generated class. Compare parsed
arguments, flags and failure codes and messages for four vectors:

1. Required arguments and flags only. Use a real empty directory for
   diagnostic run paths and the first allowed value for each choice.
2. That input plus `--json`.
3. That input plus an unknown option.
4. No input.

For native parse failures, record the byte count and public error fields,
not the serialized parser context. A correct refusal must not start the app.

To exercise shutdown, run `PROBE_HOLD=1 "$BUN_BIN" entry.js docs serve --no-open`.
Interrupt it **after** the command ID appears in `events`. Require one
release and no success presentation. Remove the temporary directory
after inspecting the results, then exit the disposable shell. The fixture
cannot establish that the
actual product effects or provider lifetimes have migrated.

# Replay the Habitat discovery probes

These are bounded experiments for [Session 01](habitat-migration-discovery.md),
not product code or an upgrade script. Use detached, disposable worktrees.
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
from [handler.test.ts](../../../packages/studio-server/test/handler.test.ts)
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

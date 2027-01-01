import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Civ7LocalClient } from "@civ7/local-api/client";
import { expect, type TestContext, test } from "vitest";

const binary = fileURLToPath(new URL("../bin/run.js", import.meta.url));

async function sharedCli(onTestFinished: TestContext["onTestFinished"]) {
  const home = mkdtempSync(join(tmpdir(), "civ7-shared-cli-"));
  const linked = join(home, "civ7");
  symlinkSync(binary, linked);
  const replies: Array<"redirect" | ((input: { requestId: string }) => object | null)> = [];
  const requests: { path?: string; authorization?: string; body: string }[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString();
    requests.push({
      path: req.url,
      authorization: req.headers.authorization,
      body,
    });
    const reply = replies.shift();
    if (reply === "redirect") {
      res.writeHead(307, { Location: "/unexpected-recipient" });
      res.end();
    } else if (reply) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ json: reply(JSON.parse(body).json) }));
    } else res.destroy();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
    rmSync(home, { recursive: true, force: true });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a loopback HTTP server");
  const url = "http://127.0.0.1:" + address.port + "/rpc";
  async function run(args: string[], token = "only-this-fixture", expectedCode = 1) {
    const child = spawn(linked, ["game", ...args], {
      cwd: home,
      timeout: 10000,
      env: {
        PATH: process.env.PATH,
        HOME: home,
        TMPDIR: home,
        CI: "1",
        NO_COLOR: "1",
        OCLIF_SKIP_NEW_VERSION_CHECK: "true",
        CIV7_LOCAL_API_URL: url,
        CIV7_LOCAL_API_TOKEN: token,
        CIV7_TUNER_HOST: "not-a-target.invalid",
        CIV7_TUNER_PORT: "malformed",
      },
    });
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    const [code, signal] = await once(child, "close");
    expect(signal).toBeNull();
    expect(code).toBe(expectedCode);
    expect(stdout + stderr).not.toContain("only-this-fixture");
    return { stdout, stderr };
  }
  async function invoke(args: string[], token = "only-this-fixture", expectedCode = 1) {
    const { stdout, stderr } = await run([...args, "--json"], token, expectedCode);
    if (
      args[0] === "return-to-menu" ||
      args[0] === "exit" ||
      args[0] === "begin" ||
      args[0] === "start" ||
      args[0] === "restart" ||
      (args[0] === "operations" && expectedCode === 0)
    ) {
      expect(stderr).toBe("");
      expect(stdout).toMatch(/^[^\r\n]+\n$/);
    }
    return JSON.parse(stdout);
  }
  return { run, invoke, requests, replies };
}

test("linked CLI reports Run uncertainty without replaying a start after reply loss", async ({
  onTestFinished,
}) => {
  const { invoke, requests, replies } = await sharedCli(onTestFinished);
  const current = {
    ok: true,
    serverInstanceId: "daemon-fixture",
    serverStartedAt: "2026-01-01T00:00:00Z",
    observedAt: "2026-01-01T00:00:01Z",
    saveDeploy: {
      active: null,
      recent: [
        {
          requestId: "save-deployed",
          ok: true,
          status: "complete",
          phase: "complete",
          saved: true,
          deployed: true,
          recoveryActions: [],
        },
      ],
    },
    runInGame: {
      active: null,
      // Current identifies the diagnostics for an unattributed Run. Only diagnostics show dispatch.
      recent: [
        {
          requestId: "run-unattributed",
          diagnosticsId: "run-diagnostics",
          status: "uncertain",
          phase: "uncertain",
          safeFailureCategory: "attribution",
          recoveryActions: ["copy-diagnostics", "retry-status"],
        },
      ],
    },
  } satisfies Awaited<ReturnType<Civ7LocalClient["operations"]["current"]>>;
  const args = ["autoplay", "--action", "start", "--turns", "2"];
  expect(await invoke(["play", "end-turn", "--send"])).toMatchObject({
    ok: false,
    result: { status: "not-dispatched", reason: expect.stringContaining("shared Local API") },
  });
  expect(await invoke(args, "")).toMatchObject({ ok: false, result: { status: "not-dispatched" } });
  expect(requests).toHaveLength(0);
  const action = await invoke(args);
  expect(action).toMatchObject({
    ok: false,
    result: { status: "uncertain", noRepeat: true, dispatch: "indeterminate" },
  });
  expect(requests).toHaveLength(1);
  expect(requests[0].path).toBe("/rpc/autoplay/start");
  expect(requests[0].body).toContain(action.result.requestId);
  expect(requests[0].body).not.toMatch(/actor|permissions|only-this-fixture/);
  expect(await invoke(["operations", "current"], "")).toMatchObject({ ok: false });
  expect(requests).toHaveLength(1);
  replies.push("redirect");
  expect(await invoke(["operations", "current"])).toMatchObject({ ok: false });
  expect(requests).toHaveLength(2);
  expect(requests[1].path).toBe("/rpc/operations/current");
  replies.push(() => current);
  expect(await invoke(["operations", "current"], "only-this-fixture", 0)).toEqual({
    ok: true,
    result: current,
  });
  expect(requests).toHaveLength(3);
  expect(requests[2].path).toBe("/rpc/operations/current");
  expect(JSON.parse(requests[2].body)).toEqual({ json: {} });
  for (const request of requests) expect(request.authorization).toBe("Bearer only-this-fixture");
}, 35000);

test("a missing receipt and a failed read are distinct in linked CLI output", async ({
  onTestFinished,
}) => {
  const { invoke, requests, replies } = await sharedCli(onTestFinished);
  const args = ["autoplay", "--action", "start-receipt", "--request-id", "missing"];
  const missing = { receipt: null, decisionAfter: null };
  replies.push(() => missing);
  expect(await invoke(args, undefined, 0)).toEqual({ ok: true, result: missing });
  expect(await invoke(args)).toMatchObject({ ok: false, result: { status: "failed" } });
  expect(requests.map(({ path }) => path)).toEqual([
    "/rpc/autoplay/startReceipt",
    "/rpc/autoplay/startReceipt",
  ]);
}, 15000);

test("a linked caller rejects unrelated confirmations and mismatched start history", async ({
  onTestFinished,
}) => {
  const { invoke, requests, replies } = await sharedCli(onTestFinished);
  const earlier = {
    requestId: "unrelated-start",
    status: "confirmed",
    reason: "activated",
    dispatch: "sent",
    configuration: "changed",
    noRepeat: true,
    next: "refresh",
  } as const satisfies Awaited<ReturnType<Civ7LocalClient["autoplay"]["start"]>>;
  const review = { requestId: earlier.requestId, revision: "unrelated-review" };
  const guard = {
    ...earlier,
    status: "guarded",
    reason: "prior-start-review-required",
    dispatch: "not-dispatched",
    configuration: "unchanged",
    next: "reconcile",
  } as const;
  replies.push(
    () => earlier,
    // The exact ID occurs only on a refused successor, never on the returned receipt.
    ({ requestId }) => ({
      receipt: earlier,
      decisionAfter: review,
      refusedSuccessor: {
        ...guard,
        requestId,
        status: "refused",
        reason: "unavailable",
        noRepeat: false,
        next: "refresh",
      },
    }),
    () => ({ receipt: earlier, decisionAfter: { ...review, requestId: "another-start" } }),
    ({ requestId }) => ({
      ...guard,
      requestId,
      priorStart: earlier,
      decisionAfter: { ...review, requestId: "another-start" },
    }),
    // A matching nested ID cannot confirm delivery of the outer command.
    ({ requestId }) => ({
      ...guard,
      priorStart: { ...earlier, requestId },
      decisionAfter: { ...review, requestId },
    })
  );
  const start = ["autoplay", "--action", "start", "--turns", "1"];
  const lookup = ["autoplay", "--action", "start-receipt"];
  const lost = await invoke(start);
  const id = JSON.parse(requests[0].body).json.requestId;
  expect(lost).toMatchObject({
    ok: false,
    result: { requestId: id, status: "uncertain", dispatch: "indeterminate", noRepeat: true },
  });
  const exact = await invoke([...lookup, "--request-id", id]);
  const latest = await invoke(lookup);
  for (const response of [exact, latest]) {
    expect(response).toMatchObject({ ok: false, result: { source: "cli", status: "failed" } });
  }
  for (const index of [3, 4]) {
    const guarded = await invoke(start);
    expect(guarded).toMatchObject({
      ok: false,
      result: {
        requestId: JSON.parse(requests[index].body).json.requestId,
        status: "uncertain",
        dispatch: "indeterminate",
        noRepeat: true,
      },
    });
    expect(JSON.stringify(guarded)).not.toMatch(/unrelated|another-start/);
  }
  expect(JSON.stringify([lost, exact, latest])).not.toMatch(/unrelated|another-start/);
  expect(requests.map(({ path }) => path)).toEqual([
    "/rpc/autoplay/start",
    "/rpc/autoplay/startReceipt",
    "/rpc/autoplay/startReceipt",
    "/rpc/autoplay/start",
    "/rpc/autoplay/start",
  ]);
  expect(JSON.parse(requests[1].body)).toEqual({ json: { requestId: id } });
});

test("linked processes distinguish a prior start, an unsent successor and a new decision", async ({
  onTestFinished,
}) => {
  const { invoke, requests, replies } = await sharedCli(onTestFinished);
  const start = ["autoplay", "--action", "start", "--turns", "2"];
  const lookup = ["autoplay", "--action", "start-receipt"];
  const lost = await invoke(start);
  const first = lost.result.requestId;
  expect(lost).toMatchObject({
    ok: false,
    result: { status: "uncertain", noRepeat: true, reason: expect.stringContaining(first) },
  });
  const priorStart = {
    requestId: first,
    status: "uncertain",
    reason: "dispatch-unknown",
    dispatch: "indeterminate",
    configuration: "unknown",
    noRepeat: true,
    next: "reconcile",
  } as const;
  const refusedSuccessor = {
    requestId: "unsent",
    status: "refused",
    reason: "unavailable",
    dispatch: "not-dispatched",
    configuration: "unchanged",
    noRepeat: false,
    next: "refresh",
  } as const;
  const decisionAfter = { requestId: first, revision: "revision/2" };
  const receipt = { receipt: priorStart, decisionAfter, refusedSuccessor } satisfies Awaited<
    ReturnType<Civ7LocalClient["autoplay"]["startReceipt"]>
  >;
  const guard = {
    status: "guarded",
    reason: "prior-start-review-required",
    dispatch: "not-dispatched",
    configuration: "unchanged",
    noRepeat: true,
    next: "reconcile",
    priorStart,
    decisionAfter,
    refusedSuccessor,
  } as const;
  replies.push(
    ({ requestId }) => ({ requestId, ...guard }),
    () => receipt,
    () => ({ receipt: refusedSuccessor, decisionAfter: null }),
    ({ requestId }) => ({
      ...priorStart,
      requestId,
      status: "confirmed",
      dispatch: "sent",
      reason: "activated",
      next: "refresh",
      configuration: "changed",
    })
  );
  const guarded = await invoke(start);
  expect(guarded).toEqual({ ok: false, result: { requestId: expect.any(String), ...guard } });
  expect(await invoke(lookup, undefined, 0)).toEqual({ ok: true, result: receipt });
  expect(await invoke([...lookup, "--request-id", "unsent"], undefined, 0)).toEqual({
    ok: true,
    result: { receipt: refusedSuccessor, decisionAfter: null },
  });
  const confirmed = await invoke(
    [...start, "--new-decision-after", JSON.stringify(decisionAfter)],
    undefined,
    0
  );
  expect(confirmed).toMatchObject({ ok: true, result: { status: "confirmed" } });
  const second = guarded.result.requestId;
  const third = confirmed.result.requestId;
  expect(new Set([first, second, third]).size).toBe(3);
  expect(requests.map(({ path, body }) => [path, JSON.parse(body)])).toEqual([
    ["/rpc/autoplay/start", { json: { requestId: first, turns: 2 } }],
    ["/rpc/autoplay/start", { json: { requestId: second, turns: 2 } }],
    ["/rpc/autoplay/startReceipt", { json: {} }],
    ["/rpc/autoplay/startReceipt", { json: { requestId: "unsent" } }],
    [
      "/rpc/autoplay/start",
      { json: { requestId: third, turns: 2, newDecisionAfter: decisionAfter } },
    ],
  ]);
  for (const request of requests) expect(request.authorization).toBe("Bearer only-this-fixture");
}, 35000);

const restartTarget = {
  serverInstanceId: "verified-daemon",
  target: { realm: "game", boot: "observed-boot", epoch: 3 },
} as const satisfies NonNullable<Awaited<ReturnType<Civ7LocalClient["restart"]["target"]>>>;

test("linked Restart prepares first and recovers a lost send by exact receipt only", async ({
  onTestFinished,
}) => {
  const { run, invoke, requests, replies } = await sharedCli(onTestFinished);
  const help = await run(["restart", "--help"], undefined, 0);
  expect(help.stdout).toContain("--send");
  expect(help.stdout).toContain("--receipt");
  expect(help.stdout).toMatch(/discard\s+progress/);
  replies.push(() => restartTarget);
  const prepared = await invoke(["restart"], undefined, 0);
  expect(prepared).toEqual({
    ok: true,
    result: {
      status: "prepared",
      request: { requestId: expect.any(String), expectedTarget: restartTarget },
    },
  });
  const { request } = prepared.result;
  const saved = JSON.stringify(request);
  // With no queued reply the server drops the connection after receiving the full body.
  const lost = await invoke(["restart", "--send", saved]);
  expect(lost).toMatchObject({ ok: false, result: { dispatch: "indeterminate", request } });
  const lookup = ["restart", "--receipt", saved];
  replies.push(
    () => null,
    () => ({ requestId: "other", dispatch: "sent", reason: "unrelated" }),
    ({ requestId }) => ({ requestId, dispatch: "sent", reason: "dispatched" })
  );
  for (const response of [await invoke(lookup), await invoke(lookup)]) {
    expect(response).toMatchObject({ ok: false, result: { dispatch: "indeterminate", request } });
    expect(JSON.stringify(response)).not.toContain("unrelated");
  }
  expect(await invoke(lookup, undefined, 0)).toEqual({
    ok: true,
    result: { dispatch: "sent", reason: "dispatched", request },
  });
  expect(requests.map(({ path, body }) => [path, JSON.parse(body)])).toEqual([
    ["/rpc/restart/target", { json: {} }],
    ["/rpc/restart/send", { json: request }],
    ...Array.from({ length: 3 }, () => ["/rpc/restart/receipt", { json: request }]),
  ]);
  for (const call of requests) expect(call.authorization).toBe("Bearer only-this-fixture");
}, 45000);

test("linked Restart refuses missing targets and preserves only matched dispatch evidence", async ({
  onTestFinished,
}) => {
  const { invoke, requests, replies } = await sharedCli(onTestFinished);
  replies.push(
    () => null,
    ({ requestId }) => ({ requestId, dispatch: "not-dispatched", reason: "target-changed" }),
    ({ requestId }) => ({ requestId, dispatch: "indeterminate", reason: "dispatch-unverified" }),
    () => ({ requestId: "other", dispatch: "sent", reason: "other-game" }),
    ({ requestId }) => ({ requestId, dispatch: "sent", reason: "dispatched" })
  );
  expect(await invoke(["restart"])).toMatchObject({ ok: false, result: { status: "unavailable" } });
  for (const [requestId, dispatch, reason] of [
    ["stale", "not-dispatched", "target-changed"],
    ["uncertain", "indeterminate", "dispatch-unverified"],
    ["mismatch", "indeterminate", expect.stringContaining("No verified")],
    ["deliberate", "sent", "dispatched"],
  ] as const) {
    const request = { requestId, expectedTarget: restartTarget };
    const ok = dispatch === "sent";
    expect(
      await invoke(["restart", "--send", JSON.stringify(request)], undefined, ok ? 0 : 1)
    ).toEqual({ ok, result: { dispatch, request, reason } });
  }
  expect(requests.map(({ path }) => path)).toEqual([
    "/rpc/restart/target",
    ...Array(4).fill("/rpc/restart/send"),
  ]);
}, 35000);

test("Restart usage and missing credentials stop before any request", async ({
  onTestFinished,
}) => {
  const { run, invoke, requests } = await sharedCli(onTestFinished);
  const request = { requestId: "saved", expectedTarget: restartTarget };
  const saved = JSON.stringify(request);
  const bad = await run(["restart", "--send", "{}", "--json"], undefined, 2);
  expect(bad.stdout).toBe("");
  expect(bad.stderr).toContain("result.request");
  const conflict = await run(
    ["restart", "--send", saved, "--receipt", saved, "--json"],
    undefined,
    2
  );
  expect(conflict.stdout).toBe("");
  expect(conflict.stderr).toContain("--receipt");
  expect(await invoke(["restart", "--send", saved], "")).toMatchObject({
    ok: false,
    result: { source: "cli", request, dispatch: "not-dispatched" },
  });
  expect(await invoke(["restart", "--receipt", saved], "")).toMatchObject({
    ok: false,
    result: { source: "cli", request, dispatch: "indeterminate" },
  });
  expect(requests).toHaveLength(0);
}, 25000);

const startSettings = {
  modId: "orison-heartlands",
  mapSize: "MAPSIZE_LARGE",
  mapSeed: -1486618096,
  gameSeed: 2147483647,
};
const startArgs = [
  "start",
  "--mod-id",
  startSettings.modId,
  "--size",
  startSettings.mapSize,
  "--map-seed=-1486618096",
  "--game-seed",
  String(startSettings.gameSeed),
];
function startRequest({ requestId }: { requestId: string }) {
  return {
    requestId,
    action: "start",
    ...startSettings,
    inventoryDigest: "01".repeat(32),
    expectedTarget: {
      mapScript: "{orison-heartlands}/maps/orison-heartlands.js",
      serverInstanceId: "server",
      target: { realm: "shell", boot: "main-menu", epoch: 3 },
    },
  } as const satisfies Parameters<Civ7LocalClient["start"]["send"]>[0];
}

test("linked Start keeps the Controller draft out of named map operations", async ({
  onTestFinished,
}) => {
  const { run, requests } = await sharedCli(onTestFinished);
  const rejected = await run(
    [
      "start",
      "--mod-id",
      "Civ7-Controller",
      "--map-id",
      "studio-run",
      ...startArgs.slice(3),
      "--json",
    ],
    undefined,
    2
  );
  expect(rejected.stdout.trim()).toBe("");
  expect(rejected.stderr).toMatch(/Play in Studio/);

  const named = startRequest({ requestId: "draft" });
  const saved = JSON.stringify({
    ...named,
    modId: "civ7-controller",
    mapId: "studio-run",
    expectedTarget: { ...named.expectedTarget, mapScript: "{civ7-controller}/maps/studio-run.js" },
  });
  for (const flag of ["--send", "--receipt"]) {
    const invalid = await run(["start", flag, saved, "--json"], undefined, 2);
    expect(invalid.stdout.trim()).toBe("");
    expect(invalid.stderr).toContain("result.request");
  }
  expect(requests).toHaveLength(0);
}, 25000);

test("linked Start freezes signed settings and recovers a lost Host response without a new send", async ({
  onTestFinished,
}) => {
  const { run, invoke, requests, replies } = await sharedCli(onTestFinished);
  const help = await run(["start", "--help"], undefined, 0);
  expect(help.stdout).toContain("--mod-id");
  expect(help.stdout).toMatch(/--mod-id\s+civ7-map-pack\s+--map-id\s+orison-heartlands/);
  expect(help.stdout).toContain("--receipt");
  expect(help.stdout).toContain("--send");
  const usage = await run([...startArgs, "--map-script", "untrusted.js", "--json"], undefined, 2);
  // oclif separates automatic usage help with a blank line on stdout.
  expect(usage.stdout.trim()).toBe("");
  expect(usage.stderr).toContain("Nonexistent flag: --map-script");
  expect(requests).toHaveLength(0);
  replies.push(startRequest);
  const prepared = await invoke(startArgs, undefined, 0);
  const { request } = prepared.result;
  expect(prepared).toEqual({
    ok: true,
    result: { status: "prepared", request: startRequest(request) },
  });
  const saved = JSON.stringify(request);
  expect(await invoke(["start", "--send", saved])).toMatchObject({
    ok: false,
    result: { request, setupWrites: "possible", host: "unknown" },
  });
  const evidence = {
    host: "returned-true",
    setupWrites: "observed",
    reason: "host-returned",
    mapScript: "{orison-heartlands}/maps/orison-heartlands.js",
  } as const;
  replies.push(({ requestId }) => ({ requestId, ...evidence }));
  expect(await invoke(["start", "--receipt", saved], undefined, 0)).toEqual({
    ok: true,
    result: { request, ...evidence },
  });
  expect(requests.map(({ path, body }) => [path, JSON.parse(body).json])).toEqual([
    ["/rpc/start/prepare", { requestId: request.requestId, ...startSettings }],
    ["/rpc/start/send", request],
    ["/rpc/start/receipt", request],
  ]);
  for (const call of requests) expect(call.authorization).toBe("Bearer only-this-fixture");
}, 35000);

test("linked Start distinguishes a refusal, possible changes and a negative Host return", async ({
  onTestFinished,
}) => {
  const { invoke, requests, replies } = await sharedCli(onTestFinished);
  replies.push(
    () => null,
    (input) => ({ ...startRequest(input), mapSeed: 0 })
  );
  for (let i = 0; i < 2; i++) {
    const response = await invoke(startArgs);
    expect(response).toMatchObject({ ok: false, result: { status: "unavailable" } });
    expect(response.result).not.toHaveProperty("request");
  }
  for (const outcome of [
    { setupWrites: "none", host: "withheld", reason: "installation-changed" },
    { setupWrites: "possible", host: "withheld", reason: "unverified-setup" },
    { setupWrites: "observed", host: "returned-false", reason: "host-refused" },
  ] as const) {
    const request = startRequest({ requestId: outcome.reason });
    replies.push(({ requestId }) => ({ requestId, ...outcome }));
    expect(await invoke(["start", "--send", JSON.stringify(request)])).toEqual({
      ok: false,
      result: { request, ...outcome },
    });
  }
  expect(requests.map(({ path }) => path)).toEqual([
    "/rpc/start/prepare",
    "/rpc/start/prepare",
    ...Array(3).fill("/rpc/start/send"),
  ]);
}, 35000);

test("linked Begin requires its own fresh target and never repeats a lost notification", async ({
  onTestFinished,
}) => {
  const { run, invoke, requests, replies } = await sharedCli(onTestFinished);
  const help = await run(["begin", "--help"], undefined, 0);
  expect(help.stdout).toContain("--send");
  expect(help.stdout).toContain("--receipt");
  const prior = JSON.stringify({ requestId: "restart", expectedTarget: restartTarget });
  const rejected = await run(["begin", "--send", prior, "--json"], undefined, 2);
  expect(rejected.stdout).toBe("");
  expect(rejected.stderr).toContain("result.request");
  expect(requests).toHaveLength(0);
  replies.push(
    () => null,
    ({ requestId }) => ({ requestId, action: "begin", expectedTarget: restartTarget })
  );
  expect(await invoke(["begin"])).toMatchObject({ ok: false, result: { status: "unavailable" } });
  const prepared = await invoke(["begin"], undefined, 0);
  const { request } = prepared.result;
  expect(request).toEqual({
    action: "begin",
    requestId: expect.any(String),
    expectedTarget: restartTarget,
  });
  const saved = JSON.stringify(request);
  expect(await invoke(["begin", "--send", saved])).toMatchObject({
    ok: false,
    result: { request, dispatch: "indeterminate" },
  });
  replies.push(({ requestId }) => ({ requestId, dispatch: "sent", reason: "begin-dispatched" }));
  expect(await invoke(["begin", "--receipt", saved], undefined, 0)).toEqual({
    ok: true,
    result: { request, dispatch: "sent", reason: "begin-dispatched" },
  });
  expect(requests.map(({ path, body }) => [path, JSON.parse(body).json])).toEqual([
    ["/rpc/begin/prepare", { requestId: expect.any(String) }],
    ["/rpc/begin/prepare", { requestId: request.requestId }],
    ["/rpc/begin/send", request],
    ["/rpc/begin/receipt", request],
  ]);
  for (const call of requests) expect(call.authorization).toBe("Bearer only-this-fixture");
}, 40000);

test("linked Begin preserves the refusal of a game that no longer awaits manual readiness", async ({
  onTestFinished,
}) => {
  const { invoke, requests, replies } = await sharedCli(onTestFinished);
  const request = { action: "begin", requestId: "changed", expectedTarget: restartTarget };
  replies.push(({ requestId }) => ({
    requestId,
    dispatch: "not-dispatched",
    reason: "unavailable",
  }));
  expect(await invoke(["begin", "--send", JSON.stringify(request)])).toEqual({
    ok: false,
    result: { request, dispatch: "not-dispatched", reason: "unavailable" },
  });
  expect(requests.map(({ path }) => path)).toEqual(["/rpc/begin/send"]);
}, 15000);

test("linked return-to-menu requires explicit loss confirmation and never replays a lost send", async ({
  onTestFinished,
}) => {
  const { run, invoke, requests, replies } = await sharedCli(onTestFinished);
  const command = "return-to-menu";
  const confirm = "--discard-unsaved-progress";
  const help = await run([command, "--help"], undefined, 0);
  expect(help.stdout).toContain(confirm);
  expect(help.stdout).toMatch(/unsaved\s+progress/i);
  const expectedTarget = { ...restartTarget, playerId: 0, turn: 7 };
  replies.push(
    ({ requestId }) =>
      ({
        requestId,
        expectedTarget,
        action: "returnToMenu",
      }) satisfies Parameters<Civ7LocalClient["returnToMenu"]["send"]>[0]
  );
  const prepared = await invoke([command], undefined, 0);
  const { request } = prepared.result;
  expect(prepared).toEqual({
    ok: true,
    result: {
      status: "prepared",
      request: { requestId: expect.any(String), action: "returnToMenu", expectedTarget },
    },
  });
  const saved = JSON.stringify(request);
  const rejected = await run([command, "--send", saved, "--json"], undefined, 2);
  expect(rejected.stderr).toContain(confirm);
  expect(rejected.stdout.trim()).toBe("");
  expect(requests).toHaveLength(1);

  expect(await invoke([command, "--send", saved, confirm])).toMatchObject({
    ok: false,
    result: { request, dispatch: "indeterminate" },
  });
  const outcome = { dispatch: "sent", reason: "dispatched" };
  replies.push(({ requestId }) => ({ requestId, ...outcome }));
  expect(await invoke([command, "--receipt", saved], undefined, 0)).toEqual({
    ok: true,
    result: { request, ...outcome },
  });
  expect(requests.map(({ path, body }) => [path, JSON.parse(body).json])).toEqual([
    ["/rpc/returnToMenu/prepare", { requestId: request.requestId }],
    ["/rpc/returnToMenu/send", request],
    ["/rpc/returnToMenu/receipt", request],
  ]);
  for (const call of requests) expect(call.authorization).toBe("Bearer only-this-fixture");
}, 35000);

test("linked Exit sends once, keeps uncertainty and checks only the original receipt", async ({
  onTestFinished,
}) => {
  const { run, invoke, replies, requests } = await sharedCli(onTestFinished);
  const help = await run(["exit", "--help"], undefined, 0);
  expect(help.stdout).toMatch(/main\s+menu/i);
  expect(help.stdout).toContain("--now");
  expect(help.stdout).not.toMatch(/\|\s*\|/);
  expect(help.stdout).toContain("--receipt");
  expect(help.stdout.replace(/\s+/g, " ")).toContain("Civ VII can stay open");
  expect(requests).toHaveLength(0);
  const expectedTarget = {
    serverInstanceId: "server",
    target: { realm: "shell", boot: "menu", epoch: 4 },
  } as const;
  replies.push(
    ({ requestId }) =>
      ({
        action: "exit",
        requestId,
        expectedTarget,
      }) satisfies Parameters<Civ7LocalClient["exit"]["send"]>[0]
  );
  const prepared = await invoke(["exit"], undefined, 0);
  const { request } = prepared.result;
  expect(request).toEqual({ action: "exit", requestId: expect.any(String), expectedTarget });
  const saved = JSON.stringify(request);
  // The fixture consumes the complete send and drops the reply.
  expect(await invoke(["exit", "--send", saved])).toMatchObject({
    ok: false,
    result: { request, dispatch: "indeterminate" },
  });
  const outcome = { dispatch: "sent", reason: "exit-requested" };
  replies.push(({ requestId }) => ({ requestId, ...outcome }));
  expect(await invoke(["exit", "--receipt", saved], undefined, 0)).toEqual({
    ok: true,
    result: { request, ...outcome },
  });
  expect(requests.map(({ path, body }) => [path, JSON.parse(body).json])).toEqual([
    ["/rpc/exit/prepare", { requestId: request.requestId }],
    ["/rpc/exit/send", request],
    ["/rpc/exit/receipt", request],
  ]);
  for (const call of requests) expect(call.authorization).toBe("Bearer only-this-fixture");
}, 35000);

test("linked Exit --now keeps the request after a lost reply and never infers closure", async ({
  onTestFinished,
}) => {
  const { run, invoke, replies, requests } = await sharedCli(onTestFinished);
  const expectedTarget = {
    serverInstanceId: "server",
    target: { realm: "shell", boot: "menu", epoch: 1 },
  };
  replies.push(({ requestId }) => ({ action: "exit", requestId, expectedTarget }));
  const result = await invoke(["exit", "--now"]);
  const { request } = result.result;
  expect(result).toMatchObject({ ok: false, result: { dispatch: "indeterminate" } });
  expect(request).toEqual({ action: "exit", requestId: expect.any(String), expectedTarget });
  const lookup = ["exit", "--receipt", JSON.stringify(request)];
  replies.push(
    () => null,
    ({ requestId }) => ({ requestId, dispatch: "sent", reason: "exit-requested" })
  );
  const missing = await run(lookup);
  expect(missing.stdout).toContain("indeterminate");
  expect(missing.stdout).toContain("--receipt");
  const sent = await run(lookup, undefined, 0);
  expect(sent.stdout).toContain("Exit sent");
  for (const reply of [missing, sent]) {
    expect(reply.stdout).toContain("civ7 game status --session");
    expect(reply.stdout).toContain("Do not resend or click Exit again");
    expect(reply.stdout).toContain("Check the original process separately");
    expect(reply.stdout.trim().split("\n").at(-1)).toBe(JSON.stringify(request));
    expect(reply.stdout).not.toMatch(/GameStarted|game map summary|new game/i);
  }
  expect(requests.map(({ path, body }) => [path, JSON.parse(body).json])).toEqual([
    ["/rpc/exit/prepare", { requestId: request.requestId }],
    ["/rpc/exit/send", request],
    ["/rpc/exit/receipt", request],
    ["/rpc/exit/receipt", request],
  ]);
}, 30000);

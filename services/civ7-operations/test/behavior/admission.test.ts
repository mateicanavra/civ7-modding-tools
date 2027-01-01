import { expect, test } from "bun:test";
import { config, fixture, run, save, scriptDigest, until } from "../support/service/fixture.js";

test("closed Save and Run inputs reject lifecycle flags, paths, forged identities and incomplete envelopes before ownership", async () => {
  const { client, calls } = fixture();
  for (const injected of [
    { restart: true },
    { verifyRestart: true },
    { sourcePath: "../config" },
    { origin: undefined },
    { origin: { ...save.origin, serverStartedAt: "" } },
    { origin: { ...save.origin, installation: "mods" } },
    { intent: "overwrite" },
    { intent: "create" },
    { startingCopy: undefined },
    { startingCopy: { digest: save.startingCopy.digest } },
    { startingCopy: { ...save.startingCopy, digest: "A".repeat(64) } },
    { startingCopy: { ...save.startingCopy, digest: "0".repeat(63) } },
    { startingCopy: { ...save.startingCopy, mustExist: "true" } },
    { startingCopy: { ...save.startingCopy, path: "input" } },
    { intent: undefined },
    { launchEnvelopeDigest: "a" },
    { canonicalConfigDigest: "b" },
    { runArtifactId: "c" },
    { runCorrelation: {} },
    { generationManifestDigest: "d" },
    { canonicalConfig: { ...config, latitudeBounds: undefined } },
    { requestId: "../request" },
    { actor: "editor" },
  ]) {
    await expect(
      client.saveDeploy.start({ ...save, ...injected } as typeof save)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  }
  for (const injected of [
    { requestId: undefined },
    { requestId: "../request" },
    { requestId: "a:b" },
    { requestId: ".." },
    { requestId: "ffffffff-ffff-1fff-9fff-ffffffffffff" },
    { requestId: "FFFFFFFF-FFFF-4FFF-9FFF-FFFFFFFFFFFF" },
    { origin: undefined },
    { origin: { ...run.origin, serverStartedAt: "" } },
    { origin: { ...run.origin, installation: "mods" } },
    { sourcePath: "input" },
    { actor: "editor" },
    { seed: 2147483648 },
    { gameSeed: "47" },
  ]) {
    const attempt = { ...run, ...injected } as typeof run;
    for (const action of [client.runInGame.start, client.runInGame.status, client.runInGame.cancel])
      await expect(action(attempt)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  }
  expect(calls).toEqual([]);
});

test("nonportable canonical data never runs accessors or acquires ownership", async () => {
  let reads = 0;
  const trap = {
    get value() {
      reads++;
      return 3;
    },
  };
  const hostile = new Proxy(
    {},
    {
      getPrototypeOf() {
        throw new Error("hostile");
      },
    }
  );
  for (const configValue of [trap, hostile, new Date(), NaN, Infinity, undefined, 1n]) {
    const { client } = fixture();
    const canonicalConfig = { ...config, config: { configValue } };
    await expect(
      client.saveDeploy.start({ ...save, canonicalConfig } as typeof save)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      client.runInGame.start({ ...run, canonicalConfig } as typeof run)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  }
  expect(reads).toBe(0);
});

test("trusted actor checked before any adapter, including reads", async () => {
  const { connect, calls } = fixture();
  const denied = connect("other");
  await expect(denied.saveDeploy.start(save)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(denied.operations.current({})).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(denied.autoplay.status({ requestId: "read" })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(calls).toEqual([]);
});

test("signed numeric seeds and both producer payloads survive without claiming the loaded game", async () => {
  const { client, calls, disk } = fixture();
  const receipt = await client.runInGame.start(run);
  expect(receipt.status).toBe("running");
  const result = await until(
    () => client.runInGame.status(run),
    (v) => v.status !== "running"
  );
  expect(result).toMatchObject({
    status: "acknowledged",
    host: "returned-true",
    recoveryActions: [],
  });
  const record = disk.get("run-in-game/" + receipt.requestId);
  if (!record) throw new Error("Missing terminal record");
  const { authorship, correlation } = JSON.parse(record.content).sections;
  expect(authorship.request).toMatchObject({ seed: 43, gameSeed: 47 });
  expect(authorship.unresolvedLinks).toEqual(["runtime.loadedArtifact"]);
  const payload = { ...correlation, seed: 43, dimensions: { width: 8, height: 4 } };
  expect(authorship.log.evidencePayload).toEqual(payload);
  expect(authorship.log.completionPayload).toEqual(payload);
  expect(JSON.stringify(result)).not.toContain(scriptDigest);
  const detail = await client.runInGame.diagnostics({ diagnosticsId: receipt.diagnosticsId });
  expect(detail.ok && detail.diagnostics.sections).toEqual({ operation: result, dispatch: "sent" });
  expect(JSON.stringify(detail)).not.toContain(scriptDigest);
  expect(JSON.stringify(detail)).not.toContain("sourceSnapshotId");
  expect(calls.filter((v) => v !== "event")).toEqual([
    "acquire",
    "manifest",
    "generate",
    "temporary",
    "launch",
    "cleanup",
    "release",
  ]);
});

for (const [scenario, total, matches, mismatch] of [
  ["one match among five", 5, 1, null],
  ["one unrelated row", 1, 0, "matchingRowCount"],
  ["duplicate matching rows", 5, 2, "matchingRowCount"],
  ["unique wrong selection", 5, 1, "mapScript"],
  ["count unavailable", 5, null, "matchingRowCount"],
  ["legacy total only", 4, undefined, "matchingRowCount"],
  ["contradictory total", 0, 1, "rowCount"],
] as const) {
  test("Run setup checks exact installed Maps.File and selection: " + scenario, async () => {
    const { host, client, calls, disk, boot } = fixture();
    const prepare = host.observation.prepare;
    host.observation.prepare = async (request) => {
      const session = await prepare(request);
      return {
        ...session,
        async readSetup() {
          const setup = (await session.readSetup?.()) ?? null;
          if (!setup) throw new Error("Expected setup");
          const sample = {
            ...setup,
            mapScript:
              scenario === "unique wrong selection" ? setup.mapScript + ".bak" : setup.mapScript,
            rowCount: total,
            matchingRowCount: matches ?? null,
          };
          if (matches === undefined) Reflect.deleteProperty(sample, "matchingRowCount");
          return sample;
        },
      };
    };
    const { requestId, diagnosticsId } = await client.runInGame.start(run);
    const receipt = await until(
      () => client.runInGame.status({ ...run, requestId }),
      (r) => r.status !== "running"
    );
    expect(receipt).toMatchObject({ status: "acknowledged", host: "returned-true" });
    expect(receipt.recoveryActions).toEqual([]);
    expect(await boot()().runInGame.status({ ...run, requestId })).toEqual(receipt);
    expect(calls.filter((c) => c === "launch")).toHaveLength(1);
    const record = disk.get("run-in-game/" + requestId);
    if (!record) throw new Error("Missing terminal record");
    const { authorship } = JSON.parse(record.content).sections;
    expect(authorship.status).toBe("unresolved");
    expect(authorship.unresolvedLinks).toEqual([
      "runtime.loadedArtifact",
      ...(mismatch ? ["civSetup." + mismatch] : []),
    ]);
    expect(authorship.civSetup.matchingRowCount).toBe(matches);
    expect(authorship.civSetup.rowCount).toBe(total);
    expect(JSON.stringify(await client.runInGame.diagnostics({ diagnosticsId }))).not.toContain(
      "matchingRowCount"
    );
  });
}

test("an unavailable native surface refuses before writing any artifacts", async () => {
  const { host, boot, calls, disk } = fixture();
  const client = boot({ ...host, observation: null })();
  await expect(client.runInGame.start(run)).rejects.toMatchObject({
    code: "SERVICE_UNAVAILABLE",
    data: { beforeWrite: true, safeFailureCategory: "dependency-unavailable" },
  });
  expect(calls).toEqual([]);
  expect(disk.size).toBe(0);
  expect((await client.saveDeploy.start(save)).status).toBe("running");
  await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (r) => r.status === "complete"
  );
});
const staleFields = {
  requestId: "other-run",
  runArtifactId: "run-00000000000000000000",
  canonicalConfigDigest: "a".repeat(64),
  launchEnvelopeDigest: "b".repeat(64),
  generationManifestDigest: "c".repeat(64),
  seed: 44,
  dimensions: { width: 8, height: 5 },
};
for (const [field, wrong] of Object.entries(staleFields)) {
  for (const side of ["evidencePayload", "completionPayload", "both"]) {
    test("reject wrong " + field + " in " + side + " and retain private evidence", async () => {
      const { host, client, calls, disk } = fixture();
      const prepare = host.observation.prepare;
      host.observation.prepare = async (request) => {
        const session = await prepare(request);
        return {
          ...session,
          async readFreshLog() {
            const log = (await session.readFreshLog?.()) ?? null;
            if (!log) throw new Error("Expected sample log");
            const stale = {
              ...request.correlation,
              seed: 43,
              dimensions: log.dimensions,
              [field]: wrong,
            };
            return {
              ...log,
              evidencePayload: side === "completionPayload" ? log.evidencePayload : { ...stale },
              completionPayload: side === "evidencePayload" ? log.completionPayload : { ...stale },
            };
          },
        };
      };
      const { requestId, diagnosticsId } = await client.runInGame.start(run);
      const receipt = await until(
        () => client.runInGame.status({ ...run, requestId }),
        (r) => r.status !== "running"
      );
      expect(receipt).toMatchObject({ status: "acknowledged", host: "returned-true" });
      expect(receipt.recoveryActions).not.toContain("retry-run");
      expect(calls.filter((c) => c === "launch")).toHaveLength(1);
      const record = disk.get("run-in-game/" + requestId);
      if (!record) throw new Error("Missing terminal record");
      const { authorship } = JSON.parse(record.content).sections;
      const affected = side === "both" ? ["evidencePayload", "completionPayload"] : [side];
      expect(authorship.status).toBe("unresolved");
      expect(authorship.unresolvedLinks).toEqual([
        "runtime.loadedArtifact",
        ...affected.map((name) => "log." + name + "." + field),
      ]);
      for (const name of affected) expect(authorship.log[name][field]).toEqual(wrong);
      const detail = await client.runInGame.diagnostics({ diagnosticsId });
      expect(detail.ok && detail.diagnostics.sections).toEqual({
        operation: receipt,
        dispatch: "sent",
      });
      if (typeof wrong === "string") expect(JSON.stringify(detail)).not.toContain(wrong);
    });
  }
}

test("two markers referring to one payload cannot establish independent observations", async () => {
  const { host, client, disk } = fixture();
  const prepare = host.observation.prepare;
  host.observation.prepare = async (request) => {
    const session = await prepare(request);
    return {
      ...session,
      async readFreshLog() {
        const log = (await session.readFreshLog?.()) ?? null;
        return log && { ...log, completionPayload: log.evidencePayload };
      },
    };
  };
  const { requestId } = await client.runInGame.start(run);
  const receipt = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (r) => r.status !== "running"
  );
  expect(receipt).toMatchObject({ status: "acknowledged", host: "returned-true" });
  const record = disk.get("run-in-game/" + requestId);
  if (!record) throw new Error("Missing terminal record");
  expect(JSON.parse(record.content).sections.authorship.unresolvedLinks).toEqual([
    "runtime.loadedArtifact",
    "log.markers",
  ]);
});

for (const change of ["root", "retired field", "readback failure"]) {
  test("withhold Run after promotion with unverified " + change, async () => {
    const { realization, client, calls, boot } = fixture();
    const install = realization.deployTemporary;
    realization.deployTemporary = async (...args) => {
      const actual = await install(...args);
      if (change === "readback failure") throw new Error("Lost installation claim");
      const drift =
        change === "root" ? { generatedModRoot: "other-request" } : { envelopeHash: "retired" };
      return { ...actual, materialization: { ...actual.materialization, ...drift } };
    };
    const { requestId } = await client.runInGame.start(run);
    const receipt = await until(
      () => client.runInGame.status({ ...run, requestId }),
      (r) => r.status !== "running"
    );
    expect(receipt).toMatchObject({
      status: "uncertain",
      safeFailureCategory: change === "readback failure" ? "deployment" : "attribution",
      recoveryActions: ["copy-diagnostics", "retry-status"],
    });
    expect(await boot()().runInGame.status({ ...run, requestId })).toEqual(receipt);
    expect(calls).not.toContain("launch");
    expect(calls.filter((c) => c === "temporary" || c === "cleanup" || c === "release")).toEqual([
      "temporary",
      "cleanup",
      "release",
    ]);
  });
}

test("caller grants survive configuration edits and never grow from a player observation", async () => {
  const { boot, host, play, calls, disk } = fixture();
  const grants: ("read" | "restart" | "autoplay")[] = ["read", "read"];
  const reader = { actor: "reader", playPermissions: grants };
  expect(() => boot({ ...host, allowedActors: [reader, { actor: "reader" }] })).toThrow("unique");
  expect(() => boot({ ...host, allowedActors: [{ actor: " " }] })).toThrow("nonblank");
  const connect = boot({
    ...host,
    allowedActors: [...host.allowedActors, reader, { actor: "no-play" }],
    async observePlayer() {
      const observed = await host.observePlayer();
      return (
        observed && { ...observed, actor: "editor", permissions: ["read", "autoplay", "restart"] }
      );
    },
  });
  grants.push("restart", "autoplay");
  reader.actor = "late";
  const { session, autoplay } = connect("reader");
  const requestId = "one";
  await expect(connect("late").session.restartTarget({})).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(await connect("no-play").session.restartTarget({})).toBeNull();
  expect(await connect("no-play").autoplay.status({ requestId })).toMatchObject({
    reason: "permission-denied",
  });
  expect(await session.prepareBegin({ requestId })).toBeNull();
  expect(await session.prepareReturnToMenu({ requestId })).toBeNull();
  expect(calls).toEqual([]);

  const bind = play.withInvocation;
  const invocations: unknown[] = [];
  const withInvocation: typeof bind = (context) => {
    invocations.push(context.invocation);
    return bind(context);
  };
  Object.assign(play, { withInvocation });
  const expectedTarget = await session.restartTarget({});
  if (!expectedTarget) throw new Error("Missing readable target");
  const observations = calls.filter((call) => call === "play").length;
  expect((await session.sendRestart({ requestId, expectedTarget })).reason).toBe(
    "permission-denied"
  );
  expect((await autoplay.start({ requestId, expectedTarget })).reason).toBe("permission-denied");
  expect(calls.filter((call) => call === "play")).toHaveLength(observations);
  expect(disk.size).toBe(0);
  expect(invocations).toEqual([]);

  const editor = connect().autoplay;
  for (const caller of [autoplay, editor]) {
    expect((await caller.status({ requestId })).status).toBe("confirmed");
  }
  await editor.start({ requestId });
  const player = { playerId: 0, target: expectedTarget.target };
  expect(invocations).toEqual([
    { ...player, actor: "reader", permissions: ["read"] },
    { ...player, actor: "editor", permissions: ["read"] },
    { ...player, actor: "editor", permissions: ["read", "autoplay"] },
  ]);
});

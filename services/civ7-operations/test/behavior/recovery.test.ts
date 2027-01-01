import { expect, test } from "bun:test";
import { barrier, config, fixture, run, save, until } from "../support/service/fixture.js";

test("a lost Save reply recovers the original receipt beside a newer writer, without replay", async () => {
  const { host, realization, client, boot, calls } = fixture();
  const lost = client.saveDeploy.start(save).then(() => {
    throw new Error("reply lost after admission");
  });
  await expect(lost).rejects.toThrow("reply lost after admission");
  const original = await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (r) => r.status === "complete"
  );
  const replacement = { serverInstanceId: "replacement", serverStartedAt: "later" };
  const newClient = boot({
    ...host,
    identity: replacement,
  })();
  expect(await newClient.saveDeploy.start(save)).toEqual(original);
  const { requestId, ...expected } = save;
  expect(await newClient.saveDeploy.status({ requestId, expected })).toEqual(original);
  for (const startingCopy of [
    { ...save.startingCopy, digest: "a".repeat(64) },
    { ...save.startingCopy, mustExist: false },
  ]) {
    await expect(
      newClient.saveDeploy.status({ requestId, expected: { ...expected, startingCopy } })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(newClient.saveDeploy.start({ ...save, startingCopy })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  }
  await expect(
    newClient.saveDeploy.start({
      requestId,
      origin: save.origin,
      canonicalConfig: save.canonicalConfig,
      intent: "create",
    })
  ).rejects.toMatchObject({
    code: "CONFLICT",
  });
  const copying = barrier(),
    resume = barrier();
  realization.deployStable = async () => {
    copying.open();
    await resume.wait;
    return { deployed: true };
  };
  await newClient.saveDeploy.start({ ...save, origin: replacement, requestId: "newer" });
  await copying.wait;
  const view = await newClient.operations.current({});
  expect(view.serverInstanceId).toBe("replacement");
  expect(view.saveDeploy.active?.requestId).toBe("newer");
  expect(view.saveDeploy.recent).toEqual([original]);
  expect(await newClient.saveDeploy.status({ requestId: save.requestId })).toEqual(original);
  expect(await newClient.saveDeploy.start(save)).toEqual(original);
  expect(calls.filter((v) => v === "write")).toHaveLength(2);
  resume.open();
  await until(
    () => newClient.saveDeploy.status({ requestId: "newer" }),
    (r) => r.status === "complete"
  );
});

test("a lost Run reply cannot credit A's log to game B or replay the launch on recovery", async () => {
  const { host, client, calls, disk, boot } = fixture();
  const gameB = {
    seed: 43,
    width: 8,
    height: 4,
    plotCount: 32,
    turn: 1,
    gameHash: 73,
    sourceSnapshotId: "other-game",
    snapshotHash: "other-snapshot",
  };
  const prepare = host.observation.prepare;
  host.observation.prepare = async (options) => ({
    ...(await prepare(options)),
    async readRuntime() {
      return gameB;
    },
  });
  const lost = client.runInGame.start(run).then(() => {
    throw new Error("reply lost after admission");
  });
  await expect(lost).rejects.toThrow("reply lost after admission");
  const receipt = await until(
    () => client.runInGame.status(run),
    (result) => result.status !== "running"
  );
  expect(receipt.requestId).toBe(run.requestId);
  const { requestId, diagnosticsId } = receipt;
  expect(receipt).toEqual({
    requestId,
    diagnosticsId,
    setupWrites: "none",
    host: "returned-true",
    settled: true,
    status: "acknowledged",
    phase: "acknowledged",
    recoveryActions: [],
  });
  const key = "run-in-game/" + requestId;
  const record = disk.get(key);
  if (!record) throw new Error("Missing terminal record");
  const snapshot = JSON.parse(record.content);
  const { authorship, correlation, materialization } = snapshot.sections;
  expect(correlation.requestId).toBe(requestId);
  expect(authorship.materialization).toEqual(materialization);
  expect(authorship.civSetup).toMatchObject({
    mapScript: materialization.mapScript,
    matchingRowCount: 1,
    mapSeed: 43,
    gameSeed: 47,
  });
  expect(authorship.runtime).toEqual(gameB);
  const payload = { ...correlation, seed: 43, dimensions: { width: 8, height: 4 } };
  expect(authorship.log.evidencePayload).toEqual(payload);
  expect(authorship.log.completionPayload).toEqual(payload);
  expect(authorship.status).toBe("unresolved");
  expect(authorship.unresolvedLinks).toEqual(["runtime.loadedArtifact"]);

  // A positive Host stays discoverable on the same terms as older dispatch evidence.
  const aged = { ...record, content: JSON.stringify({ ...snapshot, createdAt: 1, updatedAt: 2 }) };
  disk.set(key, aged);
  const replacement = boot({
    ...host,
    identity: { serverInstanceId: "replacement", serverStartedAt: "later" },
    observation: null,
  })();
  expect((await replacement.operations.current({})).runInGame.recent).toEqual([receipt]);
  expect(await replacement.runInGame.status({ ...run, requestId })).toEqual(receipt);
  expect(await replacement.runInGame.cancel({ ...run, requestId })).toEqual(receipt);
  const detail = await replacement.runInGame.diagnostics({ diagnosticsId });
  expect(detail.ok && detail.diagnostics.sections).toEqual({
    operation: receipt,
    dispatch: "sent",
  });
  expect(JSON.stringify(detail)).not.toContain(gameB.sourceSnapshotId);
  expect(JSON.stringify(detail)).not.toContain(gameB.snapshotHash);
  expect(disk.get(key)).toEqual(aged);
  expect(calls.filter((c) => c !== "event")).toEqual([
    "acquire",
    "manifest",
    "generate",
    "temporary",
    "launch",
    "cleanup",
    "release",
  ]);
});

test("only the frozen attempt can recover or cancel a Run after losing admission", async () => {
  const { host, realization, boot, disk, calls } = fixture();
  const connect = boot({ ...host, allowedActors: [...host.allowedActors, { actor: "peer" }] });
  const author = connect().runInGame;
  const draft = structuredClone(run);
  const retained = structuredClone(draft);
  const waiting = barrier();
  const resume = barrier();
  const deploy = realization.deployTemporary;
  realization.deployTemporary = async (...args) => {
    waiting.open();
    await resume.wait;
    return deploy(...args);
  };
  const hide = { code: "NOT_FOUND" };
  const conflict = { code: "CONFLICT" };
  const next = { ...run.origin, serverInstanceId: "replacement" };
  const replacement = boot({ ...host, identity: next })().runInGame;
  try {
    const lost = author.start(draft).then(() => {
      throw new Error("reply lost");
    });
    await expect(lost).rejects.toThrow("reply lost");
    await waiting.wait;
    draft.setupConfig.mapScript = "later-edit";
    const reader = connect().runInGame;
    const active = await reader.status(retained);
    expect(active).toMatchObject({ requestId: retained.requestId, phase: "deploying" });
    const before = structuredClone([...disk]);
    const effects = [...calls];
    expect(await reader.start(retained)).toEqual(active);
    for (const changed of [
      draft,
      { ...run, seed: -1 },
      { ...run, gameSeed: 0 },
      { ...run, canonicalConfig: { ...config, config: { water: 0.43 } } },
      { ...run, worldSettings: { ...run.worldSettings, playerCount: 8 } },
      { ...run, origin: next },
      { ...run, origin: { ...run.origin, serverStartedAt: "later" } },
    ]) {
      await expect(reader.status(changed)).rejects.toMatchObject(hide);
      await expect(reader.cancel(changed)).rejects.toMatchObject(hide);
      await expect(reader.start(changed)).rejects.toMatchObject(conflict);
    }
    const absent = { ...run, requestId: crypto.randomUUID() };
    await expect(reader.status(absent)).rejects.toMatchObject(hide);
    await expect(reader.cancel(absent)).rejects.toMatchObject(hide);
    await expect(replacement.start(absent)).rejects.toMatchObject(conflict);
    for (const other of [
      connect("peer"),
      boot({ ...host, target: { ...host.target, installation: "other" } })(),
      boot({ ...host, target: { ...host.target, game: "other" } })(),
    ]) {
      await expect(other.runInGame.status(retained)).rejects.toMatchObject(hide);
      await expect(other.runInGame.cancel(retained)).rejects.toMatchObject(hide);
      await expect(other.runInGame.start(retained)).rejects.toMatchObject(conflict);
    }
    const foreign = await replacement.status(retained);
    expect(foreign).toMatchObject({ status: "uncertain", diagnosticsId: active.diagnosticsId });
    expect(await replacement.cancel(retained)).toEqual(foreign);
    expect(await replacement.start(retained)).toEqual(foreign);
    expect([...disk]).toEqual(before);
    expect(calls).toEqual(effects);
  } finally {
    resume.open();
  }
  const terminal = await until(
    () => author.status(retained),
    (r) => r.status !== "running"
  );
  expect(terminal).toMatchObject({ status: "acknowledged", host: "returned-true" });
  expect(await replacement.status(retained)).toEqual(terminal);
  expect(await replacement.start(retained)).toEqual(terminal);
  expect(calls.filter((c) => c === "acquire" || c === "launch")).toEqual(["acquire", "launch"]);
});

test("a shell-only Host acknowledgement and its legacy form recover without observing or replaying", async () => {
  const { host, client, boot, disk, calls } = fixture();
  host.observation.prepare = async () => ({
    async hostStart() {
      calls.push("launch");
      return "returned-true";
    },
  });
  await client.runInGame.start(run);
  const receipt = await until(
    () => client.runInGame.status(run),
    (r) => r.status !== "running"
  );
  expect(receipt).toEqual({
    requestId: run.requestId,
    diagnosticsId: receipt.diagnosticsId,
    status: "acknowledged",
    phase: "acknowledged",
    host: "returned-true",
    setupWrites: "none",
    settled: true,
    recoveryActions: [],
  });
  const key = "run-in-game/" + run.requestId;
  const record = disk.get(key);
  if (!record) throw new Error("Missing terminal record");
  const snapshot = JSON.parse(record.content);
  expect(snapshot.sections.dispatch).toBe("sent");
  expect(snapshot.sections).not.toHaveProperty("authorship");
  const legacy: typeof receipt = {
    ...receipt,
    status: "uncertain",
    phase: "uncertain",
    safeFailureCategory: "attribution",
    recoveryActions: ["copy-diagnostics", "retry-status"],
  };
  for (const saved of [receipt, legacy]) {
    disk.set(key, { ...record, content: JSON.stringify({ ...snapshot, receipt: saved }) });
    const next = boot({
      ...host,
      identity: { serverInstanceId: "other", serverStartedAt: "later" },
      observation: null,
    })();
    expect(await next.runInGame.status(run)).toEqual(saved);
    expect(await next.runInGame.start(run)).toEqual(saved);
    expect((await next.operations.current({})).runInGame.recent).toEqual([saved]);
  }
  // A malformed acknowledgement cannot turn an unknown native result into success.
  disk.set(key, {
    ...record,
    content: JSON.stringify({ ...snapshot, receipt: { ...receipt, host: "unknown" } }),
  });
  await expect(boot(host)().runInGame.status(run)).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
  });
  expect(calls.filter((c) => c === "launch")).toHaveLength(1);
});

test("an unsupported Run verdict fails closed without invalidating the same-ID Save", async () => {
  const { client, host, disk, calls, boot } = fixture();
  const { requestId, diagnosticsId } = await client.runInGame.start(run);
  const terminal = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (v) => v.status === "acknowledged"
  );
  await client.saveDeploy.start({ ...save, requestId });
  const saved = await until(
    () => client.saveDeploy.status({ requestId }),
    (v) => v.status === "complete"
  );
  expect(await client.operations.current({})).toMatchObject({
    saveDeploy: { active: null, recent: [saved] },
    runInGame: { active: null, recent: [terminal] },
  });

  const key = "run-in-game/" + requestId;
  const record = disk.get(key);
  if (!record) throw new Error("Missing terminal record");
  const receipt = {
    requestId,
    diagnosticsId,
    status: "completed",
    phase: "completed",
    recoveryActions: [],
  };
  disk.set(key, { ...record, content: JSON.stringify({ ...JSON.parse(record.content), receipt }) });
  const before = structuredClone([...disk]);
  const effects = [...calls];
  const reader = boot({ ...host, observation: null })();
  const invalid = { code: "INTERNAL_SERVER_ERROR" };
  await expect(reader.runInGame.status({ ...run, requestId })).rejects.toMatchObject(invalid);
  await expect(reader.runInGame.cancel({ ...run, requestId })).rejects.toMatchObject(invalid);
  await expect(reader.operations.current({})).rejects.toMatchObject(invalid);
  expect(await reader.runInGame.diagnostics({ diagnosticsId })).toEqual({
    ok: false,
    diagnosticsId,
    reason: "unavailable",
  });
  expect(await reader.saveDeploy.status({ requestId })).toEqual(saved);
  await expect(reader.runInGame.start(run)).rejects.toMatchObject(invalid);
  expect([...disk]).toEqual(before);
  expect(calls).toEqual(effects);
});

test("a competing Save cannot wait behind a writer while its record lookup is delayed", async () => {
  const { host, client, calls } = fixture();
  const reading = barrier(),
    resume = barrier();
  const read = host.records.read;
  host.records.read = async (key) => {
    if (key.requestId === save.requestId) {
      reading.open();
      await resume.wait;
    }
    return read(key);
  };
  const delayed = client.saveDeploy.start(save);
  await reading.wait;
  const { requestId } = await client.runInGame.start(run);
  await until(
    () => client.runInGame.status({ ...run, requestId }),
    (r) => r.status === "acknowledged"
  );
  resume.open();
  await expect(delayed).rejects.toMatchObject({ code: "CONFLICT" });
  expect(calls).not.toContain("write");
});

test("a confirmed copy survives cleanup failure, even if the original response was lost", async () => {
  const { host, realization, client, calls, boot } = fixture();
  host.ownership.tryAcquire = async () => ({
    acquired: true,
    tryBindInstallation: () => ({
      realization,
      async release() {
        throw new Error("private lock path");
      },
    }),
    async release() {},
  });
  await client.saveDeploy.start(save);
  const terminal = await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (r) => r.status === "failed"
  );
  expect(terminal).toMatchObject({ safeFailureCategory: "cleanup", saved: true, deployed: true });
  expect(terminal.recoveryActions).not.toContain("retry-save-deploy");
  expect(JSON.stringify(terminal)).not.toContain("private");
  expect(await boot()().saveDeploy.start(save)).toEqual(terminal);
  expect(calls.filter((c) => c === "stable")).toHaveLength(1);
  expect(calls).not.toContain("rollback");
});

test("a failed copy rolls back only the saved revision and leaves installed bytes unconfirmed", async () => {
  const { realization, client, calls } = fixture();
  realization.deployStable = async () => {
    throw new Error("partial copy");
  };
  await client.saveDeploy.start(save);
  const terminal = await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (r) => r.status === "failed"
  );
  expect(terminal).toMatchObject({ safeFailureCategory: "deployment", saved: false });
  expect(terminal).not.toHaveProperty("deployed");
  expect(calls.filter((c) => c === "rollback")).toHaveLength(1);
});

test("unknown, unreadable and malformed records stay distinct and refuse unsafe work", async () => {
  const { client, host, disk, calls } = fixture();
  const requestId = save.requestId;
  await expect(client.saveDeploy.status({ requestId })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  disk.set("save-deploy/" + requestId, {
    key: { requestId, kind: "save-deploy" },
    content: "{}",
    revision: "bad",
  });
  await expect(client.saveDeploy.status({ requestId })).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
  });
  host.records.read = async () => {
    throw new Error("unreadable");
  };
  await expect(client.saveDeploy.start(save)).rejects.toMatchObject({
    code: "SERVICE_UNAVAILABLE",
    data: { beforeWrite: true },
  });
  await expect(client.runInGame.start(run)).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
  });
  expect(calls).not.toContain("write");
  expect(calls).not.toContain("launch");
});

test("a stale write cannot overwrite a newer receipt or launch without a durable boundary", async () => {
  const { host, client, calls } = fixture();
  const write = host.records.write;
  host.records.write = async (record, expected) =>
    !record.content.includes('"starting-game"') && write(record, expected);
  const { requestId } = await client.runInGame.start(run);
  const result = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (v) => v.status !== "running"
  );
  expect(result.status).toBe("failed");
  expect(calls).not.toContain("launch");
  expect(calls).toContain("cleanup");
});

test("a lost terminal write survives restart as uncertainty even if durable evidence stops earlier", async () => {
  const { client, host, calls, boot } = fixture();
  const write = host.records.write;
  host.records.write = async (record, expected) => {
    if (calls.includes("launch")) throw new Error("disk full");
    return write(record, expected);
  };
  const { requestId } = await client.runInGame.start(run);
  const live = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (r) => r.status !== "running"
  );
  expect(live.status).toBe("uncertain");
  const restart = boot({
    ...host,
    identity: { serverInstanceId: "second", serverStartedAt: "boot2" },
  })();
  const receipt = await restart.runInGame.cancel({ ...run, requestId });
  expect(receipt).toMatchObject({ status: "uncertain", safeFailureCategory: "ownership" });
  expect(receipt.recoveryActions).not.toContain("retry-run");
  expect((await restart.operations.current({})).runInGame.recent).toEqual([receipt]);
  expect(calls.filter((c) => c === "launch")).toHaveLength(1);
});

for (const failure of ["ownership", "cleanup"] as const) {
  test("a positive Host survives a subsequent " + failure + " error", async () => {
    const { client, host, realization, boot, calls } = fixture();
    if (failure === "ownership") {
      const write = host.records.write;
      host.records.write = async (record, revision) => {
        const receipt = JSON.parse(record.content).receipt;
        if (receipt.status === "running" && receipt.host === "returned-true")
          throw new Error("checkpoint unavailable");
        return write(record, revision);
      };
    } else {
      const generate = realization.generate;
      realization.generate = async (...args) => ({
        ...(await generate(...args)),
        async cleanup() {
          throw new Error("cleanup unavailable");
        },
      });
    }
    await client.runInGame.start(run);
    const receipt = await until(
      () => client.runInGame.status(run),
      (r) => r.status !== "running"
    );
    expect(receipt).toMatchObject({
      status: "uncertain",
      settled: true,
      host: "returned-true",
      safeFailureCategory: failure,
    });
    const next = boot({ ...host, observation: null })().runInGame;
    expect(await next.status(run)).toEqual(receipt);
    expect(await next.start(run)).toEqual(receipt);
    expect(calls.filter((c) => c === "launch")).toHaveLength(1);
  });
}

test("a failed final write keeps the confirmed dispatch without repeating it", async () => {
  const { client, host, boot, calls } = fixture();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (JSON.parse(record.content).receipt.status === "acknowledged") throw new Error("disk full");
    return write(record, revision);
  };
  const { requestId, diagnosticsId } = await client.runInGame.start(run);
  const local = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (r) => r.status !== "running"
  );
  expect(local).toMatchObject({
    status: "uncertain",
    host: "returned-true",
    safeFailureCategory: "cleanup",
  });
  expect(local).not.toHaveProperty("settled");
  const replacement = boot({ ...host, observation: null })();
  const recovered = await replacement.runInGame.cancel({ ...run, requestId });
  expect(recovered).not.toHaveProperty("settled");
  expect(recovered).toMatchObject({
    setupWrites: "none",
    host: "returned-true",
    status: "uncertain",
    safeFailureCategory: "ownership",
    recoveryActions: ["copy-diagnostics", "retry-status"],
  });
  const detail = await replacement.runInGame.diagnostics({ diagnosticsId });
  expect(detail.ok && detail.diagnostics.sections).toEqual({
    operation: recovered,
    dispatch: "sent",
  });
  expect(calls.filter((c) => ["launch", "cleanup", "release"].includes(c))).toEqual([
    "launch",
    "cleanup",
    "release",
  ]);
});

test("a settled failure outlives recent history without disturbing a live Save using the same ID", async () => {
  const { host, realization, client, disk } = fixture();
  const prepare = host.observation.prepare;
  host.observation.prepare = async (options) => ({
    ...(await prepare(options)),
    async hostStart() {
      return "withheld" as const;
    },
  });
  const { requestId, diagnosticsId } = await client.runInGame.start(run);
  const refused = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (v) => v.status !== "running"
  );
  expect(refused).toMatchObject({
    status: "failed",
    safeFailureCategory: "runtime-control",
    recoveryActions: ["copy-diagnostics"],
  });
  const record = disk.get("run-in-game/" + requestId);
  if (!record) throw new Error("Missing Run");
  disk.set("run-in-game/" + requestId, {
    ...record,
    content: JSON.stringify({ ...JSON.parse(record.content), createdAt: 1, updatedAt: 2 }),
  });
  const hold = barrier();
  realization.deployStable = async () => {
    await hold.wait;
    return { deployed: true };
  };
  await client.saveDeploy.start({ ...save, requestId });
  expect((await client.operations.current({})).runInGame.recent).toEqual([]);
  expect(await client.runInGame.status({ ...run, requestId })).toEqual(refused);
  const detail = await client.runInGame.diagnostics({ diagnosticsId });
  expect(detail.ok && detail.diagnostics.sections).toEqual({
    operation: refused,
    dispatch: "refused",
  });
  expect((await client.saveDeploy.status({ requestId })).status).toBe("running");
  await expect(client.runInGame.start(run)).rejects.toMatchObject({ code: "CONFLICT" });
  hold.open();
  await until(
    () => client.saveDeploy.status({ requestId }),
    (v) => v.status === "complete"
  );
});

test("after expiry only an exact, durably settled cancellation can be recovered", async () => {
  const { client, host, disk, boot } = fixture();
  const receipt = await client.runInGame.cancel({ ...run, condition: "only-if-unadmitted" });
  const key = "run-in-game/" + run.requestId;
  const record = disk.get(key);
  if (!record) throw new Error("Missing withdrawal");
  const aged = { ...JSON.parse(record.content), createdAt: 1, updatedAt: 2 };
  disk.set(key, { ...record, content: JSON.stringify(aged) });
  const peer = boot({
    ...host,
    identity: { ...host.identity, serverInstanceId: "new" },
    observation: null,
  })();
  expect((await peer.operations.current({})).runInGame.recent).toEqual([]);
  expect(await peer.runInGame.status(run)).toEqual(receipt);
  for (const changed of [
    { ...run, gameSeed: 0 },
    { ...run, origin: { ...run.origin, serverStartedAt: "new" } },
  ])
    await expect(peer.runInGame.status(changed)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(client.runInGame.start(run)).rejects.toMatchObject({ code: "CONFLICT" });
  expect((await peer.operations.current({})).runInGame.recent).toEqual([]);

  // Older records lack settlement evidence, even when the status looks terminal.
  delete aged.receipt.settled;
  disk.set(key, { ...record, content: JSON.stringify(aged) });
  await expect(peer.runInGame.status(run)).rejects.toMatchObject({ code: "GONE" });
  await expect(client.runInGame.start(run)).rejects.toMatchObject({ code: "CONFLICT" });
});

test("replacing an admitted config after submission cannot change the source snapshot", async () => {
  const { realization, client } = fixture();
  const data = { ...config, config: { water: 0.37 } };
  const prepared = realization.prepareSource;
  let source;
  realization.prepareSource = async (input) => {
    source = input.canonicalConfig;
    return prepared(input);
  };
  await client.saveDeploy.start({ ...save, canonicalConfig: data });
  data.config.water = 1;
  await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (v) => v.status === "complete"
  );
  expect(source).toMatchObject({ config: { water: 0.37 } });
  expect(Object.isFrozen(source)).toBe(true);
});

test("record store errors never appear as empty current state and expose no private data", async () => {
  const { host, client } = fixture();
  host.records.list = async () => {
    throw new Error("private storage path");
  };
  await expect(client.operations.current({})).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    defined: true,
  });
  expect(await client.runInGame.diagnostics({ diagnosticsId: "id" })).toEqual({
    ok: false,
    reason: "unavailable",
    diagnosticsId: "id",
  });
});

test("failed Save receipt persistence preserves confirmed effects locally and cannot prove deployment after restart", async () => {
  const { client, host, boot, calls } = fixture();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (record.content.includes('"complete"')) throw new Error("terminal write failed");
    return write(record, revision);
  };
  await client.saveDeploy.start(save);
  const receipt = await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (r) => r.status === "failed"
  );
  expect(receipt).toMatchObject({ saved: true, deployed: true, safeFailureCategory: "cleanup" });
  const restarted = boot({
    ...host,
    identity: { serverInstanceId: "new", serverStartedAt: "later" },
  })();
  const { requestId, ...expected } = save;
  const recovered = await restarted.saveDeploy.status({ requestId, expected });
  expect(recovered).toEqual({
    requestId: save.requestId,
    status: "uncertain",
    phase: "unknown",
    ok: false,
    safeFailureCategory: "ownership",
    recoveryActions: ["retry-status"],
  });
  expect(await restarted.saveDeploy.start(save)).toEqual(recovered);
  expect(calls.filter((c) => c === "write")).toHaveLength(1);
});

test("an expired Save identity cannot silently be reused", async () => {
  const { client, disk, calls } = fixture();
  await client.saveDeploy.start(save);
  await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (v) => v.status === "complete"
  );
  const key = "save-deploy/" + save.requestId;
  const record = disk.get(key);
  if (!record) throw new Error("Missing Save");
  disk.set(key, {
    ...record,
    content: JSON.stringify({ ...JSON.parse(record.content), createdAt: 1, updatedAt: 2 }),
  });
  await expect(client.saveDeploy.status({ requestId: save.requestId })).rejects.toMatchObject({
    code: "GONE",
  });
  await expect(client.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
  expect(calls.filter((c) => c === "write")).toHaveLength(1);
});

for (const scenario of ["different source", "legacy record without source"]) {
  test("Save and Run recovery refuses a " + scenario + " without erasing receipts", async () => {
    const { client, host, boot, disk, calls } = fixture();
    await client.saveDeploy.start(save);
    const { requestId: saveId, ...expected } = save;
    const lookup = { requestId: saveId, expected };
    await until(
      () => client.saveDeploy.status(lookup),
      (v) => v.status === "complete"
    );
    const { requestId, diagnosticsId } = await client.runInGame.start(run);
    await until(
      () => client.runInGame.status({ ...run, requestId }),
      (v) => v.status === "acknowledged"
    );
    if (scenario === "legacy record without source") {
      for (const [id, record] of disk) {
        const snapshot = JSON.parse(record.content);
        delete snapshot.target.source;
        disk.set(id, { ...record, content: JSON.stringify(snapshot) });
      }
    }
    const original = Array.from(disk.values());
    const target =
      scenario === "different source" ? { ...host.target, source: "repo-b" } : host.target;
    const replacement = { serverInstanceId: "replacement", serverStartedAt: "later" };
    const peer = boot({
      ...host,
      target,
      identity: replacement,
    })();
    await expect(peer.saveDeploy.status(lookup)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(peer.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(peer.runInGame.status({ ...run, requestId })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(peer.runInGame.cancel({ ...run, requestId })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await peer.runInGame.diagnostics({ diagnosticsId })).toEqual({
      ok: false,
      diagnosticsId,
      reason: "not-found",
    });
    const empty = { active: null, recent: [] };
    expect(await peer.operations.current({})).toMatchObject({
      saveDeploy: empty,
      runInGame: empty,
    });
    expect(Array.from(disk.values())).toEqual(original);
    expect(calls.filter((c) => c === "write" || c === "launch")).toEqual(["write", "launch"]);
    const fresh = { ...save, origin: replacement, requestId: "new-save" };
    await peer.saveDeploy.start(fresh);
    const result = await until(
      () => peer.saveDeploy.status({ requestId: fresh.requestId }),
      (v) => v.status === "complete"
    );
    expect((await peer.operations.current({})).saveDeploy.recent).toEqual([result]);
  });
}

test("an empty source refuses map writes before acquisition", async () => {
  const { host, boot, disk, calls } = fixture();
  const client = boot({ ...host, target: { ...host.target, source: "" } })();
  const denied = { code: "SERVICE_UNAVAILABLE", data: { beforeWrite: true } };
  await expect(client.saveDeploy.start(save)).rejects.toMatchObject(denied);
  await expect(client.runInGame.start(run)).rejects.toMatchObject(denied);
  expect(disk.size).toBe(0);
  expect(calls).toEqual([]);
});

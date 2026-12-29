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
  await expect(newClient.saveDeploy.start({ ...save, intent: "create" })).rejects.toMatchObject({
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
    () => client.runInGame.status({ requestId }),
    (r) => r.status === "completed"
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
  await expect(client.runInGame.start(run)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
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
    () => client.runInGame.status({ requestId }),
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
    () => client.runInGame.status({ requestId }),
    (r) => r.status !== "running"
  );
  expect(live.status).toBe("uncertain");
  const restart = boot({
    ...host,
    identity: { serverInstanceId: "second", serverStartedAt: "boot2" },
  })();
  const receipt = await restart.runInGame.cancel({ requestId });
  expect(receipt).toMatchObject({ status: "uncertain", safeFailureCategory: "ownership" });
  expect(receipt.recoveryActions).not.toContain("retry-run");
  expect((await restart.operations.current({})).runInGame.recent).toEqual([receipt]);
  expect(calls.filter((c) => c === "launch")).toHaveLength(1);
});

test("expired Run keeps private diagnostics without disturbing a live Save using the same ID", async () => {
  const { realization, client, disk } = fixture();
  const { requestId, diagnosticsId } = await client.runInGame.start(run);
  await until(
    () => client.runInGame.status({ requestId }),
    (v) => v.status === "completed"
  );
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
  await expect(client.runInGame.status({ requestId })).rejects.toMatchObject({ code: "GONE" });
  expect((await client.runInGame.diagnostics({ diagnosticsId })).ok).toBe(true);
  expect((await client.saveDeploy.status({ requestId })).status).toBe("running");
  await expect(client.runInGame.start(run)).rejects.toMatchObject({ code: "CONFLICT" });
  hold.open();
  await until(
    () => client.saveDeploy.status({ requestId }),
    (v) => v.status === "complete"
  );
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
      () => client.runInGame.status({ requestId }),
      (v) => v.status === "completed"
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
    await expect(peer.runInGame.status({ requestId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(peer.runInGame.cancel({ requestId })).rejects.toMatchObject({ code: "NOT_FOUND" });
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

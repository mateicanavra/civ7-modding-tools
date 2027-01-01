import { expect, test } from "bun:test";
import { barrier, fixture, save, until } from "../support/service/fixture.js";

const key = { requestId: save.requestId };
const peerIdentity = { serverInstanceId: "other", serverStartedAt: "later" };

test("a concurrent daemon can follow a held Save without claiming or replaying it", async () => {
  const { host, realization, client, boot, calls, disk } = fixture();
  const peer = boot({ ...host, identity: peerIdentity })();
  const copying = barrier(),
    resume = barrier();
  const deploy = realization.deployStable;
  realization.deployStable = async (revision) => {
    copying.open();
    await resume.wait;
    return deploy(revision);
  };
  const dropped = client.saveDeploy.start(save).then(() => {
    throw new Error("lost reply");
  });
  await expect(dropped).rejects.toThrow("lost reply");
  await copying.wait;
  try {
    const record = Array.from(disk.values());
    expect(await client.saveDeploy.status(key)).toMatchObject({
      status: "running",
      phase: "deploying",
    });
    const unknown = await peer.saveDeploy.status(key);
    expect(unknown).toEqual({
      ...key,
      ok: false,
      status: "uncertain",
      phase: "unknown",
      safeFailureCategory: "ownership",
      recoveryActions: ["retry-status"],
    });
    expect((await peer.operations.current({})).saveDeploy).toEqual({
      active: null,
      recent: [unknown],
    });
    expect(await peer.saveDeploy.start(save)).toEqual(unknown);
    await expect(
      peer.saveDeploy.start({
        ...save,
        canonicalConfig: { ...save.canonicalConfig, config: { water: 0.8 } },
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(Array.from(disk.values())).toEqual(record);
    expect(calls.filter((c) => c === "acquire")).toHaveLength(1);
    expect(calls).not.toContain("release");
  } finally {
    resume.open();
  }
  const result = await until(
    () => client.saveDeploy.status(key),
    (r) => r.status === "complete"
  );
  expect(await peer.saveDeploy.status(key)).toEqual(result);
  expect((await peer.operations.current({})).saveDeploy).toEqual({
    active: null,
    recent: [result],
  });
  expect(await peer.saveDeploy.start(save)).toEqual(result);
  for (const step of ["acquire", "write", "stable", "release"])
    expect(calls.filter((c) => c === step)).toHaveLength(1);
});

test("shared records never disclose results for another game, installation, source or actor", async () => {
  const { client, host, boot, calls } = fixture();
  const started = await client.saveDeploy.start(save);
  const receipt = await until(
    () => client.saveDeploy.status(key),
    (r) => r.status === "complete"
  );
  for (const [actor, target] of [
    ["editor", { ...host.target, game: "another-game" }],
    ["editor", { ...host.target, installation: "another-installation" }],
    ["editor", { ...host.target, source: "repo-b" }],
    ["other", host.target],
  ] as const) {
    const peer = boot({ ...host, identity: peerIdentity, target, allowedActors: [{ actor }] })(
      actor
    );
    await expect(peer.saveDeploy.status(key)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await peer.operations.current({})).saveDeploy).toEqual({ active: null, recent: [] });
    await expect(peer.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
  }
  expect(started.requestId).toBe(receipt.requestId);
  expect(calls.filter((c) => c === "write")).toHaveLength(1);
  expect(await client.saveDeploy.status(key)).toEqual(receipt);
});

test("a stale first read during identical simultaneous admissions never schedules another copy", async () => {
  const { client, host, boot, calls } = fixture();
  const reading = barrier(),
    resume = barrier();
  let stale = true;
  let binds = 0;
  const peer = boot({
    ...host,
    ownership: {
      async tryAcquire(target, key) {
        const lease = await host.ownership.tryAcquire(target, key);
        if (!lease.acquired) return lease;
        return {
          ...lease,
          tryBindInstallation() {
            binds++;
            return null;
          },
        };
      },
    },
    records: {
      ...host.records,
      async read(request) {
        if (stale) {
          stale = false;
          reading.open();
          await resume.wait;
          return null;
        }
        return host.records.read(request);
      },
    },
  })();
  const delayed = peer.saveDeploy.start(save);
  await reading.wait;
  await client.saveDeploy.start(save);
  const receipt = await until(
    () => client.saveDeploy.status(key),
    (r) => r.status === "complete"
  );
  resume.open();
  expect(await delayed).toEqual(receipt);
  expect(binds).toBe(0);
  expect(calls.filter((c) => c === "write")).toHaveLength(1);
  expect(calls.filter((c) => c === "stable")).toHaveLength(1);
});

test("losing the acknowledgment of a committed Save result preserves the same result for both daemons", async () => {
  const { host, client, boot, calls } = fixture();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    const committed = await write(record, revision);
    if (committed && JSON.parse(record.content).receipt.status === "complete")
      throw new Error("lost commit reply");
    return committed;
  };
  await client.saveDeploy.start(save);
  const result = await until(
    () => client.saveDeploy.status(key),
    (r) => r.status !== "running"
  );
  expect(result).toMatchObject({ status: "complete", saved: true, deployed: true });
  const peer = boot({ ...host, identity: peerIdentity })();
  expect(await peer.saveDeploy.start(save)).toEqual(result);
  expect(calls.filter((c) => c === "stable")).toHaveLength(1);
});

test("a lost admission acknowledgment without a confirmed writer never authorizes another Save", async () => {
  const { host, client, boot, calls } = fixture();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (await write(record, revision)) throw new Error("lost admission reply");
    return false;
  };
  const receipt = await client.saveDeploy.start(save);
  expect(receipt).toMatchObject({ status: "uncertain", recoveryActions: ["retry-status"] });
  const peer = boot({ ...host, identity: peerIdentity })();
  expect(await peer.saveDeploy.start(save)).toEqual(receipt);
  expect(calls.filter((c) => c === "acquire")).toHaveLength(1);
  expect(calls).not.toContain("write");
});

test("status proves the exact submitted Save after restart without admitting any work", async () => {
  const { host, client, boot, calls, disk } = fixture();
  await client.saveDeploy.start(save);
  const original = await until(
    () => client.saveDeploy.status(key),
    (r) => r.status === "complete"
  );
  const peer = boot({ ...host, identity: peerIdentity })();
  const actions = [...calls],
    records = Array.from(disk.values());
  const { requestId, ...expected } = save;
  expect(await peer.saveDeploy.status({ requestId, expected })).toEqual(original);
  for (const changed of [
    { ...expected, origin: { ...save.origin, serverStartedAt: "later" } },
    { ...expected, origin: { ...save.origin, serverInstanceId: "other" } },
    {
      origin: expected.origin,
      canonicalConfig: expected.canonicalConfig,
      intent: "create" as const,
    },
    { ...expected, canonicalConfig: { ...expected.canonicalConfig, config: { water: 0.8 } } },
  ]) {
    await expect(peer.saveDeploy.status({ ...key, expected: changed })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  }
  await expect(peer.saveDeploy.status({ requestId: "missing", expected })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  expect(await peer.saveDeploy.status(key)).toEqual(original);
  expect(calls).toEqual(actions);
  expect(Array.from(disk.values())).toEqual(records);
});

test("a replacement cannot admit a stale Save or substitute its own identical receipt", async () => {
  const a = fixture();
  const b = fixture();
  const peer = b.boot({
    ...b.host,
    identity: peerIdentity,
    target: { ...b.host.target, installation: "other-mods" },
  })();
  const { requestId, ...expected } = save;
  const conflict = { code: "CONFLICT", data: { requestId, beforeWrite: true } };
  // The daemon changed between the editor reading current and its POST.
  for (const origin of [
    save.origin,
    { ...peerIdentity, serverInstanceId: save.origin.serverInstanceId },
    { ...peerIdentity, serverStartedAt: save.origin.serverStartedAt },
  ]) {
    await expect(peer.saveDeploy.start({ ...save, origin })).rejects.toMatchObject(conflict);
  }
  expect(b.calls).toEqual([]);
  expect(b.disk.size).toBe(0);

  await a.client.saveDeploy.start(save);
  const original = await until(
    () => a.client.saveDeploy.status({ requestId, expected }),
    (r) => r.status === "complete"
  );
  const local = { ...expected, origin: peerIdentity };
  await peer.saveDeploy.start({ requestId, ...local });
  const other = await until(
    () => peer.saveDeploy.status({ requestId, expected: local }),
    (r) => r.status === "complete"
  );
  expect(other).toEqual(original);
  expect((await peer.operations.current({})).saveDeploy.recent).toEqual([original]);
  const before = [...b.calls];
  await expect(peer.saveDeploy.status({ requestId, expected })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await expect(peer.saveDeploy.start(save)).rejects.toMatchObject(conflict);
  expect(b.calls).toEqual(before);
  expect(b.calls.filter((step) => step === "stable")).toHaveLength(1);
});

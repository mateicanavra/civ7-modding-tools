import { expect, test } from "bun:test";
import { barrier, fixture, run, until } from "../support/service/fixture.js";

const withdrawal = { ...run, condition: "only-if-unadmitted" as const };
const missing = { code: "NOT_FOUND" };
const cancelled = {
  requestId: run.requestId,
  status: "cancelled",
  settled: true,
  setupWrites: "none",
  host: "withheld",
};

test("withdrawal closes only the exact key without binding an installation or preparing a shell", async () => {
  const { client, host, calls, disk, boot } = fixture();
  const acquire = host.ownership.tryAcquire;
  host.ownership.tryAcquire = async (...args) => {
    const claim = await acquire(...args);
    if (!claim.acquired) return claim;
    return {
      ...claim,
      tryBindInstallation() {
        calls.push("bind");
        return null;
      },
    };
  };
  const api = client.runInGame;
  await expect(api.cancel(run)).rejects.toMatchObject(missing);
  await expect(
    api.cancel({ ...withdrawal, origin: { ...run.origin, serverStartedAt: "other" } })
  ).rejects.toMatchObject(missing);
  expect(disk.size).toBe(0);
  const receipt = await api.cancel(withdrawal);
  expect(receipt).toMatchObject(cancelled);
  const before = [...disk];
  expect(await api.status(run)).toEqual(receipt);
  expect(await api.cancel(withdrawal)).toEqual(receipt);
  expect(await api.start(run)).toEqual(receipt);
  await expect(api.cancel({ ...withdrawal, seed: run.seed + 1 })).rejects.toMatchObject(missing);
  await expect(api.start({ ...run, gameSeed: run.gameSeed + 1 })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  for (const peer of [
    boot({ ...host, allowedActors: [{ actor: "peer" }] })("peer"),
    boot({ ...host, target: { ...host.target, installation: "elsewhere" } })(),
    boot({ ...host, target: { ...host.target, source: "other" } })(),
  ])
    await expect(peer.runInGame.cancel(withdrawal)).rejects.toMatchObject(missing);
  expect([...disk]).toEqual(before);
  expect(calls).toEqual(["acquire", "event", "release"]);
});

test("a pending admission cannot be withdrawn and a later withdrawal never aborts it", async () => {
  const { client, host, realization, calls } = fixture();
  const api = client.runInGame;
  const pending = barrier(),
    admit = barrier(),
    generating = barrier(),
    resume = barrier();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (revision === null) {
      pending.open();
      await admit.wait;
    }
    return write(record, revision);
  };
  const generate = realization.generate;
  realization.generate = async (...args) => {
    generating.open();
    await resume.wait;
    return generate(...args);
  };
  const opening = api.start(run);
  try {
    await pending.wait;
    await expect(api.cancel(withdrawal)).rejects.toMatchObject(missing);
    admit.open();
    const { diagnosticsId } = await opening;
    await generating.wait;
    for (let i = 0; i < 2; i++)
      expect(await api.cancel(withdrawal)).toMatchObject({
        status: "running",
        diagnosticsId,
        canCancel: true,
      });
    await expect(
      api.cancel({ ...withdrawal, requestId: crypto.randomUUID() })
    ).rejects.toMatchObject(missing);
    expect(await api.cancel(run)).toMatchObject({ status: "running", canCancel: false });
  } finally {
    admit.open();
    resume.open();
  }
  expect(
    await until(
      () => api.status(run),
      (r) => r.status !== "running"
    )
  ).toMatchObject(cancelled);
  expect(calls).not.toContain("launch");
});

test("a lost record acknowledgement is inconclusive until exact recovery", async () => {
  const { client, host, calls, boot } = fixture();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    await write(record, revision);
    throw new Error("lost acknowledgement");
  };
  await expect(client.runInGame.cancel(withdrawal)).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
  });
  const peer = boot({
    ...host,
    observation: null,
    identity: { ...host.identity, serverInstanceId: "new" },
  })().runInGame;
  const receipt = await peer.status(run);
  expect(receipt).toMatchObject(cancelled);
  expect(await client.runInGame.start(run)).toEqual(receipt);
  await expect(
    peer.cancel({ ...withdrawal, requestId: crypto.randomUUID() })
  ).rejects.toMatchObject(missing);
  expect(calls).toEqual(["acquire", "release"]);
});

test("a stale miss before the writer claim cannot replace an admission", async () => {
  const { client, host, disk, calls } = fixture();
  const api = client.runInGame;
  await api.start(run);
  const receipt = await until(
    () => api.status(run),
    (r) => r.status !== "running"
  );
  const before = [...disk];
  const read = host.records.read;
  let first = true;
  host.records.read = async (key) => {
    if (!first) return read(key);
    first = false;
    return null;
  };
  expect(await api.cancel(withdrawal)).toEqual(receipt);
  expect([...disk]).toEqual(before);
  expect(calls.filter((call) => call === "launch")).toHaveLength(1);
});

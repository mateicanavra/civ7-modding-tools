import { expect, test } from "bun:test";
import { barrier, fixture, run, until } from "../support/service/fixture.js";

test("unsupported intent never claims a writer or touches the shell", async () => {
  const { client, calls, disk, host } = fixture();
  host.observation.prepare = async () => {
    throw new Error("unexpected shell read");
  };
  for (const worldSettings of [
    { mapSize: "MAPSIZE_STANDARD" },
    { ...run.worldSettings, mapSize: "MAPSIZE_SMALL" },
    { ...run.worldSettings, playerCount: 8 },
    { ...run.worldSettings, resources: "other" },
  ])
    await expect(client.runInGame.start({ ...run, worldSettings })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: {
        requestId: run.requestId,
        beforeWrite: true,
        safeFailureCategory: "request-validation",
      },
    });
  for (const overrides of [
    { mapScript: "unrelated" },
    { savedConfig: { id: "saved", displayName: "saved", fileName: "saved.Civ7Cfg" } },
    { playerOptions: [{ playerId: 6, options: {} }] },
  ])
    await expect(
      client.runInGame.start({ ...run, setupConfig: { ...run.setupConfig, ...overrides } })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(
    client.runInGame.start({
      ...run,
      worldSettings: { ...run.worldSettings, resources: "strategic" },
      setupConfig: { ...run.setupConfig, gameOptions: { Difficulty: "DIFFICULTY_SOVEREIGN" } },
    })
  ).rejects.toMatchObject({
    code: "BAD_REQUEST",
    data: { safeFailureCategory: "request-validation", beforeWrite: true },
  });
  expect(calls).toEqual([]);
  expect(disk.size).toBe(0);
});

test("the resource label survives admission and distinguishes otherwise identical attempts", async () => {
  const { client, host, calls } = fixture();
  const api = client.runInGame;
  const labeled = (resources: string) => ({
    ...run,
    worldSettings: { ...run.worldSettings, resources },
  });
  const original = labeled("strategic");
  const prepare = host.observation.prepare;
  const labels: (string | undefined)[] = [];
  host.observation.prepare = async (input) => {
    labels.push(input.launchEnvelope.worldSettings.resources);
    return prepare(input);
  };
  const opening = await api.start(original);
  const receipt = await until(
    () => api.status(original),
    (r) => r.status !== "running"
  );
  expect(receipt).toMatchObject({ diagnosticsId: opening.diagnosticsId, settled: true });
  for (const changed of [labeled("balanced"), run]) {
    await expect(api.status(changed)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(api.start(changed)).rejects.toMatchObject({ code: "CONFLICT" });
  }
  expect(await api.start(original)).toEqual(receipt);
  const fresh = { ...labeled("balanced"), requestId: crypto.randomUUID() };
  await api.start(fresh);
  await until(
    () => api.status(fresh),
    (r) => r.status !== "running"
  );
  expect(labels).toEqual(["strategic", "balanced"]);
  expect(calls.filter((c) => c === "launch")).toHaveLength(2);
});

test("unready shell stops an admitted attempt before manifest, installation or setup", async () => {
  const { client, calls, host } = fixture();
  host.observation.prepare = async ({ desiredScript, correlation, playerIds }) => {
    calls.push("inspect");
    expect(correlation.requestId).toBe(run.requestId);
    expect(playerIds).toEqual([0, 1, 2, 3, 4, 5]);
    expect(desiredScript).toBe("{mod-swooper-studio-run}/maps/studio-run.js");
    throw new Error("shell replaced");
  };
  const first = await client.runInGame.start(run);
  expect(first).toMatchObject({ canCancel: true });
  const receipt = await until(
    () => client.runInGame.status(run),
    (r) => r.status !== "running"
  );
  expect(receipt).toMatchObject({
    status: "failed",
    safeFailureCategory: "runtime-control",
    host: "withheld",
    setupWrites: "none",
    settled: true,
  });
  expect(calls.filter((c) => c !== "event")).toEqual(["acquire", "inspect", "release"]);
});

for (const outcome of [
  "lost apply",
  "roster drift",
  "lost host",
  "accepted",
  "rejected",
] as const) {
  test("one Start keeps independent durable facts through " + outcome, async () => {
    const { client, host, boot, disk, calls } = fixture();
    const prepared = host.observation.prepare;
    const applying = barrier(),
      resume = barrier();
    const checkpoint = () => JSON.parse(disk.get("run-in-game/" + run.requestId)!.content).receipt;
    const checkpoints: unknown[] = [];
    host.observation.prepare = async (input) => ({
      ...(await prepared(input)),
      async apply(installed) {
        checkpoints.push(checkpoint());
        calls.push("apply");
        applying.open();
        await resume.wait;
        if (outcome === "lost apply") throw new Error("late setup completion");
        return {
          setupWrites: "observed",
          ready: installed.materialization.mapScript === input.desiredScript,
        };
      },
      async hostStart() {
        checkpoints.push(checkpoint());
        if (outcome === "roster drift") return "withheld";
        calls.push("host");
        if (outcome === "lost host") throw new Error("lost host response");
        return outcome === "accepted" ? "returned-true" : "returned-false";
      },
    });
    const api = client.runInGame;
    const opening = await api.start(run);
    await applying.wait;
    const peer = boot({
      ...host,
      observation: null,
      identity: { ...host.identity, serverInstanceId: "other" },
    })().runInGame;
    try {
      expect(await api.cancel(run)).toMatchObject({
        status: "running",
        canCancel: false,
        setupWrites: "possible",
        host: "withheld",
      });
      const provisional = await peer.status(run);
      expect(provisional).toMatchObject({
        status: "uncertain",
        safeFailureCategory: "ownership",
        diagnosticsId: opening.diagnosticsId,
      });
      expect(provisional).not.toHaveProperty("settled");
      expect(provisional).not.toHaveProperty("canCancel");
    } finally {
      resume.open();
    }
    const receipt = await until(
      () => api.status(run),
      (r) => r.status !== "running"
    );
    expect(checkpoints[0]).toMatchObject({ setupWrites: "possible", host: "withheld" });
    if (outcome !== "lost apply")
      expect(checkpoints[1]).toMatchObject({ setupWrites: "observed", host: "unknown" });
    const withheld = outcome === "lost apply" || outcome === "roster drift";
    expect(receipt).toMatchObject({
      diagnosticsId: opening.diagnosticsId,
      settled: true,
      status: "uncertain",
      setupWrites: outcome === "lost apply" ? "possible" : "observed",
      host: withheld
        ? "withheld"
        : outcome === "lost host"
          ? "unknown"
          : outcome === "accepted"
            ? "returned-true"
            : "returned-false",
    });
    expect(await peer.status(run)).toEqual(receipt);
    expect(await peer.start(run)).toEqual(receipt);
    expect(await peer.cancel(run)).toEqual(receipt);
    expect(calls.filter((c) => c === "apply" || c === "host")).toEqual(
      withheld ? ["apply"] : ["apply", "host"]
    );
  });
}

for (const boundary of ["apply", "host"] as const) {
  test("durable " + boundary + " checkpoint is required before effects", async () => {
    const { client, host, calls } = fixture();
    const prepare = host.observation.prepare;
    host.observation.prepare = async (request) => ({
      ...(await prepare(request)),
      async apply() {
        calls.push("apply");
        return { setupWrites: "observed", ready: true };
      },
    });
    const write = host.records.write;
    host.records.write = async (record, revision) => {
      const r = JSON.parse(record.content).receipt;
      if (
        r.phase === "starting-game" &&
        (boundary === "apply" ? r.setupWrites === "possible" : r.host === "unknown")
      )
        return false;
      return write(record, revision);
    };
    await client.runInGame.start(run);
    const receipt = await until(
      () => client.runInGame.status(run),
      (r) => r.status !== "running"
    );
    expect(receipt).toMatchObject({
      setupWrites: boundary === "apply" ? "none" : "observed",
      host: "withheld",
    });
    expect(calls.filter((c) => c === "apply" || c === "launch")).toEqual(
      boundary === "apply" ? [] : ["apply"]
    );
  });
}

test("a returned false survives loss of the final record without implying settlement", async () => {
  const { client, host, boot, calls } = fixture();
  const prepare = host.observation.prepare;
  host.observation.prepare = async (request) => ({
    ...(await prepare(request)),
    async hostStart() {
      calls.push("host");
      return "returned-false";
    },
  });
  const write = host.records.write;
  host.records.write = async (record, revision) =>
    JSON.parse(record.content).receipt.status === "running" && write(record, revision);
  await client.runInGame.start(run);
  await until(async () => calls.includes("release"), Boolean);
  const recovered = await boot({ ...host, observation: null })().runInGame.start(run);
  expect(recovered).toMatchObject({
    status: "uncertain",
    host: "returned-false",
    setupWrites: "none",
  });
  expect(recovered).not.toHaveProperty("settled");
  expect(calls.filter((c) => c === "host")).toHaveLength(1);
});

test("lost admission commit acknowledgement provides no beforeWrite assurance or permission to replay", async () => {
  const { client, host, calls } = fixture();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    await write(record, revision);
    throw new Error("acknowledgement lost");
  };
  const api = client.runInGame;
  await expect(api.start(run)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  const receipt = await api.status(run);
  expect(receipt).toMatchObject({ safeFailureCategory: "ownership", status: "uncertain" });
  expect(receipt).not.toHaveProperty("settled");
  expect(await api.start(run)).toEqual(receipt);
  expect(calls).toEqual(["acquire", "release"]);
});

test("fresh draft eligibility comes from the selected product and cannot hide a spent request", async () => {
  const { host, boot, calls } = fixture();
  const input = { ...run, canonicalConfig: { ...run.canonicalConfig, recipe: "third-recipe" } };
  const api = boot({
    ...host,
    supportsDraft: (launch) => launch.canonicalConfig.recipe === input.canonicalConfig.recipe,
  })().runInGame;
  await api.start(input);
  const original = await until(
    () => api.status(input),
    (r) => r.status !== "running"
  );
  expect(calls.filter((c) => c === "launch")).toHaveLength(1);
  const before = calls.length;
  const changed = boot({ ...host, supportsDraft: () => false })().runInGame;
  expect(await changed.start(input)).toEqual(original);
  expect(await changed.status(input)).toEqual(original);
  await expect(changed.start({ ...input, requestId: "new-draft" })).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
  await expect(changed.status(run)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(calls.length).toBe(before);
});

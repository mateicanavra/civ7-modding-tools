import { expect, test } from "bun:test";
import { Effect } from "effect";
import { barrier, fixture, run, save, until } from "../support/service/fixture.js";

for (const variant of ["resolve", "reject", "shutdown"]) {
  test(
    "Run holds writer through cancellation, deployment " + variant + " and cleanup",
    async () => {
      const { realization, client, calls, connect, shutdown } = fixture();
      const deploying = barrier(),
        resume = barrier(),
        cleanup = barrier(),
        finish = barrier();
      const generate = realization.generate;
      realization.generate = async (...args) => ({
        ...(await generate(...args)),
        async cleanup() {
          cleanup.open();
          await finish.wait;
          calls.push("cleanup");
        },
      });
      const deploy = realization.deployTemporary;
      realization.deployTemporary = async (...args) => {
        deploying.open();
        await resume.wait;
        if (variant === "reject") throw new Error("Copy rejected after cancellation");
        return deploy(...args);
      };
      const { requestId } = await client.runInGame.start(run);
      const other = connect();
      await deploying.wait;
      const stopped = variant === "shutdown" ? shutdown() : undefined;
      for (let i = 0; i < 2; i++)
        expect((await other.runInGame.cancel({ ...run, requestId })).status).toBe("running");
      await expect(other.saveDeploy.start(save)).rejects.toMatchObject({
        code: stopped ? "SERVICE_UNAVAILABLE" : "CONFLICT",
        data: { beforeWrite: true, requestId: save.requestId },
      });
      expect((await other.autoplay.start({ requestId: "held" })).dispatch).toBe("not-dispatched");
      resume.open();
      await cleanup.wait;
      expect((await client.operations.current({})).runInGame.active?.requestId).toBe(requestId);
      await expect(
        other.runInGame.start({ ...run, requestId: crypto.randomUUID() })
      ).rejects.toMatchObject({
        code: stopped ? "SERVICE_UNAVAILABLE" : "CONFLICT",
      });
      expect((await other.autoplay.configure({ requestId: "busy", turns: 2 })).status).toBe(
        "refused"
      );
      expect(calls).not.toContain("play");
      expect(calls).not.toContain("release");
      finish.open();
      await stopped;
      const terminal = await until(
        () => client.runInGame.status({ ...run, requestId }),
        (v) => v.status !== "running"
      );
      expect(terminal.status).toBe("cancelled");
      expect(await client.runInGame.cancel({ ...run, requestId })).toEqual(terminal);
      expect(calls).not.toContain("launch");
      expect(calls.filter((v) => v === "cleanup" || v === "release")).toEqual([
        "cleanup",
        "release",
      ]);
      if (!stopped) {
        const accepted = await other.saveDeploy.start(save);
        expect(accepted.status).toBe("running");
        await shutdown();
        expect(calls.filter((v) => v === "stable")).toHaveLength(1);
      }
    }
  );
}

test("Save gates Run and autoplay across clients and daemon instances without blocking status", async () => {
  const { client, host, realization, boot, calls, shutdown } = fixture();
  const pending = barrier(),
    resume = barrier();
  const other = boot({ ...host, identity: { ...host.identity, serverInstanceId: "other" } })();
  realization.deployStable = async () => {
    pending.open();
    await resume.wait;
    return { deployed: true };
  };
  await client.saveDeploy.start(save);
  await pending.wait;
  await expect(client.runInGame.start(run)).rejects.toMatchObject({
    code: "CONFLICT",
    defined: true,
    data: { beforeWrite: true },
  });
  await expect(
    other.runInGame.start({ ...run, origin: { ...run.origin, serverInstanceId: "other" } })
  ).rejects.toMatchObject({ code: "CONFLICT" });
  expect((await client.autoplay.stop({ requestId: "busy" })).status).toBe("refused");
  expect(calls).not.toContain("play");
  expect((await client.autoplay.status({ requestId: "observe" })).before?.isActive).toBe(false);
  expect((await client.saveDeploy.start(save)).phase).toBe("deploying");
  expect(calls.filter((c) => c === "write")).toHaveLength(1);
  const drain = shutdown();
  expect(calls).not.toContain("release");
  resume.open();
  await drain;
  expect((await client.saveDeploy.status({ requestId: save.requestId })).status).toBe("complete");
});

test("caller abort never releases the autoplay owner or schedules a second writer", async () => {
  const { game, client, connect, calls, shutdown } = fixture();
  const pending = barrier(),
    resume = barrier();
  Object.assign(game, {
    autoplayStart: () =>
      Effect.promise(async () => {
        calls.push("activate");
        pending.open();
        await resume.wait;
        return { status: "indeterminate" as const };
      }),
  });
  const abort = new AbortController();
  const input = { requestId: "auto", turns: 1 };
  const response = client.autoplay.start(input, { signal: abort.signal }).catch(() => undefined);
  await pending.wait;
  abort.abort();
  await Bun.sleep(1);
  await expect(connect().saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
  await expect(connect().runInGame.start(run)).rejects.toMatchObject({ code: "CONFLICT" });
  expect(calls).not.toContain("release");
  resume.open();
  await response;
  await until(async () => calls.includes("release"), Boolean);
  expect(await client.autoplay.start(input)).toMatchObject({ status: "uncertain", noRepeat: true });
  expect(calls.filter((c) => c === "activate")).toHaveLength(1);
  await shutdown();
});

test("a late cancellation for A cannot stop B with identical settings", async () => {
  const { realization, client, calls } = fixture();
  const deploy = realization.deployTemporary;
  const attempts = [run, { ...run, requestId: crypto.randomUUID() }];
  for (const attempt of attempts) {
    const pending = barrier();
    const resume = barrier();
    realization.deployTemporary = async (...args) => {
      pending.open();
      await resume.wait;
      return deploy(...args);
    };
    await client.runInGame.start(attempt);
    try {
      await pending.wait;
      const cancelled = await client.runInGame.cancel(run);
      expect(cancelled.requestId).toBe(run.requestId);
      expect(cancelled.status).toBe(attempt === run ? "running" : "cancelled");
    } finally {
      resume.open();
    }
    const receipt = await until(
      () => client.runInGame.status(attempt),
      (r) => r.status !== "running"
    );
    expect(receipt.status).toBe(attempt === run ? "cancelled" : "uncertain");
  }
  expect(calls.filter((c) => c === "temporary" || c === "launch")).toEqual(["temporary", "launch"]);
});

test("cancellation during installed readback cannot erase promotion", async () => {
  const { realization, client, calls } = fixture();
  const promoted = barrier(),
    resume = barrier();
  const deploy = realization.deployTemporary;
  realization.deployTemporary = async (...args) => {
    const installed = await deploy(...args);
    promoted.open();
    await resume.wait;
    return installed;
  };
  const { requestId } = await client.runInGame.start(run);
  await promoted.wait;
  await client.runInGame.cancel({ ...run, requestId });
  resume.open();
  const receipt = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (r) => r.status !== "running"
  );
  expect(receipt).toMatchObject({
    status: "uncertain",
    safeFailureCategory: "deployment",
    recoveryActions: ["copy-diagnostics", "retry-status"],
  });
  expect(calls).not.toContain("launch");
  expect(calls.filter((c) => c === "temporary" || c === "cleanup" || c === "release")).toEqual([
    "temporary",
    "cleanup",
    "release",
  ]);
});

test("cancelling after installation verification prevents launch and retains materialization privately", async () => {
  const { host, realization, client, calls, disk, boot } = fixture();
  const preparing = barrier();
  const resume = barrier();
  const deploy = realization.deployTemporary;
  const installations: Awaited<ReturnType<typeof deploy>>[] = [];
  realization.deployTemporary = async (...args) => {
    const installation = await deploy(...args);
    installations.push(structuredClone(installation));
    return installation;
  };
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (JSON.parse(record.content).receipt.phase === "starting-game") {
      preparing.open();
      await resume.wait;
    }
    return write(record, revision);
  };
  const { requestId, diagnosticsId } = await client.runInGame.start(run);
  await preparing.wait;
  try {
    expect((await client.runInGame.cancel({ ...run, requestId })).status).toBe("running");
    expect(calls).not.toContain("release");
  } finally {
    resume.open();
  }
  const receipt = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (v) => v.status !== "running"
  );
  expect(receipt.status).toBe("cancelled");
  expect(calls).not.toContain("launch");
  expect(calls.filter((c) => ["temporary", "cleanup", "release"].includes(c))).toEqual([
    "temporary",
    "cleanup",
    "release",
  ]);
  const record = disk.get("run-in-game/" + requestId);
  expect(installations).toHaveLength(1);
  const [verified] = installations;
  if (!record || !verified) throw new Error("Missing verified installation or terminal record");
  expect(JSON.parse(record.content).sections).toEqual({
    correlation: verified.correlation,
    materialization: verified.materialization,
  });
  const recovered = boot()().runInGame;
  expect(await recovered.status({ ...run, requestId })).toEqual(receipt);
  const detail = await recovered.diagnostics({ diagnosticsId });
  expect(detail.ok && detail.diagnostics.sections).toEqual({ operation: receipt });
  expect(JSON.stringify(receipt)).not.toContain("script-hash");
});

test("late cancel after launch cannot replace uncertain dispatch with cancellation", async () => {
  const { host, client, calls } = fixture();
  const pending = barrier(),
    resume = barrier();
  const prepare = host.observation.prepare;
  host.observation.prepare = async (options) => ({
    ...(await prepare(options)),
    async hostStart() {
      calls.push("launch");
      pending.open();
      await resume.wait;
      throw new Error("timeout");
    },
  });
  const { requestId } = await client.runInGame.start(run);
  await pending.wait;
  expect((await client.runInGame.cancel({ ...run, requestId })).phase).toBe("starting-game");
  resume.open();
  const receipt = await until(
    () => client.runInGame.status({ ...run, requestId }),
    (v) => v.status !== "running"
  );
  expect(receipt.status).toBe("uncertain");
  expect(receipt.recoveryActions).not.toContain("retry-run");
  expect(calls.filter((c) => c === "launch")).toHaveLength(1);
});

test("successive Save and Run installations use only their own live acquisition", async () => {
  const { host, client, realization } = fixture();
  const events: string[] = [];
  host.ownership.tryAcquire = async (target, key) => {
    expect(target).toEqual(host.target);
    const label = key.requestId;
    let released = false;
    events.push("claim " + label);
    return {
      acquired: true,
      tryBindInstallation: () => ({
        realization: {
          ...realization,
          async deployStable(revision) {
            events.push((released ? "stale " : "stable ") + label);
            return realization.deployStable(revision);
          },
          async deployTemporary(...args) {
            events.push((released ? "stale " : "temporary ") + label);
            return realization.deployTemporary(...args);
          },
        },
        async release() {
          events.push("release " + label);
          released = true;
        },
      }),
      async release() {
        events.push("account " + label);
      },
    };
  };
  await client.saveDeploy.start(save);
  await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (r) => r.status === "complete"
  );
  const { requestId } = await client.runInGame.start(run);
  await until(
    () => client.runInGame.status({ ...run, requestId }),
    (r) => r.status === "uncertain" && r.safeFailureCategory === "attribution"
  );
  expect(events).toEqual([
    "claim " + save.requestId,
    "stable " + save.requestId,
    "release " + save.requestId,
    "account " + save.requestId,
    "claim " + requestId,
    "temporary " + requestId,
    "release " + requestId,
    "account " + requestId,
  ]);
});

test("shutdown during acquisition returns the late lease without preparing a source", async () => {
  const { host, client, shutdown, calls } = fixture();
  const acquiring = barrier(),
    resume = barrier();
  const acquire = host.ownership.tryAcquire;
  host.ownership.tryAcquire = async (...args) => {
    acquiring.open();
    await resume.wait;
    return acquire(...args);
  };
  const pending = client.saveDeploy.start(save);
  await acquiring.wait;
  const drained = shutdown();
  resume.open();
  await expect(pending).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  await drained;
  expect(calls).toEqual(["acquire", "release"]);
});

for (const rejected of [false, true]) {
  test(
    "account writer spans failed installation cleanup and " +
      (rejected ? "rejected" : "committed") +
      " warning",
    async () => {
      const { host, client, boot, calls } = fixture();
      const other = boot({ ...host, target: { ...host.target, installation: "other" } })();
      const reader = boot(host)();
      const pending = barrier(),
        resume = barrier();
      const acquire = host.ownership.tryAcquire;
      const write = host.records.write;
      const order: string[] = [];
      host.ownership.tryAcquire = async (target, key) => {
        const writer = await acquire(target, key);
        if (!writer.acquired || key.kind !== "save-deploy") return writer;
        return {
          acquired: true,
          tryBindInstallation() {
            const inner = writer.tryBindInstallation?.();
            if (!inner) throw new Error("Missing installation");
            return {
              realization: inner.realization,
              async release() {
                await inner.release();
                order.push("installation");
                throw new Error("release failed");
              },
            };
          },
          async release() {
            order.push("account");
            await writer.release();
          },
        };
      };
      host.records.write = async (row, revision) => {
        if (JSON.parse(row.content).receipt.safeFailureCategory === "cleanup") {
          order.push("warning");
          pending.open();
          await resume.wait;
          order.push("resumed");
          if (rejected) throw new Error("storage failure");
        }
        return write(row, revision);
      };
      await client.saveDeploy.start(save);
      await pending.wait;
      const key = { requestId: save.requestId };
      try {
        expect(order).toEqual(["installation", "warning"]);
        expect(await reader.saveDeploy.status(key)).toMatchObject({ status: "uncertain" });
        expect(await other.autoplay.stop({ requestId: "busy" })).toMatchObject({
          reason: "active-operation-conflict",
          dispatch: "not-dispatched",
        });
        expect(calls).not.toContain("play");
      } finally {
        resume.open();
      }
      const final = await until(
        () => client.saveDeploy.status(key),
        (r) => r.status !== "running"
      );
      expect(final).toMatchObject({
        status: "failed",
        saved: true,
        deployed: true,
        safeFailureCategory: "cleanup",
      });
      expect(order).toEqual(["installation", "warning", "resumed", "account"]);
      expect(await reader.saveDeploy.status(key)).toMatchObject(
        rejected ? { status: "uncertain" } : final
      );
      expect(calls.filter((c) => c === "stable" || c === "rollback")).toEqual(["stable"]);
      expect(await other.autoplay.start({ requestId: "free" })).toMatchObject({
        status: "uncertain",
      });
      expect(calls.filter((c) => c === "activate")).toHaveLength(1);
    }
  );
}

test("a failed outer release closes fresh admission but leaves receipts readable", async () => {
  const { client, host, calls } = fixture();
  host.ownership.tryAcquire = async () => ({
    acquired: true,
    tryBindInstallation: null,
    async release() {
      throw new Error("lost writer");
    },
  });
  const input = { requestId: "first" };
  const outcome = await client.autoplay.start(input);
  expect(await client.autoplay.start(input)).toEqual(outcome);
  expect(await client.autoplay.stop({ requestId: "blocked" })).toMatchObject({
    reason: "unavailable",
  });
  expect(calls.filter((c) => c === "play")).toHaveLength(1);
});

test("a busy physical installer refuses map work and leaves the game writer available", async () => {
  const { client, host, calls } = fixture();
  const acquire = host.ownership.tryAcquire;
  let binds = 0;
  host.ownership.tryAcquire = async (target, key) => {
    const writer = await acquire(target, key);
    if (!writer.acquired) return writer;
    return {
      ...writer,
      tryBindInstallation: () => {
        binds++;
        return null;
      },
    };
  };
  await expect(client.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
  await expect(client.runInGame.start(run)).rejects.toMatchObject({ code: "CONFLICT" });
  expect(await client.autoplay.start({ requestId: "game" })).toMatchObject({ status: "uncertain" });
  expect(binds).toBe(2);
  expect(calls.filter((c) => c === "release")).toHaveLength(3);
  expect(calls).not.toContain("write");
});

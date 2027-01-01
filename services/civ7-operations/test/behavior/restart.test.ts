import { expect, test } from "bun:test";
import { Effect } from "effect";
import { barrier, fixture, save, until } from "../support/service/fixture.js";

const expectedTarget = {
  serverInstanceId: "server",
  target: { realm: "game" as const, boot: "instance", epoch: 1 },
};
const input = { requestId: "explicit-restart", expectedTarget };
const key = "restart/" + input.requestId;

test("Restart requires a current game target, read access and an independent restart grant", async () => {
  const { client, host, calls, disk, boot } = fixture();
  expect(await client.session.restartTarget({})).toEqual(expectedTarget);
  expect(await client.session.restartReceipt(input)).toBeNull();
  for (const changed of [
    { ...expectedTarget, serverInstanceId: "other" },
    { ...expectedTarget, target: { ...expectedTarget.target, boot: "other" } },
    { ...expectedTarget, target: { ...expectedTarget.target, epoch: 2 } },
  ]) {
    expect(await client.session.sendRestart({ ...input, expectedTarget: changed })).toMatchObject({
      dispatch: "not-dispatched",
      reason: "target-changed",
    });
  }
  for (const permissions of [["read", "autoplay"], ["restart"]] as const) {
    const limited = boot({
      ...host,
      async playContext(actor) {
        const live = await host.playContext(actor);
        return live && { ...live, permissions };
      },
    })();
    expect((await limited.session.sendRestart(input)).dispatch).toBe("not-dispatched");
  }
  expect(calls.filter((entry) => entry === "acquire")).toHaveLength(5);
  expect(disk.size).toBe(0);
});

test("an unacknowledged admission stays unresolved and spent, even after replacement", async () => {
  const { client, host, calls, disk, boot } = fixture();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    await write(record, revision);
    throw new Error("acknowledgment lost");
  };
  await expect(client.session.sendRestart(input)).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
  });
  const stored = disk.get(key);
  if (!stored) throw new Error("Missing restart admission");
  expect(JSON.parse(stored.content).receipt.status).toBe("running");
  const replacement = boot({
    ...host,
    identity: { serverInstanceId: "new", serverStartedAt: "later" },
    allowedActors: ["editor", "other"],
  });
  const attempts = calls.length;
  const recovered = await replacement().session.restartReceipt(input);
  if (!recovered) throw new Error("Missing unacknowledged admission");
  expect(recovered).toMatchObject({ dispatch: "indeterminate", requestId: input.requestId });
  expect(await replacement().session.sendRestart(input)).toEqual(recovered);
  const changed = { ...input, expectedTarget: { ...expectedTarget, serverInstanceId: "new" } };
  for (const [caller, submission] of [
    [replacement(), changed],
    [replacement("other"), input],
    [boot({ ...host, target: { game: "other-game" } })(), input],
  ] as const) {
    expect(await caller.session.restartReceipt(submission)).toBeNull();
    expect(await caller.session.sendRestart(submission)).toMatchObject({
      dispatch: "not-dispatched",
      reason: "request-conflict",
    });
  }
  expect(calls.length).toBe(attempts);
});

test("a competing writer cannot enter while Restart is admitting, even after the caller leaves", async () => {
  const { client, host, connect, calls, shutdown } = fixture();
  const pending = barrier();
  const release = barrier();
  host.records.write = async () => {
    pending.open();
    await release.wait;
    return false;
  };
  const abort = new AbortController();
  const response = client.session
    .sendRestart(input, { signal: abort.signal })
    .catch(() => undefined);
  await pending.wait;
  abort.abort();
  try {
    const other = connect();
    await expect(other.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await other.autoplay.start({ requestId: "auto" })).dispatch).toBe("not-dispatched");
    expect((await other.session.sendRestart({ ...input, requestId: "second" })).reason).toBe(
      "active-operation-conflict"
    );
    expect(calls).not.toContain("release");
  } finally {
    release.open();
    await response;
    await shutdown();
  }
  expect(calls.filter((entry) => entry === "release")).toHaveLength(1);
});

test("unreadable restart history cannot become permission to dispatch", async () => {
  const { client, host, calls } = fixture();
  host.records.read = async () => {
    throw new Error("unavailable");
  };
  for (const method of [client.session.restartReceipt, client.session.sendRestart]) {
    await expect(method(input)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  }
  expect(calls).toEqual([]);
});

for (const loseSettlement of [false, true]) {
  test(`Restart admitted once across lost response and daemon replacement, lost settlement ${loseSettlement}`, async () => {
    const { client, host, disk, boot, play, calls } = fixture();
    const enter = barrier();
    const release = barrier();
    const write = host.records.write;
    let sends = 0;
    let finalWrites = 0;
    host.records.write = async (record, revision) => {
      if (revision !== null) {
        finalWrites++;
        if (loseSettlement) throw new Error("settlement unavailable");
      }
      return write(record, revision);
    };
    // Hold the Play boundary after the effect. The daemon suite exercises the real binding.
    Object.assign(play, {
      withInvocation: () => ({
        session: {
          restart: ({ requestId }: { requestId: string }) =>
            Effect.promise(async () => {
              sends++;
              enter.open();
              await release.wait;
              return { requestId, dispatch: "sent", reason: "returned" };
            }),
        },
      }),
    });
    const abort = new AbortController();
    const response = client.session
      .sendRestart(input, { signal: abort.signal })
      .catch(() => undefined);
    await enter.wait;
    try {
      abort.abort();
      expect(JSON.parse(disk.get(key)?.content ?? "null").receipt.status).toBe("running");
      expect((await client.session.sendRestart(input)).dispatch).toBe("indeterminate");
      expect(calls).not.toContain("release");
    } finally {
      release.open();
      await response;
      await until(async () => calls.includes("release"), Boolean);
    }
    expect(finalWrites).toBe(1);
    const restored = boot({
      ...host,
      identity: { serverInstanceId: "replacement", serverStartedAt: "later" },
      target: { game: host.target.game },
    })();
    const count = calls.length;
    const prior = await restored.session.restartReceipt(input);
    if (!prior) throw new Error("Missing restart receipt");
    expect(prior).toMatchObject({
      requestId: input.requestId,
      dispatch: loseSettlement ? "indeterminate" : "sent",
    });
    expect(await restored.session.sendRestart(input)).toEqual(prior);
    expect(calls.length).toBe(count);
    expect(sends).toBe(1);
  });
}

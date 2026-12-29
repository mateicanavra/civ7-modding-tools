import { expect, test } from "bun:test";
import type { Controller } from "@civ7/play/client";
import { Effect } from "effect";
import { barrier, fixture } from "../support/service/fixture.js";

test("an autoplay timeout remains uncertain after switching map sources without replay", async () => {
  const { host, client, game, boot, calls, disk } = fixture();
  const start: Controller["game"]["autoplayStart"] = () =>
    Effect.sync(() => {
      calls.push("send");
      throw new Error("native response timeout");
    });
  Object.assign(game, { autoplayStart: start });
  const input = { requestId: "single-turn", turns: 1 };
  const first = await client.autoplay.start(input);
  expect(first).toMatchObject({ status: "uncertain", dispatch: "indeterminate", noRepeat: true });
  const stored = disk.get("autoplay/" + input.requestId);
  if (!stored) throw new Error("Missing autoplay receipt");
  expect(JSON.parse(stored.content).target).toEqual({
    game: host.target.game,
  });
  const later = boot({
    ...host,
    identity: { serverInstanceId: "later", serverStartedAt: "next" },
    target: { game: host.target.game },
    async playContext() {
      throw new Error("offline");
    },
  })();
  expect(await later.autoplay.start(input)).toMatchObject({ status: "uncertain", noRepeat: true });
  expect(calls.filter((c) => c === "send")).toHaveLength(1);
});

test("an unavailable lease performs no Play reads or writes", async () => {
  const { host, client, calls } = fixture();
  host.ownership.tryAcquire = async () => {
    throw new Error("unavailable lease");
  };
  expect(await client.autoplay.start({ requestId: "busy", turns: 1 })).toMatchObject({
    status: "refused",
    reason: "unavailable",
    dispatch: "not-dispatched",
  });
  expect(calls).not.toContain("play");
  expect(calls).not.toContain("activate");
});

test("preserve the one-turn sample and attempted activation when the reply is indeterminate", async () => {
  const { game, client } = fixture();
  const start: Controller["game"]["autoplayStart"] = (call) =>
    Effect.succeed({
      status: "matched",
      requestId: call.requestId,
      target: call.target,
      value: {
        kind: "indeterminate",
        before: call.expected,
        preActivation: { ...call.expected, turns: 1 },
        applied: [
          { field: "turns", value: 1 },
          { field: "observeAsPlayer", value: 0 },
          { field: "returnAsPlayer", value: 0 },
          { field: "pause", value: false },
        ],
        attempted: { field: "active", value: true },
      },
    });
  Object.assign(game, { autoplayStart: start });
  const outcome = await client.autoplay.start({ requestId: "one", turns: 1 });
  expect(outcome).toMatchObject({
    status: "uncertain",
    preActivation: { turns: 1, isActive: false },
    attempted: { field: "active", value: true },
    noRepeat: true,
  });
  expect(outcome.after).toBeUndefined();
});

test("the same observation permits status but only a granted actor can spend a review", async () => {
  const { host, client, boot, calls, disk } = fixture();
  const reader = boot({
    ...host,
    async playContext(actor) {
      const observed = await host.playContext(actor);
      return observed && { ...observed, permissions: ["read"] };
    },
  })();
  for (const caller of [client, reader]) {
    expect(await caller.autoplay.status({ requestId: "observe" })).toMatchObject({
      status: "confirmed",
      reason: "inactive",
    });
  }
  await client.autoplay.start({ requestId: "a" });
  const review = await reader.autoplay.startReceipt({});
  if (!review.decisionAfter) throw new Error("Missing review");
  const input = { requestId: "b", newDecisionAfter: review.decisionAfter };
  const denied = {
    reason: "permission-denied",
    dispatch: "not-dispatched",
    next: "check-permissions",
  };
  const noRead = boot({
    ...host,
    async playContext(actor) {
      const observed = await host.playContext(actor);
      return observed && { ...observed, permissions: ["autoplay"] };
    },
  })();
  expect(await noRead.autoplay.start(input)).toMatchObject(denied);
  expect(await reader.autoplay.start(input)).toMatchObject(denied);
  expect(await reader.autoplay.stop({ requestId: "stop" })).toMatchObject(denied);
  expect(await reader.autoplay.configure({ requestId: "configure", turns: 1 })).toMatchObject(
    denied
  );
  expect(await reader.autoplay.startReceipt({})).toEqual(review);
  expect(disk.size).toBe(1);
  expect(calls.filter((c) => c === "activate")).toHaveLength(1);
  expect(await client.autoplay.start(input)).toMatchObject({ status: "uncertain" });
  expect(calls.filter((c) => c === "activate")).toHaveLength(2);
});

test("an uncertain Stop survives a change of Mods without reacquiring or observing", async () => {
  const { client, host, game, boot, calls, disk } = fixture();
  const observe = game.autoplayObserve;
  if (!observe) throw new Error("Missing reader");
  const active: Controller["game"]["autoplayObserve"] = (call) =>
    observe(call).pipe(
      Effect.map((reply) => {
        if (reply.status !== "matched" || reply.value.kind !== "observed") return reply;
        return {
          ...reply,
          value: {
            kind: "observed" as const,
            evidence: { ...reply.value.evidence, isActive: true },
          },
        };
      })
    );
  Object.assign(game, {
    autoplayObserve: active,
    autoplayStop: () => {
      calls.push("stop");
      return Effect.succeed({ status: "indeterminate" });
    },
  });
  const input = {
    requestId: "stop",
    expectedTarget: {
      serverInstanceId: "server",
      target: { realm: "game" as const, boot: "instance", epoch: 1 },
    },
  };
  const original = await client.autoplay.stop(input);
  expect(original).toMatchObject({ status: "uncertain", noRepeat: true });
  const row = disk.get("autoplay/stop");
  if (!row) throw new Error("Missing Stop");
  const actions = calls.slice();
  const read = host.records.read;
  for (const failure of ["unreadable", "malformed"]) {
    host.records.read = async () => {
      if (failure === "unreadable") throw new Error("offline");
      return { ...row, content: "{}" };
    };
    await expect(client.autoplay.stop(input)).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      defined: true,
    });
    expect(calls).toEqual(actions);
    expect(disk.get("autoplay/stop")).toEqual(row);
  }
  host.records.read = read;
  expect(await client.autoplay.stop(input)).toEqual(original);
  const legacy = JSON.parse(row.content);
  delete legacy.version;
  legacy.target.installation = "old-mods";
  disk.set("autoplay/stop", { ...row, content: JSON.stringify(legacy) });
  const before = calls.slice();
  for (const target of [{ game: "game" }, { game: "game", installation: "different" }]) {
    const offline = boot({
      ...host,
      target,
      identity: { serverInstanceId: "later", serverStartedAt: "later" },
      async playContext() {
        calls.push("unexpected");
        throw new Error("offline");
      },
      ownership: {
        async tryAcquire() {
          calls.push("unexpected");
          return { acquired: false };
        },
      },
    })();
    expect(await offline.autoplay.stop(input)).toEqual(original);
    expect(await offline.autoplay.stop({ ...input, returnAsPlayer: 1 })).toMatchObject({
      reason: "request-conflict",
    });
    expect(await offline.autoplay.start(input)).toMatchObject({ reason: "request-conflict" });
  }
  expect(calls).toEqual(before);
  expect(calls.filter((c) => c === "stop")).toHaveLength(1);
});

test("a concurrent winner after an initial miss is recovered under the writer", async () => {
  const { host, client, boot, calls } = fixture();
  const entered = barrier(),
    resume = barrier();
  let first = true;
  const peer = boot({
    ...host,
    records: {
      ...host.records,
      async read(key) {
        if (first) {
          first = false;
          entered.open();
          await resume.wait;
          return null;
        }
        return host.records.read(key);
      },
    },
  })();
  const input = { requestId: "once", turns: 1 };
  const pending = peer.autoplay.start(input);
  await entered.wait;
  const winner = await client.autoplay.start(input);
  resume.open();
  expect(await pending).toEqual(winner);
  expect(calls.filter((c) => c === "activate")).toHaveLength(1);
  expect(calls.filter((c) => c === "play")).toHaveLength(1);
});

test("a busy writer cannot hide the outcome or conflict for a prior request", async () => {
  const { client, game, calls } = fixture();
  const input = { requestId: "a", turns: 1 };
  const previous = await client.autoplay.start(input);
  const { decisionAfter } = await client.autoplay.startReceipt({});
  if (!decisionAfter) throw new Error("Missing review");
  const entered = barrier(),
    resume = barrier();
  Object.assign(game, {
    autoplayStart: () =>
      Effect.promise(async () => {
        entered.open();
        await resume.wait;
        return { status: "indeterminate" };
      }),
  });
  const pending = client.autoplay.start({ requestId: "b", newDecisionAfter: decisionAfter });
  await entered.wait;
  try {
    const before = calls.slice();
    expect(await client.autoplay.start(input)).toEqual(previous);
    expect(await client.autoplay.start({ ...input, turns: 2 })).toMatchObject({
      reason: "request-conflict",
    });
    expect(await client.autoplay.stop({ requestId: "fresh" })).toMatchObject({
      reason: "active-operation-conflict",
    });
    expect(calls).toEqual(before);
  } finally {
    resume.open();
  }
  await pending;
});

test("only the reviewed explicit settings reach one bound Play decision and dispatch", async () => {
  const { play, client, disk, calls } = fixture();
  const first = { requestId: "a", turns: 1 };
  const original = await client.autoplay.start(first);
  const review = await client.autoplay.startReceipt({});
  if (!review.decisionAfter) throw new Error("Missing review");
  const expectedTarget = {
    serverInstanceId: "server",
    target: { realm: "game" as const, boot: "instance", epoch: 1 },
  };
  const settings = {
    requestId: "b",
    turns: 1,
    pause: false,
    returnAsPlayer: 0,
    observeAsPlayer: 0,
  };
  const candidate = { ...settings, expectedTarget, newDecisionAfter: review.decisionAfter };
  const bind = play.withInvocation;
  let bindings = 0;
  const checked: unknown[] = [];
  const dispatched: unknown[] = [];
  let verdict: "invalid-settings" | "permission-denied" | "valid" | "failure" = "invalid-settings";
  const withInvocation: typeof bind = (context) => {
    bindings++;
    const bound = bind(context);
    return {
      ...bound,
      autoplay: {
        ...bound.autoplay,
        checkSettings(input) {
          checked.push(input);
          return verdict === "failure"
            ? Effect.die(new Error("check failed"))
            : Effect.succeed({ status: verdict });
        },
        start(input) {
          dispatched.push(input);
          return bound.autoplay.start(input);
        },
      },
    };
  };
  Object.assign(play, { withInvocation });
  expect(await client.autoplay.start(first)).toEqual(original);
  expect(bindings).toBe(0);
  const extra = { ...candidate, playOnly: true };
  await expect(client.autoplay.start(extra)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(
    client.autoplay.configure({ requestId: "bad", ...{ playOnly: true } })
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  expect(bindings).toBe(0);
  for (const [answer, reason] of [
    ["invalid-settings", "request-validation"],
    ["permission-denied", "permission-denied"],
    ["failure", "unavailable"],
  ] as const) {
    verdict = answer;
    expect(await client.autoplay.start(candidate)).toMatchObject({
      status: "refused",
      reason,
      dispatch: "not-dispatched",
    });
    expect(disk.size).toBe(1);
    expect(await client.autoplay.startReceipt({})).toEqual(review);
  }
  expect(dispatched).toEqual([]);
  verdict = "valid";
  expect(await client.autoplay.start(candidate)).toMatchObject({ status: "uncertain" });
  expect(bindings).toBe(4);
  expect(checked).toEqual(Array(4).fill({ action: "start", settings }));
  expect(dispatched).toEqual([settings]);
  expect(calls.filter((c) => c === "activate")).toHaveLength(2);
});

test("unsupported live identity cannot be collapsed into a reviewed target", async () => {
  const { boot, host, disk, calls } = fixture();
  const expectedTarget = {
    serverInstanceId: "server",
    target: { realm: "game" as const, boot: "instance", epoch: 1 },
  };
  const caller = boot({
    ...host,
    async playContext(actor) {
      const observed = await host.playContext(actor);
      return observed && { ...observed, target: { ...observed.target, generation: 2 } };
    },
  })();
  expect(await caller.autoplay.start({ requestId: "stale", expectedTarget })).toMatchObject({
    reason: "target-changed",
  });
  expect(calls).not.toContain("activate");
  expect(disk.size).toBe(0);
});

test("failed exact read under the writer releases it without admitting or dispatching", async () => {
  const { host, calls, client, disk } = fixture();
  const read = host.records.read;
  let reads = 0;
  host.records.read = async (key) => {
    if (++reads === 2) throw new Error("private path");
    return read(key);
  };
  const input = { requestId: "a" };
  await expect(client.autoplay.start(input)).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    defined: true,
  });
  expect(calls).toEqual(["acquire", "release"]);
  expect(disk.size).toBe(0);
  const result = await client.autoplay.start(input);
  const before = calls.slice();
  host.records.read = async () => {
    throw new Error("offline");
  };
  for (const action of ["start", "configure", "stop"] as const) {
    await expect(client.autoplay[action](input)).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      defined: true,
    });
  }
  host.records.read = read;
  expect(await client.autoplay.start(input)).toEqual(result);
  expect(calls).toEqual(before);
});

test("a failed read after losing the writer does not certify absence", async () => {
  const { host, client, calls, disk } = fixture();
  let reads = 0;
  host.records.read = async () => {
    if (++reads === 1) return null;
    throw new Error("unavailable");
  };
  host.ownership.tryAcquire = async () => {
    calls.push("busy");
    return { acquired: false };
  };
  await expect(client.autoplay.stop({ requestId: "unknown" })).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    defined: true,
  });
  expect(calls).toEqual(["busy"]);
  expect(reads).toBe(2);
  expect(disk.size).toBe(0);
});

test("historical partial activation survives Play changes without publishing new diagnostics", async () => {
  const { host, boot, client, play, disk, calls } = fixture();
  const bind = play.withInvocation;
  const sample = {
    turn: 1,
    turns: 1,
    playerId: 0,
    isActive: false,
    isPaused: false,
    isPausedOrPending: false,
    observeAsPlayer: 0,
    returnAsPlayer: 0,
  };
  const activation = { field: "active" as const, value: true };
  const applied = [{ field: "turns" as const, value: 1 }];
  const withInvocation: typeof bind = (context) => {
    const actual = bind(context);
    return {
      ...actual,
      autoplay: {
        ...actual.autoplay,
        checkSettings: actual.autoplay.checkSettings,
        start: ({ requestId }) =>
          Effect.succeed({
            requestId,
            status: "uncertain" as const,
            reason: "dispatch-unknown",
            dispatch: "indeterminate" as const,
            configuration: "unknown" as const,
            next: "reconcile" as const,
            noRepeat: true,
            before: { ...sample, diagnostic: "hidden" },
            preActivation: sample,
            applied,
            attempted: { ...activation, diagnostic: "hidden" },
            diagnostic: "hidden",
          }),
      },
    };
  };
  Object.assign(play, { withInvocation });
  const input = { requestId: "old", turns: 1 };
  const outcome = await client.autoplay.start(input);
  expect(outcome).toMatchObject({ attempted: activation, applied, before: sample });
  const row = disk.get("autoplay/old");
  if (!row) throw new Error("Missing operation");
  expect(row.content).not.toContain("hidden");
  const legacy = JSON.parse(row.content);
  delete legacy.version;
  legacy.target.installation = "previous";
  disk.set("autoplay/old", { ...row, content: JSON.stringify(legacy) });
  Object.assign(play, {
    withInvocation: () => {
      throw new Error("Play unavailable");
    },
  });
  const restarted = boot({ ...host, target: { game: host.target.game } })();
  const before = calls.slice();
  const read = await restarted.autoplay.startReceipt({ requestId: input.requestId });
  expect(read.receipt).toEqual(outcome);
  expect(await restarted.autoplay.start(input)).toEqual(outcome);
  expect(calls).toEqual(before);
  expect(await restarted.autoplay.start({ requestId: "new" })).toMatchObject({
    status: "guarded",
    priorStart: outcome,
    decisionAfter: read.decisionAfter,
  });
  expect(disk.size).toBe(1);
});

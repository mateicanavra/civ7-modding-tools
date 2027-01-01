import { expect, test } from "bun:test";
import type { Controller } from "@civ7/play/client";
import { Effect } from "effect";
import { barrier, fixture, save } from "../support/service/fixture.js";

const requestId = "reviewed";
const target = { realm: "game" as const, boot: "document", epoch: 3 };
const expectedTarget = { serverInstanceId: "server", target, playerId: 2, turn: 41 };
const input = { requestId, action: "returnToMenu" as const, expectedTarget };

function setup() {
  const f = fixture();
  const live = { playerId: 2, turn: 41, target: { ...target } };
  const observations: unknown[] = [];
  const host = { ...f.host };
  host.playContext = async (_actor, action) => {
    observations.push(action);
    return { ...structuredClone(live), permissions: ["read", "returnToMenu"] };
  };
  const effects: unknown[] = [];
  const controller = {
    returnToMenuObserve: (call) =>
      Effect.succeed({
        ...call,
        status: "matched" as const,
        value: {
          kind: "observed" as const,
          evidence: {
            playerId: live.playerId,
            observerId: live.playerId,
            turn: live.turn,
            loadingState: "GameStarted" as const,
          },
        },
      }),
    returnToMenuSend: (call) => {
      effects.push(call);
      return Effect.succeed({
        requestId: call.requestId,
        target: call.target,
        status: "matched" as const,
        value: { kind: "dispatched" as const },
      });
    },
  } satisfies Pick<Controller["game"], "returnToMenuObserve" | "returnToMenuSend">;
  Object.assign(f.game, controller);
  const client = f.boot(host)();
  return { ...f, host, client, api: client.returnToMenu, live, observations, effects };
}

test("only a dedicated observation prepares the current participant and turn", async () => {
  const { host, api, effects, disk } = setup();
  expect(await api.prepare({ requestId })).toEqual(input);
  host.playContext = async () => ({
    target,
    playerId: 2,
    turn: 41,
    permissions: ["read", "restart", "begin"],
  });
  expect(await api.prepare({ requestId })).toBeNull();
  expect((await api.send(input)).reason).toBe("permission-denied");
  host.playContext = async () => ({ target, playerId: 2, permissions: ["read", "returnToMenu"] });
  expect(await api.prepare({ requestId })).toBeNull();
  expect((await api.send(input)).dispatch).toBe("not-dispatched");
  expect(effects).toEqual([]);
  expect(disk.size).toBe(0);
});

test("a send consumes the actor's latest review and cannot refresh the turn by editing JSON", async () => {
  const { api, live, observations, effects, disk } = setup();
  expect((await api.send(input)).reason).toBe("preparation-required");
  const stale = await api.prepare({ requestId: "old" });
  if (!stale) throw new Error("Missing review");
  expect(await api.prepare({ requestId })).toEqual(input);
  expect((await api.send(stale)).reason).toBe("preparation-required");
  live.turn++;
  const edited = { ...input, expectedTarget: { ...expectedTarget, turn: live.turn } };
  expect((await api.send(edited)).reason).toBe("preparation-required");
  expect((await api.send(input)).reason).toBe("target-changed");
  live.turn--;
  expect((await api.send(input)).reason).toBe("preparation-required");
  expect(observations).toHaveLength(3);
  expect(effects).toEqual([]);
  expect(disk.size).toBe(0);
});

for (const field of ["playerId", "turn", "boot", "epoch", "serverInstanceId"] as const) {
  test("refuse a change to only the reviewed " + field + " before admission", async () => {
    const { api, host, live, disk, effects, observations } = setup();
    const prepared = await api.prepare({ requestId });
    if (!prepared) throw new Error("Missing review");
    if (field === "serverInstanceId") host.identity.serverInstanceId = "replacement";
    else if (field === "boot") live.target.boot = "other";
    else if (field === "epoch") live.target.epoch++;
    else live[field]++;
    expect(await api.send(prepared)).toEqual({
      requestId,
      dispatch: "not-dispatched",
      reason: "target-changed",
    });
    expect(await api.receipt(prepared)).toBeNull();
    expect(observations).toHaveLength(field === "serverInstanceId" ? 1 : 2);
    expect(effects).toEqual([]);
    expect(disk.size).toBe(0);
  });
}

test("a turn change between admission and Play blocks the conditional send", async () => {
  const { api, live, host, effects } = setup();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (revision === null) live.turn++;
    return write(record, revision);
  };
  expect(await api.prepare({ requestId })).toEqual(input);
  const result = await api.send(input);
  expect(result).toEqual({ requestId, dispatch: "not-dispatched", reason: "turn-changed" });
  expect(await api.receipt(input)).toEqual(result);
  expect(effects).toEqual([]);
});

test("only the exact preparation recovers one conditional send after daemon replacement", async () => {
  const { api, host, boot, effects, observations } = setup();
  const prepared = await api.prepare({ requestId });
  if (!prepared) throw new Error("Missing review");
  const result = await api.send(prepared);
  expect(result).toEqual({ requestId, dispatch: "sent", reason: "return-to-menu-dispatched" });
  const next = boot({
    ...host,
    target: { game: host.target.game },
    identity: { serverInstanceId: "next", serverStartedAt: "later" },
    allowedActors: ["editor", "other"],
  });
  expect(await next().returnToMenu.receipt(input)).toEqual(result);
  expect(await next().returnToMenu.send(input)).toEqual(result);
  expect(await next("other").returnToMenu.receipt(input)).toBeNull();
  for (const changed of [{ turn: 42 }, { playerId: 1 }, { serverInstanceId: "next" }]) {
    const other = { ...input, expectedTarget: { ...expectedTarget, ...changed } };
    expect(await next().returnToMenu.receipt(other)).toBeNull();
    expect((await next().returnToMenu.send(other)).reason).toBe("request-conflict");
  }
  expect(observations).toEqual([
    { action: "returnToMenu", requestId },
    { action: "returnToMenu", requestId },
  ]);
  expect(effects).toEqual([
    {
      requestId,
      target,
      expected: { playerId: 2, observerId: 2, turn: 41, loadingState: "GameStarted" },
    },
  ]);
});

for (const loss of ["dispatch", "settlement"]) {
  test("the account writer and spent attempt survive lost " + loss, async () => {
    const { api, client, host, game, boot, calls, observations } = setup();
    const entered = barrier(),
      resume = barrier();
    let sends = 0;
    const write = host.records.write;
    host.records.write = async (record, revision) => {
      if (revision !== null && loss === "settlement") throw new Error("disk unavailable");
      return write(record, revision);
    };
    Object.assign(game, {
      returnToMenuSend: (call) =>
        Effect.promise(async () => {
          sends++;
          entered.open();
          await resume.wait;
          if (loss === "dispatch") throw new Error("lost response");
          return {
            requestId: call.requestId,
            target: call.target,
            status: "matched" as const,
            value: { kind: "dispatched" as const },
          };
        }),
    } satisfies Pick<Controller["game"], "returnToMenuSend">);
    expect(await api.prepare({ requestId })).toEqual(input);
    const sending = api.send(input);
    await entered.wait;
    try {
      expect((await api.receipt(input))?.dispatch).toBe("indeterminate");
      expect((await api.send(input)).dispatch).toBe("indeterminate");
      expect((await api.send({ ...input, requestId: "competing" })).reason).toBe(
        "active-operation-conflict"
      );
      await expect(client.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
    } finally {
      resume.open();
    }
    expect((await sending).dispatch).toBe(loss === "dispatch" ? "indeterminate" : "sent");
    const next = boot({
      ...host,
      identity: { serverInstanceId: "new", serverStartedAt: "later" },
    })().returnToMenu;
    expect((await next.receipt(input))?.dispatch).toBe("indeterminate");
    expect((await next.send(input)).dispatch).toBe("indeterminate");
    expect(observations).toHaveLength(2);
    expect(sends).toBe(1);
    expect(calls.filter((c) => c === "acquire")).toHaveLength(1);
  });
}

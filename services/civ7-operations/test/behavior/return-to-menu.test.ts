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
  const host = {
    ...f.host,
    allowedActors: [{ actor: "editor", playPermissions: ["read", "returnToMenu"] as const }],
  };
  host.observePlayer = async (action) => {
    observations.push(action);
    return structuredClone(live);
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
  return { ...f, host, client, api: client.session, live, observations, effects };
}

test("a review needs both the grant and fresh participant evidence in the same service", async () => {
  const { host, api, effects, disk, boot, observations } = setup();
  expect(await api.prepareReturnToMenu({ requestId })).toEqual(input);
  const limited = boot({
    ...host,
    allowedActors: [{ actor: "editor", playPermissions: ["read", "restart", "begin"] }],
  })().session;
  expect(await limited.prepareReturnToMenu({ requestId })).toBeNull();
  expect((await limited.sendReturnToMenu(input)).reason).toBe("permission-denied");
  expect((await boot(host)().session.sendReturnToMenu(input)).reason).toBe("preparation-required");
  expect(observations).toHaveLength(1);
  host.observePlayer = async () => ({ target, playerId: 2 });
  expect(await api.prepareReturnToMenu({ requestId })).toBeNull();
  expect((await api.sendReturnToMenu(input)).dispatch).toBe("not-dispatched");
  expect(effects).toEqual([]);
  expect(disk.size).toBe(0);
});

test("another allowed actor cannot use or consume the editor's menu review", async () => {
  const { host, boot, effects, observations } = setup();
  const connect = boot({
    ...host,
    allowedActors: [
      ...host.allowedActors,
      { actor: "other", playPermissions: ["read", "returnToMenu"] },
    ],
  });
  const editor = connect().session;
  const other = connect("other").session;
  expect(await editor.prepareReturnToMenu({ requestId })).toEqual(input);
  expect((await other.sendReturnToMenu(input)).reason).toBe("preparation-required");
  expect((await editor.sendReturnToMenu(input)).dispatch).toBe("sent");
  expect(await other.returnToMenuReceipt(input)).toBeNull();
  expect(observations).toHaveLength(2);
  expect(effects).toHaveLength(1);
});

test("a send consumes the actor's latest review and cannot refresh the turn by editing JSON", async () => {
  const { api, live, observations, effects, disk } = setup();
  expect((await api.sendReturnToMenu(input)).reason).toBe("preparation-required");
  const stale = await api.prepareReturnToMenu({ requestId: "old" });
  if (!stale) throw new Error("Missing review");
  expect(await api.prepareReturnToMenu({ requestId })).toEqual(input);
  expect((await api.sendReturnToMenu(stale)).reason).toBe("preparation-required");
  live.turn++;
  const edited = { ...input, expectedTarget: { ...expectedTarget, turn: live.turn } };
  expect((await api.sendReturnToMenu(edited)).reason).toBe("preparation-required");
  expect((await api.sendReturnToMenu(input)).reason).toBe("target-changed");
  live.turn--;
  expect((await api.sendReturnToMenu(input)).reason).toBe("preparation-required");
  expect(observations).toHaveLength(3);
  expect(effects).toEqual([]);
  expect(disk.size).toBe(0);
});

for (const field of ["playerId", "turn", "boot", "epoch", "serverInstanceId"] as const) {
  test("refuse a change to only the reviewed " + field + " before admission", async () => {
    const { api, host, live, disk, effects, observations } = setup();
    const prepared = await api.prepareReturnToMenu({ requestId });
    if (!prepared) throw new Error("Missing review");
    if (field === "serverInstanceId") host.identity.serverInstanceId = "replacement";
    else if (field === "boot") live.target.boot = "other";
    else if (field === "epoch") live.target.epoch++;
    else live[field]++;
    expect(await api.sendReturnToMenu(prepared)).toEqual({
      requestId,
      dispatch: "not-dispatched",
      reason: "target-changed",
    });
    expect(await api.returnToMenuReceipt(prepared)).toBeNull();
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
  expect(await api.prepareReturnToMenu({ requestId })).toEqual(input);
  const result = await api.sendReturnToMenu(input);
  expect(result).toEqual({ requestId, dispatch: "not-dispatched", reason: "turn-changed" });
  expect(await api.returnToMenuReceipt(input)).toEqual(result);
  expect(effects).toEqual([]);
});

test("only the exact preparation recovers one conditional send after daemon replacement", async () => {
  const { api, host, boot, effects, observations } = setup();
  const prepared = await api.prepareReturnToMenu({ requestId });
  if (!prepared) throw new Error("Missing review");
  const result = await api.sendReturnToMenu(prepared);
  expect(result).toEqual({ requestId, dispatch: "sent", reason: "return-to-menu-dispatched" });
  const next = boot({
    ...host,
    target: { game: host.target.game },
    identity: { serverInstanceId: "next", serverStartedAt: "later" },
    allowedActors: [{ actor: "editor" }, { actor: "other" }],
  });
  expect(await next().session.returnToMenuReceipt(input)).toEqual(result);
  expect(await next().session.sendReturnToMenu(input)).toEqual(result);
  expect(await next("other").session.returnToMenuReceipt(input)).toBeNull();
  for (const changed of [{ turn: 42 }, { playerId: 1 }, { serverInstanceId: "next" }]) {
    const other = { ...input, expectedTarget: { ...expectedTarget, ...changed } };
    expect(await next().session.returnToMenuReceipt(other)).toBeNull();
    expect((await next().session.sendReturnToMenu(other)).reason).toBe("request-conflict");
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
    expect(await api.prepareReturnToMenu({ requestId })).toEqual(input);
    const sending = api.sendReturnToMenu(input);
    await entered.wait;
    try {
      expect((await api.returnToMenuReceipt(input))?.dispatch).toBe("indeterminate");
      expect((await api.sendReturnToMenu(input)).dispatch).toBe("indeterminate");
      expect((await api.sendReturnToMenu({ ...input, requestId: "competing" })).reason).toBe(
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
    })().session;
    expect((await next.returnToMenuReceipt(input))?.dispatch).toBe("indeterminate");
    expect((await next.sendReturnToMenu(input)).dispatch).toBe("indeterminate");
    expect(observations).toHaveLength(2);
    expect(sends).toBe(1);
    expect(calls.filter((c) => c === "acquire")).toHaveLength(1);
  });
}

import { expect, test } from "bun:test";
import type { VisibilityEvidence, VisibilityQuery } from "@civ7/controller-wire";
import {
  actor,
  client,
  type Invocation,
  matched,
  type Observation,
  observed,
  ready,
} from "../support/service/recording.js";

const viewer: Invocation = { ...actor, playerId: 7, permissions: ["read"] };
const requestId = "map-1";
const bounds = { x: 7, y: 3, width: 2, height: 3 };
const input = { requestId, bounds };
const sample: VisibilityEvidence = {
  playerId: 7,
  observerId: 7,
  turn: 42,
  mapSize: { width: 9, height: 6 },
  bounds,
  counts: { hidden: 1, revealed: 2, visible: 3 },
};

test("one visibility read binds the rectangle to the verified player and game", async () => {
  for (const evidence of [
    sample,
    {
      ...sample,
      bounds: { x: 8, y: 5, width: 1, height: 1 },
      counts: { hidden: 1, revealed: 0, visible: 0 },
    },
    {
      ...sample,
      mapSize: { width: 32, height: 16 },
      bounds: { x: 0, y: 0, width: 32, height: 16 },
      counts: { hidden: 0, revealed: 512, visible: 0 },
    },
  ]) {
    const calls: (Observation & VisibilityQuery)[] = [];
    const play = client(
      {
        mapVisibility: (call) => {
          calls.push(call);
          return observed(call, evidence);
        },
      },
      viewer
    );
    const request = { requestId, bounds: evidence.bounds };
    expect(await play.map.visibility(request)).toEqual({
      requestId,
      status: "confirmed",
      value: { ...evidence, target: viewer.target },
    });
    expect(calls).toEqual([{ ...request, target: viewer.target, expectedPlayerId: 7 }]);
  }
});

test("denied, forged and oversized requests never reach the controller", async () => {
  let calls = 0;
  const game = {
    mapVisibility(call: Observation) {
      calls++;
      return observed(call, sample);
    },
  };
  for (const invocation of [
    { ...viewer, permissions: ["autoplay", "turn"] },
    { ...viewer, target: { ...viewer.target, realm: "shell" } },
    { ...viewer, playerId: -1 },
  ] satisfies Invocation[]) {
    expect(await client(game, invocation).map.visibility(input)).toEqual({
      requestId,
      status: "refused",
      reason: "permission-denied",
    });
  }
  const play = client(game, viewer);
  for (const change of [
    { expectedPlayerId: 7 },
    { observerId: 7 },
    { target: viewer.target },
    { bounds: { ...bounds, includeHidden: true } },
    { bounds: { ...bounds, x: -1 } },
    { bounds: { ...bounds, width: 0 } },
    { bounds: { ...bounds, height: 1.5 } },
  ]) {
    await expect(play.map.visibility({ ...input, ...change })).rejects.toThrow();
  }
  for (const invalid of [
    { x: 0, y: 0, width: 27, height: 19 },
    { ...bounds, x: 2147483646 },
    { ...bounds, y: 2147483645 },
  ]) {
    expect(await play.map.visibility({ requestId, bounds: invalid })).toEqual({
      requestId,
      status: "refused",
      reason: "invalid-bounds",
    });
  }
  expect(calls).toBe(0);
});

test("a missing map capability leaves other reads available", async () => {
  const play = client({ turnObserve: (call) => observed(call, ready) });
  expect(await play.map.visibility(input)).toEqual({
    requestId,
    status: "failed",
    reason: "unsupported",
  });
  expect((await play.turn.check({ requestId: "turn" })).status).toBe("confirmed");
});

test("replaced or uncorrelated observations never return visibility counts", async () => {
  const unavailable = { requestId, status: "failed", reason: "unavailable" } as const;
  for (const change of [
    { requestId: "other" },
    { target: { ...viewer.target, realm: "shell" as const } },
    { target: { ...viewer.target, boot: "B" } },
    { target: { ...viewer.target, epoch: 2 } },
  ]) {
    const play = client(
      {
        mapVisibility: (call) => observed({ ...call, ...change }, sample),
      },
      viewer
    );
    expect(await play.map.visibility(input)).toEqual(unavailable);
  }
  const replaced = client(
    {
      mapVisibility: (call) => matched(call, { kind: "replaced" as const }),
    },
    viewer
  );
  expect(await replaced.map.visibility(input)).toEqual(unavailable);
});

test("reject a changed viewer, shifted or incomplete sample, or extra plot facts", async () => {
  for (const change of [
    { playerId: 8, observerId: 8 },
    { observerId: 8 },
    { bounds: { ...bounds, x: 6 } },
    { bounds: { ...bounds, width: 3, height: 2, x: 6 } },
    { mapSize: { width: 8, height: 6 } },
    { counts: { hidden: 0, revealed: 2, visible: 3 } },
    { counts: { hidden: -1, revealed: 4, visible: 3 } },
    { terrain: "hidden plot" },
  ]) {
    const play = client(
      {
        mapVisibility: (call) => observed(call, { ...sample, ...change }),
      },
      viewer
    );
    expect(await play.map.visibility(input)).toEqual({
      requestId,
      status: "failed",
      reason: "inconsistent-observation",
    });
  }
});

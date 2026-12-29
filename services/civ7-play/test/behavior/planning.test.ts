import { expect, test } from "bun:test";
import type { UnitPathEvidence, UnitPathQuery } from "@civ7/controller-wire";
import {
  actor,
  client,
  type Invocation,
  matched,
  type Observation,
  observed,
} from "../support/service/recording.js";

const viewer: Invocation = { ...actor, playerId: 3, permissions: ["read"] };
const requestId = "preview";
const unitId = { owner: 3, id: 17, type: 26 };
const destination = { x: 1, y: 5 };
const input = { requestId, unitId, destination };
const origin = { x: 8, y: 5 };
const middle = { x: 0, y: 5 };
const evidence: UnitPathEvidence = {
  playerId: 3,
  observerId: 3,
  turn: 41,
  mapSize: { width: 9, height: 6 },
  unitId,
  origin,
  destination,
  plots: [origin, middle, destination],
};
const unavailable = { requestId, status: "failed", reason: "unavailable" } as const;

test("a preview uses one current observation and retains the native order across a wrap", async () => {
  const calls: (Observation & UnitPathQuery)[] = [];
  const play = client(
    {
      unitPath(call) {
        calls.push(call);
        return observed(call, evidence);
      },
    },
    viewer
  );
  expect(await play.planning.previewPath(input)).toEqual({
    requestId,
    status: "confirmed",
    value: { target: viewer.target, ...evidence },
  });
  expect(calls).toEqual([{ ...input, target: viewer.target, expectedPlayerId: 3 }]);
});

test("only the bound reader's explicit unit and destination can reach the controller", async () => {
  let calls = 0;
  const game = {
    unitPath(call: Observation) {
      calls++;
      return observed(call, evidence);
    },
  };
  const denied = { requestId, status: "refused", reason: "permission-denied" } as const;
  for (const invocation of [
    { ...viewer, permissions: ["turn"] },
    { ...viewer, target: { ...viewer.target, realm: "shell" } },
    { ...viewer, playerId: 4 },
  ] satisfies Invocation[]) {
    expect(await client(game, invocation).planning.previewPath(input)).toEqual(denied);
  }
  const play = client(game, viewer);
  for (const change of [
    { target: viewer.target },
    { expectedPlayerId: 3 },
    { observerId: 3 },
    { origin },
    { unitId: { ...unitId, type: -1 } },
    { destination: { x: -1, y: 5 } },
    { destination: { x: 1, y: 5.5 } },
  ]) {
    await expect(play.planning.previewPath({ ...input, ...change })).rejects.toThrow();
  }
  expect(calls).toBe(0);
  expect(await client({}, viewer).planning.previewPath(input)).toEqual({
    requestId,
    status: "failed",
    reason: "unsupported",
  });
});

test("a changed request cannot supply its own matching destination", async () => {
  const play = client(
    {
      unitPath(call) {
        call.destination.x = middle.x;
        return observed(call, {
          ...evidence,
          destination: call.destination,
          plots: [origin, middle],
        });
      },
    },
    viewer
  );
  expect(await play.planning.previewPath(input)).toEqual(unavailable);
  expect(input.destination).toEqual({ x: 1, y: 5 });
});

test("failed, replaced and uncorrelated reads disclose no path", async () => {
  for (const change of [
    { requestId: "different" },
    { target: { ...viewer.target, boot: "B" } },
    { target: { ...viewer.target, epoch: 2 } },
    { target: { ...viewer.target, realm: "shell" as const } },
  ]) {
    const play = client(
      {
        unitPath: (call) => observed({ ...call, ...change }, evidence),
      },
      viewer
    );
    expect(await play.planning.previewPath(input)).toEqual(unavailable);
  }
  for (const refusal of [
    { kind: "replaced" },
    { kind: "refused", reason: "unavailable" },
  ] as const) {
    const play = client({ unitPath: (call) => matched(call, refusal) }, viewer);
    expect(await play.planning.previewPath(input)).toEqual(unavailable);
  }
});

test("a mismatched subject, incomplete route or unexpected details withhold the whole preview", async () => {
  for (const change of [
    { playerId: 4, observerId: 4 },
    { observerId: 4 },
    { unitId: { ...unitId, owner: 4 } },
    { unitId: { ...unitId, type: 2 } },
    { unitId: { ...unitId, id: 18 } },
    { origin: middle },
    { destination: middle, plots: [origin, middle] },
    { plots: [origin, middle] },
    { plots: [origin, { x: 9, y: 5 }, destination] },
    { plots: [origin, middle, origin, destination] },
    { plots: [origin, middle, destination], turns: [0, 0, 1] },
  ]) {
    const play = client(
      {
        unitPath: (call) => observed(call, { ...evidence, ...change }),
      },
      viewer
    );
    expect(await play.planning.previewPath(input)).toEqual(unavailable);
  }
});

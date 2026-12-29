import { expect, test } from "bun:test";
import type { MapGridEvidence, VisibilityQuery } from "@civ7/controller-wire";
import {
  actor,
  client,
  type Invocation,
  matched,
  type Observation,
  observed,
} from "../support/service/recording.js";

const viewer: Invocation = { ...actor, playerId: 7, permissions: ["read"] };
const requestId = "grid";
const bounds = { x: 6, y: 5, width: 3, height: 1 };
const input = { requestId, bounds };
const keys = { terrainType: "TERRAIN_COAST", biomeType: "BIOME_MARINE" };
const visible = { x: 6, y: 5, visibility: "visible", ...keys } as const;
const revealed = { x: 7, y: 5, visibility: "revealed" } as const;
const hidden = { x: 8, y: 5, visibility: "hidden" } as const;
const sample: MapGridEvidence = {
  playerId: 7,
  observerId: 7,
  turn: 42,
  mapSize: { width: 9, height: 6 },
  bounds,
  plots: [visible, revealed, hidden],
};
const unavailable = { requestId, status: "failed", reason: "unavailable" } as const;
const inconsistent = { requestId, status: "failed", reason: "inconsistent-observation" } as const;

test("equal visibility counts preserve different facts at the actual coordinates", async () => {
  const calls: (Observation & VisibilityQuery)[] = [];
  const swapped: MapGridEvidence = {
    ...sample,
    plots: [{ ...revealed, x: 6 }, { ...visible, x: 7 }, hidden],
  };
  const play = client(
    {
      mapGrid(call) {
        calls.push(call);
        return observed(call, calls.length === 1 ? sample : swapped);
      },
      mapVisibility() {
        throw new Error("A count cannot supply a grid");
      },
    },
    viewer
  );
  for (const [id, expected] of [
    ["first", sample],
    ["second", swapped],
  ] as const) {
    expect(await play.map.grid({ requestId: id, bounds })).toEqual({
      requestId: id,
      status: "confirmed",
      value: { ...expected, target: viewer.target },
    });
  }
  expect(calls).toEqual(
    ["first", "second"].map((id) => ({
      requestId: id,
      bounds,
      expectedPlayerId: 7,
      target: viewer.target,
    }))
  );
});

test("one plot can be inspected even when its contents are withheld", async () => {
  for (const plot of [visible, revealed, hidden]) {
    const point = { x: plot.x, y: plot.y, width: 1, height: 1 };
    const evidence = { ...sample, bounds: point, plots: [plot] };
    const play = client({ mapGrid: (call) => observed(call, evidence) }, viewer);
    expect(await play.map.grid({ requestId, bounds: point })).toEqual({
      requestId,
      status: "confirmed",
      value: { ...evidence, target: viewer.target },
    });
  }
});

test("the largest legal sample retains its last row and rejects a missing tail", async () => {
  const area = { x: 2, y: 1, width: 32, height: 16 };
  const plots = Array.from({ length: 512 }, (_, i) => ({
    ...visible,
    x: 2 + (i % 32),
    y: 1 + Math.floor(i / 32),
  }));
  const evidence = { ...sample, mapSize: { width: 34, height: 17 }, bounds: area, plots };
  const request = { requestId, bounds: area };
  const play = client({ mapGrid: (call) => observed(call, evidence) }, viewer);
  const read = await play.map.grid(request);
  if (read.status !== "confirmed") throw new Error(read.reason);
  expect(read.value.plots).toHaveLength(512);
  expect(read.value.plots[511]).toEqual({ x: 33, y: 16, visibility: "visible", ...keys });
  const truncated = { ...evidence, plots: plots.slice(0, -1) };
  const short = client({ mapGrid: (call) => observed(call, truncated) }, viewer);
  expect(await short.map.grid(request)).toEqual(inconsistent);
});

test("only a verified reader with a bounded rectangle can reach the grid operation", async () => {
  let calls = 0;
  const game = {
    mapGrid(call: Observation) {
      calls++;
      return observed(call, sample);
    },
  };
  for (const invocation of [
    { ...viewer, permissions: ["turn"] },
    { ...viewer, target: { ...viewer.target, realm: "shell" } },
    { ...viewer, playerId: -1 },
  ] satisfies Invocation[]) {
    expect(await client(game, invocation).map.grid(input)).toEqual({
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
    { includeHidden: true },
    { fields: ["terrain"] },
    { bounds: { ...bounds, width: 0 } },
  ]) {
    await expect(play.map.grid({ ...input, ...change })).rejects.toThrow();
  }
  for (const invalid of [
    { ...bounds, width: 513 },
    { ...bounds, x: 2147483646 },
  ]) {
    expect(await play.map.grid({ requestId, bounds: invalid })).toEqual({
      requestId,
      status: "refused",
      reason: "invalid-bounds",
    });
  }
  expect(calls).toBe(0);
  expect(await client({}, viewer).map.grid(input)).toEqual({
    requestId,
    status: "failed",
    reason: "unsupported",
  });
});

test("a changed or replaced observation never supplies a grid", async () => {
  for (const change of [
    { requestId: "other" },
    { target: { ...viewer.target, boot: "B" } },
    { target: { ...viewer.target, epoch: 2 } },
    { target: { ...viewer.target, realm: "shell" as const } },
  ]) {
    const play = client({ mapGrid: (call) => observed({ ...call, ...change }, sample) }, viewer);
    expect(await play.map.grid(input)).toEqual(unavailable);
  }
  for (const refusal of [
    { kind: "replaced" },
    { kind: "refused", reason: "unavailable" },
  ] as const) {
    const play = client({ mapGrid: (call) => matched(call, refusal) }, viewer);
    expect(await play.map.grid(input)).toEqual(unavailable);
  }
});

test("a mutated request cannot authorize its own truncated reply", async () => {
  const play = client(
    {
      mapGrid(call) {
        call.bounds.width = 1;
        return observed(call, { ...sample, bounds: call.bounds, plots: [visible] });
      },
    },
    viewer
  );
  expect(await play.map.grid(input)).toEqual(inconsistent);
  expect(bounds.width).toBe(3);
});

test("wrong viewer, missing or misplaced cells and extra facts invalidate the whole grid", async () => {
  for (const change of [
    { playerId: 2, observerId: 2 },
    { observerId: 2 },
    { mapSize: { width: 8, height: 6 } },
    { plots: [visible, revealed] },
    { plots: [visible, hidden, revealed] },
    { plots: [visible, revealed, revealed] },
    { plots: [visible, { ...revealed, biomeType: keys.biomeType }, hidden] },
    { plots: [visible, revealed, { ...hidden, ...keys }] },
    { terrainType: keys.terrainType },
  ]) {
    const play = client({ mapGrid: (call) => observed(call, { ...sample, ...change }) }, viewer);
    expect(await play.map.grid(input)).toEqual(inconsistent);
  }
});

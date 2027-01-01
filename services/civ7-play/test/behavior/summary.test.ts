import { expect, test } from "bun:test";
import type { MapSummaryEvidence, MapSummaryQuery } from "@civ7/controller-wire";
import {
  actor,
  client,
  type Invocation,
  matched,
  type Observation,
  observed,
} from "../support/service/recording.js";

const viewer: Invocation = { ...actor, playerId: 7, permissions: ["read"] };
const requestId = "seeds";
const input = { requestId };
const sample: MapSummaryEvidence = {
  playerId: 7,
  observerId: 7,
  turn: 42,
  mapSize: { width: 84, height: 54 },
  mapScript: "{module}/maps/Map.js",
  loadingState: "GameStarted",
  mapSeed: -2147483648,
  gameSeed: 2147483647,
};

test("one read preserves the configured script, loading state and both signed seeds", async () => {
  for (const evidence of [
    sample,
    { ...sample, loadingState: "WaitingForUIReady" },
    { ...sample, loadingState: "WaitingToStart" },
    {
      ...sample,
      mapScript: "{mod-swooper-studio-run}/maps/studio-run.js",
      mapSeed: 0,
      gameSeed: -1,
    },
  ] satisfies MapSummaryEvidence[]) {
    const calls: (Observation & MapSummaryQuery)[] = [];
    const play = client(
      {
        mapSummary(call) {
          calls.push(call);
          return observed(call, evidence);
        },
      },
      viewer
    );
    expect(await play.map.summary(input)).toEqual({
      requestId,
      status: "confirmed",
      value: { ...evidence, target: viewer.target },
    });
    expect(calls).toEqual([{ requestId, target: viewer.target, expectedPlayerId: 7 }]);
  }
});

test("a summary takes its authority only from the verified game invocation", async () => {
  let calls = 0;
  const game = {
    mapSummary(call: Observation) {
      calls++;
      return observed(call, sample);
    },
  };
  for (const invocation of [
    { ...viewer, actor: " " },
    { ...viewer, playerId: -1 },
    { ...viewer, permissions: ["turn", "autoplay"] },
    { ...viewer, target: { ...viewer.target, realm: "shell" } },
  ] satisfies Invocation[]) {
    expect(await client(game, invocation).map.summary(input)).toEqual({
      requestId,
      status: "refused",
      reason: "permission-denied",
    });
  }
  const play = client(game, viewer);
  for (const extra of [
    { expectedPlayerId: 7 },
    { target: viewer.target },
    { mapSeed: 3 },
    { mapScript: sample.mapScript },
    { loadingState: "GameStarted" },
  ]) {
    await expect(play.map.summary({ ...input, ...extra })).rejects.toThrow();
  }
  expect(calls).toBe(0);
});

test("a missing reader or replaced target cannot supply seeds from another game", async () => {
  expect(await client({}, viewer).map.summary(input)).toEqual({
    requestId,
    status: "failed",
    reason: "unsupported",
  });
  const failed = { requestId, status: "failed", reason: "unavailable" } as const;
  for (const change of [
    { requestId: "other" },
    { target: { ...viewer.target, realm: "shell" as const } },
    { target: { ...viewer.target, boot: "B" } },
    { target: { ...viewer.target, epoch: 2 } },
  ]) {
    const play = client(
      {
        mapSummary: (call) => observed({ ...call, ...change }, sample),
      },
      viewer
    );
    expect(await play.map.summary(input)).toEqual(failed);
  }
  for (const refusal of [
    { kind: "replaced" },
    { kind: "refused", reason: "unavailable" },
    { kind: "refused", reason: "changed" },
  ] as const) {
    let calls = 0;
    const play = client(
      {
        mapSummary(call) {
          calls++;
          return matched(call, refusal);
        },
      },
      viewer
    );
    expect(await play.map.summary(input)).toEqual(failed);
    expect(calls).toBe(1);
  }
});

test("a mutated query cannot authorize a different player’s seeds", async () => {
  const play = client(
    {
      mapSummary(call) {
        call.expectedPlayerId = 8;
        return observed(call, { ...sample, playerId: 8, observerId: 8 });
      },
    },
    viewer
  );
  expect(await play.map.summary(input)).toEqual({
    requestId,
    status: "failed",
    reason: "inconsistent-observation",
  });
});

test("an older summary with valid seeds cannot establish the script or loading state", async () => {
  const previous = { ...sample };
  Reflect.deleteProperty(previous, "mapScript");
  Reflect.deleteProperty(previous, "loadingState");
  const play = client({ mapSummary: (call) => observed(call, previous) }, viewer);
  expect(await play.map.summary(input)).toEqual({
    requestId,
    status: "failed",
    reason: "inconsistent-observation",
  });
});

test("discard the entire summary on missing facts, unknown state, wrong viewer or extra claims", async () => {
  const incomplete = ["mapSeed", "gameSeed", "mapScript", "loadingState"].map((key) => {
    const evidence = { ...sample };
    Reflect.deleteProperty(evidence, key);
    return evidence;
  });
  const unknownState = { ...sample };
  Reflect.set(unknownState, "loadingState", "WaitingForVisualization");
  for (const evidence of [
    ...incomplete,
    unknownState,
    { ...sample, mapScript: "" },
    { ...sample, mapScript: " " },
    { ...sample, mapSeed: 2147483648 },
    { ...sample, gameSeed: -2147483649 },
    { ...sample, gameSeed: 1.25 },
    { ...sample, playerId: 8, observerId: 8 },
    { ...sample, observerId: 8 },
    { ...sample, mapSize: { width: 0, height: 54 } },
    { ...sample, turn: -1 },
    { ...sample, script: "unverified" },
  ]) {
    const play = client({ mapSummary: (call) => observed(call, evidence) }, viewer);
    expect(await play.map.summary(input)).toEqual({
      requestId,
      status: "failed",
      reason: "inconsistent-observation",
    });
  }
});

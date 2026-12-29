import { describe, expect, it } from "vitest";

import {
  buildLiveRuntimeSetupRequestKey,
  buildLiveRuntimeSuggestionRecords,
  selectLiveRuntimeGameSeed,
  shouldCommitLiveRuntimeSetup,
} from "@/features/liveRuntime/model";

describe("live runtime model", () => {
  it("keys setup follow-up commits from pushed live-game state", () => {
    const first = { status: "ok" as const, snapshotHash: "abc", turn: 7, gameHash: 111, seed: 44 };
    const firstKey = buildLiveRuntimeSetupRequestKey(first);
    const secondKey = buildLiveRuntimeSetupRequestKey({ ...first, turn: 8, gameHash: 222 });
    expect(firstKey).not.toBe(buildLiveRuntimeSetupRequestKey({ ...first, gameHash: 222 }));
    expect(firstKey).not.toBe(buildLiveRuntimeSetupRequestKey({ ...first, turn: 8 }));

    expect(firstKey).not.toBe(secondKey);
    expect(
      shouldCommitLiveRuntimeSetup({
        activeRequestKey: secondKey,
        resultRequestKey: firstKey,
      })
    ).toBe(false);
    expect(
      shouldCommitLiveRuntimeSetup({
        activeRequestKey: firstKey,
        resultRequestKey: firstKey,
        aborted: true,
      })
    ).toBe(false);
    expect(
      shouldCommitLiveRuntimeSetup({
        activeRequestKey: firstKey,
        resultRequestKey: firstKey,
      })
    ).toBe(true);
  });

  it("emits explicit suggestion records for live-to-Studio translation", () => {
    const records = buildLiveRuntimeSuggestionRecords({
      sourceSnapshotId: "snapshot:1:abc",
      seed: 123,
      gameSeed: -456,
      setupConfig: { gameOptions: { Difficulty: "DIFFICULTY_PRINCE" } },
      now: () => new Date("2026-06-06T00:00:00.000Z"),
    });

    expect(records).toHaveLength(3);
    expect(records.map((record) => record.affectedConfigPath)).toEqual([
      "seed",
      "gameSeed",
      "setupConfig",
    ]);
    expect(records.find((record) => record.affectedConfigPath === "seed")?.value).toBe("123");
    expect(records.find((record) => record.affectedConfigPath === "gameSeed")?.value).toBe("-456");
    expect(records.every((record) => record.applyPath === "visible-studio-control")).toBe(true);
  });

  it.each([
    ["observed integer", { id: "GameRandomSeed", exists: true, value: -456 }, -456],
    [
      "read-only observation",
      { id: "GameRandomSeed", exists: true, readOnly: true, value: "456" },
      456,
    ],
    ["missing parameter", undefined, undefined],
    ["unavailable parameter", { id: "GameRandomSeed", exists: false, value: 456 }, undefined],
    [
      "destroyed parameter",
      { id: "GameRandomSeed", exists: true, destroyed: true, value: 456 },
      undefined,
    ],
    ["refused parameter", { id: "GameRandomSeed", exists: true, invalidReason: 4 }, undefined],
    ["malformed value", { id: "GameRandomSeed", exists: true, value: "seed-456" }, undefined],
  ] as const)("selects %s game-seed evidence", (_label, parameter, expected) => {
    expect(
      selectLiveRuntimeGameSeed({
        parameters: parameter ? [parameter] : [],
        players: [],
      })
    ).toBe(expected);
  });
});

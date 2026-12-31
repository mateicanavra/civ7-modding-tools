import { describe, expect, it } from "vitest";
import { type LiveRuntimeStatusState, observeLiveGame } from "@/features/liveRuntime/model";

const target = { realm: "game", boot: "first", epoch: 1 } as const;
const observedTarget = { serverInstanceId: "daemon", target };
const live = { status: "ok", turn: 0, observedTarget } as const;

describe("reported seed observation lifetime", () => {
  it("retains the original reading as turns advance without requiring autoplay status", () => {
    const later = observeLiveGame(live, { ...live, turn: 1 });
    expect(later.observationGeneration).toBeUndefined();
  });
  it.each<LiveRuntimeStatusState>([
    { status: "error" },
    { status: "idle" },
    { status: "ok", observedTarget },
    { status: "ok", turn: 0 },
    { ...live, observedTarget: { ...observedTarget, serverInstanceId: "new" } },
    { ...live, observedTarget: { ...observedTarget, target: { ...target, boot: "new" } } },
    { ...live, observedTarget: { ...observedTarget, target: { ...target, epoch: 2 } } },
  ])(
    "remembers a replaced or lost view across a batched return to the original turn %j",
    (interruption) => {
      const back = observeLiveGame(observeLiveGame(live, interruption), live);
      expect(back.observationGeneration).toBeGreaterThan(0);
      expect(observeLiveGame(back, live).observationGeneration).toBe(back.observationGeneration);
    }
  );
});

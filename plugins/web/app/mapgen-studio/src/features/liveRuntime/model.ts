import type { StudioLiveGameEvent } from "../../lib/orpc";

export type LiveRuntimeStatusState = Readonly<
  StudioLiveGameEvent["state"] & {
    changeNotice?: string;
    reviewGeneration?: number;
    observationGeneration?: number;
  }
>;

type Target = NonNullable<LiveRuntimeStatusState["observedTarget"]>;

/** Tell players whether the game view or connection changed so they know why autoplay needs a new review. */
export const changeLabels = {
  document: "Game view changed",
  connection: "Connection changed",
};

/** A changed connection invalidates a review even if the same game answers again. */
export function targetChange(
  previous: Target,
  next: Target
): keyof typeof changeLabels | undefined {
  if (previous.target.boot !== next.target.boot) return "document";
  if (
    previous.serverInstanceId !== next.serverInstanceId ||
    previous.target.realm !== next.target.realm ||
    previous.target.epoch !== next.target.epoch
  )
    return "connection";
  return undefined;
}

/** Keep the notice through repeated samples of the same turn. A gap breaks continuity. */
export function observeLiveGame(
  previous: LiveRuntimeStatusState,
  next: StudioLiveGameEvent["state"]
): LiveRuntimeStatusState {
  const before = previous.status === "ok" && previous.observedTarget;
  const after = next.status === "ok" && next.observedTarget;
  const change = before && after ? targetChange(before, after) : undefined;
  const changeNotice = change
    ? changeLabels[change]
    : before && after && previous.turn === next.turn
      ? previous.changeNotice
      : undefined;
  // React can commit several frames at once. Remember a break in eligibility
  // even when the final frame shows the original inactive game again.
  let reviewGeneration = previous.reviewGeneration ?? 0;
  if (
    before &&
    previous.autoplayActive === false &&
    (!after || change || next.autoplayActive !== false)
  )
    reviewGeneration++;
  // A lost turn or a replaced target invalidates a read even across batched A → B → A.
  let observationGeneration = previous.observationGeneration ?? 0;
  if (before && previous.turn !== undefined && (!after || change || next.turn === undefined))
    observationGeneration++;
  return {
    ...next,
    ...(changeNotice && { changeNotice }),
    ...(reviewGeneration && { reviewGeneration }),
    ...(observationGeneration && { observationGeneration }),
  };
}

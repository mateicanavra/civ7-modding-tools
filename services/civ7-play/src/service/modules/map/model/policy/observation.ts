import {
  isVisibilityBounds,
  matchesMapGrid,
  matchesMapSummary,
  matchesVisibility,
  type VisibilityQuery,
} from "@civ7/controller-wire";
import { Effect } from "effect";
import { correlated, type Player, received } from "../../../../model/policy/index.js";
import type { MapRead } from "../../../../model/ports/index.js";
import type { MapInput, SummaryInput } from "../dto/index.js";

export function visibility(play: Player, input: MapInput) {
  return observe(
    play,
    input.requestId,
    play.game.mapVisibility,
    matchesVisibility,
    rectangle(input)
  );
}

export function grid(play: Player, input: MapInput) {
  return observe(play, input.requestId, play.game.mapGrid, matchesMapGrid, rectangle(input));
}

export function summary(play: Player, { requestId }: SummaryInput) {
  return observe(play, requestId, play.game.mapSummary, matchesMapSummary, (expectedPlayerId) => ({
    expectedPlayerId,
  }));
}

function rectangle({ bounds }: MapInput) {
  return (expectedPlayerId: number): VisibilityQuery | undefined =>
    isVisibilityBounds(bounds) ? { expectedPlayerId, bounds: { ...bounds } } : undefined;
}

function observe<Q, T>(
  play: Player,
  requestId: string,
  operation: MapRead<Q, T> | undefined,
  matches: (query: Q, evidence: T) => boolean,
  queryFor: (expectedPlayerId: number) => Q | undefined
) {
  return Effect.gen(function* () {
    if (!play.allows("read") || play.playerId === undefined) {
      return { requestId, status: "refused" as const, reason: "permission-denied" };
    }
    const query = queryFor(play.playerId);
    if (!query) {
      return { requestId, status: "refused" as const, reason: "invalid-bounds" };
    }
    if (!operation) {
      return { requestId, status: "failed" as const, reason: "unsupported" };
    }

    const call = play.observe(requestId);
    // Keep the original target and query independent of the dispatched request.
    const read = yield* operation(structuredClone({ ...call, ...query }));
    if (!correlated(call, read) || read.value.kind !== "observed") {
      return { requestId, status: "failed" as const, reason: "unavailable" };
    }
    const { evidence } = read.value;
    if (!matches(query, evidence)) {
      return { requestId, status: "failed" as const, reason: "inconsistent-observation" };
    }
    return received(requestId, { ...evidence, target: call.target });
  });
}

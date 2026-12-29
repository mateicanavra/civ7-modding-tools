import {
  isVisibilityBounds,
  matchesMapGrid,
  matchesVisibility,
  type VisibilityQuery,
} from "@civ7/controller-wire";
import { Effect } from "effect";
import { correlated, type Player, received } from "../../../../model/policy/index.js";
import type { MapRead } from "../../../../model/ports/index.js";
import type { MapInput } from "../dto/index.js";

export function visibility(play: Player, input: MapInput) {
  return observe(play, input, play.game.mapVisibility, matchesVisibility);
}

export function grid(play: Player, input: MapInput) {
  return observe(play, input, play.game.mapGrid, matchesMapGrid);
}

function observe<T>(
  play: Player,
  { requestId, bounds }: MapInput,
  operation: MapRead<T> | undefined,
  matches: (query: VisibilityQuery, evidence: T) => boolean
) {
  return Effect.gen(function* () {
    if (!play.allows("read") || play.playerId === undefined) {
      return { requestId, status: "refused" as const, reason: "permission-denied" };
    }
    if (!isVisibilityBounds(bounds)) {
      return { requestId, status: "refused" as const, reason: "invalid-bounds" };
    }
    if (!operation) {
      return { requestId, status: "failed" as const, reason: "unsupported" };
    }

    const call = play.observe(requestId);
    const query = { expectedPlayerId: play.playerId, bounds: { ...bounds } };
    // Keep the original target and rectangle independent of the dispatched request.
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

import { matchesUnitPath } from "@civ7/controller-wire";
import { Effect } from "effect";
import { correlated, type Player, received } from "../../../../model/policy/index.js";
import type { PreviewPathInput } from "../dto/index.js";

export function previewPath(play: Player, { requestId, unitId, destination }: PreviewPathInput) {
  return Effect.gen(function* () {
    const expectedPlayerId = play.playerId;
    if (
      !play.allows("read") ||
      expectedPlayerId === undefined ||
      unitId.owner !== expectedPlayerId
    ) {
      return { requestId, status: "refused" as const, reason: "permission-denied" };
    }
    if (!play.game.unitPath) {
      return { requestId, status: "failed" as const, reason: "unsupported" };
    }

    // Resolve the origin in this observation. The unit may have moved since a ready-unit read.
    const call = play.observe(requestId);
    const query = { expectedPlayerId, unitId: { ...unitId }, destination: { ...destination } };
    const read = yield* play.game.unitPath(structuredClone({ ...call, ...query }));
    if (
      !correlated(call, read) ||
      read.value.kind !== "observed" ||
      !matchesUnitPath(query, read.value.evidence)
    ) {
      return { requestId, status: "failed" as const, reason: "unavailable" };
    }
    return received(requestId, { ...read.value.evidence, target: call.target });
  });
}

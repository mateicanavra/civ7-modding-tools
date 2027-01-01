import { createController } from "@civ7/controller-link";
import { makePlayReader } from "@civ7/play/client";
import type { Civ7Tuner } from "@civ7/tuner";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { Data, Effect } from "effect";
import { tunerConfigForCli } from "./tuner.js";

class GameTargetUnavailable extends Data.TaggedError("GameTargetUnavailable")<{
  readonly message: string;
}> {}

class NoActivePlayer extends Data.TaggedError("NoActivePlayer") {
  override readonly message = "No active local player.";
}

const controllerFor = (tuner: Civ7Tuner) => createController({ execute: tuner.execute });
export const play = makePlayReader(civ7Tuner, controllerFor);

// A document may answer discovery before the action panel or a player exists.
export function observeSession(tuner: Civ7Tuner) {
  return Effect.gen(function* () {
    const controller = controllerFor(tuner);
    for (const realm of ["shell", "game"] as const) {
      const pingId = crypto.randomUUID();
      const ping = yield* controller.instance.ping({ requestId: pingId, realm });
      if (ping.status === "unavailable") continue;
      if (ping.status !== "matched" || ping.requestId !== pingId || ping.target.realm !== realm)
        break;
      const { target, value } = ping;
      const matched = {
        status: "matched" as const,
        target,
        ...(value.kind === "observed" && { gameActive: value.gameActive }),
      };
      const requestId = crypto.randomUUID();
      const detail = yield* controller[realm].sessionObserve({ requestId, target });
      if (
        detail.status !== "matched" ||
        detail.requestId !== requestId ||
        detail.target.realm !== realm ||
        detail.target.boot !== target.boot ||
        detail.target.epoch !== target.epoch ||
        detail.value.kind !== "observed"
      )
        return matched;
      return { ...matched, evidence: detail.value.evidence };
    }
    return { status: "unavailable" as const };
  });
}

export function observe(tuner: Civ7Tuner) {
  return Effect.gen(function* () {
    yield* tunerConfigForCli.endpoint();
    const controller = controllerFor(tuner);
    const pingId = crypto.randomUUID();
    const ping = yield* controller.instance.ping({ requestId: pingId });
    if (
      ping.status !== "matched" ||
      ping.requestId !== pingId ||
      ping.target.realm !== "game" ||
      ping.value.kind !== "observed" ||
      !ping.value.gameActive
    )
      return yield* new GameTargetUnavailable({ message: "No verified game target." });
    const requestId = crypto.randomUUID();
    const turn = yield* controller.game.turnObserve({ requestId, target: ping.target });
    if (
      turn.status !== "matched" ||
      turn.requestId !== requestId ||
      turn.target.boot !== ping.target.boot ||
      turn.target.epoch !== ping.target.epoch ||
      turn.target.realm !== ping.target.realm ||
      turn.value.kind !== "observed"
    )
      return yield* new GameTargetUnavailable({
        message: "Cannot identify the local player on the verified target.",
      });
    return { target: ping.target, evidence: turn.value.evidence };
  });
}

export function identify(tuner: Civ7Tuner) {
  return Effect.gen(function* () {
    const {
      target,
      evidence: { playerId, turn },
    } = yield* observe(tuner);
    if (!Number.isSafeInteger(playerId) || playerId < 0 || playerId > 1024)
      return yield* new NoActivePlayer();
    return {
      invocation: { actor: "civ7-cli", playerId, target, permissions: ["read" as const] },
      observedTurn: turn,
    };
  });
}

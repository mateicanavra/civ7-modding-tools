import type { AutoplayOptions } from "@civ7/controller-wire";
import { Effect } from "effect";
import { Value } from "typebox/value";
import { correlated, type Player } from "../../../../model/policy/index.js";
import type { Observation } from "../../../../model/ports/index.js";
import {
  type CheckSettingsInput,
  type CheckSettingsOutcome,
  type Outcome,
  SettingsInput,
  Snapshot,
  type StatusInput,
  StopInput,
  TurnLimit,
} from "../dto/index.js";

function result(
  requestId: string,
  status: Outcome["status"],
  reason: string,
  evidence: Partial<Outcome> = {}
): Outcome {
  return {
    requestId,
    status,
    reason,
    configuration: "unchanged",
    dispatch: "not-dispatched",
    noRepeat: false,
    next: "refresh",
    ...evidence,
  };
}

function matches(snapshot: Snapshot, options: AutoplayOptions) {
  return (
    (options.turns === undefined || options.turns === snapshot.turns) &&
    (options.pause === undefined ||
      (options.pause === snapshot.isPaused && options.pause === snapshot.isPausedOrPending)) &&
    (options.observeAsPlayer === undefined ||
      options.observeAsPlayer === snapshot.observeAsPlayer) &&
    (options.returnAsPlayer === undefined || options.returnAsPlayer === snapshot.returnAsPlayer)
  );
}

function changed(before: Snapshot, after: Snapshot | undefined): Outcome["configuration"] {
  if (!after) return "unknown";
  const fields = [
    "isPaused",
    "isPausedOrPending",
    "turns",
    "observeAsPlayer",
    "returnAsPlayer",
  ] as const;
  return fields.some((k) => before[k] !== after[k]) ? "changed" : "unchanged";
}

function observe(play: Player, call: Observation) {
  return Effect.map(play.game.autoplayObserve(call), (read) =>
    correlated(call, read) &&
    read.value.kind === "observed" &&
    Value.Check(Snapshot, read.value.evidence)
      ? read.value.evidence
      : undefined
  );
}

export function status(play: Player, { requestId }: StatusInput) {
  return Effect.gen(function* () {
    if (!play.allows("read")) {
      return result(requestId, "refused", "permission-denied", { next: "check-permissions" });
    }
    const before = yield* observe(play, play.observe(requestId));
    if (!before) return result(requestId, "failed", "unavailable", { next: "inspect-target" });
    if (
      before.playerId !== play.playerId &&
      (!before.isActive || before.returnAsPlayer !== play.playerId)
    ) {
      return result(requestId, "refused", "wrong-player", { next: "inspect-target" });
    }
    return result(requestId, "confirmed", before.isActive ? "active" : "inactive", { before });
  });
}

type Action = CheckSettingsInput["action"];

export function checkSettings(play: Player, { action, settings }: CheckSettingsInput) {
  return Effect.sync((): CheckSettingsOutcome => {
    if (!play.allows("read") || !play.allows("autoplay")) return { status: "permission-denied" };
    const schema = action === "stop" ? StopInput : SettingsInput;
    return { status: Value.Check(schema, settings) ? "valid" : "invalid-settings" };
  });
}

function confirmed(
  action: Action,
  options: AutoplayOptions,
  before: Snapshot,
  observed: Pick<Outcome, "after" | "applied" | "preActivation">
) {
  const { after, applied, preActivation } = observed;
  if (!after || after.turn < before.turn) return false;
  if (action === "configure") {
    return (
      matches(after, options) &&
      after.isActive === before.isActive &&
      after.playerId === before.playerId
    );
  }
  const activated = action === "start";
  if (!applied?.some((call) => call.field === "active" && call.value === activated)) return false;
  if (!activated) return !after.isActive && after.playerId === options.returnAsPlayer;

  // Turns may already have elapsed. Settings must match just before activation, not a later counter.
  return (
    !!preActivation &&
    !preActivation.isActive &&
    preActivation.turn === before.turn &&
    preActivation.playerId === before.playerId &&
    matches(preActivation, options) &&
    after.isActive &&
    after.returnAsPlayer === options.returnAsPlayer
  );
}

function change(play: Player, input: SettingsInput, action: Action) {
  return Effect.gen(function* () {
    const { requestId } = input;
    const issue =
      action === "start"
        ? play.game.autoplayStart
        : action === "stop"
          ? play.game.autoplayStop
          : play.game.autoplayConfigure;
    if (!play.allows("autoplay") || !issue || play.playerId === undefined) {
      return result(requestId, "refused", "permission-denied", { next: "check-permissions" });
    }
    const checked = yield* status(play, { requestId });
    const before = checked.before;
    if (!before) return checked;
    if (action === "start" && before.isActive) {
      return result(requestId, "guarded", "already-active", { before, noRepeat: true });
    }
    if (action === "stop" && !before.isActive) {
      return result(requestId, "guarded", "already-inactive", { before, noRepeat: true });
    }
    const { requestId: _, ...operands } = input;
    const options: AutoplayOptions = { ...operands };
    if (action === "configure" && !Object.values(options).some((v) => v !== undefined)) {
      return result(requestId, "refused", "no-settings");
    }
    if (action === "start") {
      // An omitted limit preserves only a readable bounded configuration.
      options.turns ??= before.turns;
      if (!Value.Check(TurnLimit, options.turns)) {
        return result(requestId, "refused", "turn-limit-required", {
          before,
          next: "inspect-configuration",
        });
      }
      options.pause ??= false;
      options.returnAsPlayer ??= play.playerId;
      options.observeAsPlayer ??=
        before.observeAsPlayer >= 0 ? before.observeAsPlayer : before.playerId;
    }
    if (action === "stop") options.returnAsPlayer ??= before.returnAsPlayer;
    // An observer cannot overwrite the active return player to claim control.
    if (
      (before.isActive && before.returnAsPlayer !== play.playerId) ||
      (options.returnAsPlayer ?? before.returnAsPlayer) !== play.playerId
    ) {
      return result(requestId, "refused", "wrong-return-player", {
        before,
        next: "inspect-configuration",
      });
    }
    // One native operation rechecks the target and verifies each requested setting before activation.
    const call = play.observe(requestId);
    const write = yield* Effect.uninterruptible(issue({ ...call, expected: before, options }));
    if (write.status === "refused" || write.status === "unavailable") {
      return result(requestId, "refused", "not-sent", { before });
    }
    if (!correlated(call, write)) {
      return result(requestId, "uncertain", "dispatch-unknown", {
        before,
        dispatch: "indeterminate",
        configuration: "unknown",
        noRepeat: true,
        next: "reconcile",
      });
    }
    const receipt = write.value;
    if (receipt.kind === "refused" || receipt.kind === "replaced") {
      return result(requestId, "refused", "not-sent", { before });
    }
    const applied = receipt.applied;
    if (receipt.kind === "indeterminate") {
      return result(requestId, "uncertain", "dispatch-unknown", {
        before,
        applied,
        attempted: receipt.attempted,
        dispatch: "indeterminate",
        ...(receipt.preActivation && { preActivation: receipt.preActivation }),
        configuration: changed(before, receipt.preActivation),
        noRepeat: true,
        next: "reconcile",
      });
    }
    if (receipt.kind === "partial") {
      const after = receipt.observed ?? undefined;
      return result(requestId, "uncertain", "configuration-unverified", {
        before,
        applied,
        ...(after && { after }),
        configuration: changed(before, after),
        dispatch: "sent",
        noRepeat: true,
        next: "inspect-configuration",
      });
    }
    const { preActivation } = receipt;
    const after = yield* observe(play, call);
    const evidence = {
      before,
      applied,
      ...(after && { after }),
      configuration: changed(before, after),
      dispatch: "sent",
      ...(preActivation && { preActivation }),
    } as const;
    if (!confirmed(action, options, before, evidence)) {
      return result(
        requestId,
        "uncertain",
        action === "stop"
          ? "control-unverified"
          : action === "start"
            ? "activation-unverified"
            : "configuration-unverified",
        {
          ...evidence,
          noRepeat: true,
          next: "reconcile",
        }
      );
    }
    return result(
      requestId,
      "confirmed",
      action === "stop" ? "control-returned" : action === "start" ? "activated" : "configured",
      evidence
    );
  });
}

export const configure = (play: Player, input: SettingsInput) => change(play, input, "configure");
export const start = (play: Player, input: SettingsInput) => change(play, input, "start");
export const stop = (play: Player, input: StopInput) => change(play, input, "stop");

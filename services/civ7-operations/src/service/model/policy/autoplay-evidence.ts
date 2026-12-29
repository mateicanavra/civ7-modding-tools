import type { Client } from "@civ7/play/client";
import { Check } from "typebox/value";
import { AutoplayOutcome } from "../dto/index.js";

type PlayOutcome = Awaited<ReturnType<Client["autoplay"]["start"]>>;

function observation(sample: NonNullable<PlayOutcome["before"]>) {
  const {
    turn,
    playerId,
    turns,
    returnAsPlayer,
    observeAsPlayer,
    isActive,
    isPaused,
    isPausedOrPending,
  } = sample;
  return {
    turn,
    playerId,
    turns,
    returnAsPlayer,
    observeAsPlayer,
    isActive,
    isPaused,
    isPausedOrPending,
  };
}

function setting({ field, value }: NonNullable<PlayOutcome["attempted"]>) {
  return { field, value };
}

// Snapshot only the facts needed for operator review. A malformed reply
// after admission must leave the original attempt unresolved.
export function operationEvidence(requestId: string, result: PlayOutcome): AutoplayOutcome {
  const {
    status,
    reason,
    dispatch,
    configuration,
    noRepeat,
    next,
    before,
    preActivation,
    after,
    applied,
    attempted,
  } = result;
  const evidence = {
    requestId,
    status,
    reason,
    dispatch,
    configuration,
    noRepeat,
    next,
    ...(before && { before: observation(before) }),
    ...(preActivation && { preActivation: observation(preActivation) }),
    ...(after && { after: observation(after) }),
    ...(applied && { applied: applied.map(setting) }),
    ...(attempted && { attempted: setting(attempted) }),
  };
  if (result.requestId !== requestId || !Check(AutoplayOutcome, evidence))
    throw new Error("Invalid autoplay evidence");
  return evidence;
}

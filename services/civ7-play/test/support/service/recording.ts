import type {
  AutoplayEvidence,
  BeginEvidence,
  RestartEvidence,
  ReturnToMenuEvidence,
  TurnEvidence,
} from "@civ7/controller-wire";
import { Effect } from "effect";
import { type Controller, type CreateClientOptions, createClient } from "../../../src/client.js";

export type Invocation = CreateClientOptions["invocation"];
export type Observation = Parameters<Controller["game"]["turnObserve"]>[0];

export const actor: Invocation = {
  actor: "tester",
  playerId: 0,
  target: { realm: "game", boot: "A", epoch: 1 },
  permissions: ["read", "turn", "autoplay"],
};

export const ready: TurnEvidence = {
  turn: 41,
  playerId: 0,
  canEndTurn: true,
  hasSentTurnComplete: false,
  canUnreadyTurn: false,
  endTurnDisabled: false,
  autoplayActive: false,
};
export const waiting: BeginEvidence = {
  playerId: 0,
  observerId: 0,
  turn: 1,
  loadingState: "WaitingForUIReady",
  mapScript: "{base}/maps/continents.js",
};

export const activeParticipant: ReturnToMenuEvidence = {
  playerId: 0,
  observerId: 0,
  turn: 41,
  loadingState: "GameStarted",
};

export const restartable: RestartEvidence = {
  playerId: 0,
  observerId: 0,
  turn: 41,
  loadingState: "GameStarted",
  mapScript: "{base}/maps/continents.js",
  previousAgeCount: 0,
  isSavedGame: false,
  isNetworkMultiplayer: false,
  isHotseat: false,
  isMultiplayer: false,
};

export const inactive: AutoplayEvidence = {
  playerId: 0,
  isPausedOrPending: true,
  turn: 41,
  isActive: false,
  isPaused: true,
  turns: 5,
  returnAsPlayer: 0,
  observeAsPlayer: 1,
};

export function observed<T>(call: Observation, evidence: T) {
  return matched(call, { kind: "observed" as const, evidence });
}

export function matched<T>(call: Observation, value: T) {
  return Effect.succeed({
    status: "matched" as const,
    requestId: call.requestId,
    target: call.target,
    value,
  });
}

export function client(game: Partial<Controller["game"]>, invocation = actor) {
  function unexpected(): never {
    throw new Error("Unexpected controller operation");
  }
  return createClient({
    deps: {
      controller: {
        game: {
          turnObserve: unexpected,
          autoplayObserve: unexpected,
          ...game,
        },
      },
    },
    invocation,
  });
}

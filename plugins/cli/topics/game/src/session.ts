import type { Civ7Tuner } from "@civ7/tuner";
import { Effect } from "effect";
import type { Endpoint } from "./services.js";

type ProcessCount = { status: "observed"; count: number } | { status: "unsupported" | "unknown" };
type SessionFacts = {
  foregroundMainMenu?: boolean;
  interactiveMainMenu?: boolean;
  inLoading?: boolean;
  loadingState?: "WaitingForUIReady" | "WaitingToStart" | "GameStarted";
  viewer?: { kind: "participant"; playerId: number; turn: number } | { kind: "observer" };
  manualBegin?: true;
};
type Controller =
  | { status: "unavailable" }
  | {
      status: "matched";
      target: { realm: "game" | "shell"; boot: string; epoch: number };
      gameActive?: boolean;
      evidence?: SessionFacts;
    };

export type SessionReaders = {
  endpoint: Endpoint;
  observeGameProcess: () => Promise<ProcessCount>;
  observeSession: (tuner: Civ7Tuner) => Effect.Effect<Controller>;
};

export function readSession(tuner: Civ7Tuner, readers: SessionReaders) {
  return Effect.gen(function* () {
    const process = yield* Effect.tryPromise({
      try: () => readers.observeGameProcess(),
      catch: () => ({ status: "unknown" as const }),
    }).pipe(Effect.catch((fallback) => Effect.succeed(fallback)));
    const discovery = yield* Effect.gen(function* () {
      const remote = yield* readers.endpoint();
      const states = yield* tuner.queryStates();
      return { status: "observed" as const, ...remote, states };
    }).pipe(
      Effect.catch((error) =>
        Effect.succeed({ status: "unavailable" as const, reason: error.message })
      )
    );
    const controller =
      discovery.status === "observed"
        ? yield* readers.observeSession(tuner)
        : { status: "unavailable" as const };
    return {
      ok: process.status === "observed" || discovery.status === "observed",
      session: { process, tuner: discovery, controller },
    };
  });
}

export function describeSession({
  process,
  tuner,
  controller,
}: Effect.Success<ReturnType<typeof readSession>>["session"]) {
  const lines = [
    "Civ VII processes: " + (process.status === "observed" ? process.count : process.status),
    "Tuner: " +
      (tuner.status === "observed"
        ? tuner.host +
          ":" +
          tuner.port +
          " (" +
          (tuner.states.map((state) => state.name).join(", ") || "no states") +
          ")"
        : tuner.reason),
  ];
  if (controller.status !== "matched") return [...lines, "Controller: unavailable"];
  const { target, evidence } = controller;
  lines.push(`Controller: ${target.realm} boot ${target.boot} epoch ${target.epoch}`);
  const yesNo = (fact?: boolean) => (fact === undefined ? "unknown" : fact ? "yes" : "no");
  if (target.realm === "shell") {
    lines.push("Main menu in foreground: " + yesNo(evidence?.foregroundMainMenu));
    lines.push("Interactive main menu: " + yesNo(evidence?.interactiveMainMenu));
  } else {
    lines.push("Game active: " + yesNo(controller.gameActive));
    lines.push("Loading state: " + (evidence?.loadingState ?? "unknown"));
    const viewer = evidence?.viewer;
    lines.push(
      "Viewer: " +
        (viewer?.kind === "participant"
          ? `participant ${viewer.playerId}, turn ${viewer.turn}`
          : (viewer?.kind ?? "unknown"))
    );
    lines.push("Waiting for manual Begin: " + yesNo(evidence?.manualBegin));
  }
  lines.push("Loading: " + yesNo(evidence?.inLoading));
  return lines;
}

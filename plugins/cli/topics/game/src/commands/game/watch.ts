import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, ux } from "@oclif/core";
import { Data, Effect } from "effect";
import { observePlay } from "../../observation.js";
import type { GameContext, Identify } from "../../services.js";

const options = {
  count: Flags.integer({
    min: 0,
    default: 1,
    description: "Number of observations, or 0 to stream until interrupted",
  }),
  "interval-ms": Flags.integer({
    min: 0,
    default: 3000,
    description: "Delay between observations",
  }),
  "timeout-ms": Flags.integer({ min: 1, default: 10000, description: "Total observation timeout" }),
  "max-notifications": Flags.integer({
    min: 1,
    max: 100,
    default: 25,
    description: "Notifications per observation",
  }),
  "include-ready-unit": Flags.boolean({ description: "Include the first ready unit when present" }),
  "include-ready-city": Flags.boolean({
    description: "Require the city to match the HUD selection or, if absent, its blocking target",
  }),
  "human-aware": Flags.boolean({
    default: true,
    allowNo: true,
    description: "Include passive observer guidance",
  }),
  "slow-ms": Flags.integer({ min: 0, default: 2000, description: "Slow read threshold" }),
  "stale-ms": Flags.integer({ min: 0, default: 5000, description: "Stale read threshold" }),
  artifact: Flags.string({ description: "Append observation records to a JSONL file" }),
  jsonl: Flags.boolean({ description: "Stream one observation per line" }),
  json: Flags.boolean({
    description: "Collect a finite observation set",
    exclusive: ["jsonl"],
    relationships: [
      { type: "none", flags: [{ name: "count", when: async (flags) => flags.count === 0 }] },
    ],
  }),
};

type WatchContext = GameContext<typeof options>;

export class WatchArtifactFailure extends Data.TaggedError("WatchArtifactFailure")<{
  readonly path: string;
  readonly cause: unknown;
  readonly message: string;
}> {}

function sample(identify: Identify, context: WatchContext) {
  const { flags } = context;
  return observePlay(identify, context, {
    maxNotifications: flags["max-notifications"],
    includeUnit: !!flags["include-ready-unit"],
    includeCity: !!flags["include-ready-city"],
    radius: 1,
    maxOperations: 96,
  }).pipe(
    Effect.map(({ target, hud, readyUnit, readyCity }) => {
      return {
        target,
        localPlayerId: hud.playerId,
        turn: hud.turn,
        turnDate: hud.turnDate,
        blocker: hud.blocker,
        blockingNotificationId: hud.blockingNotificationId,
        selectedUnitId: hud.selectedUnitId,
        selectedCityId: hud.selectedCityId,
        firstReadyUnitId: hud.firstReadyUnitId,
        nextDecision: hud.nextDecision,
        notificationCount: hud.notifications.length,
        truncated: hud.truncated,
        readyUnit,
        readyCity,
        responseBytes: Buffer.byteLength(JSON.stringify({ hud, readyUnit, readyCity })),
      };
    })
  );
}

export default function watch(
  identify: Identify,
  append: (path: string, line: string) => Promise<void>
) {
  return createOclifCommand({
    id: "game:watch",
    summary: "Passively watch live Civ7 play with timing and stale-read markers",
    args: {},
    flags: options,
    effect: function* (context: WatchContext) {
      const { flags } = context;
      const observations: unknown[] = [];
      let ok = true;
      for (let index = 1; flags.count === 0 || index <= flags.count; index++) {
        const startedAt = new Date().toISOString();
        const start = performance.now();
        const outcome = yield* sample(identify, context).pipe(
          Effect.timeout(flags["timeout-ms"]),
          Effect.match({
            onSuccess: (value) => ({ ok: true as const, error: null, ...value }),
            onFailure: (error) => ({
              ok: false as const,
              error: error instanceof Error ? error.message : "Observation failed",
              turn: null,
              blocker: null,
              nextDecision: null,
            }),
          })
        );
        const durationMs = Math.round(performance.now() - start);
        const staleGuard = !outcome.ok
          ? "error"
          : durationMs >= flags["stale-ms"]
            ? "stale-risk"
            : durationMs >= flags["slow-ms"]
              ? "slow-read"
              : "fresh";
        const observation = {
          schema: "civ7-watcher-observation.v2",
          index,
          mode: flags["human-aware"] ? "human-turn-watch" : "watch",
          risk: "read",
          startedAt,
          durationMs,
          timeoutMs: flags["timeout-ms"],
          staleGuard,
          ...outcome,
          notes: flags["human-aware"]
            ? ["Observer evidence only. Refresh the current player and turn before acting."]
            : [],
        };
        ok = ok && outcome.ok;
        const line = JSON.stringify(observation);
        const path = flags.artifact;
        if (path)
          yield* Effect.tryPromise({
            try: () => append(path, line),
            catch: (cause) => {
              if (cause instanceof Error && "code" in cause) return cause;
              return new WatchArtifactFailure({
                path,
                cause,
                message:
                  cause instanceof Error
                    ? cause.message
                    : "Could not append the watch observation.",
              });
            },
          });
        if (flags.json) observations.push(observation);
        else if (flags.jsonl) ux.stdout(line);
        else
          ux.stdout(
            `#${index} ${durationMs}ms ${staleGuard} turn=${outcome.turn ?? "?"} blocker=${outcome.blocker ?? "none"} ${outcome.error ?? outcome.nextDecision?.summary ?? ""}`
          );
        if (index !== flags.count) yield* Effect.sleep(flags["interval-ms"]);
      }
      return { ok, observations };
    },
    present(result, cli, { flags }) {
      if (flags.json) cli.log(JSON.stringify(result));
      if (!result.ok) cli.exit(1);
    },
  });
}

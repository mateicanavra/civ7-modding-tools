import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { Data, Effect } from "effect";
import { jsonFlag } from "../../play-flags.js";
import { connection, type Endpoint, type Observe } from "../../services.js";

class TunerStateUnavailable extends Data.TaggedError("TunerStateUnavailable") {
  override readonly message = "Requested state was not advertised by Tuner.";
}

export default function health(endpoint: Endpoint, observe: Observe) {
  return createOclifCommand({
    id: "game:health",
    summary: "Probe Tuner state discovery or verify a live turn read",
    description:
      "List advertised states at 127.0.0.1 using CIV7_TUNER_PORT (default 4318). " +
      "Discovery can succeed without an active game. With --tuner, a verified turn can have an unassigned local player.",
    args: {},
    flags: {
      state: Flags.string({
        description: "Require an advertised Tuner state by name or id",
        exclusive: ["tuner"],
      }),
      tuner: Flags.boolean({
        description: "Verify the active Controller target and read the turn",
      }),
      "timeout-ms": Flags.integer({
        min: 1,
        max: 2147483647,
        description: "State discovery timeout",
        exclusive: ["tuner"],
      }),
      json: jsonFlag,
    },
    effect: ({ resources, flags }) =>
      Effect.gen(function* () {
        const remote = yield* endpoint();
        const tuner = resources.get(connection);
        if (flags.tuner) {
          const snapshot = yield* observe(tuner);
          return { ...remote, ok: true as const, probe: "turn" as const, ...snapshot };
        }
        const states = yield* tuner.queryStates({ timeoutMs: flags["timeout-ms"] ?? 10000 });
        const selectedState =
          flags.state === undefined
            ? undefined
            : states.find((state) => state.id === flags.state || state.name === flags.state);
        if (flags.state !== undefined && !selectedState) return yield* new TunerStateUnavailable();
        return { ...remote, ok: true as const, probe: "states" as const, states, selectedState };
      }).pipe(
        Effect.catch((error) =>
          Effect.succeed({
            ok: false as const,
            probe: flags.tuner ? "turn" : "states",
            reason: error.message,
          })
        )
      ),
    present(health, cli, { flags }) {
      if (flags.json) cli.log(JSON.stringify({ ok: health.ok, health }));
      else if (!health.ok) cli.warn(health.reason);
      else {
        cli.log("Tuner: " + health.host + ":" + health.port);
        if (health.probe === "turn") cli.log("Verified turn: " + health.evidence.turn);
        else
          cli.log(
            "States: " +
              (health.states.map((state) => state.name + " (" + state.id + ")").join(", ") ||
                "<none>")
          );
      }
      if (!health.ok) cli.exit(1);
    },
  });
}

import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Effect } from "effect";
import { jsonFlag } from "../../play-flags.js";
import { connection, type Observe } from "../../services.js";

export default function status(observe: Observe) {
  return createOclifCommand({
    id: "game:status",
    summary: "Read the current Controller game target and turn evidence",
    description:
      "Verify the active Controller target and read the turn, including an unassigned local player. " +
      "Success does not authorize an action.",
    args: {},
    flags: { json: jsonFlag },
    effect: ({ resources }) =>
      observe(resources.get(connection)).pipe(
        Effect.map((snapshot) => ({ observed: true as const, ...snapshot })),
        Effect.catch((error) => Effect.succeed({ observed: false as const, reason: error.message }))
      ),
    present(status, cli, { flags }) {
      if (flags.json) cli.log(JSON.stringify({ ok: status.observed, status }));
      else if (!status.observed) cli.warn(status.reason);
      else {
        cli.log(
          "Controller: " +
            status.target.realm +
            " boot " +
            status.target.boot +
            " epoch " +
            status.target.epoch
        );
        cli.log("Turn: " + status.evidence.turn);
        cli.log(
          "Local player: " +
            (status.evidence.playerId < 0 ? "unassigned" : status.evidence.playerId)
        );
      }
      if (!status.observed) cli.exit(1);
    },
  });
}

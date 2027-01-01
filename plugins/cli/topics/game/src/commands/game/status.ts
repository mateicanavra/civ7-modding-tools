import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { Effect } from "effect";
import { jsonFlag } from "../../play-flags.js";
import { connection, type Observe } from "../../services.js";
import { describeSession, readSession, type SessionReaders } from "../../session.js";

export default function status(observe: Observe, readers: SessionReaders) {
  return createOclifCommand({
    id: "game:status",
    summary: "Read the current turn or inspect the session with --session",
    description:
      "Verify the active Controller target and read the turn, including an unassigned local player. " +
      "With --session, report the host process count, Tuner discovery and available Controller facts. " +
      "A count (including zero) or successful discovery is enough for exit 0. " +
      "Missing facts are unknown. Success does not authorize an action.",
    args: {},
    flags: {
      session: Flags.boolean({
        description: "Check the main menu, loading and viewer without acting",
      }),
      json: jsonFlag,
    },
    effect: ({ resources, flags }) =>
      Effect.gen(function* () {
        const tuner = resources.get(connection);
        if (flags.session) return yield* readSession(tuner, readers);
        return yield* observe(tuner).pipe(
          Effect.map((snapshot) => ({ observed: true as const, ...snapshot })),
          Effect.catch((error) =>
            Effect.succeed({ observed: false as const, reason: error.message })
          )
        );
      }),
    present(status, cli, { flags }) {
      if ("session" in status) {
        if (flags.json) cli.log(JSON.stringify(status));
        else cli.log(describeSession(status.session).join("\n"));
        if (!status.ok) cli.exit(1);
        return;
      }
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

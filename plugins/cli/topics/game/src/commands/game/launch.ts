import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Effect } from "effect";
import { jsonFlag } from "../../play-flags.js";

const messages = {
  requested: "Launch requested through Steam. Check the main menu separately.",
  "already-running": "Civ VII is already running. No launch requested.",
  unsupported: "Launching Civ VII through Steam requires macOS.",
  failed: "Could not verify that Civ VII was stopped or hand the launch request to Steam.",
  unknown: "Launch outcome unknown. Check Civ VII and Steam before making another request.",
};

export default function launch(launchGame: () => Promise<{ status: keyof typeof messages }>) {
  return createOclifCommand({
    id: "game:launch",
    summary: "Ask Steam to open Civ VII on macOS",
    description:
      "Request launch once when Civ VII is stopped. This does not start a match or wait for the main menu. " +
      "If the outcome is unknown, check the application before making another request.",
    examples: ["<%= config.bin %> game launch", "<%= config.bin %> game launch --json"],
    args: {},
    flags: { json: jsonFlag },
    effect: () =>
      Effect.tryPromise({
        try: () => launchGame(),
        catch: () => ({ status: "unknown" as const }),
      }).pipe(Effect.catch((result) => Effect.succeed(result))),
    present(result, cli, { flags }) {
      const ok = result.status === "requested";
      if (flags.json) cli.log(JSON.stringify({ ok, result }));
      else cli.log(messages[result.status]);
      if (!ok) cli.exit(1);
    },
  });
}

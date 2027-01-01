import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { jsonFlag } from "../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../services.js";

const options = { json: jsonFlag };

export default function summary(identify: Identify) {
  return createOclifCommand({
    id: "game:map:summary",
    summary: "Read the configured map script, loading state, turn, dimensions and both seeds",
    description:
      "Requires a verified game and local player. A confirmed read can still report " +
      "WaitingForUIReady or WaitingToStart. " +
      "Check for GameStarted before treating the game as started. The configured script and " +
      "seeds cannot identify the exact script contents or a Studio draft.",
    examples: ["<%= config.bin %> game map summary", "<%= config.bin %> game map summary --json"],
    args: {},
    flags: options,
    effect: function* ({ clients, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      return yield* play.map.summary({ requestId: crypto.randomUUID() });
    },
    present(result, cli, { flags }) {
      const ok = result.status === "confirmed";
      if (flags.json) cli.log(JSON.stringify({ ok, result }));
      else if (result.status === "confirmed") {
        const { mapScript, loadingState, mapSeed, gameSeed, mapSize, turn, playerId, observerId } =
          result.value;
        cli.log(
          `Civ VII configuration on turn ${turn} for player ${playerId} (observer ${observerId})`
        );
        cli.log(`Configured map script: ${mapScript}`);
        cli.log(`Loading state: ${loadingState}`);
        cli.log(`Map size: ${mapSize.width} × ${mapSize.height}`);
        cli.log(`Map seed: ${mapSeed}`);
        cli.log(`Game seed: ${gameSeed}`);
        cli.log(
          "A temporary map script can override the map seed. These values cannot identify the loaded draft."
        );
      } else cli.warn(result.reason);
      if (!ok) cli.exit(1);
    },
  });
}

import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { jsonFlag, mapBounds } from "../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../services.js";

const options = { bounds: mapBounds, json: jsonFlag };

export default function grid(identify: Identify) {
  return createOclifCommand({
    id: "game:map:grid",
    summary: "Inspect terrain and biome keys on plots visible to the local player",
    description:
      "Use a 1×1 rectangle for one plot. The whole rectangle must fit on the map. " +
      "Plots appear in row order. Hidden and revealed plots show only coordinates and visibility.",
    examples: [
      "<%= config.bin %> game map grid --bounds 1,5,1,1 --json",
      "<%= config.bin %> game map grid --bounds 6,4,3,2",
    ],
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      return yield* play.map.grid({ requestId: crypto.randomUUID(), bounds: flags.bounds });
    },
    present(result, cli, { flags }) {
      const ok = result.status === "confirmed";
      cli.log(flags.json ? JSON.stringify({ ok, result }) : JSON.stringify(result, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

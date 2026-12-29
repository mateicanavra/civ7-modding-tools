import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { jsonFlag, mapBounds } from "../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../services.js";

const options = { bounds: mapBounds, json: jsonFlag };

export default function visibility(identify: Identify) {
  return createOclifCommand({
    id: "game:map:visibility",
    summary: "Count hidden, revealed and visible plots for the local player",
    description:
      "Use a 1×1 rectangle to check one known coordinate. The entire rectangle must fit on the map. " +
      "This read leaves fog of war unchanged and returns no plot contents.",
    examples: ["<%= config.bin %> game map visibility --bounds 1,5,1,1 --json"],
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      return yield* play.map.visibility({ requestId: crypto.randomUUID(), bounds: flags.bounds });
    },
    present(result, cli, { flags }) {
      const ok = result.status === "confirmed";
      cli.log(flags.json ? JSON.stringify({ ok, result }) : JSON.stringify(result, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

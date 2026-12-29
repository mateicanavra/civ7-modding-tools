import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { jsonFlag } from "../../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../../services.js";

const options = {
  max: Flags.integer({
    description: "Maximum notifications to materialize",
    min: 1,
    max: 100,
    default: 25,
  }),
  json: jsonFlag,
};
export default function command(identify: Identify) {
  return createOclifCommand({
    id: "game:play:notifications:list",
    hiddenAliases: ["game:play:notifications"],
    summary: "Read live notifications and the next blocking decision",
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      const requestId = crypto.randomUUID();
      return yield* play.notifications.current({ requestId, maxNotifications: flags.max });
    },
    present(result, cli, { flags }) {
      const ok = result.status === "confirmed";
      const value = result.status === "confirmed" ? result.value : result;
      cli.log(flags.json ? JSON.stringify({ ok, view: value }) : JSON.stringify(value, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

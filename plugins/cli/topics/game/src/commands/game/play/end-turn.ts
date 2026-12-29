import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { jsonFlag } from "../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../services.js";

const options = {
  send: Flags.boolean({
    description: "Unavailable: the shared Local API does not admit end-turn requests",
    default: false,
  }),
  json: jsonFlag,
};
export default function command(identify: Identify) {
  return createOclifCommand({
    id: "game:play:end-turn",
    summary: "Check Civ7 end-turn readiness without sending",
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      if (flags.send)
        return {
          source: "cli",
          status: "not-dispatched",
          dispatch: "not-dispatched",
          reason:
            "The shared Local API does not admit end-turn requests. Omit --send to check readiness.",
        } as const;
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      return yield* play.turn.check({ requestId: crypto.randomUUID() });
    },
    present(result, cli, { flags }) {
      const ok = result.status === "confirmed";
      cli.log(flags.json ? JSON.stringify({ ok, result }) : JSON.stringify(result, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

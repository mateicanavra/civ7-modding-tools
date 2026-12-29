import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { jsonFlag } from "../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../services.js";

const options = {
  max: Flags.integer({
    description: "Maximum notifications to materialize",
    min: 1,
    max: 100,
    default: 25,
  }),
  radius: Flags.integer({
    description: "Battlefield scan radius around the ready unit when available",
    default: 6,
    min: 1,
    max: 16,
  }),
  "max-operations": Flags.integer({
    description: "Maximum operation enum keys to probe for ready-unit view",
    min: 1,
    max: 256,
    default: 96,
  }),
  "max-units": Flags.integer({
    description: "Maximum nearby unit summaries to return from battlefield scan",
    min: 1,
    max: 256,
    default: 80,
  }),
  "no-battlefield": Flags.boolean({
    description: "Skip battlefield scan and only read HUD plus ready entity views",
    default: false,
  }),
  compact: Flags.boolean({
    description: "Return a compact summary in JSON mode",
    dependsOn: ["json"],
  }),
  json: jsonFlag,
};
export default function command(identify: Identify) {
  return createOclifCommand({
    id: "game:play:priorities",
    hiddenAliases: [],
    summary: "Read a turn-priority dashboard without sending operations",
    description:
      "The source status distinguishes unavailable battlefield evidence from a skipped scan.",
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      const requestId = crypto.randomUUID();
      return yield* play.attention.priorities({
        requestId,
        maxNotifications: flags.max,
        includeBattlefield: !flags["no-battlefield"],
        battlefieldRadius: flags.radius,
        maxBattlefieldUnits: flags["max-units"],
        readyUnitRadius: 2,
        maxReadyUnitOperations: flags["max-operations"],
      });
    },
    present(result, cli, { flags }) {
      if (flags.compact && result.status === "confirmed") {
        const { playerId, turn, canEndTurn, priorities, sourceStatus, truncated } = result.value;
        const summary = { playerId, turn, canEndTurn, priorities, sourceStatus, truncated };
        cli.log(JSON.stringify({ ok: true, surface: "priorities", ...summary }));
        return;
      }
      const ok = result.status === "confirmed";
      const value = result.status === "confirmed" ? result.value : result;
      cli.log(flags.json ? JSON.stringify({ ok, view: value }) : JSON.stringify(value, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

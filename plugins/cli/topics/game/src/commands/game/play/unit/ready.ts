import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { componentId, jsonFlag } from "../../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../../services.js";

const options = {
  "unit-id": componentId({
    description:
      "Explicit unit ComponentID JSON. Defaults to selected unit, then first ready unit.",
  }),
  radius: Flags.integer({
    description: "Nearby occupied-plot radius around the unit",
    min: 0,
    max: 5,
    default: 2,
  }),
  "max-operations": Flags.integer({
    description:
      "Maximum stock VisibleInUI action candidates to query per family, including ability variants",
    min: 1,
    max: 256,
    default: 96,
  }),
  json: jsonFlag,
};
export default function command(identify: Identify) {
  return createOclifCommand({
    id: "game:play:unit:ready",
    hiddenAliases: ["game:play:ready-unit"],
    summary: "Read the selected or first ready unit",
    description:
      "Unavailable legal actions, promotion evidence and nearby plots are returned as null.",
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      const requestId = crypto.randomUUID();
      return yield* play.unit.ready({
        requestId,
        ...(flags["unit-id"] ? { unitId: flags["unit-id"] } : {}),
        radius: flags.radius,
        maxOperations: flags["max-operations"],
      });
    },
    present(result, cli, { flags }) {
      const ok = result.status === "confirmed";
      const value = result.status === "confirmed" ? result.value : result;
      cli.log(flags.json ? JSON.stringify({ ok, view: value }) : JSON.stringify(value, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { jsonFlag, parseComponentId } from "../../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../../services.js";

const unitId = Flags.custom<{ owner: number; id: number; type: number }>({
  parse: async (value) => {
    const { owner, id, type } = parseComponentId(value);
    if (type === undefined || type < 0 || type > 2147483647) {
      throw new Error("Supply the complete unit ID, including its nonnegative type.");
    }
    return { owner, id, type };
  },
});

const destination = Flags.custom<{ x: number; y: number }>({
  parse: async (value) => {
    if (!/^\d+,\d+$/.test(value)) {
      throw new Error("Supply the destination as two unsigned decimal integers x,y.");
    }
    const [x, y] = value.split(",").map(Number);
    if (x >= 2147483647 || y >= 2147483647) {
      throw new Error("Destination coordinates must be below 2147483647.");
    }
    return { x, y };
  },
});

const options = {
  "unit-id": unitId({
    required: true,
    description: "Complete view.unitId JSON from game play unit ready --json",
  }),
  destination: destination({ required: true, description: "Destination as zero-based x,y" }),
  json: jsonFlag,
};

export default function movePreview(identify: Identify) {
  return createOclifCommand({
    id: "game:play:unit:move-preview",
    hiddenAliases: ["game:play:unit-move-preview"],
    summary: "Preview a currently visible path for one local unit without moving it",
    description:
      "Starts from the unit’s current location. Every plot must be visible now. " +
      "A preview gives no movement permission or arrival time.",
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      return yield* play.planning.previewPath({
        requestId: crypto.randomUUID(),
        unitId: flags["unit-id"],
        destination: flags.destination,
      });
    },
    present(result, cli, { flags }) {
      const ok = result.status === "confirmed";
      cli.log(flags.json ? JSON.stringify({ ok, result }) : JSON.stringify(result, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

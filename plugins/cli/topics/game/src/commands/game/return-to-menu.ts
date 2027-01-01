import type { Civ7LocalClient } from "@civ7/local-api/client";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { Schema } from "effect";
import {
  closed,
  identifier,
  presentAction,
  requestFlags,
  runAction,
  targetFor,
} from "../../prepared-action.js";

type Connect = () => Promise<Pick<Civ7LocalClient, "returnToMenu">>;
const decodeRequest = Schema.decodeUnknownSync(
  Schema.Struct({
    requestId: identifier,
    action: Schema.Literal("returnToMenu"),
    expectedTarget: Schema.Struct({
      ...targetFor("game").fields,
      playerId: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1024 })),
      turn: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2147483647 })),
    }),
  }),
  closed
);

export default function returnToMenu(connect: Connect) {
  return createOclifCommand({
    id: "game:return-to-menu",
    summary: "Prepare or confirm leaving one single-player game for the main menu",
    description:
      "Leaving discards unsaved progress. Save first if needed. By default, only prepare. " +
      "Verify the game, player and turn in result.request before confirming. " +
      "After a lost reply use --receipt with the same request. Never resend. " +
      "Check arrival at the main menu separately.",
    examples: [
      "<%= config.bin %> game return-to-menu --json",
      '<%= config.bin %> game return-to-menu --send "$request" --discard-unsaved-progress --json',
      '<%= config.bin %> game return-to-menu --receipt "$request" --json',
    ],
    args: {},
    flags: {
      ...requestFlags("Return to menu", decodeRequest),
      "discard-unsaved-progress": Flags.boolean({
        dependsOn: ["send"],
        description: "Accept losing unsaved progress in the specified game",
      }),
    },
    effect: ({ flags }) =>
      runAction(
        "Return to menu",
        async () => (await connect()).returnToMenu,
        flags,
        async (api, requestId) => {
          const observed = await api.prepare({ requestId });
          return observed && decodeRequest(observed);
        }
      ),
    present: (result, cli, { flags }) => presentAction("Return to menu", result, cli, flags.json),
  });
}

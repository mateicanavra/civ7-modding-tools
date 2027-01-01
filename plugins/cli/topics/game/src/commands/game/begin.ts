import type { Civ7LocalClient } from "@civ7/local-api/client";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Schema } from "effect";
import {
  closed,
  identifier,
  presentAction,
  requestFlags,
  runAction,
  targetFor,
} from "../../prepared-action.js";

type Connect = () => Promise<Pick<Civ7LocalClient, "begin">>;
const decodeRequest = Schema.decodeUnknownSync(
  Schema.Struct({
    requestId: identifier,
    action: Schema.Literal("begin"),
    expectedTarget: targetFor("game"),
  }),
  closed
);

export default function begin(connect: Connect) {
  return createOclifCommand({
    id: "game:begin",
    summary:
      "Prepare or confirm Begin Game for a loaded single-player game awaiting manual readiness",
    description:
      "By default, check readiness only. Save result.request and verify the game before --send. " +
      "Use a fresh Begin request, separate from Start or Restart. A sent notification does not " +
      "confirm GameStarted. Use --receipt with the same request after a lost reply.",
    examples: [
      "<%= config.bin %> game begin --json",
      '<%= config.bin %> game begin --send "$request" --json',
      '<%= config.bin %> game begin --receipt "$request" --json',
    ],
    args: {},
    flags: requestFlags("Begin", decodeRequest),
    effect: ({ flags }) =>
      runAction(
        "Begin",
        async () => (await connect()).begin,
        flags,
        async (api, requestId) => {
          const observed = await api.prepare({ requestId });
          return observed && decodeRequest(observed);
        }
      ),
    present: (result, cli, { flags }) => presentAction("Begin", result, cli, flags.json),
  });
}

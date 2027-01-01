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

const decodeRequest = Schema.decodeUnknownSync(
  Schema.Struct({
    action: Schema.Literal("exit"),
    requestId: identifier,
    expectedTarget: targetFor("shell"),
  }),
  closed
);

export default function exit(connect: () => Promise<Pick<Civ7LocalClient, "exit">>) {
  return createOclifCommand({
    id: "game:exit",
    usage: "[--now | --send <request> | --receipt <request>] [--json]",
    summary: "Request Exit to Desktop from the Civ VII main menu",
    description:
      "By default, prepare only. Use --now to prepare and send once at the main menu. " +
      "For automation, save result.request and verify " +
      "the main menu before --send. The game checks eligibility at send time. " +
      "A sent request does not confirm closure. After a lost reply, use --receipt with the same request. Never resend.",
    examples: [
      "<%= config.bin %> game exit --now",
      "<%= config.bin %> game exit --json",
      '<%= config.bin %> game exit --send "$request" --json',
      '<%= config.bin %> game exit --receipt "$request" --json',
    ],
    args: {},
    flags: {
      ...requestFlags("Exit", decodeRequest),
      now: Flags.boolean({
        exclusive: ["send", "receipt"],
        description: "Prepare and request Exit once for the current shell",
      }),
    },
    effect: ({ flags }) =>
      runAction(
        "Exit",
        async () => (await connect()).exit,
        flags,
        async (api, requestId) => {
          const prepared = await api.prepare({ requestId });
          return prepared && decodeRequest(prepared);
        }
      ),
    present: (result, cli, { flags }) => presentAction("Exit", result, cli, flags.json),
  });
}

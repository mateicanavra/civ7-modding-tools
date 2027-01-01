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

type Connect = () => Promise<Pick<Civ7LocalClient, "restart">>;
const target = targetFor("game");
const decodeTarget = Schema.decodeUnknownSync(target, closed);
const decodeRequest = Schema.decodeUnknownSync(
  Schema.Struct({ requestId: identifier, expectedTarget: target }),
  closed
);

export default function restart(connect: Connect) {
  return createOclifCommand({
    id: "game:restart",
    summary: "Prepare or request one single-player Restart through the shared Local API",
    description:
      "By default, only prepare a request. Save result.request and verify the target before " +
      "using --send. Restart can discard progress. A sent request does not confirm a new game " +
      "or guarantee the same seeds. Never retry an uncertain send. Check --receipt with the same request.",
    examples: [
      "<%= config.bin %> game restart --json",
      '<%= config.bin %> game restart --send "$request" --json',
      '<%= config.bin %> game restart --receipt "$request" --json',
    ],
    args: {},
    flags: requestFlags("Restart", decodeRequest),
    effect: ({ flags }) =>
      runAction(
        "Restart",
        async () => (await connect()).restart,
        flags,
        async (api, requestId) => {
          const observed = await api.target({});
          return observed && { requestId, expectedTarget: decodeTarget(observed) };
        }
      ),
    present: (result, cli, { flags }) => presentAction("Restart", result, cli, flags.json),
  });
}

import type { Civ7LocalClient } from "@civ7/local-api/client";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Effect } from "effect";
import { jsonFlag } from "../../../play-flags.js";

type OperationsClient = Pick<Civ7LocalClient, "operations">;
export default function current(connect: () => Promise<OperationsClient>) {
  return createOclifCommand({
    id: "game:operations:current",
    summary: "Read active and recent Save and Run operations from the local daemon",
    args: {},
    flags: { json: jsonFlag },
    effect: () =>
      Effect.tryPromise({
        try: async () => (await connect()).operations.current({}),
        catch: () =>
          "Cannot read shared operations. For local Studio, run Studio and the CLI from the same checkout " +
          "and leave CIV7_LOCAL_API_URL and CIV7_LOCAL_API_TOKEN unset. " +
          "For a separately managed Local API, check its URL and token.",
      }).pipe(
        Effect.match({
          onSuccess: (result) => ({ ok: true as const, result }),
          onFailure: (error) => ({ ok: false as const, error }),
        })
      ),
    present(response, cli, { flags }) {
      if (flags.json) cli.log(JSON.stringify(response));
      else if (response.ok) cli.log(JSON.stringify(response.result, null, 2));
      else cli.warn(response.error);
      if (!response.ok) cli.exit(1);
    },
  });
}

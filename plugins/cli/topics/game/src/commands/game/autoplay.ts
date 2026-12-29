import type { Civ7LocalClient } from "@civ7/local-api/client";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { Effect } from "effect";
import { jsonFlag } from "../../play-flags.js";

type DecisionAfter = NonNullable<
  Parameters<Civ7LocalClient["autoplay"]["start"]>[0]["newDecisionAfter"]
>;

function parseRequestId(value: unknown) {
  if (typeof value !== "string" || !value || [...value].length > 128)
    throw new Error("Expected a request ID of 1 to 128 characters");
  return value;
}

const reviewedStart = Flags.custom<DecisionAfter>({
  parse: async (value) => {
    let pair: unknown;
    try {
      pair = JSON.parse(value);
    } catch {
      throw new Error("Expected the decisionAfter object as JSON");
    }
    if (
      !pair ||
      typeof pair !== "object" ||
      Object.keys(pair).length !== 2 ||
      !("requestId" in pair) ||
      !("revision" in pair) ||
      typeof pair.revision !== "string" ||
      !pair.revision
    )
      throw new Error("Expected only requestId and revision from decisionAfter");
    return { requestId: parseRequestId(pair.requestId), revision: pair.revision };
  },
});

// Without an explicit action, status is the only operation.
const onlyFor = (...actions: string[]) => ({
  dependsOn: ["action"],
  relationships: [
    {
      type: "none" as const,
      flags: [
        {
          name: "action",
          when: async (flags: Record<string, unknown>) => !actions.includes(String(flags.action)),
        },
      ],
    },
  ],
});
const changes = onlyFor("configure", "start");
const player = { min: 0, max: 1024, ...onlyFor("configure", "start", "stop") };

export default function autoplay(connect: () => Promise<Pick<Civ7LocalClient, "autoplay">>) {
  return createOclifCommand({
    id: "game:autoplay",
    summary: "Inspect or control Civ7 autoplay",
    description:
      "Use the shared Local API with CIV7_LOCAL_API_TOKEN. After an uncertain start, inspect start-receipt and live status before deciding whether to start again.",
    examples: [
      "<%= config.bin %> game autoplay --json",
      "<%= config.bin %> game autoplay --action start --turns 1 --json",
      "<%= config.bin %> game autoplay --action start-receipt --json",
      "<%= config.bin %> game autoplay --action stop",
    ],
    args: {},
    flags: {
      action: Flags.string({
        description: "Action to run (default: status)",
        options: ["status", "configure", "start", "start-receipt", "stop"],
      }),
      "request-id": Flags.string({
        ...onlyFor("start-receipt"),
        description: "Look up a specific start instead of the current start",
        parse: async (value) => parseRequestId(value),
      }),
      "new-decision-after": reviewedStart({
        ...onlyFor("start"),
        description: "Start again after review. Pass the complete decisionAfter JSON object.",
      }),
      turns: Flags.integer({
        ...changes,
        min: 1,
        max: 50,
        description: "Number of turns for configure or start",
      }),
      "observe-as-player": Flags.integer({ ...player, description: "Player id to observe as" }),
      "return-as-player": Flags.integer({ ...player, description: "Player id to return as" }),
      pause: Flags.boolean({
        ...changes,
        description: "Set autoplay pause state during configure or start",
        allowNo: true,
      }),
      json: jsonFlag,
    },
    effect: ({ flags }) => {
      const lookup = flags.action === "start-receipt";
      const requestId = crypto.randomUUID();
      const write = flags.action !== undefined && flags.action !== "status" && !lookup;
      return Effect.tryPromise({
        try: connect,
        catch: () =>
          ({
            source: "cli",
            ...(!lookup && { requestId }),
            status: "not-dispatched",
            reason: "Check CIV7_LOCAL_API_URL and CIV7_LOCAL_API_TOKEN.",
          }) as const,
      }).pipe(
        Effect.flatMap(({ autoplay }) =>
          Effect.tryPromise({
            try: async () => {
              if (lookup) {
                const id = flags["request-id"];
                const history = await autoplay.startReceipt(
                  id === undefined ? {} : { requestId: id }
                );
                if (
                  (history.receipt !== null &&
                    (!history.receipt.requestId ||
                      (id !== undefined && history.receipt.requestId !== id))) ||
                  (history.decisionAfter !== null &&
                    history.decisionAfter.requestId !== history.receipt?.requestId)
                )
                  throw new Error("Autoplay history does not match the requested start.");
                return history;
              }
              const observeAsPlayer = flags["observe-as-player"];
              const returnAsPlayer = flags["return-as-player"];
              const selection = {
                requestId,
                ...(observeAsPlayer !== undefined && { observeAsPlayer }),
                ...(returnAsPlayer !== undefined && { returnAsPlayer }),
              };
              const settings = {
                ...selection,
                ...(flags.turns !== undefined && { turns: flags.turns }),
                ...(flags.pause !== undefined && { pause: flags.pause }),
              };
              let outcome;
              switch (flags.action) {
                case "configure":
                  outcome = await autoplay.configure(settings);
                  break;
                case "start":
                  outcome = await autoplay.start({
                    ...settings,
                    ...(flags["new-decision-after"] && {
                      newDecisionAfter: flags["new-decision-after"],
                    }),
                  });
                  if (
                    outcome.decisionAfter &&
                    outcome.decisionAfter.requestId !== outcome.priorStart?.requestId
                  )
                    throw new Error("Autoplay review does not match the prior start.");
                  break;
                case "stop":
                  outcome = await autoplay.stop(selection);
                  break;
                default:
                  outcome = await autoplay.status({ requestId });
              }
              // Only the outer ID identifies this call. A guard can cite a different, earlier start.
              if (outcome.requestId !== requestId || "receipt" in outcome)
                throw new Error("Autoplay reply does not match this request.");
              return outcome;
            },
            catch: () =>
              ({
                source: "cli",
                ...(!lookup && { requestId }),
                status: write ? ("uncertain" as const) : ("failed" as const),
                ...(write && { dispatch: "indeterminate", noRepeat: true }),
                reason:
                  flags.action === "start"
                    ? "No start receipt. Check --action start-receipt --request-id " +
                      requestId +
                      " and live status before deciding whether to start again."
                    : write
                      ? "No shared operation receipt. Reconcile the current state before another request."
                      : "Unable to read autoplay state from the Local API.",
              }) as const,
          })
        ),
        Effect.catch((error) => Effect.succeed(error))
      );
    },
    present(result, cli, { flags }) {
      const ok = "receipt" in result || result.status === "confirmed";
      cli.log(flags.json ? JSON.stringify({ ok, result }) : JSON.stringify(result, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

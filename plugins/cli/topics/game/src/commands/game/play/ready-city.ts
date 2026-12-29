import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { componentId, jsonFlag } from "../../../play-flags.js";
import { connection, type GameContext, type Identify, verifyActor } from "../../../services.js";

function availableCount(values: readonly unknown[] | null) {
  return values?.length ?? null;
}

const options = {
  "city-id": componentId({
    description: "Inspect this local city by ComponentID JSON without falling back to another city",
  }),
  "max-operations": Flags.integer({
    description: "Accepted limit for operation details, which are currently unavailable",
    min: 1,
    max: 256,
    default: 96,
  }),
  compact: Flags.boolean({
    description: "Return a compact summary in JSON mode",
    dependsOn: ["json"],
  }),
  json: jsonFlag,
};
export default function command(identify: Identify) {
  return createOclifCommand({
    id: "game:play:ready-city",
    hiddenAliases: [],
    summary: "Read the identity and basic details of one local city",
    description:
      "Without --city-id, read the selected city. Only when no city is selected can the current " +
      "blocking notification identify the city. Production, town focus, placement and legal operations are null.",
    args: {},
    flags: options,
    effect: function* ({ clients, flags, resources }: GameContext<typeof options>) {
      const actor = yield* verifyActor(identify, resources.get(connection), "read");
      if ("status" in actor) return actor;
      const play = clients.play.withInvocation({ invocation: actor.invocation });
      const requestId = crypto.randomUUID();
      return yield* play.city.ready({
        requestId,
        ...(flags["city-id"] ? { cityId: flags["city-id"] } : {}),
        maxOperations: flags["max-operations"],
      });
    },
    present(result, cli, { flags }) {
      if (flags.compact && result.status === "confirmed") {
        const {
          cityId,
          city,
          legalOperations,
          productionCandidates,
          townFocusOptions,
          populationPlacement,
          truncated,
        } = result.value;
        const summary = {
          cityId,
          city,
          legalOperationCount: availableCount(legalOperations),
          productionCandidateCount: availableCount(productionCandidates),
          townFocusOptionCount: availableCount(townFocusOptions),
          populationPlacement,
          truncated,
        };
        cli.log(JSON.stringify({ ok: true, surface: "ready-city", ...summary }));
        return;
      }
      const ok = result.status === "confirmed";
      const value = result.status === "confirmed" ? result.value : result;
      cli.log(flags.json ? JSON.stringify({ ok, view: value }) : JSON.stringify(value, null, 2));
      if (!ok) cli.exit(1);
    },
  });
}

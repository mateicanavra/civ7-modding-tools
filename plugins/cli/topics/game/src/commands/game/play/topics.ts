import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Errors, Flags, ux } from "@oclif/core";
import { Effect } from "effect";

export default createOclifCommand({
  id: "game:play:topics",
  summary: "Find current play commands and historical references offline",
  description:
    "Family aliases filter this index. Each entry lists current shortcuts and their limits. " +
    "The index does not check a running game or authorize an action.",
  examples: [
    "<%= config.bin %> game play topics",
    "<%= config.bin %> game play topics --family strategy",
    "<%= config.bin %> game play topics --family rhq-ai --json",
  ],
  args: {},
  flags: {
    family: Flags.string({
      char: "f",
      description: "Topic family or alias to show",
    }),
    json: Flags.boolean({
      description: "Emit machine-readable JSON",
      default: false,
    }),
  },
  effect: ({ flags }) =>
    Effect.gen(function* () {
      const matches = flags.family ? findTopics(flags.family) : TOPICS;
      if (flags.family && matches.length === 0) {
        return yield* Effect.fail(
          new Errors.CLIError(`Unknown live-play topic family: ${flags.family}`, { exit: 1 })
        );
      }

      if (flags.json) {
        ux.stdout(
          JSON.stringify({
            ok: true,
            topics: matches,
            availableFamilies: TOPICS.map((topic) => topic.family),
          })
        );
        return;
      }

      for (const topic of matches) {
        ux.stdout(`${topic.family}: ${topic.purpose}`);
        ux.stdout(`  commands: ${topic.commands.join(", ") || "none"}`);
        ux.stdout(`  boundary: ${topic.boundary}`);
        ux.stdout(`  proof: ${topic.proof}`);
        ux.stdout(`  load when: ${topic.loadWhen}`);
        ux.stdout(`  references: ${topic.references.join(", ")}`);
      }
    }),
});

type Topic = Readonly<{
  family: string;
  aliases: ReadonlyArray<string>;
  purpose: string;
  proof: string;
  references: ReadonlyArray<string>;
  commands: ReadonlyArray<string>;
  loadWhen: string;
  boundary: string;
}>;

const TOPICS: ReadonlyArray<Topic> = [
  {
    family: "blockers",
    aliases: ["hud", "notifications", "end-turn"],
    purpose: "Inspect notifications and check current end-turn readiness.",
    proof:
      "Project instructions for sending are historical. A new game boot cannot confirm a prior action or justify a retry.",
    references: [
      "docs/system/cli/OPERATIONS.md#game-commands",
      "docs/projects/civ7-live-play-support/topics/notification-decision-hud.md",
      "docs/projects/civ7-live-play-support/topics/play-priorities.md",
      "docs/projects/civ7-live-play-support/topics/end-turn-blockers.md",
    ],
    commands: ["game play priorities", "game play notifications list", "game play end-turn"],
    loadWhen: "when a turn appears blocked or a previous send has an unknown outcome",
    boundary:
      "End-turn checks readiness only. --send is refused before connecting. There is no force fallback or dismissal command.",
  },
  {
    family: "progression",
    aliases: [
      "culture",
      "tech",
      "government",
      "traditions",
      "attributes",
      "narrative",
      "celebration",
    ],
    purpose: "Look up progression, story, policy, attribute and celebration decisions.",
    proof: "The linked choice workflows are historical.",
    references: [
      "docs/projects/civ7-live-play-support/topics/progression-tree-targets.md",
      "docs/projects/civ7-live-play-support/topics/caller-level-closeout-workflows.md",
      "docs/projects/civ7-live-play-support/topics/celebration-choice.md",
      "docs/projects/civ7-live-play-support/topics/progress-dashboard.md",
      "docs/projects/civ7-live-play-support/topics/notification-decision-hud.md",
    ],
    commands: [],
    loadWhen:
      "when the HUD names tech, culture, government, celebration, narrative, attribute, or tradition blockers",
    boundary: "No CLI command makes these choices. Family aliases only filter this index.",
  },
  {
    family: "cities",
    aliases: ["production", "population", "towns", "settlement", "expansion"],
    purpose: "Inspect a local city by ID, selection or the current blocking notification.",
    proof:
      "The current read identifies an owned city. Historical project notes describe additional actions.",
    references: [
      "docs/projects/civ7-live-play-support/topics/production-build-placement.md",
      "docs/projects/civ7-live-play-support/topics/caller-level-closeout-workflows.md",
      "docs/system/cli/OPERATIONS.md#inspect-a-local-city",
      "docs/projects/civ7-live-play-support/topics/population-placement-expansion.md",
      "docs/projects/civ7-live-play-support/topics/settlement-recommendations.md",
      "docs/projects/civ7-live-play-support/topics/civilian-route-triage.md",
    ],
    commands: ["game play ready-city"],
    loadWhen: "when identifying the selected city or a city blocking turn completion",
    boundary: "Production, town focus, placement and legal operations are unavailable.",
  },
  {
    family: "front",
    aliases: ["battlefield", "siege"],
    purpose: "Review earlier approaches to assessing a military front.",
    proof: "The battlefield scans and target rankings are historical examples.",
    references: [
      "docs/projects/civ7-live-play-support/topics/front-summary.md",
      "docs/projects/civ7-live-play-support/topics/battlefield-scan.md",
      "docs/projects/civ7-live-play-support/topics/target-candidates.md",
      "docs/projects/civ7-live-play-support/topics/assyria-siege-posture.md",
      "docs/projects/civ7-live-play-support/topics/tactical-lens-api-roadmap.md",
    ],
    commands: [],
    loadWhen: "when researching how earlier studies assessed battlefield pressure",
    boundary: "No CLI command scans a front or ranks military targets.",
  },
  {
    family: "unit",
    aliases: ["units", "commanders", "promotion", "upgrade", "resettle"],
    purpose: "Inspect a unit and preview a path from its current position.",
    proof:
      "Historical project notes cover other actions. A preview requires every plot to be visible now.",
    references: [
      "docs/system/cli/OPERATIONS.md#preview-a-visible-unit-path",
      "docs/projects/civ7-live-play-support/topics/ready-unit-commander-actions.md",
      "docs/projects/civ7-live-play-support/topics/unit-target-actions.md",
      "docs/projects/civ7-live-play-support/topics/unit-operation-postconditions.md",
      "docs/projects/civ7-live-play-support/topics/unit-command-resettle-upgrade.md",
    ],
    commands: ["game play unit ready", "game play unit move-preview"],
    loadWhen: "when checking a unit’s current position or a destination",
    boundary:
      "For move-preview, pass view.unitId JSON from game play unit ready --json as --unit-id and supply --destination x,y. " +
      "Stop if owner, id or type is missing. A preview cannot move a unit, establish legality or predict arrival time.",
  },
  {
    family: "tactics",
    aliases: ["combat"],
    purpose: "Inspect the current turn priorities and which sources were available.",
    proof:
      "Tactical scans in historical project notes are unavailable. Check sourceStatus.battlefield.",
    references: [
      "docs/projects/civ7-live-play-support/topics/battlefield-scan.md",
      "docs/projects/civ7-live-play-support/topics/formation-snapshot.md",
      "docs/projects/civ7-live-play-support/topics/front-summary.md",
      "docs/projects/civ7-live-play-support/topics/destination-analysis.md",
      "docs/system/cli/OPERATIONS.md#preview-a-visible-unit-path",
      "docs/projects/civ7-live-play-support/topics/unit-destination-queue.md",
      "docs/projects/civ7-live-play-support/topics/bulk-unit-analysis-and-operations.md",
      "docs/projects/civ7-live-play-support/topics/play-agent-response-contract.md",
      "docs/projects/civ7-live-play-support/topics/official-runtime-affordance-inventory.md",
      "docs/projects/civ7-live-play-support/topics/play-priorities.md",
      "docs/projects/civ7-live-play-support/topics/tactical-lens-api-roadmap.md",
      "docs/projects/civ7-live-play-support/topics/assyria-siege-posture.md",
      "docs/projects/civ7-live-play-support/topics/civilian-route-triage.md",
      "docs/projects/civ7-live-play-support/topics/ready-unit-commander-actions.md",
      "docs/projects/civ7-live-play-support/topics/unit-target-actions.md",
      "docs/projects/civ7-live-play-support/topics/unit-operation-postconditions.md",
      "docs/projects/civ7-live-play-support/topics/early-war-tactical-stale-state-guard.md",
      "docs/projects/civ7-live-play-support/topics/unit-command-resettle-upgrade.md",
    ],
    commands: ["game play priorities"],
    loadWhen: "when deciding which notification or ready unit to inspect",
    boundary:
      "Incomplete evidence can set canEndTurn to false even without a blocker. Priorities cannot order an attack or move.",
  },
  {
    family: "diplomacy",
    aliases: ["first-meet", "influence", "relations"],
    purpose: "Inspect current notifications for a diplomatic decision.",
    proof: "Historical diplomacy examples do not establish that a response is available.",
    references: [
      "docs/projects/civ7-live-play-support/topics/first-meet-diplomacy.md",
      "docs/projects/civ7-live-play-support/topics/notification-decision-hud.md",
      "docs/projects/civ7-live-play-support/topics/early-war-tactical-stale-state-guard.md",
    ],
    commands: ["game play notifications list"],
    loadWhen:
      "when the HUD reports diplomatic action, diplomatic response, first meet, grievance, or relationship pressure",
    boundary: "Listing notifications cannot greet a leader, send a response or dismiss a report.",
  },
  {
    family: "runtime-sources",
    aliases: ["sqlite", "local-data", "catalog", "authority"],
    purpose: "Compare local file inventory with current notifications and watch samples.",
    proof: "Historical references and local files cannot establish the current game state.",
    references: [
      "docs/projects/civ7-live-play-support/topics/runtime-state-sources.md",
      "docs/projects/civ7-live-play-support/topics/local-catalog-enrichment.md",
      "docs/projects/civ7-live-play-support/evidence-packs/local-on-disk-read-surfaces.md",
    ],
    commands: ["game local-data inspect", "game play notifications list", "game watch"],
    loadWhen: "when deciding whether to poll the game UI/runtime or read local SQLite/resources",
    boundary: "Local inspection reads disk. Notifications and watch require a game connection.",
  },
  {
    family: "restart-watch",
    aliases: ["rehydrate", "watch", "observer", "latency"],
    purpose: "Compare current observations with earlier expectations after reconnecting.",
    proof: "Historical examples and a later turn on another boot cannot confirm a prior action.",
    references: [
      "docs/projects/civ7-live-play-support/topics/restart-rehydration.md",
      "docs/projects/civ7-live-play-support/evidence-packs/watcher-latency-observer-mode.md",
      "docs/projects/civ7-live-play-support/topics/runtime-state-sources.md",
    ],
    commands: ["game play rehydrate", "game watch"],
    loadWhen: "after a restart, Tuner failure or interruption",
    boundary: "These reads cannot restart the game or authorize repeating an uncertain action.",
  },
  {
    family: "surface-design",
    aliases: ["commands", "api", "grammar", "aliases", "subcommands"],
    purpose: "Look up how play commands and aliases are named.",
    proof: "Historical design proposals may describe commands absent from the current CLI.",
    references: [
      "docs/projects/civ7-live-play-support/topics/command-surface-design.md",
      "docs/projects/civ7-live-play-support/topics/play-agent-response-contract.md",
      "docs/projects/civ7-live-play-support/topics/official-runtime-affordance-inventory.md",
      "docs/projects/civ7-live-play-support/agent-thread-ledger.md",
    ],
    commands: ["game play topics --family surface-design"],
    loadWhen: "when checking a command name or its arguments",
    boundary: "Family aliases only filter topics. Use the command’s --help to check its arguments.",
  },
  {
    family: "evented-stream",
    aliases: ["pubsub", "subscription", "stream", "materialized-view", "events"],
    purpose: "Sample the game repeatedly or inspect current priorities.",
    proof: "Subscriptions appear in historical designs. Watch polls the game.",
    references: [
      "docs/projects/civ7-live-play-support/topics/evented-decision-stream-baseline.md",
      "docs/projects/civ7-live-play-support/topics/runtime-state-sources.md",
      "docs/projects/civ7-live-play-support/evidence-packs/watcher-latency-observer-mode.md",
      "docs/projects/civ7-live-play-support/topics/tactical-lens-api-roadmap.md",
    ],
    commands: ["game watch", "game play priorities"],
    loadWhen: "when comparing successive observations",
    boundary:
      "Watch reads once by default. --count 0 --jsonl polls until interrupted and can miss changes between samples.",
  },
  {
    family: "strategy",
    aliases: ["multi-turn", "autoplay", "objectives", "runner"],
    purpose: "Review turn priorities, session continuity and autoplay status.",
    proof: "Historical strategy plans do not establish progress toward an objective.",
    references: [
      "docs/projects/civ7-live-play-support/topics/multi-turn-strategy-and-ai-levers.md",
      "docs/projects/civ7-live-play-support/topics/strategic-planning-snapshot.md",
      "docs/projects/civ7-live-play-support/topics/progress-dashboard.md",
      "docs/projects/civ7-live-play-support/topics/objective-planning-ledger.md",
      "docs/projects/civ7-live-play-support/topics/unit-destination-queue.md",
      "docs/projects/civ7-live-play-support/topics/play-agent-response-contract.md",
      "docs/projects/civ7-live-play-support/topics/official-runtime-affordance-inventory.md",
      "docs/projects/civ7-live-play-support/topics/tactical-lens-api-roadmap.md",
      "docs/projects/civ7-live-play-support/topics/front-summary.md",
      "docs/projects/civ7-live-play-support/topics/play-priorities.md",
      "docs/projects/civ7-live-play-support/topics/battlefield-scan.md",
      "docs/projects/civ7-live-play-support/topics/destination-analysis.md",
    ],
    commands: ["game play priorities", "game play rehydrate", "game watch", "game autoplay"],
    loadWhen: "when checking what changed across turns",
    boundary:
      "Without --action, game autoplay reads status through the shared Local API. Starting autoplay requires an explicit action.",
  },
  {
    family: "rhq-ai",
    aliases: ["ai-mod", "static-ai", "ai-levers", "steam-workshop-3507042742"],
    purpose: "Compare the RHQ AI mod’s published claims with game observations.",
    proof: "The historical references record author claims. They cannot verify a loaded mod.",
    references: [
      "docs/projects/civ7-live-play-support/topics/rhq-ai-mod-baseline.md",
      "docs/projects/civ7-live-play-support/topics/multi-turn-strategy-and-ai-levers.md",
    ],
    commands: ["game autoplay", "game watch"],
    loadWhen: "when interpreting observations from an AI experiment",
    boundary:
      "Without --action, game autoplay reads status through the shared Local API. Neither shortcut installs or verifies an AI mod.",
  },
];

function findTopics(query: string): ReadonlyArray<Topic> {
  const normalized = normalize(query);
  return TOPICS.filter(
    (topic) =>
      normalize(topic.family) === normalized ||
      topic.aliases.some((alias) => normalize(alias) === normalized)
  );
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

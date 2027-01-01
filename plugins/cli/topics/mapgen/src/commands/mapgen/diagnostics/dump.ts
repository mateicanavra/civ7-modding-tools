import { join, resolve } from "node:path";
import { DEFAULT_OUTPUT_BASE_DIR } from "@civ7/config";
import {
  CIV7_STANDARD_MAP_SIZE_PRESETS,
  type Civ7StandardMapSizePreset,
  findCiv7StandardMapSizePreset,
} from "@civ7/map-policy";
import { CIV7_SIGNED_INT_SEED_MAX, CIV7_SIGNED_INT_SEED_MIN } from "@civ7/map-policy/setup";
import { createMapHeadlessAdapter, type MapHostSetup, mapCatalog } from "@civ7/mapgen-catalog";
import { canonicalMapConfigDigest } from "@civ7/mapgen-catalog/digest";
import type { TraceEvent, TraceSink } from "@civ7/mapgen-core";
import { findProjectRoot } from "@civ7/plugin-files";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type DiagnosticFiles, diagnosticFailure } from "../../../diagnostics.js";

const DEFAULT_OUTPUT_ROOT = join(DEFAULT_OUTPUT_BASE_DIR, "mapgen", "visualization");

export default function dump(files: DiagnosticFiles, catalog = mapCatalog) {
  return createOclifCommand({
    id: "mapgen:diagnostics:dump",
    summary: "Run a declared map and write trace evidence and any emitted layers",
    description:
      "Select one named map with --map-id or supply a complete envelope with --config-file.",
    examples: [
      "<%= config.bin %> mapgen diagnostics dump --map-id $MAP_ID --map-size MAPSIZE_LARGE --map-seed 1337 --game-seed=7331 --players 0,1,2,3",
      "<%= config.bin %> mapgen diagnostics dump --config-file ./draft.config.json --map-size MAPSIZE_TINY --map-seed 1337 --game-seed=-1337 --players 0,1 --label probe",
    ],
    args: {},
    flags: {
      "map-id": Flags.string({
        description: "Named map from the shared catalog",
        options: catalog.choices.map((choice) => choice.id),
        exactlyOne: ["map-id", "config-file"],
      }),
      "config-file": Flags.file({
        description: "Complete exported map configuration",
        exists: true,
      }),
      "map-size": Flags.string({
        required: true,
        description: "Official Civ7 map-size id",
        options: CIV7_STANDARD_MAP_SIZE_PRESETS.map((preset) => preset.id),
      }),
      "map-seed": Flags.integer({
        description: "Signed 32-bit map-generation seed",
        max: CIV7_SIGNED_INT_SEED_MAX,
        min: CIV7_SIGNED_INT_SEED_MIN,
        required: true,
      }),
      "game-seed": Flags.integer({
        description: "Signed 32-bit gameplay seed",
        max: CIV7_SIGNED_INT_SEED_MAX,
        min: CIV7_SIGNED_INT_SEED_MIN,
        required: true,
      }),
      players: Flags.string({
        description: "Ordered comma-separated alive-major Civ7 player ids",
        required: true,
      }),
      label: Flags.string({ description: "Diagnostic run group (one directory name)" }),
      "output-root": Flags.string({
        description: "Parent directory for the generated run evidence",
      }),
    },
    effect: ({ flags }) =>
      Effect.tryPromise({
        try: async () => {
          const label = parseLabel(flags.label);
          const preset = requireMapSize(flags["map-size"]);
          const aliveMajorPlayerIds = parsePlayerIds(flags.players);
          const source =
            flags["config-file"] === undefined ? undefined : files.readConfig(flags["config-file"]);
          const mapId = flags["map-id"];
          const envelope =
            mapId === undefined ? catalog.admit(source?.value) : catalog.choice(mapId);
          const definition = await catalog.get(envelope.recipe).load();
          const selected = definition.select(envelope);
          const facts: MapHostSetup = {
            mapSeed: flags["map-seed"],
            gameSeed: flags["game-seed"],
            mapSizeId: preset.id,
            dimensions: preset.dimensions,
            latitudeBounds: envelope.latitudeBounds,
            aliveMajorPlayerIds,
            options: {
              map: {},
              game: {},
              player: aliveMajorPlayerIds.map((playerId) => ({ playerId, options: {} })),
            },
          };
          const program = selected.compile(facts);
          const adapter = createMapHeadlessAdapter(facts);
          const outputBase =
            flags["output-root"] === undefined
              ? join(findProjectRoot(process.cwd()), DEFAULT_OUTPUT_ROOT)
              : resolve(process.cwd(), flags["output-root"]);
          const outputRoot = join(outputBase, label);
          const outputs = files.createDiagnosticDumpAdapters({ outputRoot });
          const verboseSteps = Object.fromEntries(
            program.plan.nodes.map((node) => [node.stepId, "verbose"] as const)
          );
          let started: TraceEvent | undefined;
          const traceSink: TraceSink = {
            emit: (event: TraceEvent): undefined => {
              if (event.kind === "run.start") started = event;
              outputs.traceSink.emit(event);
              return undefined;
            },
          };

          program.run(adapter, {
            trace: { config: { steps: verboseSteps }, sink: traceSink },
            facets: outputs.facetSinks,
            log: () => {},
          });

          if (!started) ux.error("Map dump execution emitted no run.start evidence.");
          const { runId, planFingerprint } = started;
          outputs.assertNoFailures(runId);
          ux.stdout(
            JSON.stringify({
              runId,
              outputDir: join(outputRoot, runId),
              execution: adapter.readExecutionEvidence(),
              planFingerprint,
              inputs: {
                recipeId: envelope.recipe,
                mapId: envelope.id,
                mapSeed: facts.mapSeed,
                gameSeed: facts.gameSeed,
                mapSizeId: facts.mapSizeId,
                aliveMajorPlayerIds: facts.aliveMajorPlayerIds,
                configFileSha256: source?.sha256 ?? null,
                effectiveConfigDigest: canonicalMapConfigDigest(envelope),
              },
            })
          );
        },
        catch: (cause) => diagnosticFailure("dump", cause),
      }),
  });
}

function parseLabel(value: string | undefined): string {
  const label = value?.trim();
  if (label === "." || label === ".." || label?.includes("/") || label?.includes("\\")) {
    throw new Error("--label must be a single directory name. Use --output-root to select a path.");
  }
  if (label) return label;
  return `diag-${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}`;
}

function parsePlayerIds(value: string): readonly number[] {
  if (value.trim().length === 0) {
    throw new Error("--players requires an ordered comma-separated list of Civ7 player ids.");
  }
  const ids = value.split(",").map((part) => {
    const token = part.trim();
    if (!/^(?:0|[1-9]\d*)$/.test(token)) {
      throw new Error("--players requires nonnegative base-10 integer ids.");
    }
    const id = Number(token);
    if (!Number.isSafeInteger(id)) throw new Error("--players requires safe integer ids.");
    return id;
  });
  if (new Set(ids).size !== ids.length) throw new Error("--players requires unique player ids.");
  return Object.freeze(ids);
}

function requireMapSize(id: string): Civ7StandardMapSizePreset {
  const preset = findCiv7StandardMapSizePreset(id);
  if (!preset) throw new Error(`Unknown Civ7 standard map size "${id}".`);
  return preset;
}

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PublishJsonEvidenceOptions } from "@civ7/mapgen-diagnostics";
import {
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
  type StudioRunGenerationManifest,
  type StudioRunGenerationManifestReference,
} from "@civ7/studio-run-workspace";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import standardRecipe, {
  createStandardInitialSetupInput,
  createUnavailableStandardInitialOptionEvidence,
} from "@swooper/swooper-physics/standard";
import {
  admitStandardMapConfig,
  canonicalRecipeConfig,
} from "@swooper/swooper-physics/standard/map-config";
import {
  executeFinalSurfaceParityCommand,
  extractFinalSurfaceParityEvidence,
  finalSurfaceParityExitCode,
  loadFinalSurfaceParityEvidence,
  parseFinalSurfaceParityArgs,
} from "../live/final-surface-parity.live.test.js";
import { TEST_GAME_SEED, TEST_MAP_SEED, TEST_MAP_SIZE } from "../setup.js";
import type { StandardLiveObservation } from "./live-observation.fixture.js";
import {
  readStudioRunGenerationManifest,
  writeRunManifestFixture,
} from "./run-manifest.fixture.js";

const REQUEST_ID = "run-final-surface-parity";
const DIAGNOSTICS_ID = "diagnostics-final-surface-parity";
const ALIVE_MAJOR_PLAYER_IDS = [0, 1, 2, 3] as const;
const PLAYER_COUNT = ALIVE_MAJOR_PLAYER_IDS.length;
const CREATED_AT = "2026-07-25T00:00:00.000Z";
const FILE_IDENTITY = {
  path: "/tmp/studio-run.js",
  sha256: "a".repeat(64),
  sizeBytes: 128,
  mtimeMs: 1,
  mtimeIso: CREATED_AT,
} as const;
const CONFIG = admitStandardMapConfig(
  standardMapConfigs.find((config) => config.id === "swooper-earthlike")
);
const { PlayersLandmass1: west, PlayersLandmass2: east } = TEST_MAP_SIZE.mapInfo;
const RECIPE_PLAN = standardRecipe.inspectPlan(
  standardRecipe.compile(
    createStandardInitialSetupInput({
      selection: {
        kind: "civ7-preset",
        id: TEST_MAP_SIZE.id,
        dimensions: TEST_MAP_SIZE.dimensions,
        mapInfo: TEST_MAP_SIZE.mapInfo,
        startSlotCapacity: { west, east, total: west + east },
      },
      mapSeed: TEST_MAP_SEED,
      gameSeed: TEST_GAME_SEED,
      aliveMajorPlayerIds: ALIVE_MAJOR_PLAYER_IDS,
      latitudeBounds: CONFIG.latitudeBounds,
      options: createUnavailableStandardInitialOptionEvidence(
        "configuration-api-unavailable",
        ALIVE_MAJOR_PLAYER_IDS
      ),
    }),
    canonicalRecipeConfig(CONFIG)
  )
);

let workspaceRoot: string;
let manifestReference: StudioRunGenerationManifestReference;
let manifest: StudioRunGenerationManifest;

beforeAll(async () => {
  workspaceRoot = await mkdtemp(join(tmpdir(), "standard-final-surface-parity-"));
  manifestReference = await writeRunManifestFixture({
    workspaceRoot,
    manifestInput: {
      requestId: REQUEST_ID,
      launchEnvelope: {
        seed: TEST_MAP_SEED,
        gameSeed: TEST_GAME_SEED,
        worldSettings: {
          mapSize: TEST_MAP_SIZE.id,
          playerCount: PLAYER_COUNT,
        },
        setupConfig: {
          gameOptions: {},
          mapOptions: {},
          playerOptions: [{ playerId: 0, options: {} }],
        },
        canonicalConfig: CONFIG,
      },
    },
  });
  manifest = await readStudioRunGenerationManifest(manifestReference.path);
});

afterAll(async () => {
  await rm(workspaceRoot, { recursive: true, force: true });
});

describe("Standard final-surface parity command", () => {
  test("requires both explicit local artifacts", () => {
    for (const args of [
      [],
      ["--manifest", "manifest.json"],
      ["--evidence-file", "snapshot.json"],
    ]) {
      expect(() => parseFinalSurfaceParityArgs(args)).toThrow("--evidence-file and --manifest");
    }
    expect(() => parseFinalSurfaceParityArgs(["--studio-url", "http://example.invalid"])).toThrow(
      "Unknown argument"
    );
  });

  test.each(["--request-id", "--diagnostics-id"])(
    "rejects retired %s before reading evidence or publishing",
    async (flag) => {
      const harness = commandHarness();
      const args = privateArgs(join(workspaceRoot, "missing.json"));
      const code = await executeFinalSurfaceParityCommand(
        [...args, "--output", "out.json", flag, "private-id"],
        harness.dependencies
      );
      expect(code).toBe(1);
      expect(harness.stderr.join("")).toContain(`${flag} is retired`);
      expect(harness.stderr.join("")).not.toContain("private-id");
      expect(() => parseFinalSurfaceParityArgs([...args, `${flag}=private-id`])).toThrow(
        `${flag} is retired`
      );
      expect(harness.stdout).toEqual([]);
      expect(harness.observations).toEqual([]);
      expect(harness.published).toEqual([]);
    }
  );

  test("loads exact authorship from the archived snapshot and the supplied manifest", async () => {
    const authorship = exactAuthorshipFixture();
    const path = await writeSnapshotFixture("archived", authorship);
    const args = parseFinalSurfaceParityArgs(privateArgs(path));
    const evidence = await loadFinalSurfaceParityEvidence(args);
    expect(evidence.exactAuthorshipEvidence).toEqual(authorship);
    expect(evidence.manifest).toEqual(manifest);
  });

  test("rejects conflicting private completion, dispatch and manifest evidence", () => {
    const saved = runSnapshot();
    const wrong = [
      { ...saved, kind: "save-deploy" },
      { ...saved, receipt: { ...saved.receipt, requestId: "other" } },
      { ...saved, receipt: { ...saved.receipt, status: "uncertain" } },
      { ...saved, receipt: { ...saved.receipt, phase: "cancelled" } },
      { ...saved, receipt: { ...saved.receipt, diagnosticsId: "" } },
      { ...saved, receipt: { ...saved.receipt, diagnosticsId: " " } },
      { ...saved, receipt: { ...saved.receipt, status: "sent", phase: "sent" } },
      { ...saved, sections: { ...saved.sections, dispatch: "indeterminate" } },
      {
        ...saved,
        sections: { ...saved.sections, materialization: { generatedModDigest: "replaced" } },
      },
      ...Object.keys(saved.sections.correlation).map((key) => ({
        ...saved,
        sections: {
          ...saved.sections,
          correlation: { ...saved.sections.correlation, [key]: "other" },
        },
      })),
    ];
    for (const snapshot of wrong)
      expect(() => extractFinalSurfaceParityEvidence(snapshot, manifest)).toThrow();
  });

  test("a completed receipt alone cannot substitute for the archived evidence", () => {
    const { kind, receipt } = runSnapshot();
    expect(() => extractFinalSurfaceParityEvidence({ kind, receipt }, manifest)).toThrow(
      "Missing confirmed dispatch"
    );
  });

  test("reports an unqualified Controller after local replay and never a live pass", async () => {
    const path = await writeSnapshotFixture("offline", exactAuthorshipFixture());
    const harness = commandHarness();
    const code = await executeFinalSurfaceParityCommand(privateArgs(path), {
      stdout: harness.dependencies.stdout,
      stderr: harness.dependencies.stderr,
    });
    expect(code).toBe(2);
    expect(JSON.parse(harness.stdout[0] ?? "{}")).toMatchObject({
      ok: false,
      status: "observation-unqualified",
      replay: { mapSeed: TEST_MAP_SEED, gameSeed: TEST_GAME_SEED },
      unresolvedLinks: ["controller.full-grid-observation"],
    });
  }, 20000);

  test("keeps incomplete exact authorship as an honest blocker without reading Civ7", async () => {
    const snapshotPath = await writeSnapshotFixture("blocked", {});
    const harness = commandHarness();

    const exitCode = await executeFinalSurfaceParityCommand(
      privateArgs(snapshotPath),
      harness.dependencies
    );

    expect(exitCode).toBe(2);
    expect(harness.observations).toHaveLength(0);
    expect(harness.published).toHaveLength(0);
    expect(JSON.parse(harness.stdout[0] ?? "{}")).toMatchObject({
      ok: false,
      status: "correlation-blocked",
      unresolvedLinks: ["exact-authorship.invalid"],
    });
  });

  test("preserves manifest contradictions and skips the live observation", async () => {
    const snapshotPath = await writeSnapshotFixture(
      "failed",
      exactAuthorshipFixture({ requestId: "run-another-map" })
    );
    const harness = commandHarness();

    const exitCode = await executeFinalSurfaceParityCommand(
      privateArgs(snapshotPath),
      harness.dependencies
    );

    expect(exitCode).toBe(2);
    expect(harness.observations).toHaveLength(0);
    expect(JSON.parse(harness.stdout[0] ?? "{}")).toMatchObject({
      ok: false,
      status: "correlation-failed",
      failureLinks: ["correlation.request-id"],
      unresolvedLinks: [],
    });
  });

  test("replays once, consumes one coherent observation fixture, and atomically publishes the same honest report", async () => {
    const snapshotPath = await writeSnapshotFixture("ready", exactAuthorshipFixture());
    const harness = commandHarness();
    const outputPath = join(workspaceRoot, "parity-report.json");

    const exitCode = await executeFinalSurfaceParityCommand(
      [...privateArgs(snapshotPath), "--output", outputPath],
      harness.dependencies
    );

    expect(exitCode).toBe(2);
    expect(harness.observations).toEqual([manifestReference.correlation]);
    expect(harness.published).toHaveLength(1);
    expect(harness.published[0]?.path).toBe(outputPath);

    const printed = JSON.parse(harness.stdout[0] ?? "{}");
    expect(harness.published[0]?.evidence).toEqual(printed);
    expect(printed).toMatchObject({
      schemaVersion: 1,
      kind: "standard-final-surface-parity",
      ok: false,
      status: "blocked-unresolved",
      correlation: {
        requestId: REQUEST_ID,
        runArtifactId: manifest.payload.runArtifactId,
      },
      observation: {
        stable: true,
        connectionEpoch: 17,
        map: {
          width: TEST_MAP_SIZE.dimensions.width,
          height: TEST_MAP_SIZE.dimensions.height,
          plotCount: TEST_MAP_SIZE.dimensions.width * TEST_MAP_SIZE.dimensions.height,
          randomSeed: TEST_MAP_SEED,
        },
        turn: 1,
      },
      report: {
        state: "blocked-unresolved",
        identity: {
          gameInstance: {
            status: "unresolved",
            evidenceLinks: ["identity.cross-window-game-instance"],
          },
        },
      },
    });
    expect(printed.report.unresolvedLinks).toContain("identity.cross-window-game-instance");
    expect(harness.stdout[0]).not.toContain("reportHash");
    expect(harness.stdout[0]).not.toContain("gameHash");
  }, 20_000);

  test("returns one for missing acquisition evidence and never publishes", async () => {
    const harness = commandHarness();

    const exitCode = await executeFinalSurfaceParityCommand(
      privateArgs(join(workspaceRoot, "missing-diagnostics.json")),
      harness.dependencies
    );

    expect(exitCode).toBe(1);
    expect(harness.stdout).toEqual([]);
    expect(harness.observations).toEqual([]);
    expect(harness.published).toEqual([]);
    expect(JSON.parse(harness.stderr[0] ?? "{}")).toMatchObject({
      ok: false,
      status: "error",
    });
  });

  test("returns zero only for a complete pass", () => {
    expect(finalSurfaceParityExitCode("complete-pass")).toBe(0);
    expect(finalSurfaceParityExitCode("complete-failed")).toBe(2);
    expect(finalSurfaceParityExitCode("blocked-unresolved")).toBe(2);
    expect(finalSurfaceParityExitCode("correlation-failed")).toBe(2);
    expect(finalSurfaceParityExitCode("correlation-blocked")).toBe(2);
    expect(finalSurfaceParityExitCode("observation-unqualified")).toBe(2);
  });
});

async function writeSnapshotFixture(label: string, exactAuthorshipEvidence: unknown) {
  const path = join(workspaceRoot, `${label}-diagnostics.json`);
  await writeFile(path, JSON.stringify(runSnapshot({ exactAuthorshipEvidence }), null, 2), "utf8");
  return path;
}

function exactAuthorshipFixture(
  overrides: Readonly<Record<string, unknown>> = {}
): Readonly<Record<string, unknown>> {
  const { width, height } = TEST_MAP_SIZE.dimensions;
  const mapScript = "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH;
  const markers = [
    { id: "run-request-id", marker: REQUEST_ID, present: true },
    {
      id: "run-canonical-config-digest",
      marker: manifest.payload.canonicalConfigDigest,
      present: true,
    },
    {
      id: "run-launch-envelope-digest",
      marker: manifest.payload.launchEnvelopeDigest,
      present: true,
    },
  ];
  const payload = {
    ...manifestReference.correlation,
    seed: TEST_MAP_SEED,
    dimensions: { width, height },
    recipePlan: RECIPE_PLAN,
  };
  return {
    status: "complete",
    requestId: REQUEST_ID,
    createdAt: CREATED_AT,
    canonicalConfigDigest: manifest.payload.canonicalConfigDigest,
    launchEnvelopeDigest: manifest.payload.launchEnvelopeDigest,
    unresolvedLinks: [],
    request: {
      recipeId: "standard",
      seed: TEST_MAP_SEED,
      gameSeed: TEST_GAME_SEED,
      mapSize: TEST_MAP_SIZE.id,
      playerCount: PLAYER_COUNT,
    },
    materialization: {
      mapScript,
      canonicalConfigDigest: manifest.payload.canonicalConfigDigest,
      launchEnvelopeDigest: manifest.payload.launchEnvelopeDigest,
      generationManifestDigest: manifest.generationManifestDigest,
      runArtifactId: manifest.payload.runArtifactId,
      generatedModRoot: "/tmp/generated-mod",
      generatedModFileCount: 1,
      generatedModDigest: FILE_IDENTITY.sha256,
      mapRowId: STUDIO_RUN_MAP_ROW_ID,
      localModScript: FILE_IDENTITY,
      deployedModScript: FILE_IDENTITY,
      localModScriptContent: { path: FILE_IDENTITY.path, markers },
      deployedModScriptContent: { path: FILE_IDENTITY.path, markers },
    },
    civSetup: {
      mapScript,
      mapSize: TEST_MAP_SIZE.id,
      mapSeed: TEST_MAP_SEED,
      gameSeed: TEST_GAME_SEED,
      playerCount: PLAYER_COUNT,
      rowCount: 1,
    },
    runtime: {
      seed: TEST_MAP_SEED,
      width,
      height,
      plotCount: width * height,
      turn: 1,
      gameHash: 99,
      sourceSnapshotId: "live-runtime:1",
      snapshotHash: "runtime-hash",
    },
    log: {
      requestId: REQUEST_ID,
      canonicalConfigDigest: manifest.payload.canonicalConfigDigest,
      launchEnvelopeDigest: manifest.payload.launchEnvelopeDigest,
      seed: TEST_MAP_SEED,
      mapSize: TEST_MAP_SIZE.id,
      dimensions: { width, height },
      evidencePayload: payload,
      completionPayload: payload,
      matched: ["[mapgen-evidence]", "[mapgen-complete]"],
    },
    ...overrides,
  };
}

function privateArgs(path: string) {
  return ["--evidence-file", path, "--manifest", manifestReference.path];
}

function runSnapshot(args: { exactAuthorshipEvidence?: unknown } = {}) {
  return {
    kind: "run-in-game",
    receipt: {
      requestId: REQUEST_ID,
      diagnosticsId: DIAGNOSTICS_ID,
      recoveryActions: [],
      status: "completed",
      phase: "completed",
    },
    sections: {
      correlation: manifestReference.correlation,
      dispatch: "sent",
      materialization: exactAuthorshipFixture().materialization,
      authorship: args.exactAuthorshipEvidence ?? exactAuthorshipFixture(),
    },
  };
}

function commandHarness() {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const observations: unknown[] = [];
  const published: PublishJsonEvidenceOptions[] = [];
  return {
    stdout,
    stderr,
    observations,
    published,
    dependencies: {
      stdout: (message: string) => stdout.push(message),
      stderr: (message: string) => stderr.push(message),
      observeMapSurface: async (correlation: unknown) => {
        observations.push(correlation);
        return liveObservationFixture();
      },
      publish: (options: PublishJsonEvidenceOptions) => {
        published.push(options);
        return {
          path: options.path,
          byteLength: JSON.stringify(options.evidence, null, 2).length,
        };
      },
    },
  };
}

function liveObservationFixture(): StandardLiveObservation {
  const { width, height } = TEST_MAP_SIZE.dimensions;
  const plotCount = width * height;
  const plotsByIndex = new Array<StandardLiveObservation["surface"]["plotsByIndex"][number]>(
    plotCount
  ).fill(null);
  return {
    identity: {
      stable: true,
      connectionEpoch: 17,
      map: {
        width,
        height,
        plotCount,
        randomSeed: TEST_MAP_SEED,
      },
      turn: 1,
    },
    surface: {
      width,
      height,
      plotCount,
      observedPlotCount: 0,
      plotsByIndex,
      missingPlotIndices: Array.from({ length: plotCount }, (_, index) => index),
    },
    nativeRiverObjects: {
      exists: false,
      numRivers: { ok: false, error: "No native river objects in command fixture." },
      samples: [],
    },
  };
}

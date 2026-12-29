import {
  type RunCorrelation,
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";
import { snapshotRunInGameExactAuthorshipEvidence } from "@civ7/studio-run-workspace/authorship-evidence";
import type { LaunchEnvelope } from "@civ7/studio-run-workspace/launch-envelope";
import { materializationStatus } from "@civ7/studio-run-workspace/materialization-evidence";
import { Check } from "typebox/value";
import type { GeneratedRun, InstalledRun, RunObservation } from "../ports/index.js";

export function matches(a: RunCorrelation, b: RunCorrelation) {
  return (
    a.requestId === b.requestId &&
    a.runArtifactId === b.runArtifactId &&
    a.canonicalConfigDigest === b.canonicalConfigDigest &&
    a.launchEnvelopeDigest === b.launchEnvelopeDigest &&
    a.generationManifestDigest === b.generationManifestDigest
  );
}

export function verifiedInstall(
  expected: RunCorrelation,
  generated: GeneratedRun,
  installed: InstalledRun
) {
  const m = installed.materialization;
  if (
    !Check(materializationStatus, m) ||
    !matches(expected, installed.correlation) ||
    installed.deployedModId !== STUDIO_RUN_MOD_ID ||
    !generated.generatedModDigest ||
    installed.deployedModDigest !== generated.generatedModDigest ||
    m.generatedModDigest !== generated.generatedModDigest ||
    !Number.isSafeInteger(generated.generatedModFileCount) ||
    generated.generatedModFileCount < 1 ||
    m.generatedModFileCount !== generated.generatedModFileCount ||
    !generated.generatedModRoot ||
    m.generatedModRoot !== generated.generatedModRoot ||
    m.mapRowId !== STUDIO_RUN_MAP_ROW_ID ||
    m.mapScript !== "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH ||
    m.runArtifactId !== expected.runArtifactId ||
    m.canonicalConfigDigest !== expected.canonicalConfigDigest ||
    m.launchEnvelopeDigest !== expected.launchEnvelopeDigest ||
    m.generationManifestDigest !== expected.generationManifestDigest ||
    !m.localModScript?.sha256 ||
    m.localModScript.sha256 !== m.deployedModScript?.sha256 ||
    m.localModScript.sizeBytes !== m.deployedModScript.sizeBytes ||
    m.localModScript.sizeBytes <= 0
  )
    return false;
  const markers = [
    ["run-request-id", expected.requestId],
    ["run-canonical-config-digest", expected.canonicalConfigDigest],
    ["run-launch-envelope-digest", expected.launchEnvelopeDigest],
  ];
  return [m.localModScriptContent, m.deployedModScriptContent].every(
    (content, i) =>
      content &&
      content.path === (i === 0 ? m.localModScript : m.deployedModScript)?.path &&
      markers.every(([id, marker]) =>
        content.markers.some((item) => item.id === id && item.marker === marker && item.present)
      )
  );
}

// The producer emits the identity twice. Two matching log entries can both
// refer to a different artifact, so check each against the admitted manifest.
function payloadMismatches(
  name: "evidencePayload" | "completionPayload",
  payload: unknown,
  expected: RunCorrelation,
  seed: number,
  dimensions: { width: number; height: number }
) {
  const path = "log." + name;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [path];
  const mismatches: string[] = [];
  for (const [field, value] of Object.entries(expected)) {
    if (!Object.hasOwn(payload, field) || Reflect.get(payload, field) !== value) {
      mismatches.push(path + "." + field);
    }
  }
  if (Reflect.get(payload, "seed") !== seed) mismatches.push(path + ".seed");
  const size = Reflect.get(payload, "dimensions");
  if (size?.width !== dimensions.width || size?.height !== dimensions.height) {
    mismatches.push(path + ".dimensions");
  }
  return mismatches;
}

export async function observe(
  session: Awaited<ReturnType<RunObservation["prepare"]>>,
  expected: RunCorrelation,
  installed: InstalledRun,
  input: LaunchEnvelope
) {
  const civSetup = await session.readSetup();
  const runtime = await session.readRuntime();
  const log = await session.readFreshLog();
  const { requestId, canonicalConfigDigest, launchEnvelopeDigest } = expected;
  const { seed, gameSeed, worldSettings } = input;
  const unresolvedLinks: string[] = [];
  if (!matches(expected, installed.correlation)) unresolvedLinks.push("installation.correlation");
  if (
    !civSetup ||
    civSetup.mapScript !== installed.materialization.mapScript ||
    civSetup.matchingRowCount !== 1 ||
    !Number.isSafeInteger(civSetup.rowCount) ||
    civSetup.rowCount < 1 ||
    civSetup.mapSize !== worldSettings.mapSize ||
    civSetup.mapSeed !== seed ||
    civSetup.gameSeed !== gameSeed ||
    (worldSettings.playerCount !== undefined && civSetup.playerCount !== worldSettings.playerCount)
  )
    unresolvedLinks.push("civSetup");
  if (
    !runtime ||
    runtime.seed !== seed ||
    runtime.width <= 0 ||
    runtime.height <= 0 ||
    runtime.plotCount !== runtime.width * runtime.height ||
    !runtime.sourceSnapshotId ||
    !runtime.snapshotHash
  )
    unresolvedLinks.push("runtime");
  if (!log) {
    unresolvedLinks.push("log");
  } else {
    if (
      log.requestId !== requestId ||
      log.canonicalConfigDigest !== canonicalConfigDigest ||
      log.launchEnvelopeDigest !== launchEnvelopeDigest ||
      log.seed !== seed ||
      (log.mapSize !== undefined && log.mapSize !== worldSettings.mapSize) ||
      log.dimensions.width !== runtime?.width ||
      log.dimensions.height !== runtime?.height
    )
      unresolvedLinks.push("log.summary");
    const start = log.matched.indexOf("[mapgen-evidence]");
    if (
      start < 0 ||
      log.matched.indexOf("[mapgen-complete]") <= start ||
      log.evidencePayload === log.completionPayload
    )
      unresolvedLinks.push("log.markers");
    for (const name of ["evidencePayload", "completionPayload"] as const) {
      unresolvedLinks.push(...payloadMismatches(name, log[name], expected, seed, log.dimensions));
    }
  }
  return snapshotRunInGameExactAuthorshipEvidence({
    status: unresolvedLinks.length ? "unresolved" : "complete",
    requestId,
    createdAt: new Date().toISOString(),
    canonicalConfigDigest,
    launchEnvelopeDigest,
    request: { recipeId: input.canonicalConfig.recipe, seed, gameSeed, ...worldSettings },
    materialization: installed.materialization,
    civSetup: civSetup ?? {},
    runtime: runtime ?? {},
    ...(log && { log }),
    unresolvedLinks,
  });
}

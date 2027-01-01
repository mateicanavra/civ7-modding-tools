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
    installed.deployedModDigest !== generated.generatedModDigest ||
    m.generatedModDigest !== generated.generatedModDigest ||
    m.generatedModFileCount !== generated.generatedModFileCount ||
    !generated.generatedModRoot ||
    m.generatedModRoot !== generated.generatedModRoot ||
    m.mapRowId !== STUDIO_RUN_MAP_ROW_ID ||
    m.mapScript !== "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH ||
    m.runArtifactId !== expected.runArtifactId ||
    m.canonicalConfigDigest !== expected.canonicalConfigDigest ||
    m.launchEnvelopeDigest !== expected.launchEnvelopeDigest ||
    m.generationManifestDigest !== expected.generationManifestDigest ||
    !m.localModScript?.path ||
    !m.deployedModScript?.path ||
    m.localModScript.path === m.deployedModScript.path ||
    m.localModScript.sha256 !== generated.generatedModDigest ||
    m.localModScript.sha256 !== m.deployedModScript.sha256 ||
    m.localModScript.sizeBytes !== m.deployedModScript.sizeBytes ||
    !Number.isSafeInteger(m.localModScript.sizeBytes) ||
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
      content.markers.length === markers.length &&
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
  // Each source gets one independent read. A failed read changes the receipt
  // category, but it cannot invalidate facts returned by the other sources.
  let readFailed = false;
  let civSetup;
  try {
    civSetup = await session.readSetup?.();
  } catch {
    readFailed = true;
  }
  let runtime;
  try {
    runtime = await session.readRuntime?.();
  } catch {
    readFailed = true;
  }
  let log;
  try {
    log = await session.readFreshLog?.();
  } catch {
    readFailed = true;
  }
  const { requestId, canonicalConfigDigest, launchEnvelopeDigest } = expected;
  const { seed, gameSeed, worldSettings } = input;
  // Neither runtime snapshot identity nor matching seed and dimensions link
  // the loaded game to the artifact identified by the two producer messages.
  const unresolvedLinks = ["runtime.loadedArtifact"];
  if (!matches(expected, installed.correlation)) unresolvedLinks.push("installation.correlation");
  if (!civSetup) {
    unresolvedLinks.push("civSetup");
  } else {
    if (civSetup.mapScript !== installed.materialization.mapScript)
      unresolvedLinks.push("civSetup.mapScript");
    if (civSetup.matchingRowCount !== 1) unresolvedLinks.push("civSetup.matchingRowCount");
    if (!Number.isSafeInteger(civSetup.rowCount) || civSetup.rowCount < 1)
      unresolvedLinks.push("civSetup.rowCount");
    if (civSetup.mapSize !== worldSettings.mapSize) unresolvedLinks.push("civSetup.mapSize");
    if (civSetup.mapSeed !== seed) unresolvedLinks.push("civSetup.mapSeed");
    if (civSetup.gameSeed !== gameSeed) unresolvedLinks.push("civSetup.gameSeed");
    if (
      worldSettings.playerCount !== undefined &&
      civSetup.playerCount !== worldSettings.playerCount
    )
      unresolvedLinks.push("civSetup.playerCount");
  }
  if (!runtime) {
    unresolvedLinks.push("runtime");
  } else {
    if (runtime.seed !== seed) unresolvedLinks.push("runtime.seed");
    if (runtime.width <= 0 || runtime.height <= 0) unresolvedLinks.push("runtime.dimensions");
    if (runtime.plotCount !== runtime.width * runtime.height)
      unresolvedLinks.push("runtime.plotCount");
    if (!Number.isFinite(runtime.turn)) unresolvedLinks.push("runtime.turn");
    if (!Number.isFinite(runtime.gameHash)) unresolvedLinks.push("runtime.gameHash");
    if (!runtime.sourceSnapshotId) unresolvedLinks.push("runtime.sourceSnapshotId");
    if (!runtime.snapshotHash) unresolvedLinks.push("runtime.snapshotHash");
  }
  if (!log) {
    unresolvedLinks.push("log");
  } else {
    if (log.requestId !== requestId) unresolvedLinks.push("log.requestId");
    if (log.canonicalConfigDigest !== canonicalConfigDigest)
      unresolvedLinks.push("log.canonicalConfigDigest");
    if (log.launchEnvelopeDigest !== launchEnvelopeDigest)
      unresolvedLinks.push("log.launchEnvelopeDigest");
    if (log.seed !== seed) unresolvedLinks.push("log.seed");
    if (log.mapSize !== undefined && log.mapSize !== worldSettings.mapSize)
      unresolvedLinks.push("log.mapSize");
    if (
      runtime &&
      (log.dimensions.width !== runtime.width || log.dimensions.height !== runtime.height)
    )
      unresolvedLinks.push("log.dimensions");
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
  const evidence = snapshotRunInGameExactAuthorshipEvidence({
    status: "unresolved",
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
  return { evidence, readFailed };
}

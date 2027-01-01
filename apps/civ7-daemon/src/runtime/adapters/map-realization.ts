import { createHash } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { mapCatalog } from "@civ7/mapgen-catalog/editor";
import type { OperationsAdapters } from "@civ7/operations/client";
import {
  applyGeneratedFilePlan,
  type GeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";
import {
  compareInstalledFiles,
  type Installation,
  observeIdleInstallation,
} from "@civ7/plugin-mods";
import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  type RunCorrelation,
  runCorrelationForManifest,
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";
import {
  createMapConfigSource,
  mapConfigDirectory,
  mapHost,
  readDeploymentCatalog,
  readProjectCatalog,
} from "./map-config-source.js";
import { snapshotRunMod } from "./maps/fileEvidence.js";
import {
  bindRunDirectory,
  studioRunWorkspacePaths,
  writeStudioRunGenerationManifest,
} from "./studio-run-files.js";
import type { MapRealization, selectInstallation } from "./target-ownership.js";

type Options = Readonly<{
  repoRoot: string;
  workspaceRoot: string;
  installation: Installation;
}>;

type Generated = Awaited<ReturnType<MapRealization["generate"]>>;
type Reference = Awaited<ReturnType<MapRealization["writeManifest"]>>;
type ReadInput = Awaited<ReturnType<typeof writeStudioRunGenerationManifest>>["read"];
type RunHandoff = {
  input?: { reference: Reference; read: ReadInput; plan: GeneratedFilePlan };
  output?: {
    generated: Generated;
    files: ReturnType<typeof plannedFiles>;
    check: () => Promise<void>;
    assertFresh: () => undefined;
  };
};

// Keep the renderer's intent independent of the first directory listing.
function plannedFiles(plan: GeneratedFilePlan) {
  const remaining = new Set([
    STUDIO_RUN_MOD_ID + ".modinfo",
    STUDIO_RUN_MAP_SCRIPT_PATH,
    "config/config.xml",
    "text/en_us/MapText.xml",
  ]);
  const files = plan.files.map(({ relativePath: path, content }) => {
    if (!remaining.delete(path) || !content.length)
      throw new Error("Unexpected or empty file in the Run plan.");
    const bytes = typeof content === "string" ? Buffer.from(content) : content;
    return {
      path,
      sizeBytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    };
  });
  if (remaining.size) throw new Error("Incomplete Run plan.");
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function verifiedTree(
  root: string,
  expected: RunCorrelation,
  files: ReturnType<typeof plannedFiles>,
  signal: AbortSignal
) {
  const tree = await snapshotRunMod(root, expected, signal);
  if (!isDeepStrictEqual(tree.files, files))
    throw new Error("Run files changed from the admitted plan.");
  if (
    !tree.script?.matchesManifest ||
    tree.script.content.markers.some((marker) => !marker.present)
  )
    throw new Error("The map script does not identify the admitted request.");
  return { ...tree, script: tree.script };
}

/** Inspect the same stable catalog as Save without constructing a writer. */
export function createInstallationCheck(
  repoRoot: string,
  mods: ReturnType<typeof selectInstallation>
): OperationsAdapters["checkInstallation"] {
  if (!mods) return null;
  return async ({ recipe, configId, digest }) => {
    // A different daemon may still roll back its provisional project copy.
    const assertIdle = observeIdleInstallation(mods);
    const catalog = await readProjectCatalog(repoRoot, configId, digest, recipe);
    assertIdle();
    if (!catalog) return "source-changed";
    const { files } = catalog.project.plan(catalog.configs);
    const result = compareInstalledFiles(mods, {
      modId: catalog.project.modId,
      files,
      assertFresh: catalog.assertFresh,
    });
    assertIdle();
    return result;
  };
}

type Launch = Parameters<OperationsAdapters["supportsDraft"]>[0];

function selectDraft({ canonicalConfig }: Launch) {
  const config = mapCatalog.admit(canonicalConfig);
  const { draft } = mapHost(config.recipe);
  if (
    !draft ||
    draft.registration.modId !== STUDIO_RUN_MOD_ID ||
    draft.registration.scriptPath !== STUDIO_RUN_MAP_SCRIPT_PATH ||
    draft.registration.mapScript !== "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH
  )
    throw new Error("Unsupported draft registration.");
  return draft;
}

/** Check the draft registration, map size and player count before reserving the installation. */
export function supportsDraft(input: Launch) {
  try {
    const draft = selectDraft(input);
    return (
      draft.mapSizeId === input.worldSettings.mapSize &&
      draft.playerCount === input.worldSettings.playerCount
    );
  } catch {
    return false;
  }
}

/** Bind the installation and all paths once. No request can select its repository or installation. */
export function createMapRealization({
  repoRoot,
  workspaceRoot,
  installation,
}: Options): MapRealization {
  if (![repoRoot, workspaceRoot].every(isAbsolute))
    throw new Error("Expected absolute map realization paths.");

  // One installation lease serves one request. Reserve it before writing and
  // consume each original object before yielding, even when the next step fails.
  let request: RunHandoff | undefined;
  function checkRegistration(plan: GeneratedFilePlan): undefined {
    installation.assertOwned();
    if (
      !installation.matchesRegistration({
        modId: STUDIO_RUN_MOD_ID,
        files: plan.files,
        scriptPath: STUDIO_RUN_MAP_SCRIPT_PATH,
      })
    )
      throw new Error("The installed draft registration does not match the plan.");
  }

  return {
    async prepareSource(input) {
      const config = mapCatalog.admit(input.canonicalConfig);
      const { project } = mapHost(config.recipe);
      const serialized = { configId: config.id, content: JSON.stringify(config, null, 2) + "\n" };
      const prepare = createMapConfigSource(
        mapConfigDirectory(repoRoot, config.recipe),
        config.recipe
      );
      const source = await prepare(
        serialized,
        input.intent === "current" ? input.startingCopy : "create"
      );
      if (input.intent === "create" && project.memberIds.some((id) => id === serialized.configId)) {
        return { ...source, write: async () => "exists" as const };
      }
      return source;
    },
    async deployStable(revision) {
      installation.assertOwned();
      const catalog = mapConfigDirectory(repoRoot, revision.recipe);
      const { project } = mapHost(revision.recipe);
      const { configs, assertFresh } = await readDeploymentCatalog(catalog, revision);
      const { files } = project.plan(configs);
      const input = { modId: project.modId, files, assertFresh };
      installation.deployFiles(input);
      return { deployed: true };
    },
    async writeManifest(manifestInput, signal) {
      if (request) throw new Error("Run manifest already requested on this installation lease.");
      request = {};
      installation.assertOwned();
      signal.throwIfAborted();
      const draft = selectDraft(manifestInput.launchEnvelope);
      const manifest = buildStudioRunGenerationManifest(
        buildStudioRunGenerationManifestPayload(manifestInput)
      );
      const plan = draft.plan(manifest);
      checkRegistration(plan);
      const { read, ...reference } = await writeStudioRunGenerationManifest({
        manifestInput,
        workspaceRoot,
        signal,
      });
      Object.freeze(reference.correlation);
      if (!isDeepStrictEqual(runCorrelationForManifest(manifest), reference.correlation))
        throw new Error("Run manifest changed during registration.");
      request.input = { reference, read, plan };
      return Object.freeze(reference);
    },
    async generate(reference, signal) {
      const bound = request;
      if (!bound?.input || bound.input.reference !== reference)
        throw new Error("Unknown or consumed Run manifest reference.");
      const { read, plan } = bound.input;
      delete bound.input;
      signal.throwIfAborted();
      const manifest = await read();
      const { correlation } = reference;
      const { generatedModRoot } = studioRunWorkspacePaths(correlation.requestId, {
        workspaceRoot,
      });
      if (!isDeepStrictEqual(runCorrelationForManifest(manifest), correlation))
        throw new Error("Run generation input changed after admission.");
      signal.throwIfAborted();
      checkRegistration(plan);
      const files = plannedFiles(plan);
      signal.throwIfAborted();
      installation.assertOwned();
      await mkdir(generatedModRoot, { mode: 0o700 });
      const assertOwned = await bindRunDirectory(generatedModRoot);
      const check = async () => {
        await read();
        await assertOwned();
        installation.assertOwned();
        signal.throwIfAborted();
      };
      let tree;
      try {
        await check();
        await applyGeneratedFilePlan(plan, { outputRoot: generatedModRoot });
        await check();
        tree = await verifiedTree(generatedModRoot, correlation, files, signal);
        await check();
      } catch (cause) {
        await assertOwned();
        await rm(generatedModRoot, { recursive: true });
        throw cause;
      }
      let cleaned = false;
      const generated: Generated = Object.freeze({
        correlation,
        generatedModRoot,
        generatedModDigest: tree.digest,
        generatedModFileCount: files.length,
        async cleanup() {
          if (cleaned) return;
          delete bound.output;
          await assertOwned();
          const current = await snapshotRunMod(generatedModRoot, correlation);
          if (!isDeepStrictEqual(current.files, files))
            throw new Error("Cannot clean a replaced generation output.");
          await assertOwned();
          await rm(generatedModRoot, { recursive: true });
          cleaned = true;
        },
      });
      bound.output = { generated, files, check, assertFresh: () => checkRegistration(plan) };
      return generated;
    },
    async deployTemporary(generated, signal, onPromotion) {
      if (!request?.output || request.output.generated !== generated)
        throw new Error("Run generation changed or already consumed.");
      const { files, check, assertFresh } = request.output;
      delete request.output;
      signal.throwIfAborted();
      const { correlation, generatedModRoot, generatedModDigest, generatedModFileCount } =
        generated;
      await check();
      const staged = await verifiedTree(generatedModRoot, correlation, files, signal);
      await check();
      signal.throwIfAborted();
      let targetDir;
      try {
        ({ targetDir } = installation.deploy({
          inputDir: generatedModRoot,
          modId: STUDIO_RUN_MOD_ID,
          expectedFiles: files,
          assertFresh,
        }));
      } catch (cause) {
        // The installer reports a failed restoration as well as the original failure.
        if (cause instanceof AggregateError) onPromotion?.();
        throw cause;
      }
      onPromotion?.();
      const installed = await verifiedTree(targetDir, correlation, files, signal);
      await check();
      signal.throwIfAborted();
      return {
        correlation,
        deployedModId: STUDIO_RUN_MOD_ID,
        deployedModDigest: installed.digest,
        materialization: {
          path: relative(repoRoot, generatedModRoot),
          mapScript: "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH,
          mapRowId: STUDIO_RUN_MAP_ROW_ID,
          canonicalConfigDigest: correlation.canonicalConfigDigest,
          launchEnvelopeDigest: correlation.launchEnvelopeDigest,
          generationManifestDigest: correlation.generationManifestDigest,
          runArtifactId: correlation.runArtifactId,
          generatedModRoot,
          generatedModDigest,
          generatedModFileCount,
          localModScript: staged.script.identity,
          localModScriptContent: staged.script.content,
          deployedModScript: installed.script.identity,
          deployedModScriptContent: installed.script.content,
        },
      };
    },
  };
}

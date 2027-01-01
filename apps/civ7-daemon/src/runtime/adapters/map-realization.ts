import { createHash } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { studioControllerRegistration } from "@civ7/map-realization";
import { mapCatalog, supportsStudioDraftSetup } from "@civ7/mapgen-catalog/editor";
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
    script: Extract<ReturnType<Installation["bindScript"]>, { status: "ready" }>;
  };
};

// Keep the renderer's intent independent of the first directory listing.
function plannedFiles(plan: GeneratedFilePlan) {
  const [script] = plan.files;
  if (
    plan.files.length !== 1 ||
    script.relativePath !== STUDIO_RUN_MAP_SCRIPT_PATH ||
    !script.content.length ||
    plan.exclusiveSets.length
  )
    throw new Error("Expected only the registered draft script.");
  const bytes = typeof script.content === "string" ? Buffer.from(script.content) : script.content;
  return [
    {
      path: script.relativePath,
      sizeBytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    },
  ];
}

async function verifiedTree(
  root: string,
  expected: RunCorrelation,
  files: ReturnType<typeof plannedFiles>,
  signal: AbortSignal,
  source: "generated" | "installed"
) {
  const tree = await snapshotRunMod(root, expected, signal, source);
  if (!isDeepStrictEqual(tree.files, files))
    throw new Error("Run files changed from the admitted plan.");
  if (!tree.script.matchesManifest || tree.script.content.markers.some((marker) => !marker.present))
    throw new Error("The map script does not identify the admitted request.");
  return tree;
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

/** Check product bounds here. The shell still has to accept the requested setup. */
export function supportsDraft(input: Launch) {
  try {
    const draft = selectDraft(input);
    const { mapSize, playerCount } = input.worldSettings;
    return playerCount !== undefined && supportsStudioDraftSetup(draft, mapSize, playerCount);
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
  let registration: ReturnType<Installation["bindScript"]> | undefined;
  function bindScript() {
    installation.assertOwned();
    if (!registration) {
      const host = studioControllerRegistration();
      if (host.modId !== STUDIO_RUN_MOD_ID || host.scriptPath !== STUDIO_RUN_MAP_SCRIPT_PATH)
        throw new Error("Unexpected Controller registration.");
      registration = installation.bindScript(host);
    }
    return registration;
  }

  function checkRegistration() {
    const script = bindScript();
    if (script.status !== "ready")
      throw new Error("The installed draft registration does not match the plan.");
    script.assertCurrent();
    return script;
  }

  return {
    async checkDraftRegistration(launch) {
      selectDraft(launch);
      const script = bindScript();
      if (script.status !== "ready") return script.status;
      try {
        script.assertCurrent();
        return "ready";
      } catch {
        return "mismatch";
      }
    },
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
      checkRegistration();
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
      const script = checkRegistration();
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
        tree = await verifiedTree(generatedModRoot, correlation, files, signal, "generated");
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
        generatedModDigest: tree.script.identity.sha256,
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
      bound.output = { generated, files, check, script };
      return generated;
    },
    async deployTemporary(generated, signal, onPromotion) {
      if (!request?.output || request.output.generated !== generated)
        throw new Error("Run generation changed or already consumed.");
      const { files, check, script } = request.output;
      delete request.output;
      signal.throwIfAborted();
      const { correlation, generatedModRoot, generatedModDigest, generatedModFileCount } =
        generated;
      await check();
      const staged = await verifiedTree(generatedModRoot, correlation, files, signal, "generated");
      await check();
      signal.throwIfAborted();
      const targetDir = script.replace({ inputDir: generatedModRoot, sha256: generatedModDigest });
      onPromotion?.();
      script.assertCurrent();
      const installed = await verifiedTree(targetDir, correlation, files, signal, "installed");
      await check();
      script.assertCurrent();
      signal.throwIfAborted();
      return {
        correlation,
        deployedModId: STUDIO_RUN_MOD_ID,
        deployedModDigest: installed.script.identity.sha256,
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

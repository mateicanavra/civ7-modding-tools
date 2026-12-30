import { createHash } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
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
  type RunCorrelation,
  runCorrelationForManifest,
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperRunGeneratedModFilePlan,
} from "@swooper/map-realization";
import {
  MAP_CONFIG_CATALOG_IDS,
  serializeSwooperMapConfig,
} from "@swooper/swooper-physics/authoring";
import { snapshotRunMod } from "./maps/fileEvidence.js";
import {
  bindRunDirectory,
  studioRunWorkspacePaths,
  writeStudioRunGenerationManifest,
} from "./studio-run-files.js";
import {
  createSwooperMapConfigSource,
  mapConfigDirectory,
  readDeploymentCatalog,
  readProjectCatalog,
} from "./swooper-map-config-source.js";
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
  input?: { reference: Reference; read: ReadInput };
  output?: {
    generated: Generated;
    files: ReturnType<typeof plannedFiles>;
    check: () => Promise<void>;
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
  const directory = mapConfigDirectory(repoRoot);
  return async ({ configId, digest }) => {
    // A different daemon may still roll back its provisional project copy.
    const assertIdle = observeIdleInstallation(mods);
    const catalog = await readProjectCatalog(directory, configId, digest);
    assertIdle();
    if (!catalog) return "source-changed";
    const { files } = buildSwooperCatalogModFilePlan({ configs: catalog.configs });
    const result = compareInstalledFiles(mods, {
      modId: SWOOPER_PHYSICS_MOD_ID,
      files,
      assertFresh: catalog.assertFresh,
    });
    assertIdle();
    return result;
  };
}

/** Bind the installation and all paths once. No request can select its repository or installation. */
export function createMapRealization({
  repoRoot,
  workspaceRoot,
  installation,
}: Options): MapRealization {
  if (![repoRoot, workspaceRoot].every(isAbsolute))
    throw new Error("Expected absolute map realization paths.");
  const catalog = mapConfigDirectory(repoRoot);
  const prepare = createSwooperMapConfigSource(catalog);

  // One installation lease serves one request. Reserve it before writing and
  // consume each original object before yielding, even when the next step fails.
  let request: RunHandoff | undefined;

  return {
    async prepareSource(input) {
      const serialized = serializeSwooperMapConfig(input.canonicalConfig);
      const source = await prepare(
        serialized,
        input.intent === "current" ? input.startingCopy : "create"
      );
      if (
        input.intent === "create" &&
        MAP_CONFIG_CATALOG_IDS.some((id) => id === serialized.configId)
      ) {
        return { ...source, write: async () => "exists" as const };
      }
      return source;
    },
    async deployStable(revision) {
      installation.assertOwned();
      const { configs, assertFresh } = await readDeploymentCatalog(catalog, revision);
      const { files } = buildSwooperCatalogModFilePlan({ configs });
      const input = { modId: SWOOPER_PHYSICS_MOD_ID, files, assertFresh };
      installation.deployFiles(input);
      return { deployed: true };
    },
    async writeManifest(manifestInput, signal) {
      if (request) throw new Error("Run manifest already requested on this installation lease.");
      request = {};
      installation.assertOwned();
      const { read, ...reference } = await writeStudioRunGenerationManifest({
        manifestInput,
        workspaceRoot,
        signal,
      });
      Object.freeze(reference.correlation);
      request.input = { reference, read };
      return Object.freeze(reference);
    },
    async generate(reference, signal) {
      const bound = request;
      if (!bound?.input || bound.input.reference !== reference)
        throw new Error("Unknown or consumed Run manifest reference.");
      const { read } = bound.input;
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
      const plan = buildSwooperRunGeneratedModFilePlan(manifest);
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
      bound.output = { generated, files, check };
      return generated;
    },
    async deployTemporary(generated, signal, onPromotion) {
      if (!request?.output || request.output.generated !== generated)
        throw new Error("Run generation changed or already consumed.");
      const { files, check } = request.output;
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

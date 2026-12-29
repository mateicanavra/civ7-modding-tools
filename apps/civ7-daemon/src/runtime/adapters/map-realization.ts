import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, rm } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { Installation } from "@civ7/plugin-mods";
import {
  catalogInstallPlan,
  type RunCorrelation,
  runCorrelationForManifest,
  STUDIO_CATALOG_DIRECTORY,
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";
import {
  fileNameForConfigId,
  MAP_CONFIG_CATALOG_IDS,
  serializeSwooperMapConfig,
} from "@swooper/swooper-physics/authoring";
import { snapshotRunMod } from "./maps/fileEvidence.js";
import { producerEnvironment, runProducer, stageCatalog } from "./maps/producer.js";
import {
  readStudioRunGenerationManifest,
  studioRunWorkspacePaths,
  writeStudioRunGenerationManifest,
} from "./studio-run-files.js";
import { createSwooperMapConfigSource } from "./swooper-map-config-source.js";
import type { MapRealization } from "./target-ownership.js";

type Options = Readonly<{
  repoRoot: string;
  workspaceRoot: string;
  installation: Installation;
  env: NodeJS.ProcessEnv;
  run?: typeof runProducer;
}>;

async function verifiedTree(root: string, expected: RunCorrelation, signal: AbortSignal) {
  const tree = await snapshotRunMod(root, expected, signal);
  if (
    !tree.script?.matchesManifest ||
    tree.script.content.markers.some((marker) => !marker.present)
  ) {
    throw new Error("The map script does not identify the admitted request.");
  }
  return { ...tree, script: tree.script };
}

/** Bind the producer and all paths once. No request can select its repository or installation. */
export function createMapRealization({
  repoRoot,
  workspaceRoot,
  installation,
  env,
  run = runProducer,
}: Options): MapRealization {
  if (![repoRoot, workspaceRoot].every(isAbsolute))
    throw new Error("Expected absolute map realization paths.");
  const catalog = join(repoRoot, "packages/swooper-physics/src/maps/configs");
  const prepare = createSwooperMapConfigSource(catalog);
  const environment = producerEnvironment(env);

  async function checkManifest(expected: RunCorrelation) {
    const paths = studioRunWorkspacePaths(expected.requestId, { workspaceRoot });
    const manifest = await readStudioRunGenerationManifest(paths.generationManifestPath);
    if (!isDeepStrictEqual(runCorrelationForManifest(manifest), expected))
      throw new Error("Run generation input changed after admission.");
    return paths;
  }

  return {
    async prepareSource({ canonicalConfig, intent }) {
      const serialized = serializeSwooperMapConfig(canonicalConfig);
      const source = await prepare(serialized, intent);
      if (intent === "create" && MAP_CONFIG_CATALOG_IDS.some((id) => id === serialized.configId)) {
        return { ...source, write: async () => "exists" as const };
      }
      return source;
    },
    async deployStable(revision) {
      const input = join(catalog, fileNameForConfigId(revision.configId));
      async function assertSavedRevision() {
        if (
          (await realpath(catalog)) !== catalog ||
          !(await lstat(input)).isFile() ||
          createHash("sha256")
            .update(await readFile(input))
            .digest("hex") !== revision.sourceSha256
        ) {
          throw new Error("Saved map source no longer matches the requested revision.");
        }
      }
      await assertSavedRevision();
      await run(stageCatalog(repoRoot, environment, revision));
      const inputDir = join(repoRoot, "apps/swooper-physics-map-mod", STUDIO_CATALOG_DIRECTORY);
      const file = inputDir + ".json";
      if (!(await lstat(file)).isFile() || (await realpath(file)) !== file)
        throw new Error("Expected a regular catalog inventory in this checkout.");
      const plan = catalogInstallPlan(JSON.parse(await readFile(file, "utf8")), revision);
      await assertSavedRevision();
      installation.deploy({ inputDir, ...plan });
      return { deployed: true };
    },
    writeManifest(manifestInput, signal) {
      return writeStudioRunGenerationManifest({ manifestInput, workspaceRoot, signal });
    },
    async generate(reference, signal) {
      signal.throwIfAborted();
      const { correlation } = reference;
      const paths = await checkManifest(correlation);
      if (
        reference.path !== paths.generationManifestPath ||
        reference.generationManifestDigest !== correlation.generationManifestDigest ||
        reference.runArtifactId !== correlation.runArtifactId
      ) {
        throw new Error("Generation reference does not match its request workspace.");
      }
      const { generatedModRoot } = paths;
      signal.throwIfAborted();
      await mkdir(generatedModRoot, { mode: 0o700 });
      const identity = await lstat(generatedModRoot, { bigint: true });
      async function assertOwned() {
        const current = await lstat(generatedModRoot, { bigint: true });
        if (
          !current.isDirectory() ||
          current.dev !== identity.dev ||
          current.ino !== identity.ino
        ) {
          throw new Error("The generation output directory was replaced.");
        }
      }
      let tree;
      try {
        await run({
          cwd: repoRoot,
          args: [
            "nx",
            "run",
            "swooper-physics-mod:gen:run-manifest",
            "--",
            paths.generationManifestPath,
          ],
          env: { ...environment },
          signal,
        });
        await checkManifest(correlation);
        await assertOwned();
        tree = await verifiedTree(generatedModRoot, correlation, signal);
      } catch (cause) {
        await assertOwned();
        await rm(generatedModRoot, { recursive: true });
        throw cause;
      }
      let cleaned = false;
      return {
        correlation,
        generatedModRoot,
        generatedModDigest: tree.digest,
        generatedModFileCount: tree.fileCount,
        async cleanup() {
          if (cleaned) return;
          await assertOwned();
          if ((await snapshotRunMod(generatedModRoot, correlation)).digest !== tree.digest) {
            throw new Error("Cannot clean a replaced generation output.");
          }
          await rm(generatedModRoot, { recursive: true });
          cleaned = true;
        },
      };
    },
    async deployTemporary(generated, signal) {
      signal.throwIfAborted();
      const { correlation, generatedModDigest, generatedModFileCount } = generated;
      const { generatedModRoot } = await checkManifest(correlation);
      if (generatedModRoot !== generated.generatedModRoot)
        throw new Error("Unexpected generated mod root.");
      const staged = await verifiedTree(generatedModRoot, correlation, signal);
      if (staged.digest !== generatedModDigest || staged.fileCount !== generatedModFileCount)
        throw new Error("The generated mod changed before deployment.");
      signal.throwIfAborted();
      const { targetDir } = installation.deploy({
        inputDir: generatedModRoot,
        modId: STUDIO_RUN_MOD_ID,
        expectedFiles: staged.files,
      });
      const installed = await verifiedTree(targetDir, correlation, signal);
      if (installed.digest !== generatedModDigest || installed.fileCount !== generatedModFileCount)
        throw new Error("Installed run does not match the generated mod.");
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

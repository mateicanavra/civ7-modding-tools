#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assessCiv7SignedIntSeed } from "@civ7/map-policy/setup";
import { decodeBoundedJsonLogSeries } from "@civ7/mapgen-core/lib/log";
import {
  type RunInGameSavedSetupConfigRef,
  type RunInGameSetupOptionValue,
  validateRunInGameSetupConfig,
} from "@civ7/studio-run-workspace/launch-envelope";
import { catalogStagingDirectory } from "../../src/runtime/file-plan.js";

export type LiveVerificationArgs = {
  modsDir?: string;
  logFile?: string;
  mapScript?: string;
  studioDeploy?: boolean;
  mapSize?: string;
  mapSeed?: number;
  gameSeed?: number;
  playerCount?: number;
  savedConfig?: string;
  mutate: boolean;
  options: Record<string, RunInGameSetupOptionValue>;
  help: boolean;
};

const usage = `Usage:
  nx run swooper-physics-mod:verify:studio-run-in-game-live -- [flags]

  --map-script <script> --mods-dir <absolute-dir> [--studio-deploy]
  --log-file <saved-log> --seed <map-seed>

--map-script compares one installed script with the release in dist/mod.
--studio-deploy uses the standalone reference in dist/studio-deploy.
Interactive Save does not refresh that directory. To stage a saved revision,
set SWOOPER_STUDIO_DEPLOY_CONFIG_ID and SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256
then invoke nx run swooper-physics-mod:build:studio-deploy separately.
A match covers only the selected script's bytes. It cannot confirm a Save
or the rest of the catalog.

--log-file checks saved completion evidence for the supplied seed.
Live setup and launch are unqualified. --mutate refuses before any read or dispatch.`;

/** Stable filesystem identity used to compare a built map script with its deployed copy. */
export type MapScriptFileIdentity = Readonly<{
  path: string;
  sha256: string;
  sizeBytes: number;
  mtimeMs: number;
  mtimeIso: string;
}>;

/** Accepts only a complete digest-valid lifecycle completion carrying the requested map seed. */
export function hasMapgenCompletionForSeed(text: string, mapSeed: number): boolean {
  return decodeBoundedJsonLogSeries(text.split(/\r?\n/), "[mapgen-complete]").some(
    ({ payload }) =>
      payload !== null &&
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      (payload as Record<string, unknown>).seed === mapSeed
  );
}

/** Byte comparison for one Swooper script against an explicit build output. */
export type SwooperMapScriptDeploymentStage = Readonly<{
  name: "deployed-script-identity";
  ok: boolean;
  status: "not-swooper-map-script" | "matched" | "unresolved";
  mapScript: string;
  localPath?: string;
  deployedPath?: string;
  local?: MapScriptFileIdentity;
  deployed?: MapScriptFileIdentity;
  unresolvedLinks: ReadonlyArray<string>;
  recoveryHint?: string;
}>;

const SWOOPER_MAP_SCRIPT_PATTERN = /^\{swooper-maps\}\/maps\/([a-z0-9]+(?:-[a-z0-9]+)*\.js)$/;

/** Parses the live verifier CLI without coupling the independently authored seed authorities. */
export function parseStudioRunInGameLiveArgs(argv: readonly string[]): LiveVerificationArgs {
  const args: LiveVerificationArgs = {
    mutate: false,
    options: {},
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => {
      const next = argv[index + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(`Missing value for ${arg}`);
      }
      index += 1;
      return next;
    };

    switch (arg) {
      case "--help":
      case "-h":
        args.help = true;
        break;

      case "--mods-dir":
        args.modsDir = value();
        if (!isAbsolute(args.modsDir)) throw new Error("--mods-dir must be absolute.");
        break;
      case "--log-file":
        args.logFile = value();
        break;
      case "--map-script":
        args.mapScript = value();
        break;
      case "--studio-deploy":
        args.studioDeploy = true;
        break;
      case "--map-size":
        args.mapSize = value();
        break;
      case "--seed":
        args.mapSeed = parseSeed(value(), arg);
        break;
      case "--game-seed":
        args.gameSeed = parseSeed(value(), arg);
        break;
      case "--player-count":
        args.playerCount = parseInteger(value(), arg);
        break;
      case "--saved-config":
        args.savedConfig = value();
        break;
      case "--mutate":
        args.mutate = true;
        break;
      case "--option": {
        const raw = value();
        const separator = raw.indexOf("=");
        if (separator <= 0) {
          throw new Error(`Invalid --option value, expected Key=value: ${raw}`);
        }
        const key = raw.slice(0, separator);
        args.options[key] = parseOptionValue(raw.slice(separator + 1));
        break;
      }
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return args;
}

type LiveMutationArgs = LiveVerificationArgs &
  Required<Pick<LiveVerificationArgs, "mapScript" | "mapSize" | "mapSeed" | "gameSeed">>;

/** Admits the complete mutating CLI demand before any live Civ7 probe or mutation occurs. */
export function admitStudioRunInGameLiveMutationArgs(args: LiveVerificationArgs): LiveMutationArgs {
  if (
    !args.mutate ||
    !args.mapScript ||
    !args.mapSize ||
    args.mapSeed === undefined ||
    args.gameSeed === undefined
  ) {
    throw new Error("--mutate requires --map-script, --map-size, --seed, and --game-seed");
  }
  return {
    ...args,
    mapScript: args.mapScript,
    mapSize: args.mapSize,
    mapSeed: args.mapSeed,
    gameSeed: args.gameSeed,
  };
}

/** Validate the authored setup without manufacturing a lifecycle or player selection. */
export function buildStudioRunInGameLiveStartInput(
  args: LiveMutationArgs,
  savedConfig?: RunInGameSavedSetupConfigRef
) {
  const setup = validateRunInGameSetupConfig({
    mapScript: args.mapScript,
    ...(savedConfig
      ? {
          savedConfig: {
            id: savedConfig.id,
            displayName: savedConfig.displayName,
            fileName: savedConfig.fileName,
          },
        }
      : {}),
    gameOptions: args.options,
    mapOptions: {},
    playerOptions: [],
  });
  if (!setup.ok) throw new Error(setup.message);
  return {
    seed: args.mapSeed,
    gameSeed: args.gameSeed,
    worldSettings: {
      mapSize: args.mapSize,
      ...(args.playerCount === undefined ? {} : { playerCount: args.playerCount }),
    },
    setupConfig: setup.value,
  };
}

function parseInteger(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new Error(`${label} must be an integer: ${value}`);
  }
  return parsed;
}

function parseSeed(value: string, label: string): number {
  const parsed = Number(value);
  const admitted = assessCiv7SignedIntSeed(parsed);
  if (!admitted.ok) {
    throw new Error(
      `${label} must be an integer from ${admitted.min} to ${admitted.max}: ${value}`
    );
  }
  return admitted.value;
}

function parseOptionValue(value: string): RunInGameSetupOptionValue {
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^-?\d+$/.test(value)) return Number(value);
  return value;
}

/** Resolve source and deployed paths only for Swooper-owned map script identifiers. */
export function resolveSwooperMapScriptPaths(args: {
  mapScript: string;
  modsDir: string;
  studioDeploy?: boolean;
}):
  | Readonly<{
      localPath: string;
      deployedPath: string;
    }>
  | undefined {
  const match = SWOOPER_MAP_SCRIPT_PATTERN.exec(args.mapScript);
  if (!match) return undefined;
  const fileName = match[1]!;
  return {
    localPath: resolve(
      fileURLToPath(new URL("../../", import.meta.url)),
      catalogStagingDirectory(args.studioDeploy === true),
      "maps",
      fileName
    ),
    deployedPath: resolve(args.modsDir, "mod-swooper-maps/maps", fileName),
  };
}

/** Compare the current built script with its installed copy without assuming an implementation. */
export function buildSwooperMapScriptDeploymentStage(args: {
  mapScript: string;
  studioDeploy?: boolean;
  localPath?: string;
  deployedPath?: string;
  local?: MapScriptFileIdentity;
  deployed?: MapScriptFileIdentity;
}): SwooperMapScriptDeploymentStage {
  if (!args.localPath || !args.deployedPath) {
    return {
      name: "deployed-script-identity",
      ok: true,
      status: "not-swooper-map-script",
      mapScript: args.mapScript,
      unresolvedLinks: [],
    };
  }

  const unresolvedLinks: string[] = [];
  if (!args.local) unresolvedLinks.push("local-mod-script.missing");
  if (!args.deployed) unresolvedLinks.push("deployed-mod-script.missing");
  if (args.local && args.deployed && args.local.sha256 !== args.deployed.sha256) {
    unresolvedLinks.push("deployed-mod-script.hash-mismatch");
  }

  const ok = unresolvedLinks.length === 0;
  return {
    name: "deployed-script-identity",
    ok,
    status: ok ? "matched" : "unresolved",
    mapScript: args.mapScript,
    localPath: args.localPath,
    deployedPath: args.deployedPath,
    ...(args.local ? { local: args.local } : {}),
    ...(args.deployed ? { deployed: args.deployed } : {}),
    unresolvedLinks,
    ...(ok
      ? {}
      : {
          recoveryHint: args.studioDeploy
            ? "Check the Mods directory and the standalone reference. Stage the intended revision with nx run swooper-physics-mod:build:studio-deploy."
            : "Build and deploy the current Swooper Maps bundle before live verification: nx run swooper-physics-mod:deploy",
        }),
  };
}

async function checkSwooperMapScriptDeployment(args: {
  modsDir: string;
  mapScript: string;
  studioDeploy?: boolean;
}): Promise<SwooperMapScriptDeploymentStage> {
  const paths = resolveSwooperMapScriptPaths({
    mapScript: args.mapScript,
    modsDir: args.modsDir,
    studioDeploy: args.studioDeploy,
  });
  if (!paths) {
    return buildSwooperMapScriptDeploymentStage({ mapScript: args.mapScript });
  }

  const [local, deployed] = await Promise.all([
    fileIdentity(paths.localPath),
    fileIdentity(paths.deployedPath),
  ]);

  return buildSwooperMapScriptDeploymentStage({
    mapScript: args.mapScript,
    studioDeploy: args.studioDeploy,
    ...paths,
    ...(local ? { local } : {}),
    ...(deployed ? { deployed } : {}),
  });
}

async function fileIdentity(path: string): Promise<MapScriptFileIdentity | undefined> {
  try {
    const [metadata, bytes] = await Promise.all([stat(path), readFile(path)]);
    return {
      path,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      sizeBytes: metadata.size,
      mtimeMs: metadata.mtimeMs,
      mtimeIso: metadata.mtime.toISOString(),
    };
  } catch {
    return undefined;
  }
}

/** A saved script or log can contradict a launch, but neither proves a live session. */
export async function verifyStudioRun(args: LiveVerificationArgs) {
  const stages: unknown[] = [];
  const blocked = (failureStage: string) => ({
    ok: false,
    mutationAttempted: false,
    stages,
    failureStage,
  });
  if (args.mutate) {
    const requested = admitStudioRunInGameLiveMutationArgs(args);
    if (!requested.savedConfig) buildStudioRunInGameLiveStartInput(requested);
    return blocked("controller.single-player-launch-unqualified");
  }
  if (args.mapScript) {
    if (!args.modsDir) throw new Error("--map-script requires an explicit --mods-dir.");
    const stage = await checkSwooperMapScriptDeployment({
      mapScript: args.mapScript,
      modsDir: args.modsDir,
      studioDeploy: args.studioDeploy,
    });
    stages.push({
      name: stage.name,
      ...(stage.status === "not-swooper-map-script"
        ? {}
        : {
            scope: "selected-script",
            mapScript: stage.mapScript,
            reference: args.studioDeploy ? "build:studio-deploy" : "build",
          }),
      ok: stage.ok,
      status: stage.status,
      unresolvedLinks: stage.unresolvedLinks,
      ...(args.studioDeploy && stage.recoveryHint ? { recoveryHint: stage.recoveryHint } : {}),
    });
    if (!stage.ok) return blocked(stage.name);
  }
  if (args.logFile) {
    if (args.mapSeed === undefined) throw new Error("--log-file requires --seed.");
    const ok = hasMapgenCompletionForSeed(await readFile(args.logFile, "utf8"), args.mapSeed);
    stages.push({ name: "saved-log-completion", ok });
    if (!ok) return blocked("saved-log-completion");
  }
  return blocked("controller.setup-observation-unqualified");
}

if (import.meta.main) {
  try {
    const args = parseStudioRunInGameLiveArgs(process.argv.slice(2));
    if (args.help) console.log(usage);
    else {
      console.log(JSON.stringify(await verifyStudioRun(args), null, 2));
      process.exitCode = 2;
    }
  } catch {
    console.error(
      JSON.stringify({
        ok: false,
        mutationAttempted: false,
        failureStage: "invalid-input-or-unreadable-evidence",
      })
    );
    process.exitCode = 1;
  }
}

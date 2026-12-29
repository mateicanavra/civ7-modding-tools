import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { MapRealization } from "../target-ownership.js";

export type ProducerInvocation = Readonly<{
  cwd: string;
  args: readonly string[];
  env: NodeJS.ProcessEnv;
  signal?: AbortSignal;
}>;

const execute = promisify(execFile);

/** Build and stage the selected revision. Installation stays in the process holding the claim. */
export async function runProducer({ cwd, args, env, signal }: ProducerInvocation): Promise<void> {
  await execute("bun", [...args], {
    cwd,
    env,
    signal,
    timeout: 120_000,
    maxBuffer: 16 * 1024 * 1024,
  });
}

/** Pass the build tools and locale through without forwarding the daemon's credentials. */
export function producerEnvironment(env: NodeJS.ProcessEnv) {
  const keys = [
    "PATH",
    "HOME",
    "USER",
    "SHELL",
    "TMPDIR",
    "TMP",
    "TEMP",
    "LANG",
    "LC_ALL",
    "BUN_INSTALL",
    "BUN_INSTALL_CACHE_DIR",
  ];
  return {
    ...Object.fromEntries(keys.flatMap((key) => (env[key] === undefined ? [] : [[key, env[key]]]))),
    // These local builds must finish with the request and never connect to Nx Cloud.
    NX_DAEMON: "false",
    NX_NO_CLOUD: "true",
  };
}

/** Bind the deploy target to the exact saved bytes, not just a mutable configuration ID. */
export function stageCatalog(
  cwd: string,
  env: NodeJS.ProcessEnv,
  revision: Parameters<MapRealization["deployStable"]>[0]
): ProducerInvocation {
  return {
    cwd,
    args: ["run", "nx", "run", "swooper-physics-mod:build:studio-deploy", "--outputStyle=static"],
    env: {
      ...env,
      SWOOPER_STUDIO_DEPLOY_CONFIG_ID: revision.configId,
      SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256: revision.sourceSha256,
    },
  };
}

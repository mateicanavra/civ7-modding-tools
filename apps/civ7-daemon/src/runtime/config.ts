import { randomUUID } from "node:crypto";
import { homedir, userInfo } from "node:os";
import { isAbsolute, join } from "node:path";

export type DaemonConfig = Readonly<{
  repoRoot: string;
  coordinationRoot: string;
  modsDirectory?: string;
  savedConfigsRoot?: string;
  appResourcesRoot?: string;
  token: string;
  port: number;
  tunerPort: number;
  tracePort?: number;
}>;

function absolute(value: string | undefined, name: string) {
  if (!value || !isAbsolute(value)) throw new Error(name + " must be an absolute path.");
  return value;
}

/** Parse process settings once. No client can choose a checkout, deployment path or socket. */
export function daemonConfig(repoRoot: string, env: NodeJS.ProcessEnv, port = 5174): DaemonConfig {
  const endpoint = "http://127.0.0.1:" + port + "/rpc";
  if (env.CIV7_LOCAL_API_URL !== undefined && env.CIV7_LOCAL_API_URL !== endpoint) {
    throw new Error(
      "CIV7_LOCAL_API_URL must identify the single Civ 7 listener at " + endpoint + "."
    );
  }
  const token = env.CIV7_LOCAL_API_TOKEN;
  if (!token || !/^[!-~]+$/.test(token))
    throw new Error("A nonempty CIV7_LOCAL_API_TOKEN is required.");
  if (
    [env.CIV7_TUNER_HOST, env.CIV7_TUNER_HOSTS].some(
      (value) => value !== undefined && value !== "127.0.0.1"
    )
  ) {
    throw new Error("Only a loopback Tuner is supported.");
  }
  const defaultTunerPort = 4318;
  const tunerPort = env.CIV7_TUNER_PORT ?? String(defaultTunerPort);
  if (
    !/^\d+$/.test(tunerPort) ||
    Number(tunerPort) < 1 ||
    Number(tunerPort) > 65535 ||
    Number(tunerPort) === port
  ) {
    throw new Error("CIV7_TUNER_PORT must identify a separate valid port.");
  }
  const tracePort = env.CIV7_OTLP_TRACE_PORT;
  const trace = tracePort && /^\d+$/.test(tracePort) ? Number(tracePort) : 0;
  const reserved = [port, defaultTunerPort, Number(tunerPort)];
  return {
    ...(trace > 0 && trace <= 65535 && !reserved.includes(trace) ? { tracePort: trace } : {}),
    repoRoot: absolute(repoRoot, "Source root"),
    // A different launcher HOME must not hide the previous daemon's receipts.
    coordinationRoot: join(absolute(userInfo().homedir, "Account home"), ".local", "state", "civ7"),
    ...(env.CIV7_MODS_DIR !== undefined
      ? { modsDirectory: absolute(env.CIV7_MODS_DIR, "CIV7_MODS_DIR") }
      : {}),
    ...(env.CIV7_SAVED_CONFIGS_DIR !== undefined
      ? { savedConfigsRoot: absolute(env.CIV7_SAVED_CONFIGS_DIR, "CIV7_SAVED_CONFIGS_DIR") }
      : {}),
    ...(env.CIV7_APP_RESOURCES_DIR !== undefined
      ? { appResourcesRoot: absolute(env.CIV7_APP_RESOURCES_DIR, "CIV7_APP_RESOURCES_DIR") }
      : {}),
    token,
    port,
    tunerPort: Number(tunerPort),
  };
}

/** Only the local Studio host selects the installed macOS authoring defaults. */
export function studioConfig(
  repoRoot: string,
  env: NodeJS.ProcessEnv,
  home = process.platform === "darwin" ? homedir() : undefined
) {
  const profile = home && join(home, "Library", "Application Support", "Civilization VII");
  const port = Number(env.CIV7_STUDIO_API_PORT ?? 5174);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("CIV7_STUDIO_API_PORT must be a valid loopback port.");
  return daemonConfig(
    repoRoot,
    {
      ...env,
      CIV7_MODS_DIR: env.CIV7_MODS_DIR ?? (profile && join(profile, "Mods")),
      CIV7_SAVED_CONFIGS_DIR:
        env.CIV7_SAVED_CONFIGS_DIR ?? (profile && join(profile, "Saves", "Single")),
      CIV7_LOCAL_API_TOKEN: randomUUID(),
    },
    port
  );
}

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { DaemonConfig } from "../../src/runtime/config.js";

const launcher = fileURLToPath(new URL("../../../cli/bin/run.js", import.meta.url));
const execute = promisify(execFile);

export async function invokeCli(
  config: Pick<DaemonConfig, "repoRoot" | "tunerPort" | "token">,
  origin: string,
  args: string[],
  expectedCode: number
) {
  const options = {
    cwd: config.repoRoot,
    timeout: 20000,
    env: {
      PATH: process.env.PATH,
      HOME: config.repoRoot,
      OCLIF_SKIP_NEW_VERSION_CHECK: "true",
      CIV7_TUNER_PORT: String(config.tunerPort),
      CIV7_LOCAL_API_URL: origin + "/rpc",
      CIV7_LOCAL_API_TOKEN: config.token,
    },
  };
  const result = await execute(
    "bun",
    ["--no-env-file", launcher, "game", ...args, "--json"],
    options
  ).then(
    ({ stdout }) => ({ code: 0, stdout }),
    (error: Error & { code: number; stdout: string }) => ({
      code: error.code,
      stdout: error.stdout,
    })
  );
  assert.equal(result.code, expectedCode);
  assert(!result.stdout.includes(config.token));
  return JSON.parse(result.stdout);
}

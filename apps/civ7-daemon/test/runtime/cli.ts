import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, symlink } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Civ7LocalClient } from "@civ7/local-api/client";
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

// Discovery follows the physical binary, so only dependencies can point at the real checkout.
export async function isolatedCli(root: string, env: NodeJS.ProcessEnv) {
  assert(env.STUDIO_DEV_PORT && env.CIV7_MODS_DIR && env.CIV7_SAVED_CONFIGS_DIR);
  assert.equal(env.CIV7_LOCAL_API_TOKEN, undefined);
  assert.equal(env.CIV7_LOCAL_API_URL, undefined);
  const source = fileURLToPath(new URL("../../../cli/", import.meta.url));
  const app = join(root, "apps/cli");
  const home = join(root, "home");
  await mkdir(home, { recursive: true });
  await mkdir(app, { recursive: true });
  for (const part of ["bin", "dist", "package.json", "oclif.manifest.json"]) {
    await cp(join(source, part), join(app, part), { recursive: true });
  }
  await symlink(join(source, "node_modules"), join(app, "node_modules"), "dir");

  async function read(code: number, override: NodeJS.ProcessEnv = {}) {
    const args = [
      "--no-env-file",
      join(app, "bin/run.js"),
      "game",
      "operations",
      "current",
      "--json",
    ];
    const result = await execute("bun", args, {
      cwd: home,
      timeout: 20000,
      env: {
        PATH: process.env.PATH,
        HOME: home,
        TMPDIR: home,
        OCLIF_SKIP_NEW_VERSION_CHECK: "true",
        ...env,
        ...override,
      },
    }).then(
      (output) => ({ ...output, code: 0 }),
      (error: Error & { code: number; stdout: string; stderr: string }) => error
    );
    assert.equal(result.code, code);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /^[^\r\n]+\n$/);
    const response = JSON.parse(result.stdout);
    assert.equal(response.ok, code === 0);
    if (code !== 0) {
      assert.match(response.error, /Cannot read shared operations/);
      assert(!("result" in response));
      assert(!result.stdout.includes("wrong-fixture-token"));
    }
    return response.result;
  }

  return {
    current(): ReturnType<Civ7LocalClient["operations"]["current"]> {
      return read(0);
    },
    async verifyDisconnected() {
      await read(1);
    },
    async verifyIsolation() {
      await read(1, { CIV7_MODS_DIR: home });
      const url = "http://127.0.0.1:" + env.STUDIO_DEV_PORT + "/rpc";
      await read(1, { CIV7_LOCAL_API_URL: url });
      await read(1, { CIV7_LOCAL_API_URL: url, CIV7_LOCAL_API_TOKEN: "wrong-fixture-token" });
    },
  };
}

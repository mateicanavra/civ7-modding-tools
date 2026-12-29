import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { startDaemon } from "../../server.js";
import { type DaemonConfig, daemonConfig } from "../../src/runtime/config.js";

/** Exercise a real competing process on the first daemon's isolated fixture port. */
export async function expectBusy(config: DaemonConfig) {
  await promisify(execFile)(process.execPath, ["--no-env-file", fileURLToPath(import.meta.url)], {
    cwd: config.repoRoot,
    env: {
      HOME: config.repoRoot,
      CIV7_LOCAL_API_TOKEN: config.token,
      CIV7_MODS_DIR: config.modsDirectory,
      TEST_LISTENER: String(config.port),
      TEST_TUNER_PORT: String(config.tunerPort),
      TEST_COORDINATION_ROOT: config.coordinationRoot,
    },
    timeout: 15000,
  });
}

if (import.meta.main) {
  const root = process.cwd();
  const coordinationRoot = process.env.TEST_COORDINATION_ROOT;
  assert(coordinationRoot && homedir() === root);
  const config = daemonConfig(root, process.env);
  assert.notEqual(homedir(), userInfo().homedir);
  assert(config.coordinationRoot === join(userInfo().homedir, ".local", "state", "civ7"));
  assert.equal(config.port, 5174);
  assert.throws(
    () => daemonConfig(root, { ...process.env, CIV7_LOCAL_API_URL: "http://127.0.0.1:5175/rpc" }),
    /single Civ 7 listener/
  );
  const port = Number(process.env.TEST_LISTENER);
  assert(Number.isInteger(port) && port > 0);
  await assert.rejects(async () => {
    const duplicate = await startDaemon({
      ...config,
      coordinationRoot,
      port,
      tunerPort: Number(process.env.TEST_TUNER_PORT),
    });
    await duplicate.stop();
  }, /EADDRINUSE|port .*in use/i);
}

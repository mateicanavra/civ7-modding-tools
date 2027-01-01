import { randomUUID } from "node:crypto";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  connectStudio,
  findStudio,
  publishStudio,
  studioTarget,
} from "@civ7/local-api/studio-host";
import { expect, it, type TestContext } from "vitest";

function scope({ onTestFinished }: TestContext) {
  const scratch = fileURLToPath(new URL("../../../../.scratch/", import.meta.url));
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, "s-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const mods = join(root, "Mods");
  mkdirSync(mods);
  const env = {
    CIV7_MODS_DIR: mods,
    CIV7_SAVED_CONFIGS_DIR: root,
    STUDIO_DEV_PORT: "33100",
    CIV7_TUNER_PORT: "33102",
  };
  return { root, mods, env, target: studioTarget(root, env) };
}

it("binds one private socket to the physical checkout, selected roots and listeners", async (context) => {
  const { root, env, mods, target } = scope(context);
  expect(target.url).toBe(target.editor + "/rpc");
  expect(() => studioTarget(root, { ...env, CIV7_STUDIO_API_PORT: "33402" })).toThrow("one port");
  expect(await findStudio(target)).toBeUndefined();
  const credentials = { token: randomUUID(), serverInstanceId: randomUUID() };
  let ready: typeof credentials | undefined;
  const close = await publishStudio(target, () => ready);
  try {
    await expect(findStudio(target)).rejects.toThrow("still starting");
    ready = credentials;
    expect(lstatSync(target.socket).isSocket()).toBe(true);
    expect(readdirSync(target.directory)).toEqual(["rpc"]);
    await expect(publishStudio(target, credentials)).rejects.toMatchObject({
      code: "EADDRINUSE",
    });
    expect(await findStudio(target)).toMatchObject(credentials);
    const alias = join(root, "Alias");
    symlinkSync(mods, alias);
    expect(studioTarget(root, { ...env, CIV7_MODS_DIR: alias }).key).toBe(target.key);
    for (const change of [
      { STUDIO_DEV_PORT: "33401" },
      { CIV7_TUNER_PORT: "33403" },
      { CIV7_SAVED_CONFIGS_DIR: mods },
      { CIV7_MODS_DIR: root },
    ]) {
      await expect(findStudio(studioTarget(root, { ...env, ...change }))).rejects.toThrow(
        "different"
      );
    }
    renameSync(mods, join(root, "retired"));
    await expect(findStudio(studioTarget(root, env))).rejects.toThrow("different");
    mkdirSync(mods);
    await expect(findStudio(studioTarget(root, env))).rejects.toThrow("different");
  } finally {
    close();
  }
  expect(await findStudio(target)).toBeUndefined();
});

it("refuses a foreign path, readable directory, ordinary file or overlapping ports", async (context) => {
  const { root, target, env } = scope(context);
  expect(() => studioTarget(root, { ...env, STUDIO_DEV_PORT: env.CIV7_TUNER_PORT })).toThrow(
    "distinct"
  );
  mkdirSync(target.directory, { recursive: true });
  chmodSync(target.directory, 0o755);
  await expect(findStudio(target)).rejects.toThrow("private");
  chmodSync(target.directory, 0o700);
  writeFileSync(target.socket, "not a socket");
  await expect(findStudio(target)).rejects.toThrow("Invalid Studio socket");
  rmSync(target.directory, { recursive: true });
  symlinkSync(root, target.directory);
  await expect(findStudio(target)).rejects.toThrow("private");
});

it.for(["redirect", "standalone", "cached"])(
  "refuses a %s document before authenticating with a listener",
  async (mode, context) => {
    const { root, env } = scope(context);
    const requests: unknown[] = [];
    const listener = createServer((req, res) => {
      requests.push([req.method, req.url, req.headers.origin, req.headers.authorization]);
      if (mode === "redirect") {
        res.writeHead(307, { location: "/redirect" }).end();
        return;
      }
      res.writeHead(200, {
        "content-type": "text/html",
        "cache-control": mode === "cached" ? "public" : "private, no-store",
      });
      res.end(
        mode === "standalone"
          ? "<head></head>"
          : '<meta name="civ7-studio-rpc" content="/rpc" data-authoring>'
      );
    });
    await new Promise<void>((resolve, reject) => {
      listener.once("error", reject);
      listener.listen(0, "127.0.0.1", resolve);
    });
    try {
      const address = listener.address();
      if (!address || typeof address === "string") throw new Error("Expected loopback port.");
      const target = studioTarget(root, { ...env, STUDIO_DEV_PORT: String(address.port) });
      const pair = {
        key: target.key,
        token: randomUUID(),
        serverInstanceId: randomUUID(),
      };
      await expect(connectStudio(target, pair, true)).rejects.toThrow("incompatible");
      expect(requests).toEqual([["GET", "/", undefined, undefined]]);
    } finally {
      listener.close();
    }
  }
);

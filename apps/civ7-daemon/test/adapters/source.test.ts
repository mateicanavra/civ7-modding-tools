import { createHash, randomUUID } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import { STUDIO_CATALOG_DIRECTORY, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { serializeMapConfigEnvelope } from "@swooper/mapgen-config";
import { serializeSwooperMapConfig } from "@swooper/swooper-physics/authoring";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { describe, expect, it, onTestFinished } from "vitest";
import { createMapRealization } from "../../src/runtime/adapters/map-realization.js";
import type { ProducerInvocation } from "../../src/runtime/adapters/maps/producer.js";
import { createSwooperMapConfigSource } from "../../src/runtime/adapters/swooper-map-config-source.js";

const catalog = "packages/swooper-physics/src/maps/configs";

type Drift =
  "edited during build" | "wrong revision" | "wrong ID" | "changed" | "extra" | "linked inventory";

async function saveFixture(id = `test-${randomUUID()}`, drift?: Drift) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "studio-save-")));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, catalog);
  await mkdir(directory, { recursive: true });
  const canonicalConfig = serializeMapConfigEnvelope({ ...standardMapConfigs[0], id });
  const filename = `${id}.config.json`;
  const target = join(directory, filename);

  const calls: ProducerInvocation[] = [];
  const modsDirectory = join(root, "Mods");
  const installation = tryAcquireInstallation(modsDirectory);
  if (!installation) throw new Error("Missing fixture installation.");
  onTestFinished(installation.release);
  const installed = join(modsDirectory, SWOOPER_PHYSICS_MOD_ID);
  const bytes = serializeSwooperMapConfig(canonicalConfig).content;
  const ports = createMapRealization({
    repoRoot: root,
    workspaceRoot: join(root, "workspace"),
    installation,
    env: {
      NX_DAEMON: "true",
      NX_NO_CLOUD: "false",
      NX_CLOUD_ACCESS_TOKEN: "private",
      NX_WORKSPACE_ROOT_PATH: "foreign",
      SWOOPER_STUDIO_RUN_ID: "foreign",
      SWOOPER_INCLUDE_STUDIO_CURRENT: "1",
      SWOOPER_STUDIO_DEPLOY_MODS_DIR: "other",
      SWOOPER_STUDIO_DEPLOY_CONFIG_ID: "old",
      SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256: "old",
      PATH: "preserved",
    },
    async run(input) {
      calls.push(input);
      if (drift === "edited during build") await writeFile(target, "concurrent");
      expect(tryAcquireInstallation(modsDirectory)).toBeUndefined();
      const stage = join(root, "apps/swooper-physics-map-mod", STUDIO_CATALOG_DIRECTORY);
      await mkdir(join(stage, "maps"), { recursive: true });
      const path = `maps/${id}.js`;
      await writeFile(join(stage, path), drift === "changed" ? "changed" : "built");
      if (drift === "extra") await writeFile(join(stage, "extra.modinfo"), "stale");
      const inventory = JSON.stringify({
        mode: "studio",
        saved: {
          configId: drift === "wrong ID" ? "other" : id,
          sourceSha256:
            drift === "wrong revision"
              ? "0".repeat(64)
              : createHash("sha256").update(bytes).digest("hex"),
        },
        files: [{ path, sha256: createHash("sha256").update("built").digest("hex") }],
      });
      if (drift === "linked inventory") {
        await writeFile(join(root, "outside.json"), inventory);
        await symlink(join(root, "outside.json"), stage + ".json");
      } else await writeFile(stage + ".json", inventory);
    },
  });
  return {
    root,
    directory,
    target,
    canonicalConfig,
    filename,
    ports,
    modsDirectory,
    installed,
    calls,
    expected: { bytes },
  };
}
describe("authored map configuration", () => {
  it("stages only the saved revision and installs under the held claim, without run overrides", async () => {
    const f = await saveFixture();
    const write = await f.ports.prepareSource({
      canonicalConfig: f.canonicalConfig,
      intent: "current",
    });
    expect(await write.write()).toBe("written");
    const bytes = await readFile(f.target);
    const sourceSha256 = createHash("sha256").update(bytes).digest("hex");
    expect(write.sourceSha256).toBe(sourceSha256);
    await expect(f.ports.deployStable({ ...write, sourceSha256: "0".repeat(64) })).rejects.toThrow(
      "revision"
    );
    expect(f.calls).toEqual([]);
    await expect(f.ports.deployStable(write)).resolves.toEqual({ deployed: true });
    expect(await readFile(join(f.installed, "maps", `${write.configId}.js`), "utf8")).toBe("built");
    expect(tryAcquireInstallation(f.modsDirectory)).toBeUndefined();
    expect(f.calls).toEqual([
      {
        cwd: f.root,
        args: [
          "run",
          "nx",
          "run",
          "swooper-physics-mod:build:studio-deploy",
          "--outputStyle=static",
        ],
        env: {
          NX_DAEMON: "false",
          NX_NO_CLOUD: "true",
          SWOOPER_STUDIO_DEPLOY_CONFIG_ID: write.configId,
          SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256: sourceSha256,
          PATH: "preserved",
        },
      },
    ]);
  });
  it("preserves the previous install and a competing source edit made during build", async () => {
    const f = await saveFixture("fixture", "edited during build");
    await mkdir(f.installed);
    const previous = join(f.installed, "previous");
    await writeFile(previous, "original");
    const source = await f.ports.prepareSource({
      canonicalConfig: f.canonicalConfig,
      intent: "current",
    });
    expect(await source.write()).toBe("written");
    await expect(f.ports.deployStable(source)).rejects.toThrow("requested revision");
    expect(f.calls).toHaveLength(1);
    expect(await readdir(f.installed)).toEqual(["previous"]);
    expect(await readFile(previous, "utf8")).toBe("original");
    await expect(source.rollback()).rejects.toThrow("changed during Save & Deploy");
    expect(await readFile(f.target, "utf8")).toBe("concurrent");
  });
  it.each([
    ["wrong revision", /requested deployment/],
    ["wrong ID", /requested deployment/],
    ["changed", /expected files/],
    ["extra", /expected files/],
    ["linked inventory", /regular catalog inventory/],
  ] as const)("preserves the prior install on catalog drift: %s", async (drift, reason) => {
    const f = await saveFixture("fixture", drift);
    await mkdir(f.installed);
    const previous = join(f.installed, "previous");
    await writeFile(previous, "original");
    const source = await f.ports.prepareSource({
      canonicalConfig: f.canonicalConfig,
      intent: "current",
    });
    expect(await source.write()).toBe("written");
    await expect(f.ports.deployStable(source)).rejects.toThrow(reason);
    expect(f.calls).toHaveLength(1);
    expect(await readdir(f.installed)).toEqual(["previous"]);
    expect(await readFile(previous, "utf8")).toBe("original");
    expect(await source.rollback()).toEqual({ deleted: true });
    expect(tryAcquireInstallation(f.modsDirectory)).toBeUndefined();
  });
  it.each(["create", "current"] as const)(
    "rolls back newly written %s bytes only",
    async (intent) => {
      const f = await saveFixture();
      const source = await f.ports.prepareSource({ canonicalConfig: f.canonicalConfig, intent });
      expect(await source.write()).toBe("written");
      await writeFile(join(f.directory, "other"), "keep");
      expect(await source.rollback()).toEqual({ deleted: true });
      expect(await readdir(f.directory)).toEqual(["other"]);
    }
  );
  it("restores non-UTF8 preimage and permissions", async () => {
    const f = await saveFixture();
    const previous = Buffer.from([0xff, 0, 0x0d, 0x0a]);
    await writeFile(f.target, previous);
    await chmod(f.target, 0o600);
    const source = await f.ports.prepareSource({
      canonicalConfig: f.canonicalConfig,
      intent: "current",
    });
    await source.write();
    expect(await source.rollback()).toEqual({ restored: true });
    expect(await readFile(f.target)).toEqual(previous);
    expect((await stat(f.target)).mode & 0o777).toBe(0o600);
  });
  it.each(["shipped", "missing shipped", "custom"])(
    "refuses replacement on create: %s",
    async (kind) => {
      const f = await saveFixture(kind === "custom" ? "my-map" : "swooper-earthlike");
      if (kind !== "missing shipped") await writeFile(f.target, "original");
      const source = await f.ports.prepareSource({
        canonicalConfig: f.canonicalConfig,
        intent: "create",
      });
      expect(await source.write()).toBe("exists");
      expect(await source.rollback()).toEqual({});
      if (kind !== "missing shipped") expect(await readFile(f.target, "utf8")).toBe("original");
      else expect(await readdir(f.directory)).toEqual([]);
    }
  );
  it("allows only one creator and never removes a competing replacement, even with identical bytes", async () => {
    const f = await saveFixture();
    const prepare = createSwooperMapConfigSource(f.directory);
    const payload = serializeSwooperMapConfig(f.canonicalConfig);
    const writes = [await prepare(payload, "create"), await prepare(payload, "create")] as const;
    const results = await Promise.all(writes.map((source) => source.write()));
    expect([...results].sort()).toEqual(["exists", "written"]);
    const [winner, loser] = results[0] === "written" ? writes : ([writes[1], writes[0]] as const);
    expect(await loser.rollback()).toEqual({});
    expect(await readFile(f.target, "utf8")).toBe(f.expected.bytes);
    const replacement = join(f.directory, "later");
    await writeFile(replacement, f.expected.bytes);
    await rename(replacement, f.target);
    await expect(winner.rollback()).rejects.toThrow("changed during Save & Deploy");
    expect(await readFile(f.target, "utf8")).toBe(f.expected.bytes);
    expect(await readdir(f.directory)).toEqual([f.filename]);
  });

  it("leaves a competing edit alone when the source changes after preparation", async () => {
    const f = await saveFixture();
    await writeFile(f.target, "original");
    const prepare = createSwooperMapConfigSource(f.directory);
    const transaction = await prepare(serializeSwooperMapConfig(f.canonicalConfig), "current");
    await writeFile(f.target, "concurrent");
    await expect(transaction.write()).rejects.toThrow("changed during Save & Deploy");
    await expect(transaction.rollback()).resolves.toEqual({});
    expect(await readFile(f.target, "utf8")).toBe("concurrent");
    expect(await readdir(f.directory)).toEqual([f.filename]);
  });

  it("does not create a missing catalog", async () => {
    const f = await saveFixture();
    await rm(f.directory, { recursive: true });
    await expect(
      f.ports.prepareSource({ canonicalConfig: f.canonicalConfig, intent: "current" })
    ).rejects.toThrow();
    await expect(stat(f.directory)).rejects.toMatchObject({ code: "ENOENT" });
  });
  it.each(["file", "directory"])("never follows a redirected %s", async (kind) => {
    const f = await saveFixture();
    const other = join(f.root, "other");
    await mkdir(other);
    const outside = join(other, f.filename);
    await writeFile(outside, "not the catalog");
    if (kind === "file") {
      await symlink(outside, f.target);
    } else {
      await rm(f.directory, { recursive: true });
      await symlink(other, f.directory);
    }
    await expect(
      f.ports.prepareSource({ canonicalConfig: f.canonicalConfig, intent: "current" })
    ).rejects.toThrow();
    expect(await readFile(outside, "utf8")).toBe("not the catalog");
  });
});

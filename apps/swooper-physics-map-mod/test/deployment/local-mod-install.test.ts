import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import {
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import { stageCatalog } from "../../src/build.js";
import { installLocalSwooperPhysicsMod } from "../../src/runtime/adapters/local-mod-install.js";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("Swooper Physics local mod installation", () => {
  test.each([false, true])(
    "standalone deployment honors a held claim (Studio: %s)",
    async (studio) => {
      const root = mkdtempSync(join(tmpdir(), "swooper-standalone-"));
      roots.push(root);
      const modsDir = join(root, "Mods");
      const inputDir = join(root, studio ? "dist/studio-deploy" : "dist/mod");
      const saved = studio ? { configId: "archipelago", sourceSha256: "a".repeat(64) } : null;
      await stageCatalog(
        root,
        { files: [{ relativePath: "mod.xml", content: "new" }], exclusiveSets: [] },
        studio,
        saved
      );
      const owner = tryAcquireInstallation(modsDir);
      if (!owner) throw new Error("Missing installation claim.");
      const install = () => installLocalSwooperPhysicsMod({ inputDir, modsDir, saved });
      expect(install).toThrow(/Another operation owns/);
      expect(existsSync(join(modsDir, SWOOPER_PHYSICS_MOD_ID))).toBe(false);
      owner.release();
      expect(readFileSync(join(install().targetDir, "mod.xml"), "utf8")).toBe("new");
    }
  );

  test("the release adapter discovers a local profile only for a default install", async () => {
    const root = mkdtempSync(join(tmpdir(), "swooper-physics-profile-"));
    roots.push(root);
    const inputDir = join(root, "dist/mod");
    await stageCatalog(
      root,
      { files: [{ relativePath: "mod.xml", content: "payload" }], exclusiveSets: [] },
      false,
      null
    );
    const { HOME, USERPROFILE, CIV7_MODS_DIR } = process.env;
    try {
      process.env.HOME = "relative-profile";
      process.env.USERPROFILE = "relative-profile";
      const modsDir = join(root, "override");
      process.env.CIV7_MODS_DIR = join(root, "release override");
      const release = () => installLocalSwooperPhysicsMod({ inputDir, saved: null });
      expect(release().modsDir).toBe(process.env.CIV7_MODS_DIR);
      process.env.CIV7_MODS_DIR = "relative";
      expect(release).toThrow("CIV7_MODS_DIR");
      process.env.CIV7_MODS_DIR = "";
      expect(release).toThrow("CIV7_MODS_DIR");
      expect(installLocalSwooperPhysicsMod({ inputDir, modsDir, saved: null }).modsDir).toBe(
        modsDir
      );
      delete process.env.CIV7_MODS_DIR;
      expect(release).toThrow(/Cannot locate Civ7 Mods/);
      delete process.env.HOME;
      process.env.USERPROFILE = root;
      const expected =
        process.platform === "win32"
          ? join(root, "Documents", "My Games", "Sid Meier's Civilization VII", "Mods")
          : process.platform === "darwin"
            ? join(root, "Library", "Application Support", "Civilization VII", "Mods")
            : join(root, ".local", "share", "civ7", "Mods");
      const result = installLocalSwooperPhysicsMod({ inputDir, saved: null });
      expect(result.targetDir).toBe(join(expected, SWOOPER_PHYSICS_MOD_ID));
      expect(readFileSync(join(result.targetDir, "mod.xml"), "utf8")).toBe("payload");
    } finally {
      if (CIV7_MODS_DIR === undefined) delete process.env.CIV7_MODS_DIR;
      else process.env.CIV7_MODS_DIR = CIV7_MODS_DIR;
      if (HOME === undefined) delete process.env.HOME;
      else process.env.HOME = HOME;
      if (USERPROFILE === undefined) delete process.env.USERPROFILE;
      else process.env.USERPROFILE = USERPROFILE;
    }
  });

  test("binds the built tree to the realization's stable Civ7 mod identity", async () => {
    const root = mkdtempSync(join(tmpdir(), "swooper-physics-install-"));
    roots.push(root);
    const inputDir = join(root, "dist/mod");
    const modsDir = join(root, "Mods");
    await stageCatalog(
      root,
      { files: [{ relativePath: "maps/standard.js", content: "export {};\n" }], exclusiveSets: [] },
      false,
      null
    );

    const result = installLocalSwooperPhysicsMod({ inputDir, modsDir, saved: null });

    expect(SWOOPER_PHYSICS_MOD_ID).toBe("mod-swooper-maps");
    expect(result.targetDir).toBe(join(modsDir, SWOOPER_PHYSICS_MOD_ID));
    expect(result.filesCopied).toBe(1);
    expect(readFileSync(join(result.targetDir, "maps", "standard.js"), "utf8")).toBe(
      "export {};\n"
    );
  });

  test("replaces retired named scripts without touching the Controller draft", async () => {
    const root = mkdtempSync(join(tmpdir(), "swooper-physics-install-retired-"));
    roots.push(root);
    const inputDir = join(root, "dist/mod");
    const modsDir = join(root, "Mods");
    const targetDir = join(modsDir, SWOOPER_PHYSICS_MOD_ID);
    const controller = join(modsDir, STUDIO_RUN_MOD_ID);
    const draft = join(controller, STUDIO_RUN_MAP_SCRIPT_PATH);
    mkdirSync(join(targetDir, "maps"), { recursive: true });
    mkdirSync(join(controller, "maps"), { recursive: true });
    await stageCatalog(
      root,
      {
        files: [{ relativePath: "maps/swooper-earthlike.js", content: "export {};\n" }],
        exclusiveSets: [],
      },
      false,
      null
    );
    writeFileSync(join(targetDir, "maps", "retired-map.js"), "stale\n");
    writeFileSync(draft, "existing draft\n");

    const result = installLocalSwooperPhysicsMod({ inputDir, modsDir, saved: null });

    expect(result.targetDir).toBe(targetDir);
    expect(result.filesCopied).toBe(1);
    expect(existsSync(join(targetDir, "maps", "retired-map.js"))).toBe(false);
    expect(readFileSync(join(targetDir, "maps", "swooper-earthlike.js"), "utf8")).toBe(
      "export {};\n"
    );
    expect(readFileSync(draft, "utf8")).toBe("existing draft\n");
  });

  test("installs only the requested saved revision, even after a whole build swap", async () => {
    const root = mkdtempSync(join(tmpdir(), "swooper-versions-"));
    roots.push(root);
    const modsDir = join(root, "Mods");
    const inputDir = join(root, "dist/studio-deploy");
    const saved = { configId: "archipelago", sourceSha256: "a".repeat(64) };
    const other = { ...saved, sourceSha256: "b".repeat(64) };
    const plan = (content: string) => ({
      files: [{ relativePath: "maps/archipelago.js", content }],
      exclusiveSets: [],
    });
    await stageCatalog(root, plan("A"), true, saved);
    const installed = installLocalSwooperPhysicsMod({ inputDir, modsDir, saved });
    expect(installed.filesCopied).toBe(1);
    await stageCatalog(root, plan("B"), true, other);
    for (const selection of [saved, null, { ...other, configId: "islands" }]) {
      expect(() => installLocalSwooperPhysicsMod({ inputDir, modsDir, saved: selection })).toThrow(
        "does not match the requested deployment"
      );
    }
    expect(readFileSync(join(installed.targetDir, "maps/archipelago.js"), "utf8")).toBe("A");
    await stageCatalog(root, plan("B"), true, null);
    expect(() => installLocalSwooperPhysicsMod({ inputDir, modsDir, saved: null })).toThrow(
      "does not match the requested deployment"
    );
    expect(readFileSync(join(installed.targetDir, "maps/archipelago.js"), "utf8")).toBe("A");
  });

  test("preserves the previous install if build output or evidence drifts", async () => {
    const root = mkdtempSync(join(tmpdir(), "swooper-plan-"));
    roots.push(root);
    const modsDir = join(root, "Mods");
    const previous = join(modsDir, SWOOPER_PHYSICS_MOD_ID);
    mkdirSync(previous, { recursive: true });
    writeFileSync(join(previous, "keep"), "prior");
    const inputDir = join(root, "dist/mod");
    const install = () => installLocalSwooperPhysicsMod({ inputDir, modsDir, saved: null });
    mkdirSync(inputDir, { recursive: true });
    const stale = join(inputDir, "unexpected.modinfo");
    const build = () =>
      stageCatalog(
        root,
        {
          files: [
            { relativePath: "mod.xml", content: "new" },
            { relativePath: "icon", content: new Uint8Array([0, 128, 255]) },
          ],
          exclusiveSets: [],
        },
        false,
        null
      );
    writeFileSync(stale, "extra");
    await expect(build()).rejects.toThrow("Unexpected catalog output: unexpected.modinfo");
    expect(existsSync(`${inputDir}.json`)).toBe(false);
    expect(readFileSync(stale, "utf8")).toBe("extra");
    rmSync(stale);
    await build();
    writeFileSync(stale, "late");
    expect(install).toThrow("does not match the expected files");
    rmSync(stale);
    writeFileSync(join(inputDir, "mod.xml"), "bad");
    expect(install).toThrow("does not match the expected files");
    rmSync(join(inputDir, "mod.xml"));
    expect(install).toThrow("does not match the expected files");
    writeFileSync(join(inputDir, "mod.xml"), "new");
    const receipt = `${inputDir}.json`;
    const original = readFileSync(receipt);
    rmSync(receipt);
    expect(install).toThrow("ENOENT");
    writeFileSync(receipt, JSON.stringify({ mode: "release", saved: null }));
    expect(install).toThrow("Invalid catalog inventory");
    expect(readFileSync(join(previous, "keep"), "utf8")).toBe("prior");
    writeFileSync(receipt, original);
    expect(install().filesCopied).toBe(2);
    expect(readFileSync(join(previous, "icon"))).toEqual(Buffer.from([0, 128, 255]));
    expect(existsSync(join(previous, "keep"))).toBe(false);
  });
});

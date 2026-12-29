import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { encodeBoundedJsonLogLines } from "@civ7/mapgen-core/lib/log";
import { validateRunInGameSetupConfig } from "@civ7/studio-run-workspace/launch-envelope";
import {
  admitStudioRunInGameLiveMutationArgs,
  buildStudioRunInGameLiveStartInput,
  buildSwooperMapScriptDeploymentStage,
  hasMapgenCompletionForSeed,
  type MapScriptFileIdentity,
  parseStudioRunInGameLiveArgs,
  resolveSwooperMapScriptPaths,
  verifyStudioRun,
} from "../live/studio-run-in-game.live.test";

const appRoot = join(import.meta.dir, "..", "..");
const releaseScript = join(appRoot, "dist/mod/maps/swooper-earthlike.js");

const identity = (path: string, sha256: string): MapScriptFileIdentity => ({
  path,
  sha256,
  sizeBytes: 100,
  mtimeMs: 1,
  mtimeIso: "2026-06-10T00:00:00.000Z",
});

describe("studio run-in-game live verifier", () => {
  test("admits only complete digest-valid completion evidence for the requested map seed", () => {
    const lines = encodeBoundedJsonLogLines({
      prefix: "[SWOOPER_MOD]",
      marker: "[mapgen-complete]",
      payload: { seed: 42, setup: "standard".repeat(600) },
      maxLineLength: 320,
    });
    const corrupted = [...lines];
    corrupted[1] = corrupted[1]?.replace("standard", "fractured") ?? "";

    expect(lines.length).toBeGreaterThan(2);
    expect(hasMapgenCompletionForSeed(lines.slice(0, -1).join("\n"), 42)).toBe(false);
    expect(hasMapgenCompletionForSeed(corrupted.join("\n"), 42)).toBe(false);
    expect(hasMapgenCompletionForSeed(lines.join("\n"), 41)).toBe(false);
    expect(hasMapgenCompletionForSeed(lines.join("\n"), 42)).toBe(true);
  });

  test("only treats a saved completion as local evidence, never a live session", async () => {
    const root = await mkdtemp(join(tmpdir(), "swooper-log-proof-"));
    try {
      const log = join(root, "Scripting.log");
      await writeFile(
        log,
        encodeBoundedJsonLogLines({
          prefix: "[SWOOPER_MOD]",
          marker: "[mapgen-complete]",
          payload: { seed: 42 },
        }).join("\n")
      );
      const read = (seed: number) =>
        verifyStudioRun(parseStudioRunInGameLiveArgs(["--log-file", log, "--seed", String(seed)]));
      expect(await read(42)).toMatchObject({
        ok: false,
        mutationAttempted: false,
        stages: [{ name: "saved-log-completion", ok: true }],
        failureStage: "controller.setup-observation-unqualified",
      });
      expect(await read(43)).toMatchObject({
        ok: false,
        mutationAttempted: false,
        failureStage: "saved-log-completion",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  test("admits distinct signed map and game seed flags for a mutating launch", () => {
    const parsed = parseStudioRunInGameLiveArgs([
      "--mutate",
      "--map-script",
      "{swooper-maps}/maps/swooper-earthlike.js",
      "--map-size",
      "MAPSIZE_STANDARD",
      "--seed",
      "-123",
      "--game-seed",
      "-456",
    ]);

    expect(admitStudioRunInGameLiveMutationArgs(parsed)).toMatchObject({
      mapSeed: -123,
      gameSeed: -456,
    });
  });

  test("requires an explicit game seed and rejects seed overflow before live work", () => {
    expect(() =>
      admitStudioRunInGameLiveMutationArgs(
        parseStudioRunInGameLiveArgs([
          "--mutate",
          "--map-script",
          "{swooper-maps}/maps/swooper-earthlike.js",
          "--map-size",
          "MAPSIZE_STANDARD",
          "--seed",
          "123",
        ])
      )
    ).toThrow("--game-seed");
    expect(() => parseStudioRunInGameLiveArgs(["--seed", "2147483648"])).toThrow(
      "--seed must be an integer from -2147483648 to 2147483647"
    );
  });

  test.each([undefined, 6])(
    "projects saved setup identity without inventing players; explicit override %s",
    (playerCount) => {
      const savedConfig = {
        id: "tot-nomodsexceptmaps",
        displayName: "ToT_NoModsExceptMaps",
        fileName: "ToT_NoModsExceptMaps.Civ7Cfg",
        path: "/Civ7/Saves/Single/ToT_NoModsExceptMaps.Civ7Cfg",
        summary: { playerCount: 12 },
      };
      const args = admitStudioRunInGameLiveMutationArgs(
        parseStudioRunInGameLiveArgs([
          "--mutate",
          "--saved-config",
          savedConfig.displayName,
          "--map-script",
          "{swooper-maps}/maps/swooper-earthlike.js",
          "--map-size",
          "MAPSIZE_HUGE",
          "--seed",
          "1018",
          "--game-seed",
          "1018",
          ...(playerCount === undefined ? [] : ["--player-count", String(playerCount)]),
        ])
      );
      const input = buildStudioRunInGameLiveStartInput(args, savedConfig);
      expect(input.setupConfig.savedConfig).toEqual({
        id: savedConfig.id,
        displayName: savedConfig.displayName,
        fileName: savedConfig.fileName,
      });
      expect(input.setupConfig.playerOptions).toEqual([]);
      expect(input.worldSettings.playerCount).toBe(playerCount);
      if (playerCount === undefined) expect(input.worldSettings).not.toHaveProperty("playerCount");
      expect(savedConfig.summary.playerCount).toBe(12);

      expect(validateRunInGameSetupConfig(input.setupConfig).ok).toBe(true);
      expect(
        validateRunInGameSetupConfig({
          ...input.setupConfig,
          savedConfig: { ...input.setupConfig.savedConfig, path: savedConfig.path },
        }).ok
      ).toBe(false);
    }
  );

  test("does not dispatch a launch or report a live success without Controller evidence", async () => {
    const args = parseStudioRunInGameLiveArgs([
      "--mutate",
      "--map-script",
      "{swooper-maps}/maps/swooper-earthlike.js",
      "--map-size",
      "MAPSIZE_HUGE",
      "--seed",
      "42",
      "--game-seed",
      "-42",
    ]);
    expect(await verifyStudioRun(args)).toEqual({
      ok: false,
      mutationAttempted: false,
      stages: [],
      failureStage: "controller.single-player-launch-unqualified",
    });
    expect(await verifyStudioRun(parseStudioRunInGameLiveArgs([]))).toMatchObject({
      ok: false,
      mutationAttempted: false,
      failureStage: "controller.setup-observation-unqualified",
    });
  });

  test("requires an explicit absolute installation before inspecting any script", async () => {
    expect(() => parseStudioRunInGameLiveArgs(["--mods-dir", "relative"])).toThrow("absolute");
    await expect(
      verifyStudioRun(
        parseStudioRunInGameLiveArgs(["--map-script", "{swooper-maps}/maps/swooper-earthlike.js"])
      )
    ).rejects.toThrow("--mods-dir");
  });

  test("resolves Swooper map script paths into local and deployed bundles", () => {
    expect(JSON.parse(readFileSync(join(appRoot, "package.json"), "utf8")).name).toBe(
      "@swooper/swooper-physics-mod"
    );
    expect(
      resolveSwooperMapScriptPaths({
        mapScript: "{swooper-maps}/maps/swooper-earthlike.js",
        modsDir: "/Users/test/Civ Mods",
      })
    ).toEqual({
      localPath: releaseScript,
      deployedPath: "/Users/test/Civ Mods/mod-swooper-maps/maps/swooper-earthlike.js",
    });

    expect(
      resolveSwooperMapScriptPaths({
        mapScript: "{base-standard}/maps/continents.js",
        modsDir: "/Users/test/Civ Mods",
      })
    ).toBeUndefined();
  });

  test.each(["swooper-earthlike", "saved-only"])(
    "uses the explicit standalone build for %s with --studio-deploy",
    (id) => {
      const mapScript = `{swooper-maps}/maps/${id}.js`;
      const { studioDeploy } = parseStudioRunInGameLiveArgs([
        "--map-script",
        mapScript,
        "--studio-deploy",
      ]);
      const paths = resolveSwooperMapScriptPaths({
        mapScript,
        modsDir: "/mods",
        studioDeploy,
      })!;
      expect(paths.localPath).toBe(join(appRoot, "dist/studio-deploy/maps", `${id}.js`));
      expect(paths.deployedPath).toBe(`/mods/mod-swooper-maps/maps/${id}.js`);
      const stage = buildSwooperMapScriptDeploymentStage({
        mapScript,
        studioDeploy,
        ...paths,
        local: identity(paths.localPath, "saved"),
        deployed: identity(paths.deployedPath, "ordinary"),
      });
      expect(stage.ok).toBe(false);
      expect(stage.recoveryHint).toContain("build:studio-deploy");
      expect(stage.recoveryHint).not.toContain("Repeat Save");
    }
  );

  test("CLI reports only the selected script even when a sibling differs", async () => {
    const root = await mkdtemp(join(tmpdir(), "swooper-script-comparison-"));
    try {
      // Give the real CLI a disposable app root so no existing build can influence the result.
      const entry = "test/live/studio-run-in-game.live.test.ts";
      for (const file of [entry, "src/runtime/file-plan.ts"]) {
        await mkdir(dirname(join(root, file)), { recursive: true });
        await copyFile(join(appRoot, file), join(root, file));
      }
      await symlink(join(appRoot, "node_modules"), join(root, "node_modules"), "dir");
      const mods = join(root, "Mods");
      const installed = join(mods, "mod-swooper-maps/maps");
      const standalone = join(root, "dist/studio-deploy/maps");
      const release = join(root, "dist/mod/maps");
      const script = "{swooper-maps}/maps/selected.js";
      for (const dir of [installed, standalone, release]) {
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, "selected.js"), "same selected bytes");
        await writeFile(join(dir, "sibling.js"), dir === installed ? "current" : "stale");
      }
      function compare(mapScript: string, ...flags: string[]) {
        const result = Bun.spawnSync(
          [
            process.execPath,
            "--no-env-file",
            "--no-install",
            entry,
            "--mods-dir",
            mods,
            "--map-script",
            mapScript,
            ...flags,
          ],
          { cwd: root }
        );
        expect(result.exitCode, result.stderr.toString()).toBe(2);
        return JSON.parse(result.stdout.toString());
      }

      expect(compare(script, "--studio-deploy")).toEqual({
        ok: false,
        mutationAttempted: false,
        failureStage: "controller.setup-observation-unqualified",
        stages: [
          {
            name: "deployed-script-identity",
            scope: "selected-script",
            mapScript: script,
            reference: "build:studio-deploy",
            status: "matched",
            ok: true,
            unresolvedLinks: [],
          },
        ],
      });
      expect(compare("{swooper-maps}/maps/sibling.js", "--studio-deploy").stages[0]).toMatchObject({
        status: "unresolved",
        unresolvedLinks: ["deployed-mod-script.hash-mismatch"],
      });
      await rm(join(standalone, "selected.js"));
      expect(compare(script, "--studio-deploy")).toMatchObject({
        ok: false,
        failureStage: "deployed-script-identity",
        stages: [
          {
            reference: "build:studio-deploy",
            status: "unresolved",
            unresolvedLinks: ["local-mod-script.missing"],
            recoveryHint: expect.stringContaining("build:studio-deploy"),
          },
        ],
      });
      expect(compare(script).stages[0]).toMatchObject({ reference: "build", status: "matched" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("passes when the current local and deployed scripts match without legacy markers", () => {
    const stage = buildSwooperMapScriptDeploymentStage({
      mapScript: "{swooper-maps}/maps/swooper-earthlike.js",
      localPath: releaseScript,
      deployedPath: "/Users/test/Civ Mods/mod-swooper-maps/maps/swooper-earthlike.js",
      local: identity(releaseScript, "same"),
      deployed: identity("/Users/test/Civ Mods/mod-swooper-maps/maps/swooper-earthlike.js", "same"),
    });

    expect(stage).toMatchObject({
      ok: true,
      status: "matched",
      unresolvedLinks: [],
    });
  });

  test("blocks stale deployed scripts before mutating a live game", () => {
    const stage = buildSwooperMapScriptDeploymentStage({
      mapScript: "{swooper-maps}/maps/swooper-earthlike.js",
      localPath: releaseScript,
      deployedPath: "/Users/test/Civ Mods/mod-swooper-maps/maps/swooper-earthlike.js",
      local: identity(releaseScript, "current"),
      deployed: identity(
        "/Users/test/Civ Mods/mod-swooper-maps/maps/swooper-earthlike.js",
        "stale"
      ),
    });

    expect(stage.ok).toBe(false);
    expect(stage.unresolvedLinks).toEqual(["deployed-mod-script.hash-mismatch"]);
    expect(stage.recoveryHint).toContain("nx run swooper-physics-mod:deploy");
  });

  test.each(["local", "deployed"] as const)("blocks a missing %s script", (missing) => {
    const localPath = releaseScript;
    const deployedPath = "/Users/test/Civ Mods/mod-swooper-maps/maps/swooper-earthlike.js";
    const stage = buildSwooperMapScriptDeploymentStage({
      mapScript: "{swooper-maps}/maps/swooper-earthlike.js",
      localPath,
      deployedPath,
      ...(missing === "local" ? {} : { local: identity(localPath, "same") }),
      ...(missing === "deployed" ? {} : { deployed: identity(deployedPath, "same") }),
    });
    expect(stage.ok).toBe(false);
    expect(stage.unresolvedLinks).toEqual([`${missing}-mod-script.missing`]);
  });
});

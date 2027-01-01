import { cpSync, renameSync, writeFileSync } from "node:fs";
import {
  appendFile,
  type FileHandle,
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { buildSwooperStudioMapModFilePlan } from "@civ7/map-realization";
import { encodeBoundedJsonLogLines } from "@civ7/mapgen-core/lib/log";
import type * as GeneratedFiles from "@civ7/plugin-files/generated-file-plan";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  prepareStudioRunManifestFile,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";
import type { LaunchEnvelope } from "@civ7/studio-run-workspace/launch-envelope";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createMapRealization } from "../../src/runtime/adapters/map-realization.js";
import { createFreshLogReader } from "../../src/runtime/adapters/maps/fresh-log-files.js";
import { studioRunWorkspacePaths } from "../../src/runtime/adapters/studio-run-files.js";

// A timed-out generation can finish while another fixture is writing its own output.
const driftByOutput = new Map<string, () => Promise<void>>();

vi.mock("@civ7/plugin-files/generated-file-plan", async (importOriginal) => {
  const actual = await importOriginal<typeof GeneratedFiles>();
  return {
    ...actual,
    async applyGeneratedFilePlan(plan, options) {
      await actual.applyGeneratedFilePlan(plan, options);
      await driftByOutput.get(options.outputRoot)?.();
    },
  } satisfies typeof GeneratedFiles;
});

describe("Run in Game deployment snapshot", () => {
  it("refuses an incompatible preloaded registration before writing even the manifest", async () => {
    const f = await installationFixture();
    const row = join(f.modsDir, STUDIO_RUN_MOD_ID, "config/config.xml");
    await writeFile(row, "wrong registration");
    await expect(
      f.ports.writeManifest({ requestId: f.requestId, launchEnvelope: f.launchEnvelope }, f.signal)
    ).rejects.toThrow("registration");
    expect(f.deploy).not.toHaveBeenCalled();
    await expect(readFile(row, "utf8")).resolves.toBe("wrong registration");
    await expect(stat(f.workspaceRoot)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rechecks the loaded slot at promotion even after successful generation", async () => {
    const f = await generationFixture();
    const generated = await f.generateMod();
    const definition = join(f.modsDir, STUDIO_RUN_MOD_ID, STUDIO_RUN_MOD_ID + ".modinfo");
    f.deploy.mockImplementationOnce((options) => {
      writeFileSync(definition, "different dependency");
      return f.installation.deploy(options);
    });
    await expect(f.ports.deployTemporary(generated, f.signal)).rejects.toThrow("registration");
    await expect(readFile(definition, "utf8")).resolves.toBe("different dependency");
    await expect(readFile(f.installed, "utf8")).resolves.toBe("previous");
    await generated.cleanup();
  });

  it("reserves a single manifest before the first write yields", async () => {
    const { ports, signal, launchEnvelope, requestId, workspaceRoot } = await installationFixture();
    const first = ports.writeManifest({ requestId, launchEnvelope }, signal);
    const second = () => ports.writeManifest({ requestId: "other-run", launchEnvelope }, signal);
    await expect(second()).rejects.toThrow("already requested");
    const reference = await first;
    expect(reference.correlation.requestId).toBe(requestId);
    await expect(second()).rejects.toThrow("already requested");
    await expect(readFile(join(workspaceRoot, "other-run"))).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("refuses changed input before invoking the generator", async () => {
    const f = await generationFixture();
    await expect(f.ports.generate({ ...f.generationManifest }, f.signal)).rejects.toThrow(
      "Unknown or consumed"
    );
    await writeFile(f.path, JSON.stringify(f.other));
    await expect(f.generateMod()).rejects.toThrow("changed");
    await writeFile(f.path, f.original);
    await expect(f.generateMod()).rejects.toThrow("consumed");
    await expect(
      f.ports.writeManifest({ requestId: "other-run", launchEnvelope: f.launchEnvelope }, f.signal)
    ).rejects.toThrow("already requested");
    expect(f.deployFiles).not.toHaveBeenCalled();
  });
  it.each(["wrong body", "redirected row", "partial", "extra", "manifest", "cancel"])(
    "refuses drift before the first output snapshot: %s",
    async (drift) => {
      const f = await generationFixture();
      let injections = 0;
      onTestFinished(() => {
        driftByOutput.delete(f.generatedModRoot);
      });
      driftByOutput.set(f.generatedModRoot, async () => {
        const script = join(f.generatedModRoot, STUDIO_RUN_MAP_SCRIPT_PATH);
        const xml = join(f.generatedModRoot, "config/config.xml");
        if (drift === "wrong body") {
          const lines = (await readFile(script, "utf8")).split("\n", 2);
          await writeFile(script, lines.join("\n") + "\nexport default {};\n");
        } else if (drift === "redirected row") {
          const source = await readFile(xml, "utf8");
          await writeFile(xml, source.replace(STUDIO_RUN_MAP_SCRIPT_PATH, "maps/wrong.js"));
        } else if (drift === "partial") await rm(xml);
        else if (drift === "extra") await writeFile(join(f.generatedModRoot, "extra"), "extra");
        else if (drift === "manifest") await appendFile(f.path, " ");
        else f.abort.abort();
        injections++;
      });
      await expect(f.generateMod()).rejects.toThrow();
      expect(injections, `completed drift injection: ${drift}`).toBe(1);
      await expect(
        readFile(join(f.generatedModRoot, STUDIO_RUN_MAP_SCRIPT_PATH))
      ).rejects.toMatchObject({ code: "ENOENT" });
      expect(f.deploy).not.toHaveBeenCalled();
      expect(await readFile(f.installed, "utf8")).toBe("previous");
    }
  );

  it("refuses an existing linked output root without writing or removing its target", async () => {
    const f = await generationFixture();
    const outside = join(f.root, "outside");
    await mkdir(outside);
    await writeFile(join(outside, "keep"), "original");
    await symlink(outside, f.generatedModRoot, "dir");
    await expect(f.generateMod()).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readFile(join(outside, "keep"), "utf8")).toBe("original");
    await expect(readFile(join(outside, STUDIO_RUN_MAP_SCRIPT_PATH))).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("refuses a byte-identical replacement of the owned output directory", async () => {
    const f = await generationFixture();
    const generated = await f.generateMod();
    const before = f.generatedModRoot + ".old";
    await rename(f.generatedModRoot, before);
    cpSync(before, f.generatedModRoot, { recursive: true });
    await expect(f.ports.deployTemporary(generated, f.signal)).rejects.toThrow("replaced");
    await expect(generated.cleanup()).rejects.toThrow("replaced");
    expect(f.deploy).not.toHaveBeenCalled();
    expect(await readFile(f.installed, "utf8")).toBe("previous");
  });

  it("does not promote after the original installation claim is released", async () => {
    const f = await generationFixture();
    const generated = await f.generateMod();
    f.installation.release();
    await expect(f.ports.deployTemporary(generated, f.signal)).rejects.toThrow("released");
    expect(f.deploy).not.toHaveBeenCalled();
    expect(await readFile(f.installed, "utf8")).toBe("previous");
    await generated.cleanup();
  });

  it("withholds success when Mods is replaced with an identical copy during readback", async () => {
    const f = await generationFixture();
    const generated = await f.generateMod();
    const promoted = vi.fn(() => {
      renameSync(f.modsDir, f.modsDir + ".old");
      cpSync(f.modsDir + ".old", f.modsDir, { recursive: true });
    });
    await expect(f.ports.deployTemporary(generated, f.signal, promoted)).rejects.toThrow(
      "Mods directory changed"
    );
    expect(promoted).toHaveBeenCalledOnce();
    expect(f.deploy).toHaveBeenCalledOnce();
    expect(await readFile(f.installed, "utf8")).toContain(f.requestId);
    await generated.cleanup();
  });

  it("requires a captured baseline and fresh correlated completion after dispatch", async () => {
    const f = await generationFixture();
    const generated = await f.generateMod();
    const installation = await f.ports.deployTemporary(generated, f.signal);
    const path = join(f.root, "scripting.log");
    const prepare = createFreshLogReader(path, 0);
    const request = { correlation: installation.correlation, launchEnvelope: f.launchEnvelope };
    const payload = {
      ...installation.correlation,
      seed: f.launchEnvelope.seed,
      dimensions: { width: 84, height: 54 },
    };
    const onePart = (marker: string) => {
      const lines = encodeBoundedJsonLogLines({ marker, payload });
      expect(lines).toHaveLength(1);
      return lines[0] + "\n";
    };
    const start = onePart("[mapgen-evidence]");
    const finish = onePart("[mapgen-complete]");
    const baseline = "café\n" + start + finish;
    await writeFile(path, baseline);
    const observe = await prepare(request);
    expect(await observe()).toBeNull();
    await appendFile(path, start);
    expect(await observe()).toBeNull();
    await appendFile(path, finish);
    expect(await observe()).toMatchObject({ requestId: f.requestId, seed: f.launchEnvelope.seed });
    const legacy = await prepare(request);
    const raw = JSON.stringify(payload);
    await appendFile(path, `[mapgen-evidence] ${raw}\n[mapgen-complete] ${raw}\n`);
    expect(await legacy()).toBeNull();
  });
  it("refuses to deploy or delete changed generated bytes", async () => {
    const f = await generationFixture();
    const tree = await f.generateMod();
    await expect(
      f.ports.deployTemporary({ ...tree, generatedModDigest: "0".repeat(64) }, f.signal)
    ).rejects.toThrow("changed");
    const xml = join(tree.generatedModRoot, "config/config.xml");
    const original = await readFile(xml);
    await writeFile(xml, "different");
    await expect(f.ports.deployTemporary(tree, f.signal)).rejects.toThrow(
      "changed from the admitted plan"
    );
    await writeFile(xml, original);
    await expect(f.ports.deployTemporary(tree, f.signal)).rejects.toThrow("already consumed");
    await writeFile(xml, "different");
    await expect(tree.cleanup()).rejects.toThrow("replaced");
    expect(f.deploy).not.toHaveBeenCalled();
    expect(await readFile(f.installed, "utf8")).toBe("previous");
  });
  it("keeps the prior install if staged bytes change between admission and copy", async () => {
    const { generateMod, signal, ports, installed, deploy, installation } =
      await generationFixture();
    const generatedMod = await generateMod();
    deploy.mockImplementationOnce((options) => {
      writeFileSync(join(options.inputDir, "config", "config.xml"), "changed before copy");
      return installation.deploy(options);
    });
    await expect(ports.deployTemporary(generatedMod, signal)).rejects.toThrow(/expected files/);
    expect(await readFile(installed, "utf8")).toBe("previous");
  });

  it("does not confirm an installation that changed after promotion", async () => {
    const { generateMod, signal, ports, deploy, installation } = await generationFixture();
    const generatedMod = await generateMod();
    deploy.mockImplementationOnce((options) => {
      const installed = installation.deploy(options);
      writeFileSync(join(installed.targetDir, "config", "config.xml"), "different installed file");
      return installed;
    });
    await expect(ports.deployTemporary(generatedMod, signal)).rejects.toThrow(
      "changed from the admitted plan"
    );
    expect(deploy).toHaveBeenCalledOnce();
  });

  it("installs only the request tree and retains its receipt after cleanup", async () => {
    const f = await generationFixture();
    const tree = await f.generateMod();
    expect(f.deployFiles).not.toHaveBeenCalled();
    expect(tree.generatedModFileCount).toBe(4);
    const installed = await f.ports.deployTemporary(tree, f.signal);
    expect(installed).toMatchObject({
      correlation: f.generationManifest.correlation,
      deployedModId: "mod-swooper-studio-run",
      deployedModDigest: tree.generatedModDigest,
      materialization: { generatedModFileCount: 4, generatedModDigest: tree.generatedModDigest },
    });
    expect(installed.materialization.localModScript?.sha256).toBe(
      installed.materialization.deployedModScript?.sha256
    );
    await tree.cleanup();
    await expect(readFile(join(tree.generatedModRoot, "config/config.xml"))).rejects.toMatchObject({
      code: "ENOENT",
    });
    expect(await readFile(f.installed, "utf8")).toContain(f.requestId);
    expect(await readFile(f.path, "utf8")).toEqual(f.original);
  });
});

describe("Run scripting log continuity", () => {
  async function fixture() {
    // These cases exercise the log cursor only. The deployment case above uses the real tree.
    const root = await mkdtemp(join(tmpdir(), "run-log-"));
    onTestFinished(() => rm(root, { recursive: true, force: true }));
    const launchEnvelope = preparedRequest();
    const { reference } = prepareStudioRunManifestFile({ requestId: "log-cursor", launchEnvelope });
    const request = { correlation: reference.correlation, launchEnvelope };
    const path = join(root, "scripting.log");
    const prepare = (timeout = 0) => createFreshLogReader(path, timeout)(request);
    const payload = {
      ...request.correlation,
      seed: launchEnvelope.seed,
      dimensions: { width: 84, height: 54 },
      recipePlan: "x".repeat(1800),
    };
    const lines = (marker: string) => encodeBoundedJsonLogLines({ marker, payload });
    const parts = lines("[mapgen-evidence]");
    expect(parts.length).toBeGreaterThan(1);
    const start = parts.join("\nordinary engine output\n") + "\n";
    const finish = lines("[mapgen-complete]").join("\n") + "\n";
    return { path, prepare, request, parts, start, finish, pair: start + finish };
  }

  it("admits a new file only after observing an absent leaf under the same directory", async () => {
    const { path, prepare, request, pair } = await fixture();
    await expect(createFreshLogReader(join(path, "missing.log"), 0)(request)).rejects.toThrow();
    const observe = await prepare();
    expect(await observe()).toBeNull();
    await delay(10);
    await writeFile(path, pair);
    expect(await observe()).toMatchObject({
      requestId: request.correlation.requestId,
    });
  });

  it.each(["completion", "extra start", "erased start", "lost baseline"])(
    "checks growth during capture: %s",
    async (change) => {
      const { path, prepare, start, finish } = await fixture();
      const baseline = "prévious\n";
      await writeFile(path, baseline);
      const observe = await prepare();
      await appendFile(path, change === "extra start" ? start + finish : start);
      const handle = await open(path, "r");
      const prototype = Object.getPrototypeOf(handle) as FileHandle;
      await handle.close();
      const read = prototype.readFile;
      const spy = vi.spyOn(prototype, "readFile").mockImplementationOnce(async function (
        this: FileHandle
      ) {
        const bytes = await read.call(this, null);
        if (change === "erased start") {
          const filler = " ".repeat(Buffer.byteLength(start) - 1) + "\n";
          await writeFile(path, baseline + filler + finish);
        } else if (change === "lost baseline") {
          await writeFile(path, "X" + baseline.slice(1) + start + finish);
        } else {
          await appendFile(path, change === "completion" ? finish : start);
        }
        return bytes;
      });
      try {
        const observed = await observe();
        expect(spy).toHaveBeenCalled();
        if (change === "completion") expect(observed).toMatchObject({ seed: 12345 });
        else expect(observed).toBeNull();
        if (change === "erased start" || change === "lost baseline") {
          await writeFile(path, baseline + start + finish);
          expect(await observe()).toBeNull();
        }
      } finally {
        spy.mockRestore();
      }
    }
  );

  it("rejects an older file moved to a previously absent path", async () => {
    const { path, prepare, pair } = await fixture();
    await writeFile(path + ".old", pair);
    const observe = await prepare();
    await rename(path + ".old", path);
    expect(await observe()).toBeNull();
  });

  it("rejects a new file under a replacement directory", async () => {
    const { path, request, pair } = await fixture();
    await mkdir(path);
    const log = join(path, "Scripting.log");
    const observe = await createFreshLogReader(log, 0)(request);
    await rename(path, path + ".old");
    await mkdir(path);
    await delay(10);
    await writeFile(log, pair);
    expect(await observe()).toBeNull();
  });

  it("does not reopen the observation window after its deadline", async () => {
    const { path, prepare, pair } = await fixture();
    await writeFile(path, "");
    const observe = await prepare(5);
    await delay(15);
    await appendFile(path, pair);
    expect(await observe()).toBeNull();
  });

  it.each(["replace", "rewrite", "unlink", "symlink", "lost start"])(
    "never resumes a broken cursor after %s",
    async (change) => {
      const { path, prepare, pair, start } = await fixture();
      const baseline = "prévious\n";
      await writeFile(path, baseline);
      const observe = await prepare();
      if (change === "replace" || change === "symlink") {
        await rename(path, path + ".old");
        if (change === "symlink") await symlink(path + ".old", path);
      } else if (change === "unlink") {
        await rm(path);
        expect(await observe()).toBeNull();
      } else if (change === "rewrite") {
        await writeFile(path, "changed\n" + pair);
        expect(await observe()).toBeNull();
      } else {
        await appendFile(path, start + "checkpoint\n");
        expect(await observe()).toBeNull();
      }
      await writeFile(path, baseline + pair);
      expect(await observe()).toBeNull();
    }
  );

  it("requires exactly one complete ordered pair including every physical part", async () => {
    const { path, prepare, parts, start, finish, pair } = await fixture();
    await writeFile(path, "old\n");
    for (const text of [
      pair + pair,
      pair + parts[0] + "\n",
      parts[0] + "\n" + pair,
      start + '[mapgen-evidence] {"requestId":"other"}\n' + finish,
      finish + pair,
      start + finish.trimEnd(),
      pair + "[SWOOPER_MOD] StepExecutionError\n",
      pair + "MapGeneration: [SWOOPER_MOD] Map generation failed: stopped\r\n",
    ]) {
      const observe = await prepare();
      await appendFile(path, text);
      expect(await observe()).toBeNull();
      await appendFile(path, "\n");
    }
    const observe = await prepare();
    await appendFile(path, pair);
    expect(await observe()).toMatchObject({ seed: 12345 });
  });
});

async function installationFixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "studio-run-deploy-snapshot-")));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const modsDir = join(root, "Mods");
  const installed = join(modsDir, STUDIO_RUN_MOD_ID, STUDIO_RUN_MAP_SCRIPT_PATH);
  await applyGeneratedFilePlan(buildSwooperStudioMapModFilePlan(), {
    outputRoot: join(modsDir, STUDIO_RUN_MOD_ID),
  });
  await writeFile(installed, "previous");
  const workspaceRoot = join(root, "workspace");
  const installation = tryAcquireInstallation(modsDir);
  if (!installation) throw new Error("Missing fixture installation.");
  onTestFinished(installation.release);
  const deploy = vi.fn(installation.deploy);
  const deployFiles = vi.fn(installation.deployFiles);
  const ports = createMapRealization({
    repoRoot: root,
    workspaceRoot,
    installation: { ...installation, deploy, deployFiles },
  });
  const abort = new AbortController();
  const { signal } = abort;
  const requestId = "run-deploy-snapshot";
  const launchEnvelope = preparedRequest();
  return {
    root,
    workspaceRoot,
    modsDir,
    installed,
    ports,
    installation,
    deploy,
    deployFiles,
    abort,
    signal,
    requestId,
    launchEnvelope,
  };
}

async function generationFixture() {
  const fixture = await installationFixture();
  const { ports, signal, requestId, launchEnvelope, workspaceRoot } = fixture;
  const generationManifest = await ports.writeManifest({ requestId, launchEnvelope }, signal);
  const { path } = generationManifest;
  const { generatedModRoot } = studioRunWorkspacePaths(requestId, { workspaceRoot });
  const original = await readFile(path, "utf8");
  const other = buildStudioRunGenerationManifest(
    buildStudioRunGenerationManifestPayload({
      requestId,
      launchEnvelope: { ...launchEnvelope, seed: 12346 },
    })
  );
  expect(other.payload.runArtifactId).toBe(generationManifest.runArtifactId);
  expect(other.generationManifestDigest).not.toBe(generationManifest.generationManifestDigest);
  return {
    ...fixture,
    generatedModRoot,
    path,
    other,
    original,
    generationManifest,
    generateMod: () => ports.generate(generationManifest, signal),
  };
}

function preparedRequest(): LaunchEnvelope {
  const setupConfig = {
    gameOptions: {},
    mapOptions: {},
    playerOptions: [{ playerId: 0, options: {} }],
  };
  const canonicalConfig = standardMapConfigs.find((map) => map.id === "swooper-earthlike");
  if (!canonicalConfig) throw new Error("Missing Earthlike fixture.");
  return {
    seed: 12345,
    gameSeed: 54321,
    worldSettings: { mapSize: "MAPSIZE_STANDARD" },
    setupConfig,
    canonicalConfig,
  };
}

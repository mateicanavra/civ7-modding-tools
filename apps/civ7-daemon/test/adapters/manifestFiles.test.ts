import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { JsonWireObject } from "@civ7/mapgen-config";
import {
  createRunArtifactId,
  parseStudioRunGenerationManifest,
  type StudioRunGenerationManifestInput,
} from "@civ7/studio-run-workspace";
import { describe, expect, test } from "vitest";
import {
  readStudioRunGenerationManifest,
  studioRunWorkspacePaths,
  writeStudioRunGenerationManifest,
} from "../../src/runtime/adapters/studio-run-files.js";

describe("Studio Run manifest storage", () => {
  test("allocates request workspace paths and a stable artifact id", () => {
    const paths = studioRunWorkspacePaths("studio-run-in-game-test", {
      workspaceRoot: "/tmp/studio-runs",
    });

    expect(createRunArtifactId("studio-run-in-game-test")).toMatch(/^run-[a-f0-9]{20}$/);
    expect(paths).toEqual({
      workspaceRoot: "/tmp/studio-runs",
      requestRoot: "/tmp/studio-runs/studio-run-in-game-test",
      generationManifestPath: "/tmp/studio-runs/studio-run-in-game-test/generation-manifest.json",
      generatedModRoot: "/tmp/studio-runs/studio-run-in-game-test/generated-mod",
    });
    expect(() =>
      studioRunWorkspacePaths("../escape", { workspaceRoot: "/tmp/studio-runs" })
    ).toThrow("safe storage key");
    expect(() => studioRunWorkspacePaths(".", { workspaceRoot: "/tmp/studio-runs" })).toThrow(
      "safe storage key"
    );
    expect(() => studioRunWorkspacePaths("..", { workspaceRoot: "/tmp/studio-runs" })).toThrow(
      "safe storage key"
    );
  });

  test("binds identical evidence to distinct roots without choosing a process default", async () => {
    const root = await mkdtemp(join(await realpath(tmpdir()), "studio-run-roots-"));
    try {
      const input = manifestInput();
      const write = (workspaceRoot: string) =>
        writeStudioRunGenerationManifest({ manifestInput: input, workspaceRoot });
      const a = await write(join(root, "a"));
      const b = await write(join(root, "b"));
      expect(a.path).not.toBe(b.path);
      expect(a.correlation).toEqual(b.correlation);
      expect(await readFile(a.path)).toEqual(await readFile(b.path));
      await expect(write("relative")).rejects.toThrow("absolute");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("does not write a manifest for a canceled request", async () => {
    const workspaceRoot = await mkdtemp(join(await realpath(tmpdir()), "studio-run-aborted-"));
    try {
      const input = manifestInput();
      const signal = AbortSignal.abort(new Error("run canceled"));
      await expect(
        writeStudioRunGenerationManifest({ workspaceRoot, manifestInput: input, signal })
      ).rejects.toThrow("run canceled");
      const paths = studioRunWorkspacePaths(input.requestId, { workspaceRoot });
      await expect(readFile(paths.generationManifestPath)).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("writes exactly one manifest under the request workspace", async () => {
    const workspaceRoot = await mkdtemp(
      join(await realpath(tmpdir()), "studio-run-generation-manifest-")
    );
    try {
      const requestId = "studio-run-in-game-write";
      const written = await writeStudioRunGenerationManifest({
        manifestInput: manifestInput({ requestId }),
        workspaceRoot,
      });

      expect(written.path).toBe(resolve(workspaceRoot, requestId, "generation-manifest.json"));
      expect(written.runArtifactId).toBe(createRunArtifactId(requestId));
      expect(written.correlation).toMatchObject({
        requestId,
        runArtifactId: written.runArtifactId,
        generationManifestDigest: written.generationManifestDigest,
      });
      const manifest = await readStudioRunGenerationManifest(written.path);
      expect(manifest.generationManifestDigest).toBe(written.generationManifestDigest);
      expect(JSON.parse(await readFile(written.path, "utf8"))).toEqual(manifest);
      expect(Object.isFrozen(manifest)).toBe(true);
      expect(Object.isFrozen(manifest.payload)).toBe(true);
      expect(Object.isFrozen(manifest.payload.launchEnvelope)).toBe(true);
      expect(Object.isFrozen(manifest.payload.launchEnvelope.canonicalConfig)).toBe(true);

      await expect(
        writeStudioRunGenerationManifest({
          manifestInput: manifestInput({ requestId }),
          workspaceRoot,
        })
      ).rejects.toThrow();
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("reads and writes manifests only in their own request directory", async () => {
    const workspaceRoot = await mkdtemp(
      join(await realpath(tmpdir()), "studio-run-manifest-path-")
    );
    try {
      const written = await writeStudioRunGenerationManifest({
        manifestInput: manifestInput({ requestId: "first" }),
        workspaceRoot,
      });
      const other = studioRunWorkspacePaths("second", { workspaceRoot });
      const copy = await readFile(written.path);
      await mkdir(other.requestRoot);
      await writeFile(other.generationManifestPath, copy, { mode: 0o600 });
      await expect(readStudioRunGenerationManifest(other.generationManifestPath)).rejects.toThrow(
        "request workspace"
      );
      const renamed = join(workspaceRoot, "first", "other.json");
      await writeFile(renamed, copy);
      await expect(readStudioRunGenerationManifest(renamed)).rejects.toThrow("request workspace");

      const linked = studioRunWorkspacePaths("linked", { workspaceRoot });
      await symlink(other.requestRoot, linked.requestRoot, "dir");
      await rm(other.generationManifestPath);
      await expect(
        writeStudioRunGenerationManifest({
          manifestInput: manifestInput({ requestId: "linked" }),
          workspaceRoot,
        })
      ).rejects.toThrow("request workspace");
      await expect(readFile(other.generationManifestPath)).rejects.toMatchObject({
        code: "ENOENT",
      });
      await expect(readStudioRunGenerationManifest(written.path)).resolves.toMatchObject({
        generationManifestDigest: written.generationManifestDigest,
      });
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("reuses the frozen request only while its directory and bytes still match", async () => {
    const workspaceRoot = await mkdtemp(join(await realpath(tmpdir()), "studio-run-check-"));
    try {
      const input = manifestInput({ config: { nested: { value: 1 } } });
      const written = await writeStudioRunGenerationManifest({
        manifestInput: input,
        workspaceRoot,
      });
      const original = await readFile(written.path, "utf8");
      const admitted = await written.read();
      const nested = admitted.payload.launchEnvelope.canonicalConfig.config.nested;
      expect(nested).toEqual({ value: 1 });
      expect(Object.isFrozen(nested)).toBe(true);

      await writeFile(written.path, original + " ");
      await expect(written.read()).rejects.toThrow("changed after admission");
      await writeFile(written.path, original);
      expect(await written.read()).toBe(admitted);

      const { requestRoot } = studioRunWorkspacePaths(input.requestId, { workspaceRoot });
      await rename(requestRoot, requestRoot + ".old");
      await mkdir(requestRoot, { mode: 0o700 });
      await writeFile(written.path, original, { mode: 0o600 });
      await expect(written.read()).rejects.toThrow("workspace was replaced");
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("rejects a linked manifest even with byte-identical content", async () => {
    const workspaceRoot = await mkdtemp(join(await realpath(tmpdir()), "studio-run-link-"));
    try {
      const written = await writeStudioRunGenerationManifest({
        manifestInput: manifestInput(),
        workspaceRoot,
      });
      await rename(written.path, written.path + ".old");
      await symlink(written.path + ".old", written.path);
      await expect(written.read()).rejects.toThrow("request workspace");
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("does not create the workspace through a linked ancestor", async () => {
    const root = await mkdtemp(join(await realpath(tmpdir()), "studio-run-ancestor-"));
    try {
      await symlink(root, join(root, "alias"), "dir");
      await expect(
        writeStudioRunGenerationManifest({
          manifestInput: manifestInput(),
          workspaceRoot: join(root, "alias", "nested", "workspace"),
        })
      ).rejects.toThrow("workspace directory");
      await expect(readFile(join(root, "nested"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("gives sequential same-content requests fresh manifest identity", async () => {
    const workspaceRoot = await mkdtemp(
      join(await realpath(tmpdir()), "studio-run-manifest-freshness-")
    );
    try {
      const firstWritten = await writeStudioRunGenerationManifest({
        manifestInput: manifestInput({ requestId: "studio-run-first", resources: "balanced" }),
        workspaceRoot,
      });
      const repeatWritten = await writeStudioRunGenerationManifest({
        manifestInput: manifestInput({ requestId: "studio-run-repeat", resources: "balanced" }),
        workspaceRoot,
      });
      const first = await readStudioRunGenerationManifest(firstWritten.path);
      const repeat = await readStudioRunGenerationManifest(repeatWritten.path);

      expect(parseStudioRunGenerationManifest(first)).toEqual(first);
      expect(parseStudioRunGenerationManifest(repeat)).toEqual(repeat);
      expect(firstWritten.path).not.toBe(repeatWritten.path);
      expect(first.payload.requestId).not.toBe(repeat.payload.requestId);
      expect(first.payload.workspace.requestRoot).not.toBe(repeat.payload.workspace.requestRoot);
      expect(first.payload.runArtifactId).not.toBe(repeat.payload.runArtifactId);
      expect(first.generationManifestDigest).not.toBe(repeat.generationManifestDigest);
      expect(first.payload.canonicalConfigDigest).toBe(repeat.payload.canonicalConfigDigest);
      expect(first.payload.launchEnvelopeDigest).toBe(repeat.payload.launchEnvelopeDigest);
      expect(first.payload.launchEnvelope.worldSettings.resources).toBe("balanced");
      expect(repeat.payload.launchEnvelope.worldSettings.resources).toBe("balanced");
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("finalizes snapshot bytes and digest before filesystem awaits", async () => {
    const workspaceRoot = await mkdtemp(
      join(await realpath(tmpdir()), "studio-run-manifest-snapshot-")
    );
    try {
      const mutableConfig = { nested: { label: "before" } };
      const input = manifestInput({
        config: mutableConfig,
        requestId: "studio-run-manifest-snapshot",
      });
      const writing = writeStudioRunGenerationManifest({
        manifestInput: input,
        workspaceRoot,
      });
      mutableConfig.nested.label = "after";

      const written = await writing;
      const serialized = await readFile(written.path, "utf8");
      const manifest = await readStudioRunGenerationManifest(written.path);

      expect(serialized).toContain('"label": "before"');
      expect(serialized).not.toContain('"label": "after"');
      expect(manifest.generationManifestDigest).toBe(written.generationManifestDigest);
      expect(manifest.payload.launchEnvelope.canonicalConfig.config).toEqual({
        nested: { label: "before" },
      });
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });
});

function manifestInput(
  overrides: Readonly<{
    requestId?: string;
    config?: JsonWireObject;
    resources?: NonNullable<
      StudioRunGenerationManifestInput["launchEnvelope"]["worldSettings"]["resources"]
    >;
  }> = {}
): StudioRunGenerationManifestInput {
  const config = overrides.config ?? {};
  const canonicalConfig = {
    id: "studio-current",
    name: "Studio Current",
    description: "Current Studio editor configuration.",
    recipe: "standard" as const,
    sortIndex: 9999,
    latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
    config,
  };
  const launchEnvelope = {
    seed: 43,
    gameSeed: 47,
    worldSettings: {
      mapSize: "MAPSIZE_STANDARD",
      ...(overrides.resources === undefined ? {} : { resources: overrides.resources }),
    },
    setupConfig: {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: {} }],
    },
    canonicalConfig,
  };
  return {
    requestId: overrides.requestId ?? "studio-run-in-game-digest",
    launchEnvelope,
  };
}

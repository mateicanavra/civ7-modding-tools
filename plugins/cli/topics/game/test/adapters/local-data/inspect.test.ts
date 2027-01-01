import { type DirectoryEntry, FileReadFailure, type ReadFiles } from "@civ7/filesystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, Path } from "effect";
import { expect, test, vi } from "vitest";
import inspect from "../../../src/commands/game/local-data/inspect";
import { localFiles } from "../../../src/services";
import { run } from "../../run";

const files: ReadFiles = {
  list: (path) =>
    Effect.succeed(path === "/virtual" ? [{ name: "game.sqlite", kind: "file" as const }] : null),
  metadata: () => Effect.succeed({ sizeBytes: 42, mtimeMs: 0 }),
  tail: () => {
    throw new Error("unexpected log read");
  },
};
function inventory(selected: ReadFiles) {
  const host = {
    paths: Path.layer,
    defaultRootSegments: () => ["/virtual"],
    findSqlite3Path: () => "/bin/sqlite3",
    readTableCount: vi.fn(() => ({ tableCount: 1 })),
  };
  const get = vi.fn(() => selected);
  return { result: run(inspect(host), ["--json"], { resources: { get }, clients: {} }), host, get };
}

test("only the selected provider supplies metadata, a virtual path never reaches sqlite3", async () => {
  const { host, get, result } = inventory(files);
  expect(await result).toMatchObject({
    ok: true,
    inventory: { exists: true, databases: [{ relativePath: "game.sqlite", sizeBytes: 42 }] },
  });
  expect(host.readTableCount).not.toHaveBeenCalled();
  expect(get).toHaveBeenCalledExactlyOnceWith(localFiles);
});

test("absent data returns an empty inventory while access refusal fails", async () => {
  expect(await inventory({ ...files, list: () => Effect.succeed(null) }).result).toMatchObject({
    inventory: { exists: false, logs: [], saves: [], databases: [] },
  });
  const denied = new FileReadFailure({ reason: "unavailable", message: "denied" });
  await expect(
    inventory({ ...files, list: () => Effect.fail(denied) }).result
  ).rejects.toMatchObject({ message: "denied" });
});

test("the selected path layer resolves the root, nested inventory and bounded log window", async () => {
  const root = "D:\\Civ VII\\selected";
  const database = root + "\\cache\\local.sqlite";
  const entries = new Map<string, DirectoryEntry[]>([
    [root, [{ kind: "directory", name: "cache" }]],
    [root + "\\cache", [{ kind: "file", name: "local.sqlite" }]],
    [root + "\\Saves", [{ kind: "directory", name: "SinglePlayer" }]],
    [root + "\\Saves\\SinglePlayer", [{ kind: "file", name: "first.Civ7Save" }]],
    [root + "\\Logs", [{ kind: "file", name: "Modding.log" }]],
  ]);
  const tails: string[] = [];
  const selected: ReadFiles = {
    list: (dir) => Effect.succeed(entries.get(dir) ?? null),
    metadata: (file) => Effect.succeed({ sizeBytes: 42, mtimeMs: 0, nativePath: file }),
    tail: (file, limit) => {
      expect(limit).toBe(2 ** 20);
      tails.push(file);
      return Effect.succeed(
        file === root + "\\Logs\\Modding.log"
          ? {
              bytes: new TextEncoder().encode("[2026-12-31 19:01:00] Map Script: second.js\r\n"),
              revision: "same",
              truncated: false,
            }
          : null
      );
    },
  };
  const host = {
    paths: NodePath.layerWin32,
    defaultRootSegments: vi.fn(() => ["D:\\Civ VII", "selected"]),
    findSqlite3Path: vi.fn(() => "sqlite3"),
    readTableCount: vi.fn(() => ({ tableCount: 1 })),
  };
  const command = inspect(host);
  const bindings = { resources: { get: () => selected }, clients: {} };
  expect(
    await run(command, ["--app-support-dir", "D:/Civ VII/previous/../selected", "--json"], bindings)
  ).toMatchObject({
    inventory: {
      appSupportDir: root,
      databases: [{ path: database, relativePath: "cache\\local.sqlite", tableCount: 1 }],
      saves: [{ relativePath: "Saves\\SinglePlayer\\first.Civ7Save" }],
      logs: [{ relativePath: "Logs\\Modding.log" }],
    },
  });
  expect(host.defaultRootSegments).not.toHaveBeenCalled();
  expect(host.readTableCount).toHaveBeenCalledExactlyOnceWith("sqlite3", database);
  expect(await run(command, ["--map-generation", "--json"], bindings)).toMatchObject({
    generation: { script: "second.js", summary: null, missingStarts: null },
  });
  expect(host.defaultRootSegments).toHaveBeenCalledTimes(1);
  expect(host.findSqlite3Path).toHaveBeenCalledTimes(1);
  expect(tails).toEqual(
    ["Modding", "GameCore", "Scripting", "Modding"].map((name) => root + "\\Logs\\" + name + ".log")
  );
});

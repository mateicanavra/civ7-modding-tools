import { FileReadFailure, type ReadFiles } from "@civ7/filesystem";
import { Effect } from "effect";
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
    root: () => "/virtual",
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

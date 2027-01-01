import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { Effect, FileSystem } from "effect";
import { expect, test } from "vitest";
import { nodeReads } from "../../reads.js";

const acquire = FileSystem.FileSystem.pipe(Effect.provide(NodeFileSystem.layer));

test("only regular files supply bounded tails and native metadata", async ({ onTestFinished }) => {
  const root = mkdtempSync(join(tmpdir(), "file-observation-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "regular");
  const alias = join(root, "alias");
  writeFileSync(file, "old-tail");
  mkdirSync(join(root, "child"));
  symlinkSync(file, alias);
  const files = nodeReads(await Effect.runPromise(acquire));
  expect(await Effect.runPromise(files.list(root))).toEqual(
    expect.arrayContaining([
      { name: "regular", kind: "file" },
      { name: "child", kind: "directory" },
    ])
  );
  expect(await Effect.runPromise(files.metadata(file))).toMatchObject({
    sizeBytes: 8,
    nativePath: file,
  });
  const first = await Effect.runPromise(files.tail(file, 4));
  expect(first?.truncated).toBe(true);
  expect(new TextDecoder().decode(first?.bytes)).toBe("tail");
  expect(await Effect.runPromise(files.tail(alias, 4))).toBeNull();
  expect(await Effect.runPromise(files.tail(join(root, "missing"), 4))).toBeNull();
  expect(await Effect.runPromise(files.metadata(alias))).toBeNull();
  await expect(Effect.runPromise(files.tail(file, 2 ** 20 + 1))).rejects.toMatchObject({
    reason: "unavailable",
  });
  renameSync(file, join(root, "old"));
  writeFileSync(file, "old-tail");
  expect((await Effect.runPromise(files.tail(file, 4)))?.revision).not.toBe(first?.revision);
});

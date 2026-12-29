import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { copyDirectoryRecursive, findProjectRoot } from "../../src/index";

test("copies selected files below the nearest workspace without publishing excluded entries", () => {
  const root = mkdtempSync(join(tmpdir(), "civ7-copy-"));
  onTestFinished(() => rmSync(root, { force: true, recursive: true }));
  const source = join(root, "workspace");
  const nested = join(source, "nested");
  const dest = join(root, "staging");
  mkdirSync(nested, { recursive: true });
  for (const dir of [root, source]) writeFileSync(join(dir, "package.json"), '{"workspaces":[]}');
  writeFileSync(join(nested, "index.js"), "source");
  writeFileSync(join(nested, "index.map"), "not shipped");

  expect(findProjectRoot(nested)).toBe(source);
  const summary = copyDirectoryRecursive(source, dest, {
    filter: (file, entry) => entry.isDirectory() || file.endsWith(".js"),
  });
  expect(summary).toEqual({ copiedFiles: 1, skippedEntries: 2, errors: 0 });
  expect(readFileSync(join(dest, "nested/index.js"), "utf8")).toBe("source");
  expect(existsSync(join(dest, "nested/index.map"))).toBe(false);
  expect(existsSync(join(dest, "package.json"))).toBe(false);
  expect(readFileSync(join(nested, "index.map"), "utf8")).toBe("not shipped");
});

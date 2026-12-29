import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SaxesParser } from "saxes";
import { expect, onTestFinished, test } from "vitest";

const app = join(import.meta.dirname, "..");

function outputDirectory() {
  const cwd = mkdtempSync(join(tmpdir(), "civ7-playground-"));
  onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function build(cwd: string, entry: string, root = app) {
  execFileSync("bun", [join(root, "src", entry)], { cwd, stdio: "pipe" });
}

// Read the loader's registrations, not the SDK builders that generated them.
function registrations(dist: string) {
  const items: string[][] = [];
  const parser = new SaxesParser();
  const tags: string[] = [];
  let scope = "";
  let criteria = "";
  parser.on("opentag", ({ name, attributes }) => {
    tags.push(name);
    if (name === "ActionGroup") {
      scope = attributes.scope;
      criteria = attributes.criteria;
    }
  });
  parser.on("text", (text) => {
    if (tags.at(-1) === "Item") items.push([scope, criteria, tags.at(-2)!, text]);
  });
  parser.on("closetag", () => {
    tags.pop();
  });
  parser.write(readFileSync(join(dist, "mod-test.modinfo"), "utf8")).close();
  return items;
}

test("the generated mod ships both local icons in the shell and game", () => {
  const dist = join(app, "example-generated-mod");
  const rows = registrations(dist);
  for (const [, , , path] of rows) {
    expect(statSync(join(dist, path)).isFile(), path).toBe(true);
  }
  for (const [source, name, xml, gameCriteria] of [
    ["civ-icon.png", "civ_sym_gondor", "civilizations/gondor/icons.xml", "always"],
    ["unit-icon.png", "scout.png", "units/gondor-scout/icons.xml", "age-antiquity-current"],
  ]) {
    const file = `imports/${name}`;
    expect(rows.filter((row) => row[3] === file).sort()).toEqual([
      ["game", "always", "ImportFiles", file],
      ["shell", "always", "ImportFiles", file],
    ]);
    expect(rows.filter((row) => row[3] === xml).sort()).toEqual([
      ["game", gameCriteria, "UpdateIcons", xml],
      ["shell", "always", "UpdateIcons", xml],
    ]);
    expect(readFileSync(join(dist, xml), "utf8")).toContain(`fs://game/mod-test/${name}`);
    expect(readFileSync(join(dist, file))).toEqual(readFileSync(join(app, "src/assets", source)));
  }
});

test("the SQL example copies its script for shell and Antiquity text updates", () => {
  const cwd = outputDirectory();
  build(cwd, "examples/import-sql-file.ts");
  const dist = join(cwd, "dist");
  const file = "imports/example.sql";
  expect(registrations(dist).sort()).toEqual([
    ["game", "age-antiquity-current", "UpdateText", file],
    ["shell", "always", "UpdateText", file],
  ]);
  expect(readFileSync(join(dist, file))).toEqual(readFileSync(join(app, "src/assets/example.sql")));
});

test("a missing unit icon cannot clear a working build or borrow the civilization icon", () => {
  const cwd = outputDirectory();
  const root = join(cwd, "source");
  cpSync(join(app, "src"), join(root, "src"), { recursive: true });
  symlinkSync(join(app, "node_modules"), join(root, "node_modules"), "junction");
  const source = join(root, "src/assets/unit-icon.png");
  const installed = join(cwd, "example-generated-mod/imports/scout.png");
  const run = () => build(cwd, "build.ts", root);

  // The example PNGs currently match. Distinct payloads expose a swapped input.
  writeFileSync(source, "original scout");
  run();
  expect(readFileSync(installed, "utf8")).toBe("original scout");

  rmSync(source);
  expect(run).toThrow(/unit-icon\.png/);
  expect(readFileSync(installed, "utf8")).toBe("original scout");

  writeFileSync(source, "repaired scout");
  run();
  expect(readFileSync(installed, "utf8")).toBe("repaired scout");
});

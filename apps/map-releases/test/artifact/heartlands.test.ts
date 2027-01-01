import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { SaxesParser } from "saxes";
import { mapFiles } from "../../src/plans/heartlands.js";
import { project } from "../../src/products/heartlands.js";

const inputDir = resolve(import.meta.dirname, "../../dist/heartlands");
const modId = "orison-heartlands";
const script = "maps/orison-heartlands.js";
const selection = "{orison-heartlands}/maps/orison-heartlands.js";
const shipped = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, "../../../..", project.directory, `${modId}.config.json`),
    "utf8"
  )
);
const paths = ["config.xml", script, "orison-heartlands.modinfo", "text.xml"];

test("the released script carries the program compiled from the emitted definition", () => {
  const renderer = new URL(import.meta.resolve("@civ7/map-realization"));
  const receipt = JSON.parse(readFileSync(new URL("program.json", renderer), "utf8"));
  const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
  expect(digest(readFileSync(renderer))).toBe(receipt.rendererSha256);
  expect(digest(readFileSync(new URL(import.meta.resolve("@civ7/orison-heartlands"))))).toBe(
    receipt.heartlandsSha256
  );
  const source = readFileSync(join(inputDir, script));
  const boundary = source.indexOf(10);
  expect(boundary).toBeGreaterThan(0);
  // Minification can rename the headless adapter. Its simulation diagnostics still survive.
  expect(source.includes("[SimulatedMap]")).toBe(false);
  expect(digest(source.subarray(boundary + 1))).toBe(receipt.heartlandsProgramSha256);
});

test("setup and gameplay reference the same installed map and localized name", () => {
  const files = readdirSync(inputDir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(inputDir, join(entry.parentPath, entry.name)).replaceAll(sep, "/"))
    .sort();
  expect(files).toEqual(paths);
  const manifest = new SaxesParser();
  let scope = "";
  let value = "";
  const stack: string[] = [];
  const items: string[][] = [];
  const ids: string[] = [];
  let title = "";
  manifest.on("opentag", ({ name, attributes }) => {
    if (name === "Mod") ids.push(attributes.id);
    if (name === "ActionGroup") scope = attributes.scope;
    stack.push(name);
    value = "";
  });
  manifest.on("text", (text) => {
    value += text;
  });
  manifest.on("closetag", ({ name }) => {
    stack.pop();
    if (name === "Name") title = value;
    if (name === "Item") items.push([scope, stack.at(-1)!, value]);
    if (name === "ActionGroup") scope = "";
  });
  manifest.write(readFileSync(join(inputDir, "orison-heartlands.modinfo"), "utf8")).close();
  expect(ids).toEqual([modId, "base-standard"]);
  expect(title).toBe("Orison: Heartlands");
  expect(items).toEqual([
    ["shell", "UpdateDatabase", "config.xml"],
    ["shell", "UpdateText", "text.xml"],
    ["game", "UpdateText", "text.xml"],
    ["game", "ImportFiles", script],
  ]);

  const rows: Record<string, string>[] = [];
  const config = new SaxesParser();
  config.on("opentag", ({ name, attributes }) => {
    if (name === "Row") rows.push(attributes);
  });
  config.write(readFileSync(join(inputDir, "config.xml"), "utf8")).close();
  expect(rows).toEqual([
    {
      File: selection,
      Name: "LOC_MAP_ORISON_HEARTLANDS_NAME",
      Description: "LOC_MAP_ORISON_HEARTLANDS_DESCRIPTION",
      SortIndex: "513",
    },
    {
      ParameterID: "MapSeaLevel",
      ConfigurationGroup: "Map",
      ConfigurationKey: "MapScript",
      Operator: "NotEquals",
      ConfigurationValue: selection,
    },
  ]);

  const text = new SaxesParser();
  const messages = new Map<string, string>();
  let tag = "";
  text.on("opentag", ({ name, attributes }) => {
    if (name === "Row") tag = attributes.Tag;
    value = "";
  });
  text.on("text", (part) => {
    value += part;
  });
  text.on("closetag", ({ name }) => {
    if (name === "Text") messages.set(tag, value);
  });
  text.write(readFileSync(join(inputDir, "text.xml"), "utf8")).close();
  expect(messages.get(rows[0].Name)).toBe(title);
  expect(messages.get(rows[0].Description)).toBe(shipped.description);
});

test("a malformed script identity cannot escape its registration", () => {
  expect(() => mapFiles([])).toThrow("Incomplete release membership");
  expect(() => mapFiles([{ ...shipped, id: "../other" }])).toThrow("Invalid map registration");
});

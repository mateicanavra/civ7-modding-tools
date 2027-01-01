import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import crawl from "../../../src/commands/data/crawl";
import { run } from "../../run";
import { Crawl, withFiles } from "../../xml";

test("crawl reads one explicit XML file and records an openable link without changing the manifest", async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "civ7 graph-"));
  const source = path.join(dir, "Layer #1.XML");
  const out = path.join(dir, "graph");
  try {
    await fs.writeFile(
      source,
      '<Database><Traits><Row TraitType="TRAIT_TEST" /></Traits></Database>'
    );
    await run(Crawl, ["TRAIT_TEST", out, "--root", source]);
    const dot = await fs.readFile(path.join(out, "graph.dot"), "utf8");
    expect(dot).toContain(pathToFileURL(source).href);
    expect(dot).toContain("Layer%20%231.XML");
    expect(await fs.readFile(path.join(out, "manifest.txt"), "utf8")).toBe(source);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("a failed read after the base layer leaves the previous graph intact", async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "civ7 read-"));
  const out = path.join(dir, "graph");
  const patch = path.join(dir, "02.xml");
  try {
    await fs.writeFile(
      path.join(dir, "01.xml"),
      '<Database><Traits><Row TraitType="TRAIT_TEST" /></Traits></Database>'
    );
    await fs.writeFile(patch, "<Database/>");
    await fs.mkdir(out);
    await fs.writeFile(path.join(out, "graph.json"), "previous graph");
    const failed = crawl(
      withFiles((files) => ({
        readFile: (file) =>
          file === patch ? files.readFile(patch + ".missing") : files.readFile(file),
      }))
    );
    await expect(run(failed, ["TRAIT_TEST", out, "--root", dir])).rejects.toThrow(/02\.xml/);
    expect(await fs.readdir(out)).toEqual(["graph.json"]);
    expect(await fs.readFile(path.join(out, "graph.json"), "utf8")).toBe("previous graph");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

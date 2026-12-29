import {
  existsSync,
  promises as fs,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import Crawl from "../../../src/commands/data/crawl";
import Render from "../../../src/commands/data/render";
import Slice from "../../../src/commands/data/slice";
import Unzip from "../../../src/commands/data/unzip";
import Zip from "../../../src/commands/data/zip";
import { run } from "../../run";

test("one resource profile survives archive, extraction, graph generation, rendering and slicing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "civ7 data-"));
  const config = join(dir, "profile.jsonc");
  const seed = "LEADER_TEST";
  const input = join(dir, "source");
  const output = join(dir, "output");
  const graph = join(output, "reports", seed);
  const args = ["--config", config];
  const selected = [...args, "--profile", "fixture"];
  const xml =
    '<Database><Leaders><Row LeaderType="LEADER_TEST" TraitType="TRAIT_TEST"/></Leaders></Database>';
  const document = (name: string) =>
    JSON.stringify({
      inputs: { installDir: input },
      outputs: { graph: { dir: "reports" } },
      profiles: {
        fixture: {
          outputs: { baseDir: output, zip: { name: name + ".zip" }, unzip: { dir: "data" } },
          zip: { include: [name + "/*"] },
        },
      },
    });
  try {
    for (const name of ["A", "B"]) {
      mkdirSync(join(input, name), { recursive: true });
      writeFileSync(join(input, name, "file.xml"), xml);
    }
    writeFileSync(config, document("A"));
    // Change the on-disk selection immediately after the command reads it.
    const read = fs.readFile.bind(fs);
    let reads = 0;
    const spy = vi.spyOn(fs, "readFile").mockImplementation(async (file, options) => {
      const data = await read(file, options);
      if (file === config) {
        reads++;
        writeFileSync(config, document("B"));
      }
      return data;
    });
    try {
      await run(Zip, ["fixture", ...args]);
      expect(reads).toBe(1);
    } finally {
      spy.mockRestore();
    }
    expect(existsSync(join(output, "archives", "A.zip"))).toBe(true);
    expect(existsSync(join(output, "archives", "B.zip"))).toBe(false);
    writeFileSync(config, document("A"));
    await run(Unzip, ["fixture", ...args]);
    expect(readFileSync(join(output, "data", "A", "file.xml"), "utf8")).toBe(xml);
    expect(existsSync(join(output, "data", "B"))).toBe(false);
    await run(Crawl, [seed, ...selected]);
    expect(readFileSync(join(graph, "graph.json"), "utf8")).toContain(seed);
    await run(Render, [seed, ...selected]);
    expect(readFileSync(join(graph, "graph.svg"), "utf8")).toContain("<svg");
    await run(Slice, [join(graph, "manifest.txt"), ...selected]);
    expect(readFileSync(join(graph, "slice", "A", "file.xml"), "utf8")).toBe(xml);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

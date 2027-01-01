import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, vi } from "vitest";
import { run } from "../../run";
import { Crawl, Explore, Slice } from "../../xml";

test("explore orders the full tree before rendering the surviving rows and their sources", async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "civ7 layers-"));
  const out = path.join(dir, "graph");
  const root = path.join(dir, "layers");
  const alias = path.join(dir, "alias");
  const source = path.join(alias, "a", "Z #.XML");
  const effects = path.join(alias, "z-effects.xml");
  vi.stubEnv("CI", "true");
  try {
    await fs.mkdir(root);
    await fs.symlink(root, alias, "junction");
    await fs.mkdir(path.dirname(source));
    await fs.writeFile(
      source,
      '<Database>\r\n<Traits><Row TraitType="TRAIT_TEST" ModifierId="NEW" /></Traits></Database>\r\n'
    );
    await fs.writeFile(
      path.join(root, "a-1.XML"),
      '<Database><Traits><Delete TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    await fs.writeFile(
      path.join(root, "00 base.xml"),
      '<Database><Traits><Row TraitType="TRAIT_TEST" ModifierId="OLD" /></Traits></Database>'
    );
    await fs.writeFile(
      path.join(root, "ignore.txt"),
      '<Database><Traits><Delete TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    await fs.writeFile(
      effects,
      '<GameEffects><Modifier id="NEW" effect="EFFECT_TEST"/></GameEffects>'
    );
    await run(Explore, ["TRAIT_TEST", out, "--root", alias, "--no-open"]);
    const read = (name: string) => fs.readFile(path.join(out, name), "utf8");
    const crawl = path.join(dir, "crawl");
    await run(Crawl, ["TRAIT_TEST", crawl, "--root", alias]);
    for (const name of ["graph.json", "graph.dot", "manifest.txt"]) {
      expect(await fs.readFile(path.join(crawl, name), "utf8")).toBe(await read(name));
    }
    expect(JSON.parse(await read("graph.json")).nodes).toMatchObject([
      { file: source, row: { ModifierId: "NEW" } },
      { file: effects, row: { ModifierId: "NEW", Effect: "EFFECT_TEST" } },
    ]);
    expect(await read("manifest.txt")).toBe([source, effects].join("\n"));
    expect(await read("graph.dot")).toContain(pathToFileURL(source).href);
    expect(await read("graph.svg")).toContain("<svg");
    expect(await read("graph.html")).toContain(pathToFileURL(source).href);
    await run(Slice, [path.join(out, "manifest.txt"), "--root", root]);
    const mixed = path.join(crawl, "manifest.txt");
    await fs.writeFile(mixed, [await fs.realpath(source), effects, ""].join("\r\n"));
    await run(Slice, [mixed, "--root", alias]);
    for (const file of [source, effects]) {
      for (const report of [out, crawl]) {
        const copy = path.join(report, "slice", path.relative(alias, file));
        expect(await fs.readFile(copy)).toEqual(await fs.readFile(file));
      }
    }
  } finally {
    vi.unstubAllEnvs();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

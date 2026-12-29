import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, vi } from "vitest";
import Explore from "../../../src/commands/data/explore";
import Slice from "../../../src/commands/data/slice";
import { run } from "../../run";

test("explore orders the full tree before rendering the surviving rows and their sources", async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "civ7 layers-"));
  const out = path.join(dir, "graph");
  const source = path.join(dir, "03-patch", "new.xml");
  const effects = path.join(dir, "05-effects.xml");
  vi.stubEnv("CI", "true");
  try {
    await fs.mkdir(path.dirname(source));
    await fs.writeFile(
      source,
      '<Database><Traits><Row TraitType="TRAIT_TEST" ModifierId="NEW" /></Traits></Database>'
    );
    await fs.writeFile(
      path.join(dir, "02-delete.XML"),
      '<Database><Traits><Delete TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    await fs.writeFile(
      path.join(dir, "01-base.xml"),
      '<Database><Traits><Row TraitType="TRAIT_TEST" ModifierId="OLD" /></Traits></Database>'
    );
    await fs.writeFile(
      path.join(dir, "04-ignore.txt"),
      '<Database><Traits><Delete TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    await fs.writeFile(
      effects,
      '<GameEffects><Modifier id="NEW" effect="EFFECT_TEST"/></GameEffects>'
    );
    await run(Explore, ["TRAIT_TEST", out, "--root", dir]);
    const read = (name: string) => fs.readFile(path.join(out, name), "utf8");
    expect(JSON.parse(await read("graph.json")).nodes).toMatchObject([
      { file: source, row: { ModifierId: "NEW" } },
      { file: effects, row: { ModifierId: "NEW", Effect: "EFFECT_TEST" } },
    ]);
    expect(await read("manifest.txt")).toBe([source, effects].join("\n"));
    expect(await read("graph.dot")).toContain(pathToFileURL(source).href);
    expect(await read("graph.svg")).toContain("<svg");
    expect(await read("graph.html")).toContain(pathToFileURL(source).href);
    await run(Slice, [path.join(out, "manifest.txt"), "--root", dir]);
    for (const file of [source, effects]) {
      const copy = path.join(out, "slice", path.relative(dir, file));
      expect(await fs.readFile(copy)).toEqual(await fs.readFile(file));
    }
  } finally {
    vi.unstubAllEnvs();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

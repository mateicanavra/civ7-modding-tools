import { Effect } from "effect";
import { expect, test } from "vitest";
import { Crawl, directory, Explore, invoke, platform, Slice } from "../../xml";

test("explore orders the full tree before rendering the surviving rows and their sources", () =>
  Effect.gen(function* () {
    const { fs, dir, path, join } = yield* directory;
    const out = join(dir, "graph");
    const root = join(dir, "layers");
    const alias = join(dir, "alias");
    const source = join(alias, "a", "Z #.XML");
    const effects = join(alias, "z-effects.xml");
    yield* fs.makeDirectory(root);
    yield* fs.symlink(root, alias);
    yield* fs.makeDirectory(path.dirname(source));
    yield* fs.writeFileString(
      source,
      '<Database>\r\n<Traits><Row TraitType="TRAIT_TEST" ModifierId="NEW" /></Traits></Database>\r\n'
    );
    yield* fs.writeFileString(
      join(root, "a-1.XML"),
      '<Database><Traits><Delete TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    yield* fs.writeFileString(
      join(root, "00 base.xml"),
      '<Database><Traits><Row TraitType="TRAIT_TEST" ModifierId="OLD" /></Traits></Database>'
    );
    yield* fs.writeFileString(
      join(root, "ignore.txt"),
      '<Database><Traits><Delete TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    yield* fs.writeFileString(
      effects,
      '<GameEffects><Modifier id="NEW" effect="EFFECT_TEST"/></GameEffects>'
    );
    yield* invoke(Explore, ["TRAIT_TEST", out, "--root", alias, "--no-open"]);
    const crawl = join(dir, "crawl");
    yield* invoke(Crawl, ["TRAIT_TEST", crawl, "--root", alias]);
    for (const name of ["graph.json", "graph.dot", "manifest.txt"]) {
      expect(yield* fs.readFile(join(crawl, name))).toEqual(yield* fs.readFile(join(out, name)));
    }
    const read = (name: string) => fs.readFileString(join(out, name));
    expect(JSON.parse(yield* read("graph.json")).nodes).toMatchObject([
      { file: source, row: { ModifierId: "NEW" } },
      { file: effects, row: { ModifierId: "NEW", Effect: "EFFECT_TEST" } },
    ]);
    expect(yield* read("manifest.txt")).toBe([source, effects].join("\n"));
    const url = (yield* path.toFileUrl(source)).href;
    expect(yield* read("graph.dot")).toContain(url);
    expect(yield* read("graph.svg")).toContain("<svg");
    expect(yield* read("graph.html")).toContain(url);
    yield* invoke(Slice, [join(out, "manifest.txt"), "--root", root]);
    const mixed = join(crawl, "manifest.txt");
    yield* fs.writeFileString(mixed, [yield* fs.realPath(source), effects, ""].join("\r\n"));
    yield* invoke(Slice, [mixed, "--root", alias]);
    for (const file of [source, effects]) {
      const original = yield* fs.readFile(file);
      for (const report of [out, crawl]) {
        const copy = join(report, "slice", path.relative(alias, file));
        expect(yield* fs.readFile(copy)).toEqual(original);
      }
    }
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

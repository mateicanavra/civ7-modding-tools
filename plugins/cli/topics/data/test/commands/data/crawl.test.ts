import { Effect } from "effect";
import { expect, test } from "vitest";
import crawl from "../../../src/commands/data/crawl";
import { Crawl, directory, invoke, platform, rejection, withFiles } from "../../xml";

const trait = '<Database><Traits><Row TraitType="TRAIT_TEST" /></Traits></Database>';

test("crawl reads one explicit XML file and records an openable link without changing the manifest", () =>
  Effect.gen(function* () {
    const { fs, dir, path, join } = yield* directory;
    const source = join(dir, "Layer #1.XML");
    const out = join(dir, "graph");
    yield* fs.writeFileString(source, trait);
    yield* invoke(Crawl, ["TRAIT_TEST", out, "--root", source]);
    const dot = yield* fs.readFileString(join(out, "graph.dot"));
    expect(dot).toContain((yield* path.toFileUrl(source)).href);
    expect(dot).toContain("Layer%20%231.XML");
    expect(yield* fs.readFileString(join(out, "manifest.txt"))).toBe(source);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

test("a failed read after the base layer leaves the previous graph intact", () =>
  Effect.gen(function* () {
    const { fs, dir, join } = yield* directory;
    const out = join(dir, "graph");
    const base = join(dir, "01.xml");
    const patch = join(dir, "02.xml");
    yield* fs.writeFileString(base, trait);
    yield* fs.writeFileString(patch, "<Database/>");
    yield* fs.makeDirectory(out);
    yield* fs.writeFileString(join(out, "graph.json"), "previous graph");
    const reads: string[] = [];
    const failed = crawl(
      withFiles((files) => ({
        readFile: (file) => {
          reads.push(file);
          return files.readFile(file === patch ? patch + ".missing" : file);
        },
      }))
    );
    expect(yield* rejection(failed, ["TRAIT_TEST", out, "--root", dir])).toMatchObject({
      message: expect.stringMatching(/02\.xml/),
    });
    expect(reads).toEqual([base, patch]);
    expect(yield* fs.readDirectory(out)).toEqual(["graph.json"]);
    expect(yield* fs.readFileString(join(out, "graph.json"))).toBe("previous graph");
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

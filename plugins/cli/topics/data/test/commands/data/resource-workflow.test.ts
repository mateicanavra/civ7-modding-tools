import { Effect } from "effect";
import { expect, test } from "vitest";
import zip from "../../../src/commands/data/zip";
import { Crawl, directory, invoke, platform, Render, Slice, Unzip, withFiles } from "../../xml";

test("one resource profile survives archive, extraction, graph generation, rendering and slicing", () =>
  Effect.gen(function* () {
    const { fs, dir, join } = yield* directory;
    const config = join(dir, "profile.jsonc");
    const seed = "LEADER_TEST";
    const input = join(dir, "source");
    const output = join(dir, "output");
    const graph = join(output, "reports", seed);
    const args = ["--config", config];
    const selected = [...args, "--profile", "fixture"];
    const xml = Buffer.from(
      '<Database>\r\n<Leaders><Row LeaderType="LEADER_TEST" TraitType="TRAIT_TEST"/></Leaders></Database>\r\n'
    );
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
    yield* fs.makeDirectory(join(input, "A"), { recursive: true });
    yield* fs.makeDirectory(join(input, "B"));
    yield* fs.writeFile(join(input, "A", "file.xml"), xml);
    yield* fs.writeFileString(join(input, "B", "file.xml"), "<Database/>");
    yield* fs.writeFileString(config, document("A"));

    // Switch the profile on disk after Zip reads it, before it selects the archive and inputs.
    let reads = 0;
    const Zip = zip(
      withFiles((files) => ({
        readFileString: (file, encoding) =>
          files.readFileString(file, encoding).pipe(
            Effect.tap(() => {
              if (file !== config) return Effect.void;
              reads++;
              return files.writeFileString(config, document("B"));
            })
          ),
      }))
    );
    yield* invoke(Zip, ["fixture", ...args]);
    expect(reads).toBe(1);
    expect(yield* fs.readFileString(config)).toBe(document("B"));
    expect(yield* fs.exists(join(output, "archives", "A.zip"))).toBe(true);
    expect(yield* fs.exists(join(output, "archives", "B.zip"))).toBe(false);

    yield* fs.writeFileString(config, document("A"));
    yield* invoke(Unzip, ["fixture", ...args]);
    const extracted = join(output, "data", "A", "file.xml");
    expect(yield* fs.readFile(extracted)).toEqual(xml);
    expect(yield* fs.exists(join(output, "data", "B"))).toBe(false);
    yield* invoke(Crawl, [seed, ...selected]);
    expect(yield* fs.readFileString(join(graph, "graph.json"))).toContain(seed);
    const manifest = join(graph, "manifest.txt");
    expect(yield* fs.readFileString(manifest)).toBe(extracted);
    yield* invoke(Render, [seed, ...selected]);
    expect(yield* fs.readFileString(join(graph, "graph.svg"))).toContain("<svg");
    yield* invoke(Slice, [manifest, ...selected]);
    expect(yield* fs.readFile(join(graph, "slice", "A", "file.xml"))).toEqual(xml);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

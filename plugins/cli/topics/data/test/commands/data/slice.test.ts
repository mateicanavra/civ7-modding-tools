import { Effect } from "effect";
import { expect, test } from "vitest";
import { Crawl, directory, invoke, platform, rejection, Slice } from "../../xml";

const xml = '<Database>\r\n<Leaders><Row LeaderType="LEADER_TEST"/></Leaders></Database>\r\n';

test("a single-file graph can be sliced with the same root and preserves the original bytes", () =>
  Effect.gen(function* () {
    const { fs, dir, join } = yield* directory;
    const file = join(dir, "one file.XML");
    const graph = join(dir, "graph");
    const bytes = Buffer.from("\uFEFF" + xml);
    yield* fs.writeFile(file, bytes);
    yield* invoke(Crawl, ["LEADER_TEST", graph, "--root", file]);
    yield* invoke(Slice, [join(graph, "manifest.txt"), "--root", file]);
    expect(yield* fs.readFile(join(graph, "slice", "one file.XML"))).toEqual(bytes);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

test("a file alias works in either direction and the selected root names the copy", () =>
  Effect.gen(function* () {
    const { fs, dir, path, join } = yield* directory;
    const source = join(dir, "Z #.XML");
    const alias = join(dir, "Custom #1.XML");
    yield* fs.writeFileString(source, xml);
    yield* fs.symlink(source, alias);
    for (const [producer, consumer] of [
      [source, alias],
      [alias, source],
    ] as const) {
      const out = join(dir, path.basename(producer) + "-report");
      yield* invoke(Crawl, ["LEADER_TEST", out, "--root", producer]);
      const manifest = join(out, "manifest.txt");
      expect(yield* fs.readFileString(manifest)).toBe(producer);
      yield* invoke(Slice, [manifest, "--root", consumer]);
      const slice = join(out, "slice");
      expect(yield* fs.readDirectory(slice)).toEqual([path.basename(consumer)]);
      expect(yield* fs.readFile(join(slice, path.basename(consumer)))).toEqual(Buffer.from(xml));
    }
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

test("a mismatched root or missing input cannot yield a successful slice", () =>
  Effect.gen(function* () {
    const { fs, dir, join } = yield* directory;
    const root = join(dir, "xml");
    const manifest = join(dir, "manifest.txt");
    const args = [manifest, "--root", root];
    yield* fs.makeDirectory(root);
    yield* fs.makeDirectory(root + "-other");
    const wrong = join(root + "-other", "other.xml");
    yield* fs.writeFileString(wrong, "<Database/>");
    const first = join(root, "other.xml");
    const link = join(root, "escape.xml");
    yield* fs.copyFile(wrong, first);
    yield* fs.symlink(wrong, link);
    for (const outside of [wrong, link, "other.xml"]) {
      yield* fs.writeFileString(manifest, [first, outside].join("\r\n"));
      expect(yield* rejection(Slice, args)).toMatchObject({
        message: expect.stringContaining("outside the selected XML root"),
      });
      expect(yield* fs.exists(join(dir, "slice"))).toBe(false);
    }
    yield* fs.writeFileString(manifest, [first, join(root, "missing.xml")].join("\n"));
    expect(yield* rejection(Slice, args)).toMatchObject({
      code: "ENOENT",
      message: expect.stringMatching(/missing\.xml/),
    });
    expect(yield* fs.exists(join(dir, "slice"))).toBe(false);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

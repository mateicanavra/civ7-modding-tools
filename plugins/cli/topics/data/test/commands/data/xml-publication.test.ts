import { Effect, FileSystem, Path } from "effect";
import { expect, test } from "vitest";
import crawl from "../../../src/commands/data/crawl";
import explore from "../../../src/commands/data/explore";
import slice from "../../../src/commands/data/slice";
import { run } from "../../run";
import { Crawl, Explore, platform, Slice, withFiles } from "../../xml";

const directory = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dir = yield* fs.makeTempDirectoryScoped({ prefix: "civ7 xml-" });
  return { fs, dir, join: path.join };
});

const snapshot = Effect.fnUntraced(function* (directory: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = new Map<string, Uint8Array>();
  for (const name of yield* fs.readDirectory(directory))
    files.set(name, yield* fs.readFile(path.join(directory, name)));
  return files;
});

const invoke = (...args: Parameters<typeof run>) => Effect.tryPromise(() => run(...args));
const rejection = (...args: Parameters<typeof run>) =>
  invoke(...args).pipe(
    Effect.flip,
    Effect.map((failure) => failure.cause)
  );

const trait = (id: string) =>
  `<Database><Traits><Row TraitType="TRAIT_TEST" ModifierId="${id}"/></Traits></Database>`;

test("a failed viewer write or second promotion leaves the original report usable by slice", () =>
  Effect.gen(function* () {
    const { fs, dir, join } = yield* directory;
    const root = join(dir, "layers");
    const report = join(dir, "report");
    const first = join(root, "00.xml");
    yield* fs.makeDirectory(root);
    yield* fs.writeFileString(first, trait("FIRST"));
    yield* fs.writeFileString(join(root, "01.xml"), trait("NEW"));
    yield* invoke(Explore, ["TRAIT_TEST", report, "--root", first, "--no-open"]);
    yield* fs.writeFileString(join(report, "notes.txt"), "keep");
    const before = yield* snapshot(report);
    const args = ["TRAIT_TEST", report, "--root", root];
    const missing = join(dir, "missing", "failure");
    const failViewer = explore(
      withFiles((files) => ({
        writeFileString: (file, text, options) =>
          files.writeFileString(text.includes("<html") ? missing : file, text, options),
      }))
    );
    expect(yield* rejection(failViewer, [...args, "--no-open"])).toMatchObject({
      code: "ENOENT",
    });
    expect(yield* snapshot(report)).toEqual(before);

    const json = join(report, "graph.json");
    const dot = join(report, "graph.dot");
    let promoted = false;
    let failed = false;
    const failDot = crawl(
      withFiles((files) => ({
        rename: (from, to) => {
          if (to === json) promoted = true;
          if (to === dot && promoted && !failed) {
            failed = true;
            return files.rename(missing, to);
          }
          return files.rename(from, to);
        },
      }))
    );
    expect(yield* rejection(failDot, args)).toMatchObject({ code: "ENOENT" });
    expect(failed).toBe(true);
    expect(yield* snapshot(report)).toEqual(before);
    const manifest = join(report, "manifest.txt");
    yield* invoke(Slice, [manifest, "--root", root]);
    expect(yield* snapshot(join(report, "slice"))).toEqual(
      new Map([["00.xml", Buffer.from(trait("FIRST"))]])
    );
    yield* invoke(Crawl, args);
    expect(yield* fs.readFileString(json)).toContain("NEW");
    expect(yield* fs.readFileString(manifest)).toBe(join(root, "01.xml"));
    expect(yield* fs.readFileString(join(report, "notes.txt"))).toBe("keep");
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

test("a failed restore retains the backup and removes newly published files", () =>
  Effect.gen(function* () {
    const { fs, dir, join } = yield* directory;
    const source = join(dir, "one.xml");
    const report = join(dir, "report");
    const dot = join(report, "graph.dot");
    yield* fs.writeFileString(source, trait("NEW"));
    yield* fs.makeDirectory(report);
    yield* fs.writeFileString(dot, "old dot");
    const noDot = crawl(
      withFiles((files) => ({
        rename: (from, to) => files.rename(to === dot ? join(dir, "missing") : from, to),
      }))
    );
    const failure = yield* rejection(noDot, ["TRAIT_TEST", report, "--root", source]);
    const entries = yield* fs.readDirectory(report);
    expect(entries).toEqual([expect.stringMatching(/^\.civ7-xml-/)]);
    const stage = join(report, entries[0]);
    expect(failure).toMatchObject({ message: expect.stringContaining(stage) });
    expect(yield* fs.readFileString(join(stage, "previous", "graph.dot"))).toBe("old dot");
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

test("a blocked output or failed second copy preserves the entire previous slice", () =>
  Effect.gen(function* () {
    const { fs, dir, join } = yield* directory;
    const root = join(dir, "layers");
    const dest = join(dir, "slice");
    const manifest = join(dir, "manifest.txt");
    const first = join(root, "first.xml");
    const last = join(root, "last.xml");
    yield* fs.makeDirectory(root);
    yield* fs.writeFileString(first, trait("NEW"));
    yield* fs.writeFileString(last, trait("LAST"));
    yield* fs.writeFileString(manifest, [first, last].join("\n"));
    yield* fs.makeDirectory(dest);
    yield* fs.writeFileString(join(dest, "first.xml"), "old first");
    const blocked = join(dest, "last.xml");
    yield* fs.makeDirectory(blocked);
    const args = [manifest, "--root", root];
    expect(yield* rejection(Slice, args)).toMatchObject({
      message: expect.stringMatching(/last\.xml/),
    });
    expect(yield* fs.readFileString(join(dest, "first.xml"))).toBe("old first");
    yield* fs.remove(blocked, { recursive: true });
    yield* fs.symlink(last, blocked);
    expect(yield* rejection(Slice, args)).toMatchObject({
      message: expect.stringMatching(/last\.xml/),
    });
    expect(yield* fs.readFileString(join(dest, "first.xml"))).toBe("old first");
    expect(yield* fs.readLink(blocked)).toBe(last);
    yield* fs.remove(blocked);
    yield* fs.writeFileString(blocked, "old last");
    const before = yield* snapshot(dest);
    let copies = 0;
    const failCopy = slice(
      withFiles((files) => ({
        copyFile: (source, output) =>
          files.copyFile(++copies === 2 ? last + ".missing" : source, output),
      }))
    );
    expect(yield* rejection(failCopy, args)).toMatchObject({ code: "ENOENT" });
    expect(copies).toBe(2);
    expect(yield* snapshot(dest)).toEqual(before);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

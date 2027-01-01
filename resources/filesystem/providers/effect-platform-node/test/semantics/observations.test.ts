import { Effect, FileSystem, Path } from "effect";
import { expect, test } from "vitest";
import { nodePlatform, nodeReads } from "../../reads.js";

test("only regular files supply bounded tails and native metadata", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const files = yield* nodeReads;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "file-observation-" });
    const file = path.join(root, "regular");
    const alias = path.join(root, "alias");
    const child = path.join(root, "child");
    yield* fs.writeFileString(file, "old-tail");
    yield* fs.makeDirectory(child);
    yield* fs.symlink(file, alias);

    const entries = yield* files.list(root);
    expect(entries).toHaveLength(2);
    expect(entries).toEqual(
      expect.arrayContaining([
        { name: "regular", kind: "file" },
        { name: "child", kind: "directory" },
      ])
    );
    expect(yield* files.metadata(file)).toMatchObject({ sizeBytes: 8, nativePath: file });
    const first = yield* files.tail(file, 4);
    expect(first?.truncated).toBe(true);
    expect(new TextDecoder().decode(first?.bytes)).toBe("tail");
    expect(yield* files.tail(alias, 4)).toBeNull();
    expect(yield* files.metadata(alias)).toBeNull();
    expect(yield* files.tail(child, 4)).toBeNull();
    expect(yield* files.list(file)).toBeNull();

    const missing = path.join(root, "missing");
    expect(yield* files.list(missing)).toBeNull();
    expect(yield* files.metadata(missing)).toBeNull();
    expect(yield* files.tail(missing, 4)).toBeNull();
    expect((yield* Effect.flip(files.tail(file, 2 ** 20 + 1))).reason).toBe("unavailable");

    yield* fs.rename(file, path.join(root, "old"));
    yield* fs.writeFileString(file, "old-tail");
    const replacement = yield* files.tail(file, 4);
    expect(replacement?.bytes).toEqual(first?.bytes);
    expect(replacement?.revision).not.toBe(first?.revision);
  }).pipe(Effect.scoped, Effect.provide(nodePlatform), Effect.runPromise));

test("a linked parent is inapplicable and failed lookups stay distinct from missing files", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const files = yield* nodeReads;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "file-lookup-" });
    const link = path.join(root, "linked");
    yield* fs.writeFileString(path.join(root, "regular"), "A");
    yield* fs.symlink(root, link);
    expect(yield* files.list(link)).toBeNull();
    expect(yield* files.tail(path.join(link, "regular"), 1)).toBeNull();

    // A cycle forces a real lookup error even for users who can read every file.
    const loop = path.join(root, "loop");
    yield* fs.symlink(loop, loop);
    const blocked = path.join(loop, "child");
    expect((yield* Effect.flip(files.list(blocked))).reason).toBe("unavailable");
    expect((yield* Effect.flip(files.metadata(blocked))).reason).toBe("unavailable");
    expect((yield* Effect.flip(files.tail(path.join(blocked, "file"), 1))).reason).toBe(
      "unavailable"
    );
  }).pipe(Effect.scoped, Effect.provide(nodePlatform), Effect.runPromise));

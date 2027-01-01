import { Cause, Deferred, Effect, Exit, Fiber, FileSystem, Path } from "effect";
import { expect, test } from "vitest";
import { nodePlatform, nodeReads } from "../../reads.js";

const currentFile = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "file-lifecycle-" });
  const file = path.join(root, "current");
  yield* fs.writeFileString(file, "A");
  return { fs, file, before: path.join(root, "before") };
});

test("a replacement while the handle is open refuses the observation and closes the handle", () =>
  Effect.gen(function* () {
    const { fs, file, before } = yield* currentFile;
    const opened = yield* Deferred.make<FileSystem.File>();
    const files = yield* nodeReads.pipe(
      Effect.provideService(FileSystem.FileSystem, {
        ...fs,
        open: (name, options) =>
          fs.open(name, options).pipe(
            Effect.tap((handle) => Deferred.succeed(opened, handle)),
            Effect.tap(() => fs.rename(file, before)),
            Effect.tap(() => fs.writeFileString(file, "B"))
          ),
      })
    );

    expect((yield* Effect.flip(files.tail(file, 1))).reason).toBe("changed");
    const handle = yield* Deferred.await(opened);
    expect((yield* Effect.flip(handle.stat)).reason.cause).toMatchObject({ code: "EBADF" });
    expect(yield* fs.readFileString(before)).toBe("A");
    expect(yield* fs.readFileString(file)).toBe("B");
  }).pipe(Effect.scoped, Effect.provide(nodePlatform), Effect.runPromise));

test("a symlink substituted just before open is refused even when it points to the original", () =>
  Effect.gen(function* () {
    const { fs, file, before } = yield* currentFile;
    const files = yield* nodeReads.pipe(
      Effect.provideService(FileSystem.FileSystem, {
        ...fs,
        open: (name, options) =>
          fs
            .rename(file, before)
            .pipe(Effect.andThen(fs.symlink(before, file)), Effect.andThen(fs.open(name, options))),
      })
    );

    expect((yield* Effect.flip(files.tail(file, 1))).reason).toBe("unavailable");
    expect(yield* fs.readLink(file)).toBe(before);
  }).pipe(Effect.scoped, Effect.provide(nodePlatform), Effect.runPromise));

test("interrupting a pending observation closes the real handle before the fixture is removed", () =>
  Effect.gen(function* () {
    const { fs, file } = yield* currentFile;
    const opened = yield* Deferred.make<FileSystem.File>();
    const files = yield* nodeReads.pipe(
      Effect.provideService(FileSystem.FileSystem, {
        ...fs,
        open: (name, options) =>
          fs.open(name, options).pipe(
            Effect.tap((handle) => Deferred.succeed(opened, handle)),
            Effect.andThen(Effect.never)
          ),
      })
    );

    const job = yield* Effect.forkChild(files.tail(file, 1));
    const handle = yield* Effect.raceFirst(
      Deferred.await(opened),
      Fiber.join(job).pipe(Effect.andThen(Effect.die("Observation returned before open")))
    );
    expect((yield* handle.stat).type).toBe("File");
    yield* Fiber.interrupt(job);
    const exit = yield* Fiber.await(job);
    expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true);
    expect((yield* Effect.flip(handle.stat)).reason.cause).toMatchObject({ code: "EBADF" });
  }).pipe(Effect.scoped, Effect.provide(nodePlatform), Effect.runPromise));

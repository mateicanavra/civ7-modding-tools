import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { Deferred, Effect, Fiber, FileSystem } from "effect";
import { expect, test } from "vitest";
import { nodeReads } from "../../reads.js";

const acquire = FileSystem.FileSystem.pipe(Effect.provide(NodeFileSystem.layer));

test("a replacement while the handle is open refuses the observation and closes the handle", async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "file-replaced-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "current");
  writeFileSync(file, "A");
  let closed = false;
  const fs = await Effect.runPromise(acquire);
  const files = nodeReads({
    ...fs,
    open: (name, opts) =>
      fs.open(name, opts).pipe(
        Effect.tap(() =>
          Effect.gen(function* () {
            yield* Effect.addFinalizer(() =>
              Effect.sync(() => {
                closed = true;
              })
            );
            renameSync(file, join(root, "before"));
            writeFileSync(file, "B");
          })
        )
      ),
  });
  await expect(Effect.runPromise(files.tail(file, 1))).rejects.toMatchObject({ reason: "changed" });
  expect(closed).toBe(true);
});

test("interrupting a pending read releases the operation scope", async ({ onTestFinished }) => {
  const root = mkdtempSync(join(tmpdir(), "file-cancel-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "current");
  writeFileSync(file, "A");
  let closed = false;
  await Effect.runPromise(
    Effect.gen(function* () {
      const fs = yield* acquire;
      const opened = yield* Deferred.make<void>();
      const files = nodeReads({
        ...fs,
        open: (name, opts) =>
          fs.open(name, opts).pipe(
            Effect.tap(() =>
              Effect.gen(function* () {
                yield* Effect.addFinalizer(() =>
                  Effect.sync(() => {
                    closed = true;
                  })
                );
                yield* Deferred.succeed(opened, undefined);
                return yield* Effect.never;
              })
            )
          ),
      });
      const job = yield* Effect.forkChild(files.tail(file, 1));
      yield* Deferred.await(opened);
      yield* Fiber.interrupt(job);
    })
  );
  expect(closed).toBe(true);
});

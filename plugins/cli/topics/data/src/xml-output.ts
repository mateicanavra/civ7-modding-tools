import { Effect, FileSystem, Path } from "effect";
import { resourceFailure } from "./resource-failure.js";

type Output = { name: string; text: string } | { name: string; source: string };

export function graphFiles(result: {
  json: unknown;
  dot: string;
  manifestFiles: readonly string[];
  svg?: string;
  html?: string;
}): Output[] {
  const files: Output[] = [
    { name: "graph.json", text: JSON.stringify(result.json, null, 2) },
    { name: "graph.dot", text: result.dot },
  ];
  if (result.svg) files.push({ name: "graph.svg", text: result.svg });
  if (result.html) files.push({ name: "graph.html", text: result.html });
  files.push({ name: "manifest.txt", text: result.manifestFiles.join("\n") });
  return files;
}

// Keep unrelated files in place. Stage every write and copy on the destination volume
// before replacing named files. A graph's manifest is always published last.
export const publishXml = Effect.fnUntraced(function* (
  operation: "crawl" | "explore" | "render" | "slice",
  directory: string,
  files: readonly Output[]
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const existing = (name: string) =>
    fs.lstat(name).pipe(
      Effect.catchIf(
        (e) => e.reason._tag === "NotFound",
        () => Effect.succeed(undefined)
      )
    );
  const blocked = (file: string) =>
    resourceFailure(operation, new Error(`Cannot publish XML output at ${file}`));
  const directories = new Set([directory]);
  const outputs = new Set<string>();
  for (const { name } of files) {
    const output = path.join(directory, name);
    if (outputs.has(output)) return yield* Effect.fail(blocked(output));
    outputs.add(output);
    let parent = directory;
    for (const segment of name.split(path.sep).slice(0, -1)) {
      parent = path.join(parent, segment);
      directories.add(parent);
    }
  }
  for (const dir of directories) {
    if (outputs.has(dir)) return yield* Effect.fail(blocked(dir));
    const info = yield* existing(dir);
    if (info && info.type !== "Directory") return yield* Effect.fail(blocked(dir));
  }
  const previous = new Set<string>();
  for (const output of outputs) {
    const info = yield* existing(output);
    if (info && info.type !== "File") return yield* Effect.fail(blocked(output));
    if (info) previous.add(output);
  }

  yield* fs.makeDirectory(directory, { recursive: true });
  let keepBackup = false;
  const stage = yield* Effect.acquireRelease(
    fs.makeTempDirectory({ directory, prefix: ".civ7-xml-" }),
    (dir) =>
      keepBackup ? Effect.void : fs.remove(dir, { recursive: true, force: true }).pipe(Effect.orDie)
  );
  const ready: { temporary: string; output: string; backup?: string }[] = [];
  for (const [i, file] of files.entries()) {
    const temporary = path.join(stage, String(i));
    const output = path.join(directory, file.name);
    if ("text" in file) yield* fs.writeFileString(temporary, file.text);
    else yield* fs.copyFile(file.source, temporary);
    const backup = previous.has(output) ? path.join(stage, "previous", file.name) : undefined;
    if (backup) yield* fs.makeDirectory(path.dirname(backup), { recursive: true });
    ready.push({ temporary, output, backup });
  }
  for (const dir of directories) {
    if (dir !== directory) yield* fs.makeDirectory(dir, { recursive: true });
  }
  // Only move named files. Keep the old bytes until the last rename succeeds.
  yield* Effect.uninterruptible(
    Effect.gen(function* () {
      const undo: Array<() => ReturnType<typeof fs.rename>> = [];
      const result = yield* Effect.result(
        Effect.gen(function* () {
          for (const { temporary, output, backup } of ready) {
            if (backup) {
              yield* fs.rename(output, backup);
              undo.push(() => fs.rename(backup, output));
            }
            yield* fs.rename(temporary, output);
            if (!backup) undo.push(() => fs.remove(output));
          }
        })
      );
      if (result._tag === "Success") return;
      for (const restore of undo.reverse()) {
        if ((yield* Effect.result(restore()))._tag === "Failure") keepBackup = true;
      }
      if (keepBackup)
        return yield* Effect.fail(
          resourceFailure(
            operation,
            new Error(`Could not restore all XML outputs. Recover previous files from ${stage}`, {
              cause: result.failure,
            })
          )
        );
      return yield* Effect.fail(result.failure);
    })
  );
}, Effect.scoped);

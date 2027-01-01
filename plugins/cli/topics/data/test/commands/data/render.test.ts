import { Effect, PlatformError } from "effect";
import { expect, test } from "vitest";
import render from "../../../src/commands/data/render";
import { directory, invoke, platform, Render, rejection, withFiles } from "../../xml";

test("an explicit DOT file bypasses config and preserves missing input errors", () =>
  Effect.gen(function* () {
    const { dir, fs, join } = yield* directory;
    const source = join(dir, "one.dot");
    const output = join(dir, "viewer", "out.svg");
    const args = [source, output, "--config", join(dir, "missing.jsonc")];
    expect(yield* rejection(Render, args)).toMatchObject({
      code: "ENOENT",
      message: expect.stringContaining("one.dot"),
    });
    yield* fs.writeFileString(source, "digraph { explicit }");
    yield* invoke(Render, args);
    expect(yield* fs.readFileString(output)).toContain("explicit");
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

test("a partial SVG write through a directory alias preserves the previous report", () =>
  Effect.gen(function* () {
    const { dir, fs, join } = yield* directory;
    const report = join(dir, "report");
    const alias = join(dir, "linked report");
    yield* fs.makeDirectory(report);
    yield* fs.symlink(report, alias);
    const source = join(report, "graph.dot");
    const output = join(alias, "custom #1.svg");
    const args = [source, output];
    yield* fs.writeFileString(source, "digraph { replacement }");
    yield* fs.writeFileString(output, "previous SVG");
    yield* fs.writeFileString(join(report, "notes"), "keep");
    let wrote = false;
    const failed = render(
      withFiles((files) => ({
        writeFileString: (file, text) =>
          files.writeFileString(file, text.slice(0, 12)).pipe(
            Effect.flatMap(() => {
              wrote = true;
              return Effect.fail(
                PlatformError.systemError({
                  _tag: "Unknown",
                  module: "FileSystem",
                  method: "writeFileString",
                  cause: Object.assign(new Error("no space left on device"), { code: "ENOSPC" }),
                })
              );
            })
          ),
      }))
    );
    expect(yield* rejection(failed, args)).toMatchObject({ code: "ENOSPC" });
    expect(wrote).toBe(true);
    expect(yield* fs.readFileString(output)).toBe("previous SVG");
    expect((yield* fs.readDirectory(report)).sort()).toEqual([
      "custom #1.svg",
      "graph.dot",
      "notes",
    ]);
    yield* invoke(Render, args);
    expect(yield* fs.readFileString(output)).toContain("replacement");
    expect(yield* fs.readFileString(join(report, "notes"))).toBe("keep");
    expect(yield* fs.readLink(alias)).toBe(report);
    const link = join(alias, "linked.svg");
    yield* fs.symlink(output, link);
    yield* fs.writeFileString(source, "digraph { updated }");
    yield* invoke(Render, [source, link]);
    expect(yield* fs.readLink(link)).toBe(output);
    expect(yield* fs.readFileString(output)).toContain("updated");
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

test("render reads its profile and DOT from the provided filesystem and writes beside the input", () =>
  Effect.gen(function* () {
    const { dir, fs, join } = yield* directory;
    const config = join(dir, "config.jsonc");
    const graph = join(dir, "views", "LEADER_TEST");
    const reads: string[] = [];
    const command = render(
      withFiles((files) => ({
        readFileString: (file) => {
          reads.push(file);
          if (file === config)
            return Effect.succeed(
              JSON.stringify({
                profiles: { fixture: { outputs: { baseDir: dir, graph: { dir: "views" } } } },
              })
            );
          if (file === join(graph, "graph.dot")) return Effect.succeed("digraph { configured }");
          return files.readFileString(file);
        },
      }))
    );
    yield* invoke(command, ["LEADER_TEST", "--profile", "fixture", "--config", config]);
    expect(reads).toEqual([config, join(graph, "graph.dot")]);
    expect(yield* fs.readFileString(join(graph, "graph.svg"))).toContain("configured");
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

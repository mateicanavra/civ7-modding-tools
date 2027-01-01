import { Effect } from "effect";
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

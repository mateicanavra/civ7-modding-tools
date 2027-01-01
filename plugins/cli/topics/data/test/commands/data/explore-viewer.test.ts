import { ux } from "@oclif/core";
import { Effect, FileSystem, Path } from "effect";
import { expect, test, vi } from "vitest";
import { run } from "../../run";
import { Explore, platform } from "../../xml";

// Exercise the actual parser, graph and viewer selection without a listener or browser.
const { listen, targets } = vi.hoisted(() => ({
  listen: vi.fn((_port: number, _host: string, ready: () => void) => ready()),
  targets: [] as string[],
}));
vi.mock("node:http", () => ({
  createServer: () => ({
    listen,
    address: () => ({ port: 43123 }),
    once: (event: string, callback: () => void) => {
      if (event === "close") queueMicrotask(callback);
    },
  }),
}));
vi.mock("node:child_process", () => ({
  spawn: (_cmd: string, args: string[]) => {
    targets.push(args[args.length - 1]);
    return { on() {}, unref() {} };
  },
}));

test("Explore prints the served viewer URL and honors local and online launch choices", ({
  onTestFinished,
}) => {
  const stdout = vi.spyOn(ux, "stdout").mockImplementation(() => {});
  const tty = Object.getOwnPropertyDescriptor(process.stdout, "isTTY");
  onTestFinished(() => {
    if (tty) Object.defineProperty(process.stdout, "isTTY", tty);
    else Reflect.deleteProperty(process.stdout, "isTTY");
    vi.unstubAllEnvs();
    stdout.mockRestore();
  });
  Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: true });
  vi.stubEnv("CI", undefined);

  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const dir = yield* fs.makeTempDirectoryScoped({ prefix: "civ7 viewer-" });
    const source = path.join(dir, "layer.xml");
    const out = path.join(dir, "report");
    yield* fs.writeFileString(
      source,
      '<Database><Traits><Row TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    const explore = (...flags: string[]) =>
      Effect.tryPromise(() => run(Explore, ["TRAIT_TEST", out, "--root", source, ...flags]));
    yield* explore("--no-open");
    expect(targets).toEqual([]);
    expect(listen).not.toHaveBeenCalled();
    yield* explore();
    expect(targets.splice(0)).toEqual([path.join(out, "graph.html")]);

    const viewer = "http://localhost:43123/graph.html";
    yield* explore("--serve", "--no-open");
    expect(listen).toHaveBeenCalledWith(3000, "127.0.0.1", expect.any(Function));
    expect(stdout).toHaveBeenCalledWith(expect.stringContaining(viewer));
    expect(targets).toEqual([]);
    yield* explore("--serve");
    expect(targets.splice(0)).toEqual([viewer]);
    yield* explore("--serve", "--no-open", "--openOnline");
    expect(targets).toEqual([
      expect.stringMatching(/^https:\/\/dreampuf\.github\.io\/GraphvizOnline\//),
    ]);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise);
});

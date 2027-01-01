import { ux } from "@oclif/core";
import { Effect } from "effect";
import { expect, test, vi } from "vitest";
import exploreCommand from "../../../src/commands/data/explore";
import { directory, Explore, invoke, platform, withFiles } from "../../xml";

// Exercise the actual parser, graph and viewer selection without a listener or browser.
type Handler = (
  request: { url: string },
  response: {
    statusCode: number;
    setHeader(name: string, value: string): void;
    end(body: string | Uint8Array): void;
  }
) => Promise<void>;

const { listen, targets, beforeClose } = vi.hoisted(() => ({
  listen: vi.fn((_port: number, _host: string, ready: () => void) => ready()),
  targets: [] as string[],
  beforeClose: vi.fn(async (_handle: Handler) => {}),
}));
vi.mock("node:http", () => ({
  createServer: (handle: Handler) => ({
    listen,
    address: () => ({ port: 43123 }),
    once: (event: string, callback: () => void) => {
      if (event === "close") void beforeClose(handle).then(callback);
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
    const { fs, path, dir } = yield* directory;
    const source = path.join(dir, "layer.xml");
    const out = path.join(dir, "report");
    yield* fs.writeFileString(
      source,
      '<Database><Traits><Row TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    const explore = (...flags: string[]) =>
      invoke(Explore, ["TRAIT_TEST", out, "--root", source, ...flags]);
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
    expect(targets.splice(0)).toEqual([
      expect.stringMatching(/^https:\/\/dreampuf\.github\.io\/GraphvizOnline\//),
    ]);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise);
});

test("served reports use the command filesystem until the HTTP server closes", () =>
  Effect.gen(function* () {
    const { fs, join, dir } = yield* directory;
    const source = join(dir, "layer.xml");
    const out = join(dir, "report");
    yield* fs.writeFileString(
      source,
      '<Database><Traits><Row TraitType="TRAIT_TEST"/></Traits></Database>'
    );
    const reads: string[] = [];
    const command = exploreCommand(
      withFiles((files) => ({
        readFile: (file) => {
          if (file !== source) reads.push(file);
          // A failure after a successful stat remains a server error.
          if (file === join(out, "manifest.txt")) return files.readFile(join(dir, "gone"));
          return files.readFile(file);
        },
        // Hide a published file to distinguish the injected view from native disk access.
        stat: (file) => files.stat(file === join(out, "graph.dot") ? join(dir, "missing") : file),
      }))
    );
    const results: { status: number; type?: string; body: string | Uint8Array }[] = [];
    beforeClose.mockImplementationOnce(async (handle) => {
      for (const url of [
        "/",
        "/graph.html",
        "/graph.svg",
        "/graph.json?view=1",
        "/graph.dot",
        "/missing.txt",
        "/manifest.txt",
        "",
      ]) {
        let type: string | undefined;
        await handle(
          { url },
          {
            statusCode: 0,
            setHeader(name, value) {
              if (name === "Content-Type") type = value;
            },
            end(body) {
              results.push({ status: this.statusCode, type, body });
            },
          }
        );
      }
    });
    yield* invoke(command, ["TRAIT_TEST", out, "--root", source, "--serve", "--no-open"]);
    const html = yield* fs.readFile(join(out, "graph.html"));
    const missing = { status: 404, body: "Not Found" };
    expect(results).toEqual([
      { status: 200, type: "text/html; charset=utf-8", body: html },
      { status: 200, type: "text/html; charset=utf-8", body: html },
      {
        status: 200,
        type: "image/svg+xml; charset=utf-8",
        body: yield* fs.readFile(join(out, "graph.svg")),
      },
      {
        status: 200,
        type: "application/json; charset=utf-8",
        body: yield* fs.readFile(join(out, "graph.json")),
      },
      missing,
      missing,
      { status: 500, body: "Internal Server Error" },
      { status: 400, body: "Bad Request" },
    ]);
    expect(reads).toEqual(
      ["graph.html", "graph.html", "graph.svg", "graph.json", "manifest.txt"].map((name) =>
        join(out, name)
      )
    );
    expect(targets).toEqual([]);
  }).pipe(Effect.scoped, Effect.provide(platform), Effect.runPromise));

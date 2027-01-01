import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import { Config, type Interfaces } from "@oclif/core";
import { Effect, FileSystem, Path } from "effect";
import { describe, expect, test } from "vitest";
import { artifacts, sourceBundle } from "../cli.js";
import { diagnostics as mapgenFiles } from "../src/runtime/adapters/mapgen-diagnostics.js";
import baseline from "./pre-migration.json";
import { cliHome, linkWithFakeHost, runScoped } from "./support/fake-host.js";

const root = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const plugins = join(root, "../../plugins/cli/topics");
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const manifest: Interfaces.Manifest = JSON.parse(
  readFileSync(join(root, "oclif.manifest.json"), "utf8")
);

function commandIds(topic: string) {
  const dir = join(plugins, topic, "src/commands");
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) =>
      relative(dir, join(entry.parentPath, entry.name))
        .replace(/\.ts$/, "")
        .split(sep)
        .join(":")
        .replace(/:index$/, "")
    )
    .sort();
}

describe("managed Civ7 CLI", () => {
  // Unavailable commands cite historical topic tests at cb93c27fa.
  test("each historical command has an owner, evidence and an explicit decision", () => {
    const rows = Object.entries(baseline);
    expect(rows).toHaveLength(96);
    expect(rows.flatMap(([, row]) => row.aliases)).toHaveLength(9);
    expect(rows.flatMap(([, row]) => row.hiddenAliases)).toHaveLength(16);
    expect(
      new Set(["help", ...rows.flatMap(([id, row]) => [id, ...row.aliases, ...row.hiddenAliases])])
        .size
    ).toBe(122);
    const decisions = Object.groupBy(rows, ([, row]) => row.state);
    expect(decisions.selected).toHaveLength(49);
    expect(decisions.consolidated).toHaveLength(4);
    expect(decisions.retained).toHaveLength(2);
    expect(decisions.deferred).toHaveLength(34);
    expect(decisions.retired).toHaveLength(7);
    expect(baseline["game:exec"].state).toBe("retired");
    const commands = new Map(rows);
    for (const [id, row] of rows) {
      expect(row.owner, id).toBeTruthy();
      if (row.topic === "game") expect("need" in row && row.need, id).toBeTruthy();
      expect(row.evidence, id).toBeTruthy();
      if (row.state === "selected") {
        const evidence = row.evidence.startsWith("apps/cli/")
          ? join(root, "../..", row.evidence)
          : join(plugins, row.topic, "test", row.evidence);
        expect(existsSync(evidence), evidence).toBe(true);
      } else {
        expect("remaining" in row && row.remaining, id).toBeTruthy();
      }
      expect("into" in row, id).toBe(row.state === "consolidated");
      if ("into" in row) {
        expect(row.into.length, id).toBeGreaterThan(0);
        for (const target of row.into) {
          expect(["selected", "retained"], id).toContain(commands.get(target)?.state);
        }
      }
    }
  });

  test("the managed app publishes the selected inventory and newer game commands with their aliases", async () => {
    const config = await Config.load({ root, devPlugins: false, userPlugins: false });
    const owner = new Map(artifacts.graph.plugins.map((p) => [p.ownerId, p.capability]));
    const inventory = Object.entries(baseline).filter(([, row]) => row.state === "selected");
    // New commands have no historical row in the migration inventory.
    for (const [id, need] of [
      ["game:exit", "Request Exit to Desktop once for the selected main menu."],
      ["game:launch", "Request one application launch through the local host."],
      ["game:operations:current", "Read active and recent operations."],
      ["game:return-to-menu", "Confirm leaving one active game and discarding unsaved progress."],
      ["game:begin", "Confirm manual readiness for one verified waiting participant."],
      ["game:start", "Prepare, send and reconcile an installed single-player map start."],
    ]) {
      const evidence = "commands/" + id.replaceAll(":", "/") + ".test.ts";
      expect(existsSync(join(plugins, "game", "test", evidence)), evidence).toBe(true);
      inventory.push([
        id,
        {
          topic: "game",
          aliases: [],
          hiddenAliases: [],
          enableJsonFlag: false,
          explicitJson: true,
          state: "selected",
          owner: id === "game:launch" ? "CLI" : "Map Operations",
          need,
          evidence,
        },
      ]);
    }
    expect(inventory).toHaveLength(55);
    const expected = inventory.map(([id]) => id).sort();
    expect(Object.keys(manifest.commands).sort()).toEqual(expected);
    expect(sourceBundle.entries.map(({ ref }) => ref.commandId).sort()).toEqual(expected);
    const topicNames = readdirSync(plugins, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect([...owner.values()].sort()).toEqual(topicNames);
    const packages = [];
    for (const topic of topicNames) {
      expect(commandIds(topic)).toEqual(
        inventory
          .filter(([, row]) => row.topic === topic)
          .map(([id]) => id)
          .sort()
      );
      const pkg = JSON.parse(readFileSync(join(plugins, topic, "package.json"), "utf8"));
      packages.push(pkg.name);
      expect(packageJson.dependencies[pkg.name]).toBe("workspace:*");
      expect(pkg).not.toHaveProperty("bin");
      expect(Object.keys(pkg.oclif)).toEqual(["topics"]);
      for (const [key, metadata] of Object.entries<{ description: string }>(pkg.oclif.topics)) {
        expect(config.findTopic(key)?.description).toBe(metadata.description);
      }
    }
    expect([...packageJson.oclif.plugins].sort()).toEqual(
      ["@oclif/plugin-help", ...packages].sort()
    );
    expect(packageJson.oclif.commands).toEqual({
      strategy: "explicit",
      target: "./dist/cli.js",
      identifier: "COMMANDS",
    });
    expect(packageJson.oclif.hooks).toEqual({
      finally: { target: "./dist/cli.js", identifier: "FINALLY_HOOK" },
    });
    const ids = ["help"];
    for (const [id, row] of inventory) {
      const selected = sourceBundle.entries.find(({ ref }) => ref.commandId === id);
      expect(selected && owner.get(selected.ref.ownerId), id).toBe(row.topic);
      const command = manifest.commands[id];
      expect(command.id).toBe(id);
      expect(command.aliases).toEqual(row.aliases);
      expect(command.hiddenAliases).toEqual(row.hiddenAliases);
      expect(!!command.enableJsonFlag).toBe(row.enableJsonFlag);
      expect(!!command.flags.json).toBe(row.enableJsonFlag || row.explicitJson);
      for (const key of [id, ...row.aliases, ...row.hiddenAliases]) {
        ids.push(key);
        const resolved = config.findCommand(key);
        expect(resolved?.pluginName, key).toBe(packageJson.name);
        expect(resolved?.id, key).toBe(key);
      }
    }
    expect(ids).toHaveLength(68);
    expect([...new Set(ids)].sort()).toEqual(ids.sort());
    expect([...config.commandIDs].sort()).toEqual(ids);
  });

  function isolatedShell(onTestFinished: (handler: () => void) => void) {
    const home = mkdtempSync(join(tmpdir(), "civ7-managed-shell-"));
    onTestFinished(() => rmSync(home, { recursive: true, force: true }));
    const binary = join(root, packageJson.bin.civ7);
    const linked = join(home, "civ7");
    symlinkSync(binary, linked);
    return { home, binary, linked, execute: executeIn(home) };
  }

  function executeIn(home: string) {
    return (executable: string, argv: string[], input?: string) => {
      const child = spawnSync(executable, argv, {
        cwd: home,
        encoding: "utf8",
        input,
        timeout: 60000,
        env: {
          PATH: process.env.PATH,
          HOME: home,
          TMPDIR: home,
          CI: "1",
          NO_COLOR: "1",
          OCLIF_SKIP_NEW_VERSION_CHECK: "true",
          CIV7_TUNER_PORT: "not-a-port",
          XDG_CACHE_HOME: join(home, ".cache"),
          XDG_CONFIG_HOME: join(home, ".config"),
          XDG_DATA_HOME: join(home, ".local/share"),
        },
      });
      expect(child.error).toBeUndefined();
      expect(child.signal).toBeNull();
      return { status: child.status, stdout: child.stdout, stderr: child.stderr };
    };
  }

  test("built, linked and development entrypoints agree before selecting live services", ({
    onTestFinished,
  }) => {
    const { binary, linked, execute } = isolatedShell(onTestFinished);
    const help = execute(binary, ["--help"]);
    expect(help.status, help.stderr).toBe(0);
    expect(help.stdout).toContain("USAGE");
    expect(execute(binary, [])).toEqual(help);
    expect(execute(linked, ["--help"])).toEqual(help);
    const mapHelp = execute(linked, ["game", "map", "visibility", "--help"]);
    expect(mapHelp.status, mapHelp.stderr).toBe(0);
    expect(mapHelp.stdout).toContain("--bounds");
    expect(mapHelp.stdout).toContain("512");
    const gridHelp = execute(linked, ["game", "map", "grid", "--help"]);
    expect(gridHelp.status, gridHelp.stderr).toBe(0);
    expect(gridHelp.stdout).toContain("--bounds 1,5,1,1");
    expect(gridHelp.stdout).toContain("512");
    expect(gridHelp.stdout).not.toMatch(/--include-hidden|--player-id|--fields|--reveal/);
    const pathHelp = execute(linked, ["game", "play", "unit", "move-preview", "--help"]);
    expect(pathHelp.status, pathHelp.stderr).toBe(0);
    expect(pathHelp.stdout).toContain("--unit-id");
    expect(pathHelp.stdout).toContain("--destination");
    expect(pathHelp.stdout).not.toMatch(/--send|--force|--include-hidden/);
    expect(execute("bun", [join(root, "src/index.ts"), "--help"])).toEqual(help);
    const version = execute(binary, ["--version"]);
    expect(version.status, version.stderr).toBe(0);
    expect(version.stdout).toContain(packageJson.name + "/" + packageJson.version);
    expect(execute(linked, ["--version"])).toEqual(version);
    for (const argv of [["unknown-command"], ["game", "exec"]]) {
      const unknown = execute(binary, argv);
      expect(unknown.status).toBe(2);
      expect(unknown.stdout).toBe("");
      expect(unknown.stderr).toContain("command " + argv.join(":") + " not found");
    }
  }, 45000);

  function withFakeHost(check: (home: string, linked: string) => void) {
    return () =>
      runScoped(
        Effect.gen(function* () {
          const home = yield* cliHome();
          const linked = yield* linkWithFakeHost(home);
          check(home, linked);
        })
      );
  }

  test(
    "linked launch calls only the injected host and reports a request, never readiness",
    withFakeHost((home, linked) => {
      const execute = executeIn(home);
      const command = ["game", "launch"];
      const help = execute(linked, [...command, "--help"]);
      expect(help.status, help.stderr).toBe(0);
      expect(help.stdout).toContain("Steam");
      expect(execute(linked, [...command, "--force"]).status).toBe(2);
      expect(existsSync(join(home, "calls"))).toBe(false);

      const launch = execute(linked, [...command, "--json"]);
      expect(launch.status, launch.stderr).toBe(0);
      expect(launch.stderr).toBe("");
      expect(JSON.parse(launch.stdout)).toEqual({ ok: true, result: { status: "requested" } });
      const running = execute(linked, command);
      expect(running.status).toBe(1);
      expect(running.stdout).toContain("already running");
      expect(readFileSync(join(home, "calls"), "utf8")).toBe("requested\nalready-running\n");
    }),
    30000
  );

  test(
    "linked session status keeps the process count when Tuner settings are invalid",
    withFakeHost((home, linked) => {
      const execute = executeIn(home);
      const command = ["game", "status", "--session"];
      const help = execute(linked, [...command, "--help"]);
      expect(help.status, help.stderr).toBe(0);
      expect(help.stdout).toContain("--session");
      expect(execute(linked, [...command, "--send"]).status).toBe(2);
      expect(execute(linked, ["game", "status", "--json"]).status).toBe(1);
      expect(existsSync(join(home, "probes"))).toBe(false);
      const result = execute(linked, [...command, "--json"]);
      expect(result.status, result.stderr).toBe(0);
      expect(result.stderr).toBe("");
      expect(JSON.parse(result.stdout)).toEqual({
        ok: true,
        session: {
          process: { status: "observed", count: 1 },
          tuner: { status: "unavailable", reason: "CIV7_TUNER_PORT must be a valid port." },
          controller: { status: "unavailable" },
        },
      });
      expect(readFileSync(join(home, "probes"), "utf8")).toBe("count\n");
      expect(existsSync(join(home, "calls"))).toBe(false);
    }),
    30000
  );

  test("a malformed Tuner port does not prevent JSON diagnostics or offline inspection", ({
    onTestFinished,
  }) => {
    const { linked, execute } = isolatedShell(onTestFinished);
    const status = execute(linked, ["game", "status", "--json"]);
    expect(status.status, status.stderr).toBe(1);
    expect(JSON.parse(status.stdout)).toEqual({
      ok: false,
      status: { observed: false, reason: "CIV7_TUNER_PORT must be a valid port." },
    });
    for (const [argv, key] of [
      [["game", "health", "--json"], "health"],
      [["game", "play", "end-turn", "--json"], "result"],
      [["game", "map", "visibility", "--bounds", "1,5,1,1", "--json"], "result"],
      [["game", "map", "grid", "--bounds", "1,5,1,1", "--json"], "result"],
      [
        [
          "game",
          "play",
          "unit-move-preview",
          "--unit-id",
          '{"owner":0,"id":7,"type":26}',
          "--destination",
          "1,5",
          "--json",
        ],
        "result",
      ],
    ] as const) {
      const child = execute(linked, [...argv]);
      expect(child.status, child.stderr).toBe(1);
      expect(JSON.parse(child.stdout)).toMatchObject({
        ok: false,
        [key]: { reason: "CIV7_TUNER_PORT must be a valid port." },
      });
    }
    const topics = execute(linked, ["game", "play", "topics", "-f", "end-turn", "--json"]);
    expect(topics.status, topics.stderr).toBe(0);
    expect(JSON.parse(topics.stdout)).toMatchObject({
      ok: true,
      topics: [{ family: "blockers", boundary: expect.stringMatching(/--send is refused/) }],
    });
    const missing = execute(linked, ["mod", "git", "status", "unknown", "--json"]);
    expect(missing.status, missing.stderr).toBe(1);
    expect(JSON.parse(missing.stdout).error.message).toContain("Not inside a Git repository");
    const git = execute(linked, ["git", "subtree", "status", "--json"]);
    expect(git.status, git.stderr).toBe(0);
    expect(JSON.parse(git.stdout)).toEqual({});
  }, 45000);

  test("offline play shortcuts resolve and parse against the packaged commands", ({
    onTestFinished,
  }) => {
    const { linked, execute } = isolatedShell(onTestFinished);
    const listing = execute(linked, ["game", "play", "topics", "--json"]);
    expect(listing.status, listing.stderr).toBe(0);
    // registered.load() imports the entire packaged command bundle under the caller's runtime.
    // Use the same Bun loader as bin/run.js, including for workspace TypeScript exports.
    const helper = fileURLToPath(new URL("./support/play-shortcuts.ts", import.meta.url));
    const parsed = execute("bun", [helper], listing.stdout);
    expect(parsed.status, parsed.stderr).toBe(0);
    const { topics }: { topics: { commands: string[] }[] } = JSON.parse(listing.stdout);
    const shortcuts = new Set(topics.flatMap((topic) => topic.commands));
    expect(shortcuts.size).toBeGreaterThan(0);
    expect(JSON.parse(parsed.stdout)).toEqual([...shortcuts]);

    // A broken shortcut at the end of a valid listing must still fail in the packaged parser.
    topics[topics.length - 1].commands.push("game watch --invalid-shortcut-flag");
    const invalid = execute("bun", [helper], JSON.stringify({ topics }));
    expect(invalid.status).not.toBe(0);
    expect(invalid.stderr).toContain("--invalid-shortcut-flag");
  }, 45000);

  test("data and docs run offline in the caller's workspace", ({ onTestFinished }) => {
    const { home, linked, execute } = isolatedShell(onTestFinished);
    writeFileSync(join(home, "package.json"), JSON.stringify({ workspaces: [] }));
    const site = join(home, "docs");
    mkdirSync(site);
    writeFileSync(join(site, "index.html"), "fixture");
    const docs = execute(linked, ["docs", "serve", "--engine", "docsify", "--no-open"]);
    expect(docs.status, docs.stderr).toBe(0);
    expect(docs.stdout).toContain("preview server not started in CI");
    const archive = join(home, "fixture.zip");
    const data = execute(linked, ["data", "zip", "default", archive, "--installDir", site]);
    expect(data.status, data.stderr).toBe(0);
    expect(data.stdout).toContain("Successfully created archive");
    expect(readFileSync(archive).subarray(0, 2).toString()).toBe("PK");
  }, 45000);

  test(
    "linked XML commands share the caller's alias and slice from the physical root",
    () =>
      runScoped(
        Effect.gen(function* () {
          const home = yield* cliHome();
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const execute = executeIn(home);
          const linked = path.join(home, "linked civ7");
          const source = path.join(home, "xml");
          const alias = path.join(home, "layers");
          const name = "Layer #1.XML";
          const xml = '<Database><Traits><Row TraitType="TRAIT_TEST"/></Traits></Database>';
          yield* fs.writeFileString(
            path.join(home, "package.json"),
            JSON.stringify({ workspaces: [] })
          );
          yield* fs.symlink(path.join(root, packageJson.bin.civ7), linked);
          yield* fs.makeDirectory(source);
          yield* fs.symlink(source, alias);
          yield* fs.writeFileString(path.join(source, name), xml);
          for (const command of ["crawl", "explore"]) {
            const flags = command === "explore" ? ["--no-open"] : [];
            const graph = execute(linked, [
              "data",
              command,
              "TRAIT_TEST",
              command,
              "--root",
              "layers",
              ...flags,
            ]);
            expect(graph.status, graph.stderr).toBe(0);
            const out = path.join(home, command);
            const manifest = path.join(out, "manifest.txt");
            expect(yield* fs.readFileString(manifest)).toBe(path.join(alias, name));
            const slice = execute(linked, ["data", "slice", manifest, "--root", source]);
            expect(slice.status, slice.stderr).toBe(0);
            expect(yield* fs.readFileString(path.join(out, "slice", name))).toBe(xml);
          }
        })
      ),
    45000
  );

  test("linked deploy help separates map releases from generic folder replacement", ({
    onTestFinished,
  }) => {
    const { linked, execute } = isolatedShell(onTestFinished);
    const help = execute(linked, ["mod", "manage", "deploy", "--help"]);
    expect(help.status, help.stderr).toBe(0);
    for (const slug of ["swooper", "heartlands", "pack"]) {
      expect(help.stdout).toContain("map-releases:deploy-" + slug);
    }
    expect(help.stdout).not.toMatch(/apps\/.*dist\//);
  }, 15000);

  test("the installer refuses a competing CLI deployment without changing Mods", ({
    onTestFinished,
  }) => {
    const { home, linked, execute } = isolatedShell(onTestFinished);
    const mods = join(home, "Mods");
    const input = join(home, "input");
    expect(dirname(mods)).toBe(home);
    mkdirSync(mods);
    mkdirSync(input);
    writeFileSync(join(input, "fixture.txt"), "fixture");
    const lease = tryAcquireInstallation(mods);
    if (!lease) throw new Error("Could not claim fixture Mods directory");
    try {
      const child = execute(linked, [
        "mod",
        "manage",
        "deploy",
        "--id",
        "fixture",
        "--dir",
        mods,
        "--input",
        input,
      ]);
      expect(child.status).not.toBe(0);
      expect(child.stderr).toContain("Another operation owns this Mods installation.");
      expect(readdirSync(mods)).toEqual([]);
    } finally {
      lease.release();
    }
  }, 45000);

  test("the linked dump refuses malformed UTF-8 inside a JSON string", ({ onTestFinished }) => {
    const { home, linked, execute } = isolatedShell(onTestFinished);
    const path = join(home, "download.json");
    const valid = '{"description":"\uFFFD"}';
    writeFileSync(path, valid);
    expect(mapgenFiles.readConfig(path).value).toEqual({ description: "\uFFFD" });
    writeFileSync(path, "\uFEFF" + valid);
    expect(() => mapgenFiles.readConfig(path)).toThrow(SyntaxError);

    writeFileSync(path, Buffer.from('{"description":"\xff"}', "latin1"));
    const child = execute(linked, [
      "mapgen",
      "diagnostics",
      "dump",
      "--config-file",
      path,
      "--map-size",
      "MAPSIZE_TINY",
      "--map-seed=1",
      "--game-seed=2",
      "--players",
      "0,1",
      "--output-root",
      home,
    ]);
    expect(child.status).toBe(1);
    expect(child.stdout).toBe("");
    expect(child.stderr).toMatch(/utf-?8/i);
  });

  test("the linked CLI discovers and executes Heartlands with its own trace and layers", ({
    onTestFinished,
  }) => {
    const { home, linked, execute } = isolatedShell(onTestFinished);
    const command = ["mapgen", "diagnostics", "dump"];
    const help = execute(linked, [...command, "--help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("orison-heartlands");
    const args = [
      "--map-size",
      "MAPSIZE_LARGE",
      "--map-seed=0",
      "--game-seed=-1",
      "--players",
      "1,0",
      "--output-root",
      home,
      "--label",
      "selection",
    ];
    const refused = execute(linked, [...command, ...args]);
    expect(refused.status).toBe(2);
    expect(refused.stderr).toContain("--map-id");
    expect(refused.stdout.trim()).toBe("");
    expect(existsSync(join(home, "selection"))).toBe(false);

    const result = execute(linked, [...command, ...args, "--map-id", "orison-heartlands"]);
    expect(result.status, result.stderr).toBe(0);
    const receipt = JSON.parse(result.stdout);
    expect(receipt.inputs).toMatchObject({
      recipeId: "orison-heartlands",
      mapId: "orison-heartlands",
      mapSizeId: "MAPSIZE_LARGE",
      mapSeed: 0,
      gameSeed: -1,
      aliveMajorPlayerIds: [1, 0],
      configFileSha256: null,
    });
    const trace = mapgenFiles.readDumpTrace(receipt.outputDir);
    expect(trace.success).toBe(true);
    expect(trace.events.filter((event) => event.kind === "run.start")).toEqual([
      expect.objectContaining({ runId: receipt.runId, planFingerprint: receipt.planFingerprint }),
    ]);
    const inventory = execute(linked, [
      "mapgen",
      "diagnostics",
      "list",
      receipt.outputDir,
      "--data-type-key",
      "heartlands.sediment",
    ]);
    expect(inventory.status, inventory.stderr).toBe(0);
    expect(JSON.parse(inventory.stdout)).toMatchObject({
      runId: receipt.runId,
      layers: [{ dataTypeKey: "heartlands.sediment" }],
    });
  }, 75000);

  test("the linked offline dump and list produce complete JSON documents", ({ onTestFinished }) => {
    const { home, linked, execute } = isolatedShell(onTestFinished);
    const diagnostics = (...args: string[]) => {
      const child = execute(linked, ["mapgen", "diagnostics", ...args]);
      expect(child.status, child.stderr).toBe(0);
      return JSON.parse(child.stdout);
    };
    const dump = diagnostics(
      "dump",
      "--map-id",
      "swooper-earthlike",
      "--map-size",
      "MAPSIZE_TINY",
      "--map-seed=-456",
      "--game-seed",
      "7331",
      "--players",
      "1,0",
      "--label",
      "managed",
      "--output-root",
      home
    );
    expect(dump.execution.source).toBe("headless");
    expect(dump.inputs).toEqual({
      mapId: "swooper-earthlike",
      mapSeed: -456,
      gameSeed: 7331,
      mapSizeId: "MAPSIZE_TINY",
      aliveMajorPlayerIds: [1, 0],
      configFileSha256: null,
      effectiveConfigDigest: expect.stringMatching(/^[0-9a-f]{64}$/),
      recipeId: "standard",
    });
    expect(dump.outputDir).toBe(join(home, "managed", dump.runId));
    const listed = diagnostics("list", dump.outputDir, "--prefix", "foundation.");
    expect(listed.runId).toBe(dump.runId);
    expect(listed.layers.length).toBeGreaterThan(0);
    for (const layer of listed.layers) expect(layer.dataTypeKey).toMatch(/^foundation\./);
  }, 75000);
});

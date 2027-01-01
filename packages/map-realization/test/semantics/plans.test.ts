import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as realization from "@civ7/map-realization";
import { stableStringify } from "@civ7/mapgen-core";
import { supportsStudioDraftSetup } from "@civ7/mapgen-game/setup";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  parseStudioRunGenerationManifest,
  runCorrelationForManifest,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  type StudioRunGenerationManifest,
  type StudioRunGenerationManifestInput,
} from "@civ7/studio-run-workspace";
import { projectSwooperMapConfigCatalog } from "@swooper/swooper-physics/authoring";
import { CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS } from "@swooper/swooper-physics/standard/civ7-plot-effects";
import {
  canonicalMapConfigContentDigest,
  canonicalMapConfigDigest,
  validateCanonicalMapConfig,
} from "@swooper/swooper-physics/standard/map-config";
import { build } from "esbuild";
import { SaxesParser } from "saxes";
import {
  evaluateMapRegistration,
  expectCiv7MapScriptCompatibility,
} from "./civ7-map-script-compatibility.fixture.js";

const {
  buildSwooperCatalogModFilePlan: catalog,
  buildStudioControllerModFilePlan,
  studioControllerRegistration,
} = realization;
const ui = { shell: "shell entry", game: "game entry" };
const starter = () => buildStudioControllerModFilePlan(ui);
const aliases = {
  PLOTEFFECT_DESERT_HEAT: "PLOTEFFECT_CIV7_CONTROLLER_DESERT_HEAT",
  PLOTEFFECT_FROSTBITE: "PLOTEFFECT_CIV7_CONTROLLER_FROSTBITE",
  PLOTEFFECT_JUNGLE_FEVER: "PLOTEFFECT_CIV7_CONTROLLER_JUNGLE_FEVER",
};
const configs = projectSwooperMapConfigCatalog();
const earth = configs.find(({ canonicalConfig }) => canonicalConfig.id === "swooper-earthlike")!;
const run = realization.mapHosts.find(({ recipeId }) => recipeId === earth.canonicalConfig.recipe)!
  .draft.plan;
const renderer = new URL(import.meta.resolve("@civ7/map-realization"));
const receipt = JSON.parse(readFileSync(new URL("program.json", renderer), "utf8"));

function sha256(value: string | Uint8Array) {
  return createHash("sha256").update(value).digest("hex");
}

function request(
  requestId = "studio-run-in-game-generator-test",
  canonicalConfig: StudioRunGenerationManifestInput["launchEnvelope"]["canonicalConfig"] = earth.canonicalConfig
) {
  return buildStudioRunGenerationManifest(
    buildStudioRunGenerationManifestPayload({
      requestId,
      launchEnvelope: {
        seed: -1234,
        gameSeed: 5678,
        worldSettings: { mapSize: "MAPSIZE_TINY" },
        setupConfig: {
          gameOptions: {},
          mapOptions: {},
          playerOptions: [{ playerId: 0, options: {} }],
        },
        canonicalConfig,
      },
    })
  );
}

function content(plan: GeneratedFilePlan, path: string) {
  const matches = plan.files.filter((file) => file.relativePath === path);
  expect(matches).toHaveLength(1);
  const text = matches[0]?.content;
  if (typeof text !== "string") throw new Error(`Expected text at ${path}`);
  return text;
}

function unpack(script: string, manifest?: StudioRunGenerationManifest) {
  const header = manifest ? `// Civ7 run manifest: ${manifest.generationManifestDigest}\n` : "";
  expect(script.startsWith(header)).toBe(true);
  const boundary = script.indexOf("\n", header.length);
  const line = script.slice(header.length, boundary);
  const literal = /^const __mapInput = JSON\.parse\((.+)\);$/.exec(line)?.[1];
  if (!literal) throw new Error("Missing single-line module input");
  const input = JSON.parse(JSON.parse(literal));
  const body = script.slice(boundary + 1);
  expect(sha256(body)).toBe(receipt.programSha256);
  return { input, body };
}

test("the emitted host exports its declared plans and release producers and imports no compiler or game", async () => {
  expect(Object.keys(realization).sort()).toEqual([
    "buildStudioControllerModFilePlan",
    "buildSwooperCatalogModFilePlan",
    "mapHosts",
    "studioControllerRegistration",
  ]);
  expect(renderer.pathname.endsWith("/dist/index.js")).toBe(true);
  const host = readFileSync(renderer, "utf8");
  const standard = new URL(import.meta.resolve("@swooper/swooper-physics/standard"));
  expect(sha256(readFileSync(standard))).toBe(receipt.standardSha256);
  const heartlands = new URL(import.meta.resolve("@civ7/orison-heartlands"));
  expect(sha256(readFileSync(heartlands))).toBe(receipt.heartlandsSha256);
  expect(sha256(host)).toBe(receipt.rendererSha256);
  const declaration = readFileSync(new URL("index.d.ts", renderer), "utf8");
  expect(declaration).not.toMatch(/from ["']\.|map-script|esbuild|\/base-standard/);
  expect(await forbiddenHostImports(host)).toEqual([]);
  for (const specifier of [
    "esbuild",
    "node:fs",
    "/base-standard/maps/map-globals.js",
    "./map-script/adapter.js",
  ]) {
    expect(await forbiddenHostImports(`import "${specifier}";`)).toEqual([specifier]);
  }
  expect(await forbiddenHostImports('void import("@civ7/mod-format")')).toEqual([
    "@civ7/mod-format",
  ]);
});

async function forbiddenHostImports(host: string) {
  const parsed = await build({
    stdin: { contents: host },
    bundle: true,
    external: ["*"],
    format: "esm",
    platform: "neutral",
    write: false,
    metafile: true,
  });
  const imports = Object.values(parsed.metafile.outputs).flatMap((output) => output.imports);
  const allowed = new Set([
    "@civ7/mapgen-core",
    "@civ7/mapgen-game/registration",
    "@civ7/mapgen-game/setup",
    "@civ7/orison-heartlands",
    "@civ7/orison-heartlands/catalog",
    "@swooper/swooper-physics/map",
    "@civ7/mod-format",
    "@civ7/studio-run-workspace",
    "@swooper/swooper-physics/catalog",
    "@swooper/swooper-physics/mod-definition",
    "@swooper/swooper-physics/standard",
    "@swooper/swooper-physics/standard/civ7-plot-effects",
    "@swooper/swooper-physics/standard/map-config",
  ]);
  return imports
    .filter((entry) => entry.kind !== "import-statement" || !allowed.has(entry.path))
    .map((entry) => entry.path);
}

test("every catalog script carries native seed semantics and the same loader-compatible body", async () => {
  const plan = catalog({ configs });
  expect(configs.length).toBeGreaterThan(0);
  for (const { canonicalConfig: config } of configs) {
    const script = content(plan, `maps/${config.id}.js`);
    const { input, body } = unpack(script);
    expect(input).toEqual({
      kind: "catalog",
      config,
      configHash: canonicalMapConfigContentDigest(config),
      envelopeHash: canonicalMapConfigDigest(config),
    });
    expect(body).toContain('from "/base-standard/');
    await expectCiv7MapScriptCompatibility(script, config.id, body);
  }
}, 30000);

test("Studio starts with shipped Earthlike and keeps its registration across custom drafts", async () => {
  const initial = starter();
  const code = content(initial, STUDIO_RUN_MAP_SCRIPT_PATH);
  const named = unpack(content(catalog({ configs }), "maps/swooper-earthlike.js"));
  expect(named.input).not.toHaveProperty("plotEffectAliases");
  expect(unpack(code).input).toEqual({ ...named.input, plotEffectAliases: aliases });
  expect(await evaluateMapRegistration(code)).toMatchObject({ plotEffectAliases: aliases });
  expect(unpack(code).input.kind).toBe("catalog");

  // This valid custom id used to map to the same text tags as the Studio row.
  const custom = validateCanonicalMapConfig({
    fileName: "map-studio-run.config.json",
    raw: {
      ...earth.canonicalConfig,
      id: "map-studio-run",
      name: "Custom draft",
      description: "Saved separately",
      sortIndex: 333,
    },
  });
  const saved = catalog({ configs: [...configs, custom] });
  const text = content(saved, "text/en_us/MapText.xml");
  expect(text).toContain('Tag="LOC_MAP_MAP_STUDIO_RUN_NAME"');
  expect(text).not.toContain("LOC_CIV7_CONTROLLER_STUDIO_MAP_");

  const manifest = request("custom-run", custom.canonicalConfig);
  const draft = run(manifest);
  expect(draft.files.map((file) => file.relativePath)).toEqual([STUDIO_RUN_MAP_SCRIPT_PATH]);
  expect(draft.exclusiveSets).toEqual([]);
  const { input } = unpack(content(draft, STUDIO_RUN_MAP_SCRIPT_PATH), manifest);
  expect(input.config).toEqual(custom.canonicalConfig);
  expect(input.runCorrelation.generationManifestDigest).toBe(manifest.generationManifestDigest);
});

test("changing only request identity changes exactly the script and three correlation fields", () => {
  const a = request();
  const b = request("studio-run-in-game-generator-b");
  const first = run(a);
  const second = run(b);
  const stable = catalog({ configs: [earth] });
  const shared = unpack(content(stable, "maps/swooper-earthlike.js")).body;
  expect(a.payload.canonicalConfigDigest).toBe(b.payload.canonicalConfigDigest);
  expect(a.payload.launchEnvelopeDigest).toBe(b.payload.launchEnvelopeDigest);
  expect(a.payload.requestId).not.toBe(b.payload.requestId);
  expect(a.payload.runArtifactId).not.toBe(b.payload.runArtifactId);
  expect(a.generationManifestDigest).not.toBe(b.generationManifestDigest);
  for (const [plan, manifest] of [
    [first, a],
    [second, b],
  ] as const) {
    const { requestId, runArtifactId, canonicalConfigDigest, launchEnvelopeDigest } =
      manifest.payload;
    const { input, body } = unpack(content(plan, STUDIO_RUN_MAP_SCRIPT_PATH), manifest);
    expect(input).toEqual({
      kind: "run",
      plotEffectAliases: aliases,
      config: earth.canonicalConfig,
      seed: -1234,
      runCorrelation: {
        requestId,
        runArtifactId,
        canonicalConfigDigest,
        launchEnvelopeDigest,
        generationManifestDigest: manifest.generationManifestDigest,
      },
    });
    expect(body === shared).toBe(true);
  }
  expect(
    first.files
      .filter((file) => file.content !== content(second, file.relativePath))
      .map((file) => file.relativePath)
  ).toEqual([STUDIO_RUN_MAP_SCRIPT_PATH]);
});

test("a changed mesh input and hostile UTF-8 remain module data without changing the program", async () => {
  const raw = JSON.parse(JSON.stringify(earth.canonicalConfig));
  const mesh = raw.config["foundation-mantle"].mesh.computeMesh.config;
  expect(mesh.plateCount).toBe(28);
  mesh.plateCount = 29;
  raw.name = '雪 🌍 & <tag> "\\ \n\u2028\u2029"); throw Error("injected"); // new URL( ';
  raw.description = 'import "not-a-game-import"; </script> ${x} URL.canParse( \\p{Letter}';
  const draft = validateCanonicalMapConfig({ fileName: earth.fileName, raw });
  const manifest = request(undefined, draft.canonicalConfig);
  expect(manifest.payload.canonicalConfigDigest).not.toBe(request().payload.canonicalConfigDigest);
  const script = content(run(manifest), STUDIO_RUN_MAP_SCRIPT_PATH);
  const { input, body } = unpack(script, manifest);
  expect(input.config).toEqual(raw);
  expect(
    unpack(content(catalog({ configs: [draft] }), "maps/swooper-earthlike.js")).input.config
  ).toEqual(raw);
  expect(script.includes("雪 🌍")).toBe(true);
  await expectCiv7MapScriptCompatibility(script, STUDIO_RUN_MAP_SCRIPT_PATH, body);
}, 15000);

test("refuses ambiguous catalog membership, forged digests and rehashed non-Standard data", () => {
  expect(() => catalog({ configs: [earth, earth] })).toThrow("Duplicate catalog map");
  expect(() => catalog({ configs: [{ ...earth, fileName: "other.config.json" }] })).toThrow(
    "file stem"
  );
  const good = request();
  expect(() => run({ ...good, generationManifestDigest: "0".repeat(64) })).toThrow("digest");
  expect(() =>
    run({ ...good, payload: { ...good.payload, canonicalConfigDigest: "0".repeat(64) } })
  ).toThrow("canonicalConfigDigest");
  expect(() =>
    run({ ...good, payload: { ...good.payload, requestId: "another-request" } })
  ).toThrow("runArtifactId");
  expect(() =>
    run({
      ...good,
      payload: {
        ...good.payload,
        launchEnvelope: {
          ...good.payload.launchEnvelope,
          seed: 2147483648,
        },
      },
    })
  ).toThrow("Invalid StudioRunGenerationManifest");
  const other = request(undefined, { ...earth.canonicalConfig, recipe: "other-mod/other-recipe" });
  expect(() => run(other)).toThrow("recipe envelope must be standard");
  const incomplete = request(undefined, {
    ...earth.canonicalConfig,
    config: Object.fromEntries(Object.entries(earth.canonicalConfig.config).slice(1)),
  });
  expect(parseStudioRunGenerationManifest(incomplete)).toEqual(incomplete);
  expect(() => run(incomplete)).toThrow("/config: must have required properties foundation-mantle");
});

type Registration = [scope: string, action: string, path: string];

// Inspect the loader's input independently of the renderer and its file inventory.
function readManifest(xml: string) {
  const registrations: Registration[] = [];
  const dependencies: Record<string, string>[] = [];
  let id = "";
  let title = "";
  const parser = new SaxesParser();
  const tags: string[] = [];
  let scope = "";
  let value = "";
  parser.on("opentag", ({ name, attributes }) => {
    if (name === "Mod" && !tags.length) id = attributes.id;
    if (name === "Mod" && tags.at(-1) === "Dependencies") dependencies.push(attributes);
    tags.push(name);
    if (name === "ActionGroup") scope = attributes.scope ?? "";
    value = "";
  });
  parser.on("text", (part) => {
    value += part;
  });
  parser.on("closetag", ({ name }) => {
    tags.pop();
    if (name === "ActionGroup") scope = "";
    if (name === "Name" && tags.at(-1) === "Properties") title = value;
    if (name === "Item" || name === "File") registrations.push([scope, tags.at(-1)!, value]);
  });
  parser.write(xml).close();
  return { id, title, registrations, dependencies };
}

test("the standalone Controller registers both realms, a starter and all static map data", () => {
  const plan = starter();
  for (const realm of ["shell", "game"]) {
    expect(() => buildStudioControllerModFilePlan({ ...ui, [realm]: " " })).toThrow(
      "Missing Controller UI"
    );
  }
  const host = studioControllerRegistration();
  expect(host.modId).toBe("civ7-controller");
  expect(host.uiPaths).toEqual(["ui/shell.js", "ui/game.js"]);
  expect(host.scriptPath).toBe("maps/studio-run.js");
  expect(host.files.map((file) => file.relativePath).sort()).toEqual([
    "civ7-controller.modinfo",
    "config/config.xml",
    "data/biome-hazards.xml",
    "text/en_us/MapText.xml",
  ]);
  expect(plan.files.filter((file) => !file.relativePath.endsWith(".js"))).toEqual([...host.files]);
  expect(plan.files).toHaveLength(7);
  expect(content(plan, "ui/shell.js")).toBe(ui.shell);
  expect(content(plan, "ui/game.js")).toBe(ui.game);
  expect(readManifest(content(plan, "civ7-controller.modinfo"))).toEqual({
    id: "civ7-controller",
    title: "Civ VII Controller",
    dependencies: [],
    registrations: [
      ["shell", "UpdateDatabase", "config/config.xml"],
      ["shell", "UpdateText", "text/en_us/MapText.xml"],
      ["shell", "UIScripts", "ui/shell.js"],
      ["game", "UpdateText", "text/en_us/MapText.xml"],
      ["game", "UpdateDatabase", "data/biome-hazards.xml"],
      ["game", "ImportFiles", "maps/studio-run.js"],
      ["game", "UIScripts", "ui/game.js"],
    ],
  });
  const config = content(plan, "config/config.xml");
  expect(config.match(/File="[^"]+"/g)).toEqual(['File="{civ7-controller}/maps/studio-run.js"']);
  expect(config).toContain('SortIndex="504"');
  for (const label of ["NAME", "DESCRIPTION"]) {
    const tag = "LOC_CIV7_CONTROLLER_STUDIO_MAP_" + label;
    expect(config.split(`="${tag}"`)).toHaveLength(2);
    expect(content(plan, "text/en_us/MapText.xml").split(`Tag="${tag}"`)).toHaveLength(2);
  }
  expect(content(plan, "text/en_us/MapText.xml")).toContain("<Text>Studio Map</Text>");
});

test("Controller and independent named hazards share semantics and have disjoint database keys", () => {
  const named = catalog({ configs });
  const controller = starter();
  const stable = readManifest(content(named, "swooper-maps.modinfo"));
  expect(stable.id).toBe("swooper-maps");
  expect(stable.title).toBe("LOC_MODULE_SWOOPER_MAPS_NAME");
  expect(stable.dependencies.some((mod) => mod.id === "civ7-controller")).toBe(false);
  const data = "data/biome-hazards.xml";
  const text = "text/en_us/MapText.xml";
  for (const { customHazard } of CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS) {
    expect(content(controller, text)).not.toContain(customHazard.localizationTag);
    expect(content(controller, text)).toContain(`<Text>${customHazard.localizationText}</Text>`);
  }
  let expected = content(named, data);
  expect(expected.match(/<Row Type=/g)).toHaveLength(3);
  expect(expected.match(/<Row PlotEffectType=/g)).toHaveLength(3);
  for (const [original, key] of Object.entries(aliases)) {
    expect(expected).toContain(`Type="${original}" Kind="KIND_PLOTEFFECT"`);
    expect(expected).toContain(`PlotEffectType="${original}" Name="LOC_${original}_NAME"`);
    expected = expected.replaceAll(original, key);
    expect(content(named, text)).not.toContain(key);
    expect(content(controller, text)).not.toContain(original);
    expect(content(controller, text).split(`Tag="LOC_${key}_NAME"`)).toHaveLength(2);
  }
  expect(content(controller, data)).toBe(expected);
});

const programDigests = new Map<string, string>([
  ["standard", receipt.programSha256],
  ["orison-heartlands", receipt.heartlandsProgramSha256],
]);

test("the shipped hosts declare distinct programs and nonempty catalogs", () => {
  expect(realization.mapHosts.map((host) => host.recipeId).sort()).toEqual(
    [...programDigests.keys()].sort()
  );
  expect(new Set(programDigests.values()).size).toBe(programDigests.size);
  for (const { project } of realization.mapHosts)
    expect(project.memberIds.length).toBeGreaterThan(0);
});

function configuredDrafts(
  canonicalConfig: StudioRunGenerationManifestInput["launchEnvelope"]["canonicalConfig"]
) {
  // Keep the same map, request and seeds. Only the requested game setup changes.
  const launch = {
    seed: -1486618096,
    gameSeed: -1486618097,
    canonicalConfig,
    worldSettings: { mapSize: "MAPSIZE_LARGE", playerCount: 10 },
    setupConfig: {
      gameOptions: { Difficulty: "DIFFICULTY_SOVEREIGN", GameSpeeds: "GAMESPEED_QUICK" },
      mapOptions: { StartPosition: "START_POSITION_STANDARD" },
      playerOptions: [
        {
          playerId: 0,
          options: { PlayerLeader: "LEADER_AMINA", PlayerCivilization: "CIVILIZATION_AKSUM" },
        },
        { playerId: 9, options: {} },
      ],
    },
  };
  const previous = buildStudioRunGenerationManifestPayload({
    requestId: "shared-draft",
    launchEnvelope: {
      ...launch,
      worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6 },
      setupConfig: {
        gameOptions: {},
        mapOptions: {},
        playerOptions: [{ playerId: 0, options: {} }],
      },
    },
  });
  const manifest = buildStudioRunGenerationManifest(
    buildStudioRunGenerationManifestPayload({
      requestId: previous.requestId,
      launchEnvelope: launch,
    })
  );
  expect(manifest.payload.launchEnvelope).toEqual(launch);
  return { baseline: buildStudioRunGenerationManifest(previous), manifest };
}

for (const { project, draft, recipeId } of realization.mapHosts) {
  for (const memberId of project.memberIds) {
    test(`${memberId} registers its selected product in the catalog and Controller`, async () => {
      const config = JSON.parse(
        readFileSync(`../../${project.directory}/${memberId}.config.json`, "utf8")
      );
      expect(config.id).toBe(memberId);
      expect(config.recipe).toBe(recipeId);
      const stable = project.plan([config]);
      const program = content(stable, `maps/${config.id}.js`);
      const { baseline, manifest } = configuredDrafts(config);
      const { mapSize, playerCount } = manifest.payload.launchEnvelope.worldSettings;
      expect(supportsStudioDraftSetup(draft, mapSize, playerCount!)).toBe(true);
      expect(manifest.payload.canonicalConfigDigest).toBe(baseline.payload.canonicalConfigDigest);
      expect(manifest.payload.launchEnvelopeDigest).not.toBe(baseline.payload.launchEnvelopeDigest);
      expect(() =>
        draft.plan({
          ...manifest,
          payload: { ...manifest.payload, launchEnvelope: baseline.payload.launchEnvelope },
        })
      ).toThrow("launchEnvelopeDigest");
      const planned = draft.plan(manifest);
      const { registration } = draft;
      const script = content(planned, registration.scriptPath);
      const registered = content(starter(), "config/config.xml");
      expect(registered).toContain('File="' + registration.mapScript + '"');
      const nonScript = (plan: GeneratedFilePlan) =>
        plan.files.filter((f) => f.relativePath !== registration.scriptPath);
      const earlier = draft.plan(baseline);
      expect(registration).toEqual({
        modId: "civ7-controller",
        scriptPath: "maps/studio-run.js",
        mapScript: "{civ7-controller}/maps/studio-run.js",
        dependencyModIds: [],
      });
      expect(nonScript(planned)).toEqual([]);
      expect(planned.files).toHaveLength(1);
      expect(planned.exclusiveSets).toEqual([]);
      expect(nonScript(planned)).toEqual(nonScript(earlier));
      const previousScript = content(earlier, registration.scriptPath);
      expect(sha256(previousScript)).not.toBe(sha256(script));
      const digest = programDigests.get(recipeId);
      if (!digest) throw Error(`Missing program receipt for ${recipeId}`);
      expect(sha256(program.slice(program.indexOf("\n") + 1))).toBe(digest);
      for (const runScript of [previousScript, script])
        expect(sha256(runScript.split("\n").slice(2).join("\n"))).toBe(digest);

      const released = await evaluateMapRegistration(program);
      const launched = await evaluateMapRegistration(script);
      expect(released).not.toHaveProperty("plotEffectAliases");
      if (recipeId === "standard") expect(launched).toMatchObject({ plotEffectAliases: aliases });
      else expect(launched).not.toHaveProperty("plotEffectAliases");
      for (const product of [released, launched]) {
        expect(product).toMatchObject({
          id: config.id,
          sourceConfigId: config.id,
          recipe: { id: recipeId },
        });
        expect(product).toHaveProperty("envelope", config);
        if (recipeId === "standard") expect(product).toHaveProperty("logPrefix", "[SWOOPER_MOD]");
        else expect(product).not.toMatchObject({ logPrefix: "[SWOOPER_MOD]" });
      }
      expect(released).toMatchObject({
        configHash: sha256(stableStringify(config.config)),
        envelopeHash: sha256(stableStringify(config)),
      });
      expect(released).not.toHaveProperty("seed");
      expect(launched).toMatchObject({
        seed: manifest.payload.launchEnvelope.seed,
        runCorrelation: runCorrelationForManifest(manifest),
      });
      expect(launched).not.toHaveProperty("envelopeHash");

      for (const other of realization.mapHosts) {
        if (other.recipeId === recipeId) continue;
        expect(() => other.project.plan([config])).toThrow();
        expect(() => other.draft.plan(manifest)).toThrow("recipe envelope");
      }
    }, 15000);
  }
}

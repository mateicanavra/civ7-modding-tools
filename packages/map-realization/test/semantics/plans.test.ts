import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as realization from "@civ7/map-realization";
import { stableStringify } from "@civ7/mapgen-core";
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

const { buildSwooperCatalogModFilePlan: catalog, buildSwooperStudioMapModFilePlan: starter } =
  realization;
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
    "buildSwooperCatalogModFilePlan",
    "buildSwooperStudioMapModFilePlan",
    "mapHosts",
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
    "@civ7/map-policy/setup",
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

test("Studio starts with shipped Earthlike and keeps its registration across custom drafts", () => {
  const initial = starter();
  const code = content(initial, STUDIO_RUN_MAP_SCRIPT_PATH);
  expect(sha256(code)).toBe(sha256(content(catalog({ configs }), "maps/swooper-earthlike.js")));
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
  expect(text).not.toContain("LOC_SWOOPER_STUDIO_MAP_");

  const manifest = request("custom-run", custom.canonicalConfig);
  const draft = run(manifest);
  expect(draft.files).toHaveLength(initial.files.length);
  expect(
    initial.files
      .filter((file) => file.content !== content(draft, file.relativePath))
      .map((file) => file.relativePath)
  ).toEqual([STUDIO_RUN_MAP_SCRIPT_PATH]);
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

test("the temporary mod registers exactly four files and depends on the stable catalog", () => {
  const plan = run(request());
  const modInfo = content(plan, "mod-swooper-studio-run.modinfo");
  const configXml = content(plan, "config/config.xml");
  const mapText = content(plan, "text/en_us/MapText.xml");
  expect(plan.files.map((file) => file.relativePath).sort()).toEqual([
    "config/config.xml",
    STUDIO_RUN_MAP_SCRIPT_PATH,
    "mod-swooper-studio-run.modinfo",
    "text/en_us/MapText.xml",
  ]);
  expect(plan.exclusiveSets).toEqual([{ relativeDir: ".source/maps", fileExtension: ".ts" }]);
  const temporary = readManifest(modInfo);
  const stable = readManifest(content(catalog({ configs: [earth] }), "swooper-maps.modinfo"));
  expect(stable.id).toBe("swooper-maps");
  expect(stable.title).toBe("LOC_MODULE_SWOOPER_MAPS_NAME");
  expect(temporary.id).toBe("mod-swooper-studio-run");
  expect(temporary.title).toBe("Swooper Studio Map");
  expect(temporary.dependencies).toEqual([{ id: stable.id, title: stable.title }]);
  expect(temporary.registrations).toEqual([
    ["game", "UpdateText", "text/en_us/MapText.xml"],
    ["game", "ImportFiles", STUDIO_RUN_MAP_SCRIPT_PATH],
    ["shell", "UpdateDatabase", "config/config.xml"],
    ["shell", "UpdateText", "text/en_us/MapText.xml"],
  ]);
  expect(modInfo).toContain('<Criteria id="always-mod-swooper-studio-run">');
  expect(modInfo).toContain(
    '<ActionGroup id="game-mod-swooper-studio-run" scope="game" criteria="always-mod-swooper-studio-run">'
  );
  expect(modInfo).toContain(
    '<ActionGroup id="shell-mod-swooper-studio-run" scope="shell" criteria="always-mod-swooper-studio-run">'
  );
  expect(modInfo).not.toContain('id="game-swooper-maps"');
  expect(modInfo).not.toContain('id="shell-swooper-maps"');
  expect(configXml).toContain('File="{mod-swooper-studio-run}/maps/studio-run.js"');
  expect(configXml).toContain('Name="LOC_SWOOPER_STUDIO_MAP_NAME"');
  expect(configXml).toContain('SortIndex="504"');
  expect(mapText).toContain("<Text>Swooper Studio Map</Text>");
  for (const label of ["NAME", "DESCRIPTION"]) {
    expect(mapText.split(`Tag="LOC_SWOOPER_STUDIO_MAP_${label}"`)).toHaveLength(2);
    expect(configXml.split(`="LOC_SWOOPER_STUDIO_MAP_${label}"`)).toHaveLength(2);
  }
  expect(configXml.split('File="{mod-swooper-studio-run}/maps/studio-run.js"')).toHaveLength(2);
  for (const id of ["always", "game", "shell"]) {
    expect(modInfo.split(`id="${id}-mod-swooper-studio-run"`)).toHaveLength(2);
  }
  expect(modInfo).not.toContain('<Criteria id="always">');
  expect(modInfo).not.toContain("data/biome-hazards.xml");
  for (const { customHazard } of CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS) {
    expect(mapText).not.toContain(customHazard.localizationTag);
  }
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

for (const { project, draft, recipeId } of realization.mapHosts) {
  for (const memberId of project.memberIds) {
    test(`${memberId} registers its selected product in the catalog and shared companion`, async () => {
      const config = JSON.parse(
        readFileSync(`../../${project.directory}/${memberId}.config.json`, "utf8")
      );
      expect(config.id).toBe(memberId);
      expect(config.recipe).toBe(recipeId);
      const stable = project.plan([config]);
      const program = content(stable, `maps/${config.id}.js`);
      const manifest = request("shared-draft", config);
      const planned = draft.plan(manifest);
      const { registration } = draft;
      const script = content(planned, registration.scriptPath);
      const registered = content(planned, "config/config.xml");
      expect(registered).toContain('File="' + registration.mapScript + '"');
      const nonScript = (plan: GeneratedFilePlan) =>
        plan.files.filter((f) => f.relativePath !== registration.scriptPath);
      expect(nonScript(planned)).toEqual(nonScript(starter()));
      const digest = programDigests.get(recipeId);
      if (!digest) throw Error(`Missing program receipt for ${recipeId}`);
      expect(sha256(program.slice(program.indexOf("\n") + 1))).toBe(digest);
      expect(sha256(script.split("\n").slice(2).join("\n"))).toBe(digest);

      const released = await evaluateMapRegistration(program);
      const launched = await evaluateMapRegistration(script);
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

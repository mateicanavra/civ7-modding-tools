import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyGeneratedFilePlan,
  inspectGeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";
import { STUDIO_RUN_MAP_SCRIPT_PATH } from "@civ7/studio-run-workspace";
import {
  projectSwooperDeployCatalog,
  projectSwooperMapConfigCatalog,
} from "@swooper/swooper-physics/authoring";
import { SWOOPER_MAPS_MOD_DEFINITION } from "@swooper/swooper-physics/mod-definition";
import {
  STANDARD_RECIPE_CONFIG,
  STANDARD_RECIPE_CONFIG_SCHEMA,
} from "@swooper/swooper-physics/standard/artifacts";
import { CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS } from "@swooper/swooper-physics/standard/civ7-plot-effects";
import {
  type CanonicalMapConfigEnvelope,
  canonicalMapConfigContentDigest,
  canonicalMapConfigDigest,
  type ValidatedMapConfig,
  validateCanonicalMapConfig,
} from "@swooper/swooper-physics/standard/map-config";
import { SaxesParser } from "saxes";
import { loadSwooperStudioDeployConfigRegistry } from "../../src/build";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperRunGeneratedModFilePlan,
  catalogStagingDirectory,
  renderSwooperCatalogMapSource,
  renderSwooperRunMapSource,
  savedMapRevision,
} from "../../src/runtime/file-plan";
import { TEST_MAP_SEED } from "../setup.js";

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

const recipeSchema = STANDARD_RECIPE_CONFIG_SCHEMA;
const fixtureRecipeConfig = STANDARD_RECIPE_CONFIG;

function buildCurrentPlans(configs = projectSwooperMapConfigCatalog()) {
  return {
    configs,
    modPlan: buildSwooperCatalogModFilePlan({
      configs,
      mapScripts: configs.map((config) => ({
        configId: config.canonicalConfig.id,
        content: `// bundled ${config.canonicalConfig.id}\n`,
      })),
    }),
  };
}

function textContent(file: { content: string | Uint8Array }) {
  if (typeof file.content !== "string") {
    throw new Error("Expected text artifact content");
  }
  return file.content;
}

function plannedFile<
  const TFiles extends readonly Readonly<{
    relativePath: string;
    content: string | Uint8Array;
  }>[],
>(plan: Readonly<{ files: TFiles }>, relativePath: string): TFiles[number] {
  const file = plan.files.find((entry) => entry.relativePath === relativePath);
  if (!file) throw new Error(`Missing planned file ${relativePath}`);
  return file;
}

function buildFixtureConfig(id = "fixture-map"): ValidatedMapConfig {
  return validateCanonicalMapConfig({
    fileName: `${id}.config.json`,
    raw: {
      id,
      name: "Fixture & Map <One>",
      description: "Wet & dry edge",
      recipe: "standard",
      sortIndex: 7,
      latitudeBounds: { topLatitude: 60, bottomLatitude: -45 },
      config: fixtureRecipeConfig,
    },
    recipeSchema,
  });
}

describe("Swooper map artifact file plan", () => {
  it("renders every deployable catalog artifact as pure file-plan data", () => {
    const { configs, modPlan } = buildCurrentPlans();
    const files = modPlan.files;
    const paths = new Set(files.map((file) => file.relativePath));

    expect(configs.map((config) => config.canonicalConfig.id)).toEqual([
      "swooper-earthlike",
      "swooper-desert-mountains",
      "sundered-archipelago",
    ]);
    expect(
      files
        .filter((file) => file.relativePath.startsWith("maps/"))
        .map((file) => file.relativePath)
        .sort()
    ).toEqual([
      "maps/sundered-archipelago.js",
      "maps/swooper-desert-mountains.js",
      "maps/swooper-earthlike.js",
    ]);

    expect(modPlan.exclusiveSets).toEqual([
      {
        relativeDir: "maps",
        fileExtension: ".js",
      },
      { relativeDir: "config", fileExtension: ".xml" },
      { relativeDir: "data", fileExtension: ".xml" },
      { relativeDir: "text/en_us", fileExtension: ".xml" },
    ]);
    for (const config of configs) {
      expect(paths.has(`maps/${config.canonicalConfig.id}.js`)).toBe(true);
    }
    const manifest = textContent(plannedFile(modPlan, `${SWOOPER_MAPS_MOD_DEFINITION.id}.modinfo`));
    expect(readManifest(manifest).registrations).toEqual([
      ["game", "UpdateText", "text/en_us/MapText.xml"],
      ["game", "UpdateDatabase", "data/biome-hazards.xml"],
      ...configs.map<Registration>(({ canonicalConfig }) => [
        "game",
        "ImportFiles",
        `maps/${canonicalConfig.id}.js`,
      ]),
      ["shell", "UpdateDatabase", "config/config.xml"],
      ["shell", "UpdateText", "text/en_us/MapText.xml"],
      ["", "LocalizedText", "text/en_us/ModuleText.xml"],
    ]);
    expect(paths.has("config/config.xml")).toBe(true);
    expect(paths.has(`${SWOOPER_MAPS_MOD_DEFINITION.id}.modinfo`)).toBe(true);
    expect(paths.has("data/biome-hazards.xml")).toBe(true);
    expect(paths.has("text/en_us/MapText.xml")).toBe(true);
    expect(paths.has("text/en_us/ModuleText.xml")).toBe(true);
    expect(files).toHaveLength(configs.length + 5);
    expect(files.every((file) => file.content.length > 0)).toBe(true);
  });

  it("feeds every schema-materialized catalog envelope directly into its generated artifact", () => {
    const { configs } = buildCurrentPlans();

    for (const config of configs) {
      expect(renderSwooperCatalogMapSource(config), config.canonicalConfig.id).toContain(
        JSON.stringify(config.canonicalConfig, null, 2)
      );
    }
  });

  it("hashes every portable canonical-envelope field", () => {
    const canonicalConfig = buildFixtureConfig().canonicalConfig;
    const baselineDigest = canonicalMapConfigDigest(canonicalConfig);
    const configVariant = projectSwooperMapConfigCatalog().find(
      (candidate) =>
        canonicalMapConfigContentDigest(candidate.canonicalConfig) !==
        canonicalMapConfigContentDigest(canonicalConfig)
    );
    if (configVariant === undefined) {
      throw new Error("Expected at least one catalog config with distinct recipe values");
    }
    const variants: readonly CanonicalMapConfigEnvelope[] = [
      { ...canonicalConfig, id: "fixture-map-renamed" },
      { ...canonicalConfig, name: "Different fixture name" },
      { ...canonicalConfig, description: "Different fixture description" },
      { ...canonicalConfig, recipe: "other-recipe" },
      { ...canonicalConfig, sortIndex: canonicalConfig.sortIndex + 1 },
      {
        ...canonicalConfig,
        latitudeBounds: {
          topLatitude: 55,
          bottomLatitude: canonicalConfig.latitudeBounds.bottomLatitude,
        },
      },
      { ...canonicalConfig, config: configVariant.canonicalConfig.config },
    ];

    for (const variant of variants) {
      expect(canonicalMapConfigDigest(variant)).not.toBe(baselineDigest);
    }
  });

  it("renders exact file-plan content for a schema-valid fixture config", () => {
    const fixtureConfig = buildFixtureConfig();
    const bundledMapScript = "// bundled fixture map\n";
    const plan = buildSwooperCatalogModFilePlan({
      configs: [fixtureConfig],
      mapScripts: [{ configId: fixtureConfig.canonicalConfig.id, content: bundledMapScript }],
    });

    expect(plan.files.map((file) => file.relativePath)).toEqual([
      "maps/fixture-map.js",
      "config/config.xml",
      `${SWOOPER_MAPS_MOD_DEFINITION.id}.modinfo`,
      "data/biome-hazards.xml",
      "text/en_us/MapText.xml",
      "text/en_us/ModuleText.xml",
    ]);

    expect(textContent(plannedFile(plan, "maps/fixture-map.js"))).toBe(bundledMapScript);
    const generatedMapText = renderSwooperCatalogMapSource(fixtureConfig);
    expect(generatedMapText).toContain(
      `configHash: ${JSON.stringify(canonicalMapConfigContentDigest(fixtureConfig.canonicalConfig))}`
    );
    expect(generatedMapText).toContain(
      `envelopeHash: ${JSON.stringify(canonicalMapConfigDigest(fixtureConfig.canonicalConfig))}`
    );
    expect(generatedMapText).toContain(JSON.stringify(fixtureConfig.canonicalConfig, null, 2));
    expect(generatedMapText).not.toContain("admitStandardMapConfig");
    expect(generatedMapText).toContain("initialSetup: {");
    expect(generatedMapText).toContain(
      "requestedMapOptions: STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS"
    );
    expect(generatedMapText).toContain("project: projectStandardInitialSetup");

    expect(
      textContent(plannedFile(plan, "config/config.xml"))
    ).toBe(`<?xml version="1.0" encoding="utf-8"?>
<Database>
\t<Maps>
\t\t<Row
\t\t\tFile="{${SWOOPER_MAPS_MOD_DEFINITION.id}}/maps/fixture-map.js"
\t\t\tName="LOC_MAP_FIXTURE_MAP_NAME"
\t\t\tDescription="LOC_MAP_FIXTURE_MAP_DESCRIPTION"
\t\t\tSortIndex="7"
\t\t/>
\t</Maps>
</Database>
`);
    const mapText = textContent(plannedFile(plan, "text/en_us/MapText.xml"));
    expect(mapText).toContain("<Text>Fixture &amp; Map &lt;One&gt;</Text>");
    expect(mapText).toContain("<Text>Wet &amp; dry edge</Text>");
    expect(mapText).toContain("LOC_PLOTEFFECT_DESERT_HEAT_NAME");
    expect(mapText).toContain("LOC_PLOTEFFECT_FROSTBITE_NAME");
    expect(mapText).toContain("LOC_PLOTEFFECT_JUNGLE_FEVER_NAME");
    const modInfo = textContent(plannedFile(plan, `${SWOOPER_MAPS_MOD_DEFINITION.id}.modinfo`));
    const moduleTag = SWOOPER_MAPS_MOD_DEFINITION.id.toUpperCase().replaceAll("-", "_");
    expect(modInfo).toContain(
      `<Mod id="${SWOOPER_MAPS_MOD_DEFINITION.id}" version="${SWOOPER_MAPS_MOD_DEFINITION.version}" xmlns="ModInfo">`
    );
    expect(modInfo).toContain(`<Name>LOC_MODULE_${moduleTag}_NAME</Name>`);
    expect(modInfo).toContain(`<Description>LOC_MODULE_${moduleTag}_DESCRIPTION</Description>`);
    expect(modInfo).toContain(
      `<Authors>${SWOOPER_MAPS_MOD_DEFINITION.authors.join(", ")}</Authors>`
    );
    expect(modInfo).toContain(`<Package>${SWOOPER_MAPS_MOD_DEFINITION.packageKind}</Package>`);
    for (const dependency of SWOOPER_MAPS_MOD_DEFINITION.dependencies) {
      expect(modInfo).toContain(`<Mod id="${dependency.id}" title="${dependency.title}"/>`);
    }
    expect(modInfo).toContain("<File>text/en_us/ModuleText.xml</File>");
    expect(modInfo).toContain("\t\t\t\t\t<Item>maps/fixture-map.js</Item>");
    expect(textContent(plannedFile(plan, "data/biome-hazards.xml"))).toContain(
      '<Row PlotEffectType="PLOTEFFECT_DESERT_HEAT" Name="LOC_PLOTEFFECT_DESERT_HEAT_NAME"'
    );
    const moduleText = textContent(plannedFile(plan, "text/en_us/ModuleText.xml"));
    expect(moduleText).toContain(
      `<Text>${SWOOPER_MAPS_MOD_DEFINITION.name.replaceAll("'", "&apos;")}</Text>`
    );
    expect(moduleText).toContain(`<Text>${SWOOPER_MAPS_MOD_DEFINITION.description}</Text>`);
  });

  it("requires one exact bundled script identity for every admitted catalog config", () => {
    const fixtureConfig = buildFixtureConfig();
    const foreignConfig = buildFixtureConfig("foreign-map");
    const fixtureScript = {
      configId: fixtureConfig.canonicalConfig.id,
      content: "// bundled fixture map\n",
    } as const;

    expect(() =>
      buildSwooperCatalogModFilePlan({ configs: [fixtureConfig], mapScripts: [] })
    ).toThrow("Missing bundled map script for config: fixture-map");
    expect(() =>
      buildSwooperCatalogModFilePlan({
        configs: [fixtureConfig],
        mapScripts: [fixtureScript, fixtureScript],
      })
    ).toThrow("Duplicate bundled map script for config: fixture-map");
    expect(() =>
      buildSwooperCatalogModFilePlan({
        configs: [fixtureConfig],
        mapScripts: [
          fixtureScript,
          {
            configId: foreignConfig.canonicalConfig.id,
            content: "// bundled foreign map\n",
          },
        ],
      })
    ).toThrow("Bundled map script has no admitted catalog config: foreign-map");
  });

  it("projects every custom hazard definition into matching localization and gameplay rows", () => {
    const fixture = buildFixtureConfig();
    const plan = buildSwooperCatalogModFilePlan({
      configs: [fixture],
      mapScripts: [{ configId: fixture.canonicalConfig.id, content: "// bundled\n" }],
    });
    const mapText = textContent(plannedFile(plan, "text/en_us/MapText.xml"));
    const hazardData = textContent(plannedFile(plan, "data/biome-hazards.xml"));

    for (const { customHazard } of CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS) {
      expect(mapText).toContain(`\t\t<Row Tag="${customHazard.localizationTag}">
\t\t\t<Text>${customHazard.localizationText}</Text>
\t\t</Row>`);
    }
    expect(hazardData).toBe(`<?xml version="1.0" encoding="utf-8"?>
<Database>
  <Types>
    <Row Type="PLOTEFFECT_DESERT_HEAT" Kind="KIND_PLOTEFFECT"/>
    <Row Type="PLOTEFFECT_FROSTBITE" Kind="KIND_PLOTEFFECT"/>
    <Row Type="PLOTEFFECT_JUNGLE_FEVER" Kind="KIND_PLOTEFFECT"/>
  </Types>
  <PlotEffects>
    <Row PlotEffectType="PLOTEFFECT_DESERT_HEAT" Name="LOC_PLOTEFFECT_DESERT_HEAT_NAME" TimeDecay="false" UnoccupiedDecay="false" TimeValue="1" Damage="11" Defense="0" AllowOnWater="false"/>
    <Row PlotEffectType="PLOTEFFECT_FROSTBITE" Name="LOC_PLOTEFFECT_FROSTBITE_NAME" TimeDecay="false" UnoccupiedDecay="false" TimeValue="1" Damage="11" Defense="0" AllowOnWater="false"/>
    <Row PlotEffectType="PLOTEFFECT_JUNGLE_FEVER" Name="LOC_PLOTEFFECT_JUNGLE_FEVER_NAME" TimeDecay="false" UnoccupiedDecay="false" TimeValue="1" Damage="11" Defense="0" AllowOnWater="false"/>
  </PlotEffects>
</Database>
`);
  });

  it("embeds catalog-only config identity in every generated map entry", () => {
    const { configs } = buildCurrentPlans();

    for (const config of configs) {
      const text = renderSwooperCatalogMapSource(config);
      expect(text).toContain("configHash:");
      expect(text).toContain("envelopeHash:");
      expect(text).not.toContain("runCorrelation");
      expect(text).not.toContain("requestId:");
      expect(text).not.toContain("launchEnvelopeDigest");
      expect(text).not.toContain("generationManifestDigest");
    }
  });

  it("keeps transient Studio identity out of every shipped catalog artifact", () => {
    const { configs, modPlan } = buildCurrentPlans();

    for (const file of modPlan.files) {
      const content = textContent(file);
      expect(content, file.relativePath).not.toContain("studio-current");
      expect(content, file.relativePath).not.toContain("STUDIO_CURRENT");
      expect(content, file.relativePath).not.toContain("launchEnvelopeDigest");
      expect(content, file.relativePath).not.toContain("generationManifestDigest");
    }
    for (const config of configs) {
      const source = renderSwooperCatalogMapSource(config);
      expect(source).not.toContain("studio-current");
      expect(source).not.toContain("launchEnvelopeDigest");
      expect(source).not.toContain("generationManifestDigest");
    }
  });

  it("renders generated run mod action groups under the run mod namespace", () => {
    const fixtureConfig = buildFixtureConfig();
    const correlation = {
      requestId: "studio-run-in-game-action-groups",
      runArtifactId: "run-action-groups",
      canonicalConfigDigest: canonicalMapConfigDigest(fixtureConfig.canonicalConfig),
      launchEnvelopeDigest: "launch-envelope-digest",
      generationManifestDigest: "b".repeat(64),
    } as const;
    const input = {
      config: fixtureConfig.canonicalConfig,
      seed: TEST_MAP_SEED,
      correlation,
    } as const;
    const bundledMapScript = "// bundled Studio run map\n";
    const plan = buildSwooperRunGeneratedModFilePlan(input, bundledMapScript);

    const modInfo = textContent(plannedFile(plan, "mod-swooper-studio-run.modinfo"));
    const configXml = textContent(plannedFile(plan, "config/config.xml"));
    const mapScript = textContent(plannedFile(plan, STUDIO_RUN_MAP_SCRIPT_PATH));
    const mapText = textContent(plannedFile(plan, "text/en_us/MapText.xml"));
    const mapSource = renderSwooperRunMapSource(input);
    expect(plan.files.map((file) => file.relativePath).sort()).toEqual([
      "config/config.xml",
      STUDIO_RUN_MAP_SCRIPT_PATH,
      "mod-swooper-studio-run.modinfo",
      "text/en_us/MapText.xml",
    ]);
    expect(plan.exclusiveSets).toEqual([{ relativeDir: ".source/maps", fileExtension: ".ts" }]);
    expect(mapScript).toBe(
      `// Civ7 run manifest: ${correlation.generationManifestDigest}\n${bundledMapScript}`
    );
    const run = readManifest(modInfo);
    const { modPlan } = buildCurrentPlans();
    const stable = readManifest(textContent(plannedFile(modPlan, "swooper-maps.modinfo")));
    expect(stable.id).toBe("swooper-maps");
    expect(stable.title).toBe("LOC_MODULE_SWOOPER_MAPS_NAME");
    expect(run.id).toBe("mod-swooper-studio-run");
    expect(run.dependencies).toEqual([{ id: stable.id, title: stable.title }]);
    expect(run.registrations).toEqual([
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
    expect(configXml).toContain('Name="LOC_MAP_MAP_STUDIO_RUN_NAME"');
    expect(mapSource).toContain(JSON.stringify(fixtureConfig.canonicalConfig, null, 2));
    expect(mapSource).not.toContain("admitStandardMapConfig");
    expect(mapSource).not.toContain("@civ7/studio-contract");
    expect(mapSource).not.toContain("@civ7/studio-server");
    expect(mapSource).toContain("initialSetup: {");
    expect(mapSource).toContain("requestedGameOptions: STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS");
    expect(mapSource).toContain(
      "requestedPlayerOptions: STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS"
    );
    expect(mapSource).toContain("project: projectStandardInitialSetup");
    expect(mapSource).toContain(JSON.stringify(correlation, null, 2));
    for (const { customHazard } of CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS) {
      expect(mapText).not.toContain(customHazard.localizationTag);
    }
  });

  it("keeps a deploy-only selected id outside durable catalog membership", () => {
    const saved = buildFixtureConfig("saved-config");
    expect(
      projectSwooperDeployCatalog([], { configId: "saved-config", value: saved.canonicalConfig })
    ).toEqual([saved]);
    expect(projectSwooperMapConfigCatalog().map((entry) => entry.canonicalConfig.id)).not.toContain(
      "saved-config"
    );
  });

  it("keeps release and deployment trees independent as saves replace each other", async () => {
    const root = await mkdtemp(join(tmpdir(), "swooper-build-"));
    const release = { outputRoot: join(root, catalogStagingDirectory(false)) };
    const studio = { outputRoot: join(root, catalogStagingDirectory(true)) };
    const { configs, modPlan } = buildCurrentPlans();
    try {
      await applyGeneratedFilePlan(modPlan, release);
      for (const id of ["first-save", "second-save"]) {
        const saved = buildCurrentPlans([...configs, buildFixtureConfig(id)]).modPlan;
        await applyGeneratedFilePlan(saved, studio);
        expect(await inspectGeneratedFilePlan(modPlan, release)).toEqual({ kind: "current" });
        await applyGeneratedFilePlan(modPlan, release);
        expect(await inspectGeneratedFilePlan(saved, studio)).toEqual({ kind: "current" });
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reads the selected save afresh, replacing a shipped id or appending it only once", async () => {
    const configDirectory = await mkdtemp(join(tmpdir(), "swooper-deploy-"));
    const shipped = projectSwooperMapConfigCatalog().map(
      ({ canonicalConfig }) => canonicalConfig.id
    );
    try {
      for (const id of [shipped[0], "saved-config"]) {
        const target = join(configDirectory, `${id}.config.json`);
        const load = (content = "") =>
          loadSwooperStudioDeployConfigRegistry({
            configDirectory,
            saved: {
              configId: id,
              sourceSha256: createHash("sha256").update(content).digest("hex"),
            },
          });
        await expect(load()).rejects.toThrow("ENOENT");
        for (const name of ["First save", "Second save"]) {
          const value = { ...buildFixtureConfig(id).canonicalConfig, name };
          const content = JSON.stringify(value);
          await writeFile(target, content);
          await expect(load(JSON.stringify({ ...value, name: "Other save" }))).rejects.toThrow(
            "changed after Save"
          );
          const configs = await load(content);
          expect(configs.map(({ canonicalConfig }) => canonicalConfig.id)).toEqual(
            shipped.includes(id) ? shipped : [...shipped, id]
          );
          const selected = configs.find(({ canonicalConfig }) => canonicalConfig.id === id)!;
          expect(selected.canonicalConfig).toEqual(value);
          expect(renderSwooperCatalogMapSource(selected)).toContain(
            canonicalMapConfigDigest(value)
          );
        }
        const other = JSON.stringify(buildFixtureConfig("different-id").canonicalConfig);
        await writeFile(target, other);
        await expect(load(other)).rejects.toThrow("must match file stem");
      }
      expect(await loadSwooperStudioDeployConfigRegistry({ configDirectory, saved: null })).toEqual(
        projectSwooperMapConfigCatalog()
      );
    } finally {
      await rm(configDirectory, { recursive: true, force: true });
    }
  });

  it("does not confuse a partial Save with an unselected build", () => {
    expect(savedMapRevision(undefined, undefined)).toBeNull();
    expect(() => savedMapRevision("saved", undefined)).toThrow("source SHA-256");
    expect(() => savedMapRevision(undefined, "1".repeat(64))).toThrow("saved map ID");
    expect(() => savedMapRevision("saved", "bad")).toThrow("source SHA-256");
  });

  it("rejects every explicitly malformed deploy config id", async () => {
    for (const deployConfigId of ["", "not a config id"]) {
      await expect(
        loadSwooperStudioDeployConfigRegistry({
          configDirectory: "not-read",
          saved: { configId: deployConfigId, sourceSha256: "0".repeat(64) },
        })
      ).rejects.toThrow("Invalid Swooper map catalog membership");
    }
  });
});

import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSwooperCatalogModFilePlan, mapHosts } from "@civ7/map-realization";
import {
  type GeneratedFilePlan,
  inspectGeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";
import { plannedInventory } from "@civ7/plugin-mods";
import { catalogInstallPlan } from "@civ7/studio-run-workspace";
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
import { loadSwooperStudioDeployConfigRegistry, stageCatalog } from "../../src/build";
import { installLocalSwooperPhysicsMod } from "../../src/runtime/adapters/local-mod-install.js";
import { catalogStagingDirectory, savedMapRevision } from "../../src/runtime/file-plan";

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

function buildCurrentPlans() {
  const configs = projectSwooperMapConfigCatalog();
  return {
    configs,
    modPlan: buildSwooperCatalogModFilePlan({ configs }),
  };
}

function textContent(file: { content: string | Uint8Array }) {
  if (typeof file.content !== "string") {
    throw new Error("Expected text artifact content");
  }
  return file.content;
}

function plannedFile(plan: GeneratedFilePlan, relativePath: string) {
  const file = plan.files.find((entry) => entry.relativePath === relativePath);
  if (!file) throw new Error(`Missing planned file ${relativePath}`);
  return file;
}

// Only the first line is supplied data. The common program also knows how to handle Run.
function expectCatalogInput(plan: GeneratedFilePlan, { canonicalConfig }: ValidatedMapConfig) {
  const path = `maps/${canonicalConfig.id}.js`;
  const script = textContent(plannedFile(plan, path));
  const line = script.slice(0, script.indexOf("\n"));
  const match = /^const __mapInput = JSON\.parse\((.+)\);$/.exec(line);
  if (!match) throw new Error(`Missing catalog input in ${path}`);
  const encoded: unknown = JSON.parse(match[1]);
  if (typeof encoded !== "string") throw new Error(`Invalid catalog input in ${path}`);
  expect(JSON.parse(encoded), path).toEqual({
    kind: "catalog",
    config: canonicalConfig,
    configHash: canonicalMapConfigContentDigest(canonicalConfig),
    envelopeHash: canonicalMapConfigDigest(canonicalConfig),
  });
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
    const stable = readManifest(manifest);
    expect(stable.id).toBe("swooper-maps");
    expect(stable.title).toBe("LOC_MODULE_SWOOPER_MAPS_NAME");
    expect(stable.dependencies).toEqual([...SWOOPER_MAPS_MOD_DEFINITION.dependencies]);
    expect(stable.registrations).toEqual([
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
    const { configs, modPlan } = buildCurrentPlans();
    for (const config of configs) expectCatalogInput(modPlan, config);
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
    const plan = buildSwooperCatalogModFilePlan({ configs: [fixtureConfig] });

    expect(plan.files.map((file) => file.relativePath)).toEqual([
      "maps/fixture-map.js",
      "config/config.xml",
      `${SWOOPER_MAPS_MOD_DEFINITION.id}.modinfo`,
      "data/biome-hazards.xml",
      "text/en_us/MapText.xml",
      "text/en_us/ModuleText.xml",
    ]);

    expectCatalogInput(plan, fixtureConfig);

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

  it("rejects two catalog entries that would ship the same script path", () => {
    const fixture = buildFixtureConfig();
    expect(() => buildSwooperCatalogModFilePlan({ configs: [fixture, fixture] })).toThrow(
      "Duplicate catalog map: fixture-map"
    );
  });

  it("projects every custom hazard definition into matching localization and gameplay rows", () => {
    const fixture = buildFixtureConfig();
    const plan = buildSwooperCatalogModFilePlan({ configs: [fixture] });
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

  it("keeps transient Studio identity out of catalog metadata", () => {
    const { modPlan } = buildCurrentPlans();
    for (const file of modPlan.files) {
      if (file.relativePath.startsWith("maps/")) continue;
      const content = textContent(file);
      expect(content, file.relativePath).not.toContain("studio-current");
      expect(content, file.relativePath).not.toContain("STUDIO_CURRENT");
      expect(content, file.relativePath).not.toContain("launchEnvelopeDigest");
      expect(content, file.relativePath).not.toContain("generationManifestDigest");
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
      await stageCatalog(root, modPlan, false, null);
      for (const id of ["first-save", "second-save"]) {
        const config = buildFixtureConfig(id);
        const revision = {
          configId: id,
          sourceSha256: createHash("sha256")
            .update(JSON.stringify(config.canonicalConfig))
            .digest("hex"),
        };
        const saved = buildSwooperCatalogModFilePlan({ configs: [...configs, config] });
        await stageCatalog(root, saved, true, revision);
        expect(await inspectGeneratedFilePlan(modPlan, release)).toEqual({ kind: "current" });
        await stageCatalog(root, modPlan, false, null);
        expect(await inspectGeneratedFilePlan(saved, studio)).toEqual({ kind: "current" });
        const inventory = JSON.parse(await readFile(`${studio.outputRoot}.json`, "utf8"));
        expect(catalogInstallPlan(inventory, revision).expectedFiles).toEqual(
          saved.files.map(({ relativePath, content }) => ({
            path: relativePath,
            sha256: createHash("sha256").update(content).digest("hex"),
          }))
        );
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("installs a complete host plan with a changed member and unchanged shipped siblings", async () => {
    const root = await mkdtemp(join(tmpdir(), "swooper-members-"));
    try {
      const { configs, modPlan } = buildCurrentPlans();
      const [first, ...siblings] = configs.map(({ canonicalConfig }) => canonicalConfig);
      expect(siblings.length).toBeGreaterThan(0);
      const host = mapHosts.find(({ recipeId }) => recipeId === first.recipe)!;
      expect(host.project.memberIds).toEqual([first, ...siblings].map(({ id }) => id));
      const edited = { ...first, name: first.name + " updated" };
      const content = JSON.stringify(edited);
      const saved = {
        configId: first.id,
        sourceSha256: createHash("sha256").update(content).digest("hex"),
      };
      await writeFile(join(root, first.id + ".config.json"), content);
      const selected = await loadSwooperStudioDeployConfigRegistry({
        configDirectory: root,
        saved,
      });
      const plan = buildSwooperCatalogModFilePlan({ configs: selected });
      const fromHost = host.project.plan([edited, ...siblings]);
      expect(plannedInventory(plan)).toEqual(plannedInventory(fromHost));
      await stageCatalog(root, plan, true, saved);
      const { targetDir } = installLocalSwooperPhysicsMod({
        inputDir: join(root, catalogStagingDirectory(true)),
        modsDir: join(root, "Mods"),
        saved,
      });
      expect(await inspectGeneratedFilePlan(fromHost, { outputRoot: targetDir })).toEqual({
        kind: "current",
      });
      for (const { id } of siblings) {
        const path = `maps/${id}.js`;
        expect(await readFile(join(targetDir, path), "utf8")).toBe(
          textContent(modPlan.files.find((file) => file.relativePath === path)!)
        );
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
          expectCatalogInput(buildSwooperCatalogModFilePlan({ configs }), selected);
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

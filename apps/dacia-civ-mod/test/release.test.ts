import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { LeaderUnlockBuilder } from "@mateicanavra/civ7-sdk";
import { SaxesParser, type SaxesTagPlain } from "saxes";
import { expect, onTestFinished, test } from "vitest";
import { dacia } from "../src/civilizations/dacia.js";
import { mountainSanctuaryModifier } from "../src/constructibles/mountain-sanctuary.js";
import { assembleDacia } from "../src/mod.js";

const app = join(import.meta.dirname, "..");
const dist = join(app, "dist/mod");
const manifest = "macnsqueeze-dacia.modinfo";
const icon = "imports/civ_sym_dacia";
const shell = "civilizations/dacia/shell.xml";

function scratch() {
  const cwd = mkdtempSync(join(tmpdir(), "civ7-dacia-"));
  onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function scanXml(
  file: string,
  read: (tag: SaxesTagPlain, text: string, parents: SaxesTagPlain[]) => void
) {
  const parser = new SaxesParser();
  const stack: SaxesTagPlain[] = [];
  let text = "";
  parser.on("opentag", (tag) => {
    stack.push(tag);
    text = "";
  });
  parser.on("text", (value) => {
    text += value;
  });
  parser.on("closetag", (tag) => {
    stack.pop();
    read(tag, text.trim(), stack);
    text = "";
  });
  parser.write(readFileSync(file, "utf8")).close();
}

// Keep registrations as a multiset: duplicate actions are not harmless.
function registrations(root: string) {
  const rows: string[][] = [];
  scanXml(join(root, manifest), (tag, text, parents) => {
    if (!parents.length) {
      expect(tag.name).toBe("Mod");
      expect(tag.attributes).toMatchObject({ id: "macnsqueeze-dacia", version: "1" });
    }
    if (tag.name !== "Item") return;
    const group = parents.at(-3)!;
    expect(group.name).toBe("ActionGroup");
    expect(parents.at(-2)?.name).toBe("Actions");
    rows.push([group.attributes.scope, group.attributes.criteria, parents.at(-1)!.name, text]);
  });
  return rows;
}

function table(file: string, name: string) {
  const rows: Record<string, string>[] = [];
  scanXml(file, (tag, _, parents) => {
    if (parents.at(-1)?.name === name && ["Row", "InsertOrIgnore"].includes(tag.name))
      rows.push(tag.attributes);
  });
  return rows;
}

const units = ["units/murus-engineer", "units/falxman"];
const buildings = ["constructibles/mountain-sanctuary", "constructibles/murus-dacicus"];
const entities = ["civilizations/dacia", ...buildings, ...units];

function releaseRows() {
  const rows: string[][] = [];
  const antiquity = "age-antiquity-current";
  for (const scope of ["shell", "game"]) {
    rows.push([scope, "always", "ImportFiles", icon]);
    for (const entity of entities) {
      rows.push([scope, "always", "UpdateText", entity + "/localization.xml"]);
      const when = scope === "game" && units.includes(entity) ? antiquity : "always";
      rows.push([scope, when, "UpdateIcons", entity + "/icons.xml"]);
    }
  }
  rows.push(["shell", "always", "UpdateDatabase", shell]);
  rows.push(["game", "always", "UpdateDatabase", "civilizations/dacia/legacy.xml"]);
  for (const building of buildings)
    rows.push(["game", "always", "UpdateDatabase", building + "/always.xml"]);
  for (const unit of units)
    rows.push(["game", antiquity, "UpdateVisualRemaps", unit + "/visual-remap.xml"]);
  for (const file of [
    "civilizations/dacia/current.xml",
    "civilizations/dacia/game-effects.xml",
    ...units.map((unit) => unit + "/current.xml"),
    "abilities/ability_claim_resource-types.xml",
    "abilities/ability_claim_resource.xml",
    "abilities/charged_ability_claim_resource.xml",
    "abilities/ability_claim_resource-modifiers.xml",
    "units/murus-engineer/abilities/ability_claim_resource.xml",
  ])
    rows.push(["game", antiquity, "UpdateDatabase", file]);
  rows.push(["game", antiquity, "UpdateText", "text/en_US/ability_claim_resource_text.xml"]);
  return rows;
}

test("the installable tree contains exactly the selected shell and game contributions", () => {
  const expected = releaseRows();
  expect(registrations(dist).sort()).toEqual(expected.sort());
  const files = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(dist, join(entry.parentPath, entry.name)).split(sep).join("/"));
  expect(files.sort()).toEqual([...new Set([manifest, ...expected.map((row) => row[3])])].sort());
  const source = readFileSync(join(app, "src/assets/Dacia_alt.png"));
  expect(readFileSync(join(dist, icon)).equals(source), icon + " must match Dacia_alt.png").toBe(
    true
  );
  for (const [entity, path] of [
    ["units/murus-engineer", "blp:unitflag_prospector"],
    ["units/falxman", "blp:unitflag_swordsman"],
    ["constructibles/mountain-sanctuary", "blp:buildicon_altar"],
    ["constructibles/murus-dacicus", "blp:impicon_hillfort"],
  ])
    expect(readFileSync(join(dist, entity, "icons.xml"), "utf8")).toContain(
      "<Path>" + path + "</Path>"
    );
});

test("the shell advertises the three existing choices without selecting their gameplay rules", () => {
  const xml = join(dist, shell);
  expect(
    table(xml, "CivilizationUnlocks")
      .map((row) => [row.CivilizationType, row.Type, row.AgeType])
      .sort()
  ).toEqual([
    ["CIVILIZATION_DACIA", "CIVILIZATION_MONGOLIA", "AGE_MODERN"],
    ["CIVILIZATION_DACIA", "CIVILIZATION_PRUSSIA", "AGE_MODERN"],
  ]);
  expect(table(xml, "LeaderUnlocks")).toMatchObject([
    { LeaderType: "LEADER_CATHERINE", Type: "CIVILIZATION_DACIA", AgeType: "AGE_EXPLORATION" },
  ]);
  expect(table(xml, "LeaderCivilizationBias")).toMatchObject([
    { CivilizationType: "CIVILIZATION_DACIA", LeaderType: "LEADER_CATHERINE", Bias: "6" },
  ]);
  expect(dacia.unlocks.map((u) => u.selection)).toEqual(["shell-only", "shell-only", "shell-only"]);
});

test("the released trait and game effects contain the same 16 selected modifiers", () => {
  const selected = [
    "FALXMAN_MOD_HILLS_COMBAT_BONUS",
    "MURUS_ENGINEER_MOD_GRANT_ABILITY_CHARGE_GOLD",
    "MURUS_ENGINEER_MOD_GRANT_ABILITY_CHARGE_LIMESTONE",
    "MURUS_ENGINEER_MOD_GRANT_ABILITY_CHARGE_SALT",
    "MOD_MURUS_DACICUS_SIGHT",
    "MOD_MURUS_DACICUS_HEALING",
    "DACIA_MOD_TERRAIN_COMBAT_BONUS",
    "DACIA_MOD_FOREST_COMBAT_BONUS",
    "DACIA_MOD_GOLD_MINE_PRODUCTION",
    "DACIA_MOD_GOLD_MINE_CULTURE",
    "DACIA_MOD_HORSES_PRODUCTION",
    "DACIA_MOD_HORSES_CULTURE",
    "DACIA_MOD_SALT_PRODUCTION",
    "DACIA_MOD_SALT_CULTURE",
    "DACIA_MOD_IRON_CULTURE",
    "DACIA_MOD_IRON_PRODUCTION",
  ].sort();
  const dir = join(dist, "civilizations/dacia");
  const bindings = table(join(dir, "current.xml"), "TraitModifiers");
  expect(bindings).toHaveLength(selected.length);
  expect(
    bindings
      .filter((row) => row.TraitType === "TRAIT_DACIA_ABILITY")
      .map((row) => row.ModifierId)
      .sort()
  ).toEqual(selected);
  const effects: string[] = [];
  scanXml(join(dir, "game-effects.xml"), (tag) => {
    if (tag.name === "Modifier") effects.push(tag.attributes.id);
  });
  expect(effects.sort()).toEqual(selected);
  expect(effects).not.toContain(mountainSanctuaryModifier.modifier.id);
  const building = join(dist, "constructibles/mountain-sanctuary/always.xml");
  for (const name of ["Constructible_YieldChanges", "Adjacency_YieldChanges"]) {
    expect(table(building, name)).toContainEqual(
      expect.objectContaining({ YieldType: "YIELD_DIPLOMACY", YieldChange: "1" })
    );
  }
});

test("Murus Engineer registers the claim ability and its three resource modifiers", () => {
  const ability = "ABILITY_CLAIM_RESOURCE";
  expect(
    table(join(dist, "units/murus-engineer/abilities/ability_claim_resource.xml"), "Unit_Abilities")
  ).toMatchObject([{ UnitType: "UNIT_MURUS_ENGINEER", UnitAbilityType: ability }]);
  const charges = table(
    join(dist, "abilities/ability_claim_resource-modifiers.xml"),
    "UnitAbilityModifiers"
  );
  const trait = "TRAIT_DACIA_ABILITY";
  const current = join(dist, "civilizations/dacia/current.xml");
  expect(table(current, "CivilizationTraits")).toContainEqual({
    TraitType: trait,
    CivilizationType: "CIVILIZATION_DACIA",
  });
  expect(
    table(join(dist, "abilities/charged_ability_claim_resource.xml"), "ChargedUnitAbilities")
  ).toMatchObject([{ UnitAbilityType: "CHARGED_ABILITY_CLAIM_RESOURCE", RechargeTurns: "1" }]);
  const bindings = table(current, "TraitModifiers");
  const effects = join(dist, "civilizations/dacia/game-effects.xml");
  const resources = ["GOLD", "LIMESTONE", "SALT"];
  expect(charges).toHaveLength(resources.length);
  for (const resource of resources) {
    const id = "MURUS_ENGINEER_MOD_GRANT_ABILITY_CHARGE_" + resource;
    expect(charges).toContainEqual({ UnitAbilityType: ability, ModifierId: id });
    expect(bindings.filter((row) => row.ModifierId === id)).toEqual([
      { TraitType: trait, ModifierId: id },
    ]);

    const args: string[][] = [];
    const definitions: Record<string, string>[] = [];
    scanXml(effects, (tag, value, parents) => {
      if (tag.name === "Modifier" && tag.attributes.id === id) definitions.push(tag.attributes);
      if (tag.name !== "Argument" || parents[1]?.attributes.id !== id) return;
      const path = parents.slice(2).map((p) => p.attributes.type ?? p.name);
      args.push([...path, tag.attributes.name, value]);
    });
    expect(definitions, id).toMatchObject([
      {
        collection: "COLLECTION_PLAYER_UNITS",
        effect: "EFFECT_GRANT_UNIT_ABILITY_CHARGE",
        permanent: "true",
      },
    ]);
    expect(args.sort(), id).toEqual([
      ["Amount", "3"],
      ["ChargedAbilityType", "CHARGED_ABILITY_CLAIM_RESOURCE"],
      [
        "SubjectRequirements",
        "REQUIREMENT_PLOT_RESOURCE_TYPE_MATCHES",
        "ResourceType",
        "RESOURCE_" + resource,
      ],
      ["SubjectRequirements", "REQUIREMENT_UNIT_TYPE_MATCHES", "UnitType", "UNIT_MURUS_ENGINEER"],
    ]);
  }
});

// Only this isolated assembly selects the optional gameplay rule.
test("selecting Catherine carries both the rule and the two text registrations", () => {
  const cwd = scratch();
  assembleDacia({
    ...dacia,
    unlocks: dacia.unlocks.map((u) =>
      u.builder instanceof LeaderUnlockBuilder ? { ...u, selection: "shell-and-game" } : u
    ),
  }).build(cwd);
  const rule = "unlocks/catherine-dacia/always.xml";
  const text = "unlocks/catherine-dacia/localization.xml";
  expect(registrations(cwd).sort()).toEqual(
    [
      ...releaseRows(),
      ["game", "always", "UpdateDatabase", rule],
      ["game", "always", "UpdateText", text],
      ["shell", "always", "UpdateText", text],
    ].sort()
  );
  expect(table(join(cwd, rule), "RequirementArguments")).toMatchObject([
    { Name: "LeaderType", Value: "LEADER_CATHERINE" },
  ]);
  expect(table(join(cwd, text), "EnglishText")).toMatchObject([
    { Tag: "LOC_PLAY_AS_CATHERINE_DACIA_TOOLTIP" },
  ]);
});

test("the build rejects a missing icon before clearing previous output and never imports game identifiers", () => {
  const cwd = scratch();
  const root = join(cwd, "source");
  cpSync(join(app, "src"), join(root, "src"), { recursive: true });
  cpSync(join(app, "package.json"), join(root, "package.json"));
  symlinkSync(join(app, "node_modules"), join(root, "node_modules"), "junction");
  const source = join(root, "src/assets/Dacia_alt.png");
  const out = join(cwd, "dist/mod");
  const build = () =>
    execFileSync(
      process.execPath,
      ["--import", import.meta.resolve("tsx"), join(root, "src/build.ts")],
      { cwd, stdio: "pipe" }
    );

  // On POSIX a built-in icon identifier can also happen to name a file.
  if (process.platform !== "win32") {
    writeFileSync(join(cwd, "blp:unitflag_prospector"), "not an asset");
    writeFileSync(join(cwd, "blp:unitflag_swordsman"), "not an asset");
  }
  writeFileSync(source, "original");
  build();
  expect(registrations(out).sort()).toEqual(releaseRows().sort());
  const before = readFileSync(join(out, manifest));
  rmSync(source);
  expect(build).toThrow(/Missing Dacia civilization icon/);
  expect(readFileSync(join(out, manifest))).toEqual(before);
  expect(readFileSync(join(out, icon), "utf8")).toBe("original");
  writeFileSync(source, "repaired");
  build();
  expect(readFileSync(join(out, icon), "utf8")).toBe("repaired");
});

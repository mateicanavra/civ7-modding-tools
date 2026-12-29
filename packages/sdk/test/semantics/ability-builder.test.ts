import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { expect, test } from "vitest";
import { AbilityBuilder, ACTION_GROUP_BUNDLE, Mod, ModifierBuilder, UnitBuilder } from "../../src";

test("the mod registers and writes both abilities of a shared unit", ({ onTestFinished }) => {
  const root = mkdtempSync(join(tmpdir(), "civ7-abilities-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const actionGroupBundle = ACTION_GROUP_BUNDLE.AGE_ANTIQUITY;
  const first = new AbilityBuilder({
    actionGroupBundle,
    ability: { abilityType: "ABILITY_FIRST", name: "First", description: "First ability" },
    chargedAbility: { enabled: true, rechargeTurns: 3 },
  })
    .bindToUnit("UNIT_SHARED")
    .bindModifiers([new ModifierBuilder({ modifier: { id: "MOD_SPEED" } })]);
  const second = new AbilityBuilder({
    actionGroupBundle,
    ability: { abilityType: "ABILITY_SECOND" },
  }).bindToUnit("UNIT_SHARED");
  new Mod({ id: "example" }).add([first, second]).build(root);

  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });
  function read(file: string) {
    const xml = readFileSync(join(root, file), "utf8");
    expect(XMLValidator.validate(xml), file).toBe(true);
    return parser.parse(xml);
  }

  const group = read("example.modinfo").Mod.ActionGroups.ActionGroup;
  expect(group).toMatchObject({ scope: "game", criteria: "age-antiquity-current" });
  const database = [
    "abilities/ability_first-types.xml",
    "abilities/ability_first.xml",
    "abilities/charged_ability_first.xml",
    "abilities/ability_first-modifiers.xml",
    "units/shared/abilities/ability_first.xml",
    "abilities/ability_second-types.xml",
    "abilities/ability_second.xml",
    "units/shared/abilities/ability_second.xml",
  ];
  const text = ["text/en_US/ability_first_text.xml", "text/en_US/ability_second_text.xml"];
  expect(group.Actions.UpdateDatabase.Item.sort()).toEqual(database.sort());
  expect(group.Actions.UpdateText.Item.sort()).toEqual(text.sort());

  for (const type of ["ABILITY_FIRST", "ABILITY_SECOND"]) {
    const name = type.toLowerCase();
    expect(read(`units/shared/abilities/${name}.xml`).Database.Unit_Abilities.Row).toEqual({
      UnitType: "UNIT_SHARED",
      UnitAbilityType: type,
    });
    expect(read(`abilities/${name}.xml`).Database.UnitAbilities.Row).toMatchObject({
      UnitAbilityType: type,
      Name: `LOC_${type}_NAME`,
      Description: `LOC_${type}_DESCRIPTION`,
    });
    const types = read(`abilities/${name}-types.xml`).Database.Types.Row;
    expect([types].flat()).toContainEqual({ Type: type, Kind: "KIND_ABILITY" });
    const rows = read(`text/en_US/${name}_text.xml`).GameData.LocalizedText.Row;
    expect(rows).toEqual([
      expect.objectContaining({ Tag: `LOC_${type}_NAME`, Language: "en_US" }),
      expect.objectContaining({ Tag: `LOC_${type}_DESCRIPTION`, Language: "en_US" }),
    ]);
  }

  expect(read("abilities/charged_ability_first.xml").Database.ChargedUnitAbilities.Row).toEqual({
    UnitAbilityType: "CHARGED_ABILITY_FIRST",
    RechargeTurns: "3",
  });
  expect(read("abilities/ability_first-modifiers.xml").Database.UnitAbilityModifiers.Row).toEqual({
    UnitAbilityType: "ABILITY_FIRST",
    ModifierId: "MOD_SPEED",
  });
});

test("unit and ability payloads preserve distinct unit IDs with the same word slug", ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "civ7-unit-bindings-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const actionGroupBundle = ACTION_GROUP_BUNDLE.AGE_ANTIQUITY;
  const a = new UnitBuilder({ actionGroupBundle, unit: { unitType: "UNIT_A_B" } });
  const b = new UnitBuilder({ actionGroupBundle, unit: { unitType: "UNIT_A__B" } });
  const first = new AbilityBuilder({ actionGroupBundle, ability: { abilityType: "ABILITY_FIRST" } })
    .bind([a])
    .bindToUnit("UNIT_A__B")
    .bindToUnit("UNIT_A_B");
  const second = new AbilityBuilder({
    actionGroupBundle,
    ability: { abilityType: "ABILITY_SECOND" },
  }).bind([b]);
  new Mod({ id: "example" }).add([a, b, first, second]).build(root);

  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });
  const read = (file: string) => parser.parse(readFileSync(join(root, file), "utf8"));
  const groups: Array<{
    scope: string;
    criteria: string;
    Actions: { UpdateDatabase: { Item: string[] } };
  }> = read("example.modinfo").Mod.ActionGroups.ActionGroup;
  const database = groups
    .filter((group) => group.scope === "game" && group.criteria === "age-antiquity-current")
    .flatMap((group) => group.Actions.UpdateDatabase.Item);
  const units = database.filter((path) => path.startsWith("units/"));
  expect(units).toEqual([
    "units/a-b/current.xml",
    "units/a--b/current.xml",
    "units/a-b/abilities/ability_first.xml",
    "units/a--b/abilities/ability_first.xml",
    "units/a--b/abilities/ability_second.xml",
  ]);
  expect(units.slice(0, 2).map((file) => read(file).Database.Units.Row.UnitType)).toEqual([
    "UNIT_A_B",
    "UNIT_A__B",
  ]);
  expect(units.slice(2).map((file) => read(file).Database.Unit_Abilities.Row)).toEqual([
    { UnitType: "UNIT_A_B", UnitAbilityType: "ABILITY_FIRST" },
    { UnitType: "UNIT_A__B", UnitAbilityType: "ABILITY_FIRST" },
    { UnitType: "UNIT_A__B", UnitAbilityType: "ABILITY_SECOND" },
  ]);
});

test("a nonstandard unit ID cannot overwrite a standard unit's binding", () => {
  const ability = new AbilityBuilder({
    actionGroupBundle: ACTION_GROUP_BUNDLE.AGE_ANTIQUITY,
    ability: { abilityType: "ABILITY_SHARED" },
  })
    .bindToUnit("UNIT_A_B")
    .bindToUnit("UNIT_A-B");
  const paths = ability
    .build()
    .map((file) => file.modInfoPath)
    .filter((file) => file.startsWith("units/"));
  expect(paths).toHaveLength(2);
  expect(paths[0]).toBe("units/a-b/abilities/ability_shared.xml");
  expect(paths[1]).toMatch(/^units\/_([0-9a-f]+)\/abilities\/ability_shared\.xml$/);
});

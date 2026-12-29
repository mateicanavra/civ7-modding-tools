import type {
  AbilityBuilder,
  CivilizationBuilder,
  CivilizationUnlockBuilder,
  ConstructibleBuilder,
  ImportFileBuilder,
  LeaderUnlockBuilder,
  ModifierBuilder,
  UnitBuilder,
} from "@mateicanavra/civ7-sdk";

/**
 * Interface for unit packages that groups a unit with its optional components
 */
export interface UnitPackage {
  unit: UnitBuilder;
  abilities?: AbilityBuilder[];
  modifiers?: ModifierBuilder[];
  imports?: ImportFileBuilder[];
}

/**
 * Interface for civilization packages that groups a civilization with its optional components
 */
export interface CivilizationPackage {
  civilization: CivilizationBuilder;
  units: readonly UnitPackage[];
  constructibles: readonly ConstructiblePackage[];
  imports?: ImportFileBuilder[];
  unlocks: readonly {
    builder: CivilizationUnlockBuilder | LeaderUnlockBuilder;
    selection: "shell-only" | "shell-and-game";
  }[];
}

/**
 * Interface for constructible packages that groups a constructible with its optional components
 */
export interface ConstructiblePackage {
  constructible: ConstructibleBuilder;
  modifiers?: ModifierBuilder[];
  imports?: ImportFileBuilder[];
}

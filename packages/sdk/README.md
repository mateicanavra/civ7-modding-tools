# Civ7 Modding SDK

Use this community TypeScript library to build Civilization VII content mods
in Node.js or Bun. Builders assemble game records and text. Nodes and files
give you direct control over the generated XML.

**Working in the Civ7 Modding Tools repository?** Start with the
[Scout icon walkthrough](https://github.com/mateicanavra/civ7-modding-tools/blob/main/docs/system/sdk/overview.md#check-a-scout-icon-before-installing).
It uses the workspace SDK and checks a complete example before installation.

## Features

- Typed builders for units, civilizations and constructibles
- XML nodes and files for custom records and loader actions
- Constants for units, abilities and effects
- **English text rows** generated from builder localizations
- **Import utilities** for SQL files and custom assets

## Installation

For a separate project, configure the `@mateicanavra` scope for GitHub Packages
(`https://npm.pkg.github.com`) and authenticate for package reads. Then run
this command in that project.

```bash
bun add @mateicanavra/civ7-sdk
```

## Quick Start

Save this example as `scout.ts` and run `bun scout.ts` from your project.
**Reserve `./my-mod` for generated files.** By default `Mod.build` clears
the destination recursively before collecting files. A failed write can
leave partial output. Keep your sources outside the destination.

```typescript
import { Mod, UnitBuilder, ACTION_GROUP_BUNDLE, UNIT_CLASS, UNIT } from '@mateicanavra/civ7-sdk';

const mod = new Mod({
    id: 'my-first-mod',
    version: '1.0.0',
});

const unit = new UnitBuilder({
    actionGroupBundle: ACTION_GROUP_BUNDLE.AGE_ANTIQUITY,
    typeTags: [UNIT_CLASS.RECON, UNIT_CLASS.RECON_ABILITIES],
    unit: {
        unitType: 'UNIT_CUSTOM_SCOUT',
        baseMoves: 2,
        baseSightRange: 10,
    },
    unitCost: { cost: 20 },
    unitStat: { combat: 0 },
    unitReplace: { replacesUnitType: UNIT.SCOUT },
    visualRemap: { to: UNIT.ARMY_COMMANDER },
    localizations: [
        { name: 'Custom Scout', description: 'An enhanced scout unit' }
    ],
});

mod.add([unit]).build('./my-mod');
```

Open `my-mod/my-first-mod.modinfo` and compare its registered paths with
the files under `my-mod/units/custom-scout/`. The build writes synchronously.
It does not install the mod or confirm that the game accepts the unit.

## Builder API

### Available Builders

#### Completed
- `UnitBuilder` - Create custom units with stats, costs, and abilities
- `AbilityBuilder` - Define an ability, its text, optional charges and modifiers. Each unit binding is a separate file under `units/<unit>/abilities/`. The unit and its bindings share a directory. For example, `UNIT_A_B` uses `a-b` and `UNIT_A__B` uses `a--b`.
- `CivilizationBuilder` - Define new civilizations with unique traits
- `CivilizationUnlockBuilder` - Set civilization-specific unlocks
- `LeaderUnlockBuilder` - Configure leader bonuses and abilities
- `ConstructibleBuilder` - Create buildings and improvements
- `UniqueQuarterBuilder` - Design unique districts
- `ProgressionTreeBuilder` - Build civic and tech trees
- `TraditionBuilder` - Add new policy cards
- `ModifierBuilder` - Create game modifiers and effects
- `ImportFileBuilder` - Import SQL files and custom assets

#### In Progress
- Great People builders
- Wonder builders

### Builder Pattern

Pass a builder or list of builders to `mod.add`. Each builder returns files from `build()`. To supply files directly, use `mod.addFiles`. The final `mod.build` writes the mod.

## Low-Level API

To write one database file, construct its nodes and register the file
with `mod.addFiles`. This example replaces the contents of `./manual-mod`.

```typescript
import {
    Mod,
    UnitNode,
    DatabaseNode,
    TypeNode,
    XmlFile,
    KIND,
    ACTION_GROUP,
    ACTION_GROUP_ACTION
} from '@mateicanavra/civ7-sdk';

const mod = new Mod({
    id: 'manual-mod',
    version: '1.0.0',
});

const unit = new UnitNode({
    unitType: 'UNIT_CUSTOM_SCOUT',
    baseMoves: 2,
    baseSightRange: 10,
});

const database = new DatabaseNode({
    types: [
        new TypeNode({ type: unit.unitType, kind: KIND.UNIT })
    ],
    units: [unit]
});

const unitFile = new XmlFile({
    path: '/units/',
    name: 'unit.xml',
    content: database.toXmlElement(),
    actionGroups: [ACTION_GROUP.AGE_ANTIQUITY_CURRENT],
    actionGroupActions: [ACTION_GROUP_ACTION.UPDATE_DATABASE]
});

mod.addFiles([unitFile]).build('./manual-mod');
```

## Examples

### Define a civilization

```typescript
import { ACTION_GROUP_BUNDLE, CIVILIZATION_DOMAIN, CivilizationBuilder } from '@mateicanavra/civ7-sdk';

const civilization = new CivilizationBuilder({
    actionGroupBundle: ACTION_GROUP_BUNDLE.AGE_ANTIQUITY,
    civilization: {
        civilizationType: 'CIVILIZATION_EXAMPLE',
        domain: CIVILIZATION_DOMAIN.AntiquityAgeCivilizations,
    },
});
```

### Import an existing asset

Start with a readable file at `./assets/my-icon.dds`. The builder returns
an empty list for a missing source. Check that list before calling
`Mod.build` so a missing input leaves the previous output intact.
Reserve `./asset-mod` for this example.

```typescript
import { ACTION_GROUP_BUNDLE, ImportFileBuilder, Mod } from '@mateicanavra/civ7-sdk';

const icon = new ImportFileBuilder({
    actionGroupBundle: ACTION_GROUP_BUNDLE.AGE_ANTIQUITY,
    content: './assets/my-icon.dds',
    name: 'my-icon.dds',
});

const files = icon.build();
if (files.length === 0) throw new Error(`Missing required icon: ${icon.content}`);
new Mod({ id: 'asset-mod' }).addFiles(files).build('./asset-mod');
```

Check `asset-mod/asset-mod.modinfo` for `ImportFiles` entries in both shell
and game. Each should name `imports/my-icon.dds`. Compare that file with
the source byte for byte. Importing copies the file without converting it.
To display the icon, a game record must also reference it.

### Start a progression tree

```typescript
import { ACTION_GROUP_BUNDLE, AGE, ProgressionTreeBuilder } from '@mateicanavra/civ7-sdk';

const civicsTree = new ProgressionTreeBuilder({
    actionGroupBundle: ACTION_GROUP_BUNDLE.AGE_ANTIQUITY,
    progressionTree: {
        progressionTreeType: 'TREE_CIVICS_EXAMPLE',
        ageType: AGE.ANTIQUITY,
    },
});
```

## Constants and localization

Import constants such as `UNIT`, `ABILITY`, `TERRAIN`, `RESOURCE` and `CIVILIZATION_DOMAIN`
from the package root. See the packaged declarations for the complete API.

The quick start supplies a name and description through `localizations`.
The base localization builder defaults to `en_US` and generates English text rows only.

## Contributing

See the [SDK source and tests](https://github.com/mateicanavra/civ7-modding-tools/tree/main/packages/sdk).

## License

MIT

# Civ7 Modding SDK

This community-derived TypeScript library builds Civilization VII mods in Node.js. It is not an official game API. Use builders to assemble content, or use nodes and files to control the generated XML.

## Features

- **Strongly typed builders** for units, civilizations, constructibles, and more
- **Full control** over XML generation and mod structure
- **Comprehensive constants** for game entities (units, abilities, effects, etc.)
- **English text rows** generated from builder localizations
- **Import utilities** for SQL files and custom assets

## Installation

Configure the `@mateicanavra` scope for GitHub Packages (`https://npm.pkg.github.com`) and authenticate for package reads before installing.

```bash
bun add @mateicanavra/civ7-sdk
```

## Quick Start

Use a dedicated output directory. By default `Mod.build` clears it before writing the manifest and payload. Writes are complete when the method returns.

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

For complete control, you can work directly with nodes:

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

An import copies the original bytes to `imports/`. It does not convert image formats.
The builder emits no file if the source does not exist.

```typescript
import { ACTION_GROUP_BUNDLE, ImportFileBuilder } from '@mateicanavra/civ7-sdk';

const icon = new ImportFileBuilder({
    actionGroupBundle: ACTION_GROUP_BUNDLE.AGE_ANTIQUITY,
    content: './assets/my-icon.dds',
    name: 'my-icon.dds',
});
```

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

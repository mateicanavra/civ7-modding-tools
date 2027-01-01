# Contributing to Civ7 Modding Tools

For the editor, map pack or CLI, start with the [quick start](../README.md#installation-and-setup).
To change the tools, [prepare your checkout](process/CONTRIBUTING.md#getting-started)
and select the [project check](system/TESTING.md#choose-a-check) for what you changed.

## Development

- [System map](SYSTEM.md): find the package, service, plugin or app that owns a change.
- [Studio verification](../apps/mapgen-studio/verification.md): check React controls, the browser worker and recovery.
- [Effect diagnostics](system/TESTING.md#effect-diagnostics): configure the editor and run the matching Nx checks.
- [Local Civ development](process/CIV-DEVELOPMENT-HOST.md): install Controller, inspect a session or try a map in the game.
- [Operational field guide](../OPERATIONAL-FIELD-GUIDE.md): use the desktop actions and recover an interrupted operation.

A normal checkout needs the [pinned resources](process/resources-submodule.md).
`bun run resources:init` fetches that snapshot. `bun run refresh:data` replaces it
from an installed game and can change generated source. Use it only to update the data.
The [Effect source checkout](process/effect-source-submodule.md) is a read-only reference.

## Collaboration

- [Contributing](process/CONTRIBUTING.md) and [Graphite](process/GRAPHITE.md): check and submit a change.
- [Domain stewards](process/STEWARDS.md): find the right owner.
- [Roadmap](ROADMAP.md) and [map authoring workstream](projects/civ7-capability-realization/WORKSTREAM.md): see how the product fits together.
- [Linear conventions](process/LINEAR.md) and [documentation guide](DOCS.md): track work and maintain the guides.

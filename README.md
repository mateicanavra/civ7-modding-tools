# Civ7 Modding Tools and Resources

Create and inspect Civilization VII maps and mods in TypeScript. This
workspace began from [izica/civ7-modding-tools](https://github.com/izica/civ7-modding-tools)
and is maintained independently.

- [MapGen Studio](apps/mapgen-studio/README.md) edits and previews maps on
  desktop. An optional [local session](apps/mapgen-studio/README.md#local-draft-session)
  can play an unsaved Standard or Heartlands draft in Civ VII.
- [MapGen](docs/system/libs/mapgen/MAPGEN.md) runs map recipes.
  [Swooper Physics](packages/swooper-physics) defines Standard and its maps.
- [Civ VII Map Pack](docs/system/mods/map-releases.md) installs three
  Swooper maps and Orison: Heartlands as one add-on. You can also ship a
  selection of your saved configurations from both recipes.
- [Orison: Heartlands](docs/system/mods/orison-heartlands.md) is a standalone
  map for Civ VII. Install it once, then choose it in single-player setup.
  You can also [explore a seed in Studio](apps/mapgen-studio/README.md#explore-heartlands-offline)
  without installing the game.
- [The CLI](docs/system/cli/OPERATIONS.md) runs diagnostics, manages resources
  and mods, and inspects a connected game.
- [Civ VII Atlas](apps/civ7-atlas/README.md) reads illustrated studies on
  phones and desktops. Books are prepared separately from the reader.
- [The modding SDK](packages/sdk) and [Playground](apps/playground) provide
  builders and examples for mod authors.

## Quick Links

**Documentation:**
- [Product Overview](docs/PRODUCT.md) — What this is and why
- [System Architecture](docs/SYSTEM.md) — Technical overview
- [How We Work](docs/PROCESS.md) — Contributing and workflows
- [Roadmap](docs/ROADMAP.md) — Direction and milestones

**Getting Started:**
- [Local study viewers](docs/process/LOCAL-VIEWERS.md) - Prepare and check a private reading copy
- [Installation](#installation-and-setup)
- [Using the CLI](#using-the-cli)
- [SDK Documentation](packages/sdk/README.md)
- [Configuration Utilities](docs/system/cli/configuration.md)
- [XML graphs and source manifests](docs/system/cli/xml-graph.md)

**External Resources:**
- [Community Guides](apps/docs/community/README.mdx)
- [Official Modding Docs](apps/docs/official/README.mdx)

## Workspace Structure

```
civ7-modding-tools/
├── docs/                 # Project documentation (see docs/DOCS.md for architecture)
├── packages/
│   ├── sdk/              # TypeScript SDK for mod generation
│   ├── config/           # Shared config/path resolution (lib + JSON schema)
│   ├── mapgen-core/      # Recipe authoring and execution
│   ├── swooper-physics/  # Standard recipe and catalog
│   ├── orison-heartlands/ # Heartlands recipe and catalog
│   ├── map-realization/  # Shared game programs and mod file plans
│   ├── civ7-mod-format/  # Manifest and localization rendering over supplied payloads
│   ├── civ7-mod-install/ # Mod file identity and staged content verification
│   ├── civ7-xml-graph/   # XML indexing, graph traversal and rendering
│   ├── plugin-files/     # Archives, resource staging and generated file plans
│   ├── plugin-git/       # Git subtree, remote and local link operations
│   └── plugin-mods/      # List and install mods in a local directory
├── apps/
│   ├── cli/              # Civ7 CLI application shell (oclif)
│   ├── mapgen-studio/    # Studio host and local authoring launcher
│   ├── civ7-daemon/      # Authenticated Local API host
│   ├── civ7-atlas/       # Static book reader
│   ├── civ7-controller-mod/
│   ├── dacia-civ-mod/
│   ├── map-releases/     # Standalone maps and mixed map packs
│   ├── docs/             # Documentation site (Mintlify)
│   ├── docs-authoring/   # Offline site checks and local authoring commands
│   └── playground/       # Example mods and experiments
├── plugins/              # CLI topics, web apps and server API
├── services/             # Controller, Operations and Play
├── resources/            # External capabilities and their providers
└── civ.config.jsonc      # CLI configuration
```

## Installation and Setup

Build from the repository root. The CLI and Studio check map policy
against the pinned game resources. You need the snapshot even for an
offline build, but you do not need a local game installation.

### Prerequisites

Select Node.js from [`.nvmrc`](.nvmrc) and Bun from [`.bun-version`](.bun-version)
before installation or Codex desktop setup. Follow the
[runtime check](docs/process/CONTRIBUTING.md#prerequisites) in the shell
that launches your commands, including setup, actions and Git hooks.

### Build and run the CLI locally

```bash
bun install --frozen-lockfile
bun run resources:init
bunx --no-install nx run civ7-cli:build
bun apps/cli/bin/run.js --help
```

The build uses the workspace copy of Nx. For the examples below, replace
`civ7` with `bun apps/cli/bin/run.js` or optionally register the global
command with `bunx --no-install nx run civ7-cli:link:global`.

After installation and resource setup, start [local Studio](apps/mapgen-studio/README.md#local-draft-session)
with `bunx --no-install nx run mapgen-studio:dev --outputStyle=stream`.
Choose a bundled map and select **Run** to preview it without launching Civ VII.

### Initialize the official resource snapshot

Run `bun run resources:init` after pulling a new snapshot pin or if
the map policy check cannot find `terrain.xml`. To refresh
the snapshot from an installed game, use `bun run refresh:data`. This runs
the official materializer, not the generic data commands. See the
[resource workflow](docs/process/resources-submodule.md) for verification
and publication.

### Effect diagnostics

Use the workspace's Effect language server **instead of** stock TypeScript-Go
for this worktree. Configure your editor to launch the absolute path to
`node_modules/.bin/effect-tsgo` with arguments `tsc@7.1.2 --lsp --stdio`,
or run `bun run --silent lsp:effect` from the repository root as the LSP
command. The client owns the process. In Zed, configure `lsp.typescript-ls.binary`
in the worktree's ignored `.zed/settings.json` for the TypeScript Language
Server extension. Check the actual server version: `7.1.2+effect-tsgo.0.79.0`.

`bun run check` and `bun run ci` run the same compiler's diagnostics through
each selected project's `check`. See the
[required policy](scripts/habitat/required-policy.json) for the source and
test targets named `diagnostics:effect` and `diagnostics:effect:test`.
TypeScript builds and Biome run separately.

To verify the integration, temporarily discard `Effect.succeed(value);` inside
a function with a numeric parameter in a Tuner contract test. Expect
`TS377001` in the editor and `bunx --no-install nx run resource-civ7-tuner:check`. Return
the Effect and verify both clear. Remove the probe.

## Using the CLI

Once set up, you can use the `civ7` command directly to manage game resource archives. Its behavior is configured by the `civ.config.jsonc` file located in the project root.

The configuration uses a modular structure:
- **`inputs`**: Defines where to find source files, like the game's installation directory.
- **`outputs`**: Sets the default destination for generated files (zips, extracted resources, graphs). By default, everything is placed in a `.civ7/outputs` directory to keep your project clean.
- **`profiles`**: Contains named groups of settings for specific tasks. A profile can override the default output paths, which is useful for integrating with other tools, like the docs site.

You can customize the default profiles or add your own.

### Extracting a resource archive

`civ7 data unzip default` replaces `.civ7/outputs/extracted`, not the official
snapshot. See [CLI resource configuration](docs/system/cli/configuration.md)
for archive paths, profile overrides and graph inputs.

# CLI resource configuration

Each [data command](OPERATIONS.md) that uses a profile selects it once.
The [configuration package](../../../packages/config/src/index.ts) parses
JSONC and selects defaults. The [CLI app](../../../apps/cli/civ7.app.ts)
supplies Effect's filesystem and path services to the data topic. Archive
helpers receive the selected paths and filters, never a configuration file.

## Choose the input

Use `--config <file>` for an explicit file. The CLI resolves it from the
current directory and stops if it cannot read it. Otherwise the first
`civ.config.jsonc` in the current directory or workspace root wins. If
neither exists the CLI uses defaults. Invalid JSONC or invalid fields stop
the command before it writes anything. Use the same
[JSON Schema](../../../packages/config/src/civ.config.schema.json) in your
editor as the [root example](../../../civ.config.jsonc).

A profile works with or without a description.
Each output field falls back from the named profile to global outputs to
the built-in default. An unknown profile uses global outputs, not another
profile's filters. Nonempty ZIP includes take precedence over exclusions.

## Resolve paths

| Input | Default | Override |
| --- | --- | --- |
| ZIP source | `inputs.installDir`, then `src_path`, then the macOS or Windows install default | `--installDir` |
| ZIP file | `.civ7/outputs/archives/civ7-official-resources.zip` | Second argument to zip or unzip |
| Extraction | `.civ7/outputs/extracted` | Third argument to unzip |
| XML search | `.civ7/outputs/resources` (read only) | `--root` for graph and slice commands |
| Graph directory | `.civ7/outputs/graph/<seed>` | Second argument to crawl or explore |

Use an absolute, home-relative or workspace-relative `outputs.baseDir`.
Target directories must be relative to it. Set `outputs.unzip.dir` for a
custom dataset to make both extraction and XML search use that directory.
Without that setting, use `--root .civ7/outputs/extracted` to search an
extracted archive instead of the official snapshot.

When running from a subdirectory, resolve relative paths as follows:

- **Current directory:** `--config`, the install directory, and explicit
  DOT and SVG paths for `data render`.
- **Workspace root:** archive and extraction paths, `--root`, the graph
  output directory, and the manifest and destination for `data slice`.
  The CLI uses the nearest parent or current directory whose `package.json`
  declares `workspaces`.

From the repository root, use the [built CLI](overview.md#run-your-first-command)
and the default profile to trace Amina across the pinned resources. These
commands write the graph and render its DOT file.

```bash
civ7 data crawl LEADER_AMINA --profile default
civ7 data render LEADER_AMINA --profile default
```

With the repository configuration, open
`.civ7/outputs/graph/LEADER_AMINA/graph.svg`. For a smaller example,
[trace one XML file and copy its source](xml-graph.md).

When overriding the graph directory, pass the resulting DOT path to
`data render`. Explicit DOT and SVG paths resolve from the current directory,
without a profile lookup.

Keep the input ZIP and any links used to reach it outside the extraction
directory. Extraction stages the new files before replacing the old set.
If the replacement fails, it restores the old directory. If another writer
has occupied that path, inspect the backup named in the error before retrying.
ZIP and extraction destinations cannot overlap configured submodules,
even before initialization. Only the official materializer replaces the
resource snapshot. For submodule setup see [resource maintenance](../../process/resources-submodule.md).

## Verify

Run `nx run-many -t check test build -p civ7-config plugin-files cli-data`.
The package tests cover profile selection, JSONC and schema validation.
The archive and command tests use the same `zip` and `unzip` tools as
the CLI, with synthetic files. They require no game installation.

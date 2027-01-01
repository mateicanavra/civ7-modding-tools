# Verify the documentation site

Mintlify reads this directory (`apps/docs`). The `civ7-docs` application
in `apps/docs-authoring` owns the authoring commands, preview process and
offline checks. Its test inputs include this site's pages and assets.

Run these from the repository root after installing the workspace.

```bash
bunx --no-install nx run civ7-docs:check
bunx --no-install nx run cli-docs:check
bunx --no-install nx run plugin-files:test
```

The site test follows `docs.json` through its navigation groups. It
checks page files, rooted snippet imports, local Markdown images, brand
assets and the reader summary. A URL such as
`/public/civ7-official/modding/guides/images/banner.png` starts at the
Mintlify site root. Do not add or strip `public/` when resolving it.

A separate test covers how the [project reader](../../docs/DOCS.md#preview-the-guides)
resolves links from nested files. It does not crawl the manual.

The docs topic tests use temporary sites, real archive operations and a
loopback HTTP listener. They do not launch Mintlify or need game files.
The file tests cover missing inputs, failed copies and invalid archives.

## Local preparation

`bunx --no-install nx run civ7-docs:build` runs the offline site tests and
resource preparation. It does **not** render a hosted Mintlify build,
verify every hyperlink or publish a site.

Sync is off by default. With `DOCS_ENABLE_RESOURCES=1`, the task requires
local reference data. It prefers the ZIP in `.civ7/outputs/archives` and
otherwise copies `.civ7/outputs/resources`. It does not fetch either
input. The sync task is uncached because those inputs can change outside
Nx. Only the generated resource directory and its matching ZIP belong to
sync. Keep tracked guides in place.

## Preview

For a read-only preview without resource preparation, build the CLI and
run `bun apps/cli/bin/run.js docs serve --skipSync --no-open`. The Mintlify
client can require network access. See [CLI preview options](../../docs/system/cli/OPERATIONS.md#documentation-preview).

For authoring, `bunx --no-install nx run civ7-docs:dev` also normalizes
code blocks before startup and watches source changes. Review the diff
before committing. Neither command changes the hosted site root.

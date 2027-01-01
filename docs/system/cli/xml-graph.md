# XML graphs

Use `civ7 data crawl` for JSON, DOT and a source manifest. Use `civ7 data explore`
to also render SVG and a local HTML viewer. The local CLI resolves the
[resource profile](configuration.md) and writes the result. Use `--root`
to point at one XML file or a directory of layers.

```sh
civ7 data crawl LEADER_TEST ./out/leader --root ./fixtures
civ7 data explore LEADER_TEST ./out/viewer --root ./fixtures --no-open
civ7 data render ./out/leader/graph.dot ./out/leader/graph.svg
civ7 data slice ./out/leader/manifest.txt --root ./fixtures --dest ./out/slice
```

The CLI sorts matching paths across the whole directory tree, then reads
one file at a time. A later file can replace a row by primary key. A
matching delete removes earlier rows. Within one file the indexer groups
table rows before deletions. This ordering can differ from the game's loader.

The manifest lists the absolute paths that supplied the surviving nodes.
Links and manifest entries keep the root spelling you used. Pass that root
or an alias of the same file or directory to `slice`. The CLI resolves each
source before copying and rejects missing files, relative entries and paths
outside the selected root. A single-file slice uses the filename selected by
`--root`. A directory slice preserves the relative paths under the resolved
root. The copies reflect the source bytes at slice time.

Use `--no-open` to skip opening the local viewer. With `--serve --no-open`,
the CLI prints the full viewer URL and keeps serving until you press Ctrl+C.
The separate `--openOnline` flag still requests Graphviz Online with the
graph in the URL.

For `data render`, a DOT path selects the input directly. A seed selects
`graph.dot` in the configured report directory. Both forms write
`graph.svg` beside the input unless you supply an output path. An existing
directory or file alias keeps pointing to the rendered destination.

Each command stages its outputs before replacing named files. If a replacement
fails, the CLI restores earlier files and reports where to recover backups
if restoration also fails. Other files in the directory stay in place.
Wait for the command to finish before consuming the report. Concurrent
access and abrupt process termination can expose a partial update.

The [graph package](../../../packages/civ7-xml-graph/src/index.ts) accepts
ordered XML and source identifiers. For example:

```ts
import { exploreGraph } from "@civ7/xml-graph";

const result = await exploreGraph({
  sources: [{
    file: "example",
    text: '<Database><Leaders><Row LeaderType="LEADER_TEST" /></Leaders></Database>',
  }],
  seed: "LEADER_TEST",
  emitHtml: true,
});
```

The calculation does not open a source identifier as a path. Callers can
supply a `describeSource` function for tooltips and links. The CLI shows
paths relative to the invocation directory and emits encoded file URLs.
An unreadable layer fails the crawl before any result is written.

Verify with `bunx nx run-many -t build,check,test -p plugin-graph,cli-data`.

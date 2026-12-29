# XML graphs

Use `civ7 data crawl` for JSON, DOT and a source manifest. Use `civ7 data explore`
to also render SVG and a local HTML viewer. The local CLI resolves the
[resource profile](configuration.md) and writes the result. Use `--root`
to point at one XML file or a directory of layers.

```sh
civ7 data crawl LEADER_TEST ./out/leader --root ./fixtures
civ7 data render ./out/leader/graph.dot ./out/leader/graph.svg
civ7 data slice ./out/leader/manifest.txt --root ./fixtures --dest ./out/slice
```

The CLI sorts matching paths across the whole directory tree, then reads
one file at a time. A later file can replace a row by primary key. A
matching delete removes earlier rows, not a replacement in a later file.
Within one file the indexer groups table rows before deletions; it does
not emulate the game's loader. The manifest lists files
that supplied the surviving nodes, not every file that affected selection.
A slice copies those files; it is not a history of patches. Pass the same
root to Slice as to Crawl. A single-file root keeps its filename. A missing
source, source outside the selected root or failed copy fails the command.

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

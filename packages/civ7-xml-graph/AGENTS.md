# Civ 7 XML graph

`@civ7/xml-graph` indexes ordered XML documents, crawls related rows and
renders the result. Keep discovery, local paths, browser launch and output
writes in the caller. A file identifier is provenance, not permission to
open a path. See [XML graphs](../../docs/system/cli/xml-graph.md).

Import the public package from consumers and the local source from tests.
Verify both with `bunx nx run-many -t build,check,test -p plugin-graph,cli-data`.

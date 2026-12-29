# Civ 7 mod format

Render supplied data. Keep product selection, paths on disk, bundling and
installation in callers. A manifest can check references to its payloads;
it cannot discover which contributions an author omitted.

Validate with `bunx nx run-many -t build,check,test -p civ7-mod-format,swooper-physics-mod`.
See the [loader format](../../apps/docs/official/guides/modinfo-files-structure.mdx)
and [actions](../../apps/docs/official/guides/modinfo-files-actions.mdx).

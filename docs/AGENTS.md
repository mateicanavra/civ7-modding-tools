# Change a guide

When a task changes, update the page that takes the reader through it.
Start at the [product choices](PRODUCT.md), [system map](SYSTEM.md) or
[contributor path](PROCESS.md). If two guides teach the same procedure,
keep one example with the owner and link to it from both starting points.

- Editing this manual? Follow [placement and naming](DOCS.md). Try the
  link in Git and in the [local reader](DOCS.md#preview-the-guides).
  Change [_sidebar.md](_sidebar.md) only for a durable way into a task.
- Changing a game's modding reference? Edit [the MDX site](../apps/docs/TESTING.md).
  Its navigation and tests do not cover this manual. A study in
  [Atlas](../apps/civ7-atlas/README.md) is a book, not a manual page.
- Documenting a MapGen contract? Keep the initial `<toc>` and the
  `## Ground truth anchors` section. Verify named files and symbols,
  then run `nx run civ7-workspace:verify:mapgen-docs`.
- Recording work in progress? Use `projects/<slug>/`. Move lasting
  instructions to the owning guide. Preserve historical decisions and
  citations. Neither past plans nor `_archive/` override current behavior.

Check the [public content boundary](DOCS.md#public-content-boundary)
before including paths, logs, screenshots or links.

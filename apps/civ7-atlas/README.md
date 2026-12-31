# Civ VII Atlas

The Atlas reads illustrated map studies on a phone or desktop. Choose a recipe,
follow a chapter link and select a plate to inspect the original. Browser Back
returns to the book. **All recipes** returns to the list. A study can also link
to an existing gallery at its original address.

The Habitat app selects the [web plugin](../../plugins/web/app/civ7-atlas/src/index.ts).
Vite resolves its single route at build time. The reader needs only static
files. It has no Studio, daemon, player or game connection.

## Build and check

From a [prepared workspace](../../docs/process/CONTRIBUTING.md), run

```sh
nx run-many -p civ7-atlas web-civ7-atlas -t verify test check:boundaries check:policy
```

The build checks both projects. The app verifies the file list and relative
asset links in `apps/civ7-atlas/dist`. The plugin tests book selection,
chapter navigation, tables, captions, older links and missing or unsafe input.

## Prepare a private reading copy

Copy the **contents** of `dist` to a fresh staging directory outside Git.
Place only reviewed reading copies beside the shell. Keep originals, manifests,
private paths, working notes and deployment settings separately. Vite empties
its output on each build. Never put evidence there or in a public asset folder.

```text
index.html
assets/
books/
  index.md
  coasts/
    book.md
    estuary.png
```

Use one Markdown title per document. A minimal `books/index.md` is

```md
# Map recipes

- [Coasts](coasts/book.md)
```

Use lowercase letters, digits and hyphens in recipe directory names. Each
`book.md` can have its own chapters, links, tables and plates.

```md
# Coasts

## Two channels

The map shows a modeled river mouth at low water.

![Two channels around a sand bar](estuary.png "Plate 1. Model output before placement.")
```

Use double-level headings for chapters. Copy the chapter link from the reader
to share a location such as `?book=coasts#two-channels`. Give each plate a
paragraph of its own, useful alternative text and a caption. Keep PNG, JPEG
or WebP files in the same recipe directory or below it. The reader displays
raw HTML as text and declines remote images. Ordinary study links resolve
from the Markdown file, so check their relative paths in the staged copy.
A missing plate keeps its alternative text visible.

## Verify before release

Serve the staged copy on loopback under the intended path with a trailing
slash. Avoid fallback rewrites for missing files. Compare served documents
and original image bytes with the selected copies. At phone and desktop
widths, check the shelf, a direct chapter reload, the plate, Back and an
independent study link. Confirm a missing book offers a return to the list.
A successful build alone says nothing about the selected edition or access
from a second device.

Follow [Local Study Viewers](../../docs/process/LOCAL-VIEWERS.md) for evidence
retention and release checks. Keep older study paths in place. The build
does not install a service or change any publication route.

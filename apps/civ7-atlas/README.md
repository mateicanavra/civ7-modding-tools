# Civ VII Atlas

The Atlas reads illustrated map studies on a phone or desktop. Choose a recipe,
follow a chapter link and select a plate to inspect the original. Browser Back
returns to the book. **All recipes** returns to the list. A study can also link
to an existing gallery at its original address.

This is a standalone React site. The Habitat app selects the
[web plugin](../../plugins/web/app/civ7-atlas/src/index.ts) and Vite builds
the reader. At each visit the [reader](../../plugins/web/app/civ7-atlas/src/Atlas.tsx)
loads the shelf or selected Markdown book relative to the site URL. The
[browser entry](src/entry.ts) supplies a Markdown reader scoped to that
site’s `books/` directory. Document requests reject redirects. The reader
checks each image URL before the browser loads the original file. Linked
studies open only when a reader follows their link. The site needs only
static hosting.

## Build and check

From a [prepared workspace](../../docs/process/CONTRIBUTING.md), run

```sh
bunx --no-install nx run-many -p civ7-atlas web-civ7-atlas -t verify test check:boundaries check:policy
```

The build checks both projects. The app verifies the file list and relative
asset links in `apps/civ7-atlas/dist`. The plugin tests book selection,
chapter navigation, tables, captions, older links and missing or unsafe input.

For a reader change, add the smallest Markdown book that exercises the action
to the [reader tests](../../plugins/web/app/civ7-atlas/src/reader.test.mjs).
Run `nx run web-civ7-atlas:test` to mount the React view in jsdom.
The app’s `verify` target checks the built files and browser adapter.
Both run in CI alongside Biome and the project boundary checks.

For changes to browser history or scrolling, also try a local book with
the same photo in two chapters. Open the second occurrence, go Back and
check that focus and scroll position return to that occurrence.

## Add a book

Copy the **contents** of `apps/civ7-atlas/dist` into an empty site directory.
Keep the editable `books/` folder beside `index.html`, outside the build
output. Vite empties `dist` on each build. The same reader can serve
different collections without committing a particular edition to Git.

```text
index.html
assets/
books/
  index.md
  coasts/
    book.md
    estuary.png
```

Use one Markdown title per document. Add a link to the existing shelf,
or start `books/index.md` with:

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
paragraph of its own, useful alternative text and a caption. Illustrations
and photos use the same syntax. Keep PNG, JPEG or WebP files in the
same recipe directory or below it. The reader displays
raw HTML as text and declines remote images. Ordinary study links resolve
from the Markdown file, so check their relative paths in the staged copy.
A missing plate keeps its alternative text visible.

## Preview an edit

Serve the site directory over HTTP. For example, from that directory
with Python 3 available and port 8000 free:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open the site root in a browser. Select **Coasts**, edit a sentence in
`books/coasts/book.md` and reload. No React rebuild is needed. An HTTP
server can also mount the directory below a prefix such as `/civ/`.
Keep the trailing slash. The host controls who can reach the site.

## Link an interactive study

Place the study beside its chapter assets and add a normal Markdown
link such as `[Explore the estuary](field.html)`. Keep the explanation
readable on its own. If the page generates maps, ship the worker with
that page and resolve it relative to the study, not the server root.
Opening a book does not start a generator. See the
[book guide](../../.agents/skills/civ7-recipe-book/references/atlas.md#photos-and-interactive-plates)
for an example and delivery checks.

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

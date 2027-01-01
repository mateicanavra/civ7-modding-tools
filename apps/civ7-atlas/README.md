# Civ VII Atlas

Open the Atlas link supplied with a study on your phone or desktop. Choose a
recipe on the shelf, follow a chapter link and select **Open full size** on
a plate. Browser Back returns to that plate. **All recipes** returns to the
shelf. A book can also link to an independent gallery at its original address.

Check the caption before interpreting a plate. A Studio preview shows what
the recipe modeled. A game screenshot shows what was visible in that game.
[Trace a claim to its evidence](../../docs/process/LOCAL-VIEWERS.md#find-the-evidence)
before using one to explain the other.

**Starting from a checkout?** The build contains only the reader. Serving
`dist` alone shows **Atlas unavailable** because there is no shelf.
[Stage the Heartlands example](#add-a-book) to try a complete book without
Studio or a running game.

## Add a book

From the root of a [prepared checkout](../../docs/process/CONTRIBUTING.md#getting-started),
build the reader and copy it into a fresh temporary site directory. Keep
books beside `index.html` because Vite empties `dist` on each build.
This example uses the repository's [Studio screenshot](../../docs/product/studio-heartlands.png).

```sh
bunx --no-install nx run civ7-atlas:build
site=$(mktemp -d)
printf 'Staging in %s\n' "${site:?}"
cp -R apps/civ7-atlas/dist/. "$site/"
mkdir -p "$site/books/heartlands"
cp docs/product/studio-heartlands.png "$site/books/heartlands/river.png"
```

In the same shell, create the shelf and chapter. For an existing edition,
add a link to its shelf instead of replacing `books/index.md`.

```sh
cat > "$site/books/index.md" <<'SHELF'
# Map recipes

- [Heartlands](heartlands/book.md)
SHELF

cat > "$site/books/heartlands/book.md" <<'BOOK'
# Heartlands

## A river on the plains

Find the circled hex just inland from the coast. The Terrain panel
identifies a minor river at 53:32, on flat plains with savanna woodland.

![Studio highlights hex 53:32 beside the river](river.png "Heartlands preview. Large, map seed -1486618096, default settings.")
BOOK
```

For your own book, use lowercase letters, digits and hyphens in the folder
name. Give each document one nonempty `#` title. Use `##` headings for
chapters. Put each plate in its own paragraph with alternative text and
a caption. Keep PNG, JPEG or WebP files in the book directory or below it.
The reader displays raw HTML as text, declines remote images and preserves
alternative text for missing plates. See the [recipe book guide](../../.agents/skills/civ7-recipe-book/SKILL.md)
for choosing evidence and writing chapters.

## Preview an edit

With Python 3 and port 8000 available, serve only the staged directory
from the same shell.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory "${site:?}"
```

1. Open `http://127.0.0.1:8000/` on this computer. Choose **Heartlands**
   and **A river on the plains**. Copy the chapter link and reload it.
   Its suffix should be `?book=heartlands#a-river-on-the-plains`.
2. Open the plate and read the right panel. To reproduce the selection,
   [inspect the same hex in Studio](../mapgen-studio/README.md#explore-heartlands-offline).
3. In the directory printed earlier, edit `books/heartlands/book.md` and
   reload. Only changes to the reader require a build. Stop the server
   with Ctrl+C when you're done.

If the shelf fails, check that the server can find `books/index.md` under
the site root. For **Book unavailable**, check the folder name and
`book.md` title. For a site mounted under a prefix such as `/civ/`, keep
the trailing slash. The reader resolves paths from that location.

## Link an interactive study

Place the study beside its chapter assets and add a normal Markdown
link such as `[Explore the estuary](field.html)`. Keep the explanation
readable on its own. Links resolve relative to `book.md`. If the page
generates maps, ship the worker with that page and resolve it relative to the study.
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

## Build and check

The [Habitat app](web.ts) selects the [web plugin](../../plugins/web/app/civ7-atlas/src/index.ts).
Vite builds a standalone [React site](../../plugins/web/app/civ7-atlas/src/Atlas.tsx)
for static hosting. The [browser entry](src/entry.ts) supplies the
[reader](../../plugins/web/app/civ7-atlas/src/reader.ts) with an
[adapter](src/books.ts) that confines Markdown requests to the site's
`books/` directory and rejects redirects.

For reader changes, run the focused checks from the checkout root.

```sh
bunx --no-install nx run-many -p civ7-atlas web-civ7-atlas -t verify test check:boundaries check:policy
```

The [app checks](test/build.test.mjs) verify the built file list, relative
asset paths and browser adapter. Add a Markdown example to the
[reader tests](../../plugins/web/app/civ7-atlas/src/reader.test.mjs) to
exercise a new action in jsdom. For changes to history or scrolling, also
try a book with the same photo in two chapters. Open the second occurrence,
go Back and check that focus and scroll position return to that occurrence.

# Assemble a reading copy

Use [Civ VII Atlas](../../../../apps/civ7-atlas/README.md) and the current
[reader](../../../../plugins/web/app/civ7-atlas/src/reader.ts) as the format
authority. Build the shell separately. Vite clears its build destination;
do not author there. Use a fresh, private staging directory outside Git.
Copy the prepared shell there, then add the selected books.

```text
index.html
assets/                     reader build
books/
  index.md                  the shelf
  riverlands/
    book.md                 the reading copy
    images/valley.webp
```

For an empty shelf:

```md
# Map recipes

- [Riverlands](riverlands/book.md)
```

On an existing shelf, preserve the title and other entries. A book ID uses
lowercase letters, digits and hyphens. Give the shelf and each book one
nonempty H1. H2 creates chapters, H3 creates local stops. Check the actual
anchor after changing punctuation or repeating a heading. Test direct
reloads of e.g. `?book=riverlands#reading-the-evidence` at the intended
base path, including its trailing slash.

Keep plate URLs relative to the book and inside its folder. Place each
PNG, JPEG or WebP in its own Markdown paragraph with a quoted title as
caption. Give each enlarged plate a distinct file URL. Back returns to
the first occurrence of that URL, so link to the original section instead
of embedding the same file twice. Do not wrap plates in another link.
The reader declines images from other books or sites. Use ordinary links
for sources and optional studies, not injected HTML.

## Optional interactive plate

Link to a reviewed companion next to the chapter. Keep the static edition
readable on its own: retain the recorded scenes and text, and omit both
reroll links and worker references. Adding a study does not register a
recipe in Studio.

To reopen a location, pin the recipe revision, settings, dimensions and
map seed, plus game seed and ordered players where relevant. Identify the
layer and hex in that world. Keep the reader independent of the recipe.
Review the worker build and approve its exact files separately before release.
A browser worker can generate a preview, not prove actual placements.
Label previews separately from recorded turns. Check missing or blocked
worker assets and a return path to the text. Keep app links relative when
the release may be mounted below a prefix.

For a rerollable edition, build the trusted recipe separately. Never infer a
script to execute from a Markdown entry. Give previews a distinct address
from saved turns, even for the same seed. Resolve random links to the actual
seed after success. Check zero, signed bounds, repeated rolls, browser Back,
same-layer comparisons, and switching to an observed world mid-generation.
Do not reuse a recorded opening, caption or print for a new seed. Compare
the causal fields against the pinned model; report what native placement
can still change. An example of the evidence split is in
[recipe verification](../../civ7-mapgen-recipe/references/verification.md).

## Before handoff

1. Serve just the selected static tree on loopback using the approved local
   preview path. Check for missing files and server rewrites: an absent
   plate must not return the reader HTML with a success status.
2. At phone and desktop widths, follow shelf, book, chapter, plate, Back
   and any study link. Check overflow, readable captions and correct
   orientation. Verify missing-book recovery. Compare one location with
   its underlying record, not just the thumbnail.
3. Hand over the book folder and shelf addition separately from the shell.
   Record hashes, rebuild instructions, media permissions and the previous
   accepted edition outside the served directory. An authorized operator
   can use [Local Study Viewers](../../../../docs/process/LOCAL-VIEWERS.md).
   Verify the served bytes through the intended route. A localhost pass is
   not a test from a phone on the private network.

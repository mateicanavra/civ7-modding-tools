# Assemble a reading copy

Use [Civ VII Atlas](../../../../apps/civ7-atlas/README.md) and the current
[reader](../../../../plugins/web/app/civ7-atlas/src/reader.ts) as the format
authority. Build the shell separately. Vite clears its build destination;
do not author there. Stage the selected shelf outside Git in a fresh directory.
Copy the prepared shell there, then add the selected books.

```text
index.html
assets/                     reader build
books/
  index.md                  the shelf
  riverlands/
    book.md                 the reading copy
    images/valley.webp
    field.html              optional companion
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

## Photos and interactive plates

Keep each PNG, JPEG or WebP inside the book folder. Use its own paragraph
with alt text and a quoted caption. Put a link to a trusted browser study
beside the plate. The [reader](../../../../plugins/web/app/civ7-atlas/src/reader.ts)
resolves both paths from `book.md`, escapes HTML and declines remote images.

```md
![A ridge above the valley](images/valley.webp "Recorded turn one. The pass is on the left.")

[Explore the modeled watershed](field.html)
```

Build the companion separately. Include its files with the book or link
to an existing study at its original address. A Markdown link alone cannot
register a recipe, start a worker or add inline controls. For inline
interaction, check the web plugin’s current capabilities. Keep the
explanation useful even when the study cannot load.

For a photo link, reopen the identified observation. For a modeled view,
pin the recipe revision, settings, dimensions, seeds, ordered players where
relevant, layer and hex. Give the model its own address and captions. Even
with the same seed, a preview cannot inherit recorded placements. To test
reproduction, [compare fields at the same site](compose.md#choose-a-plate-for-the-question)
and account for camera offset.

For a companion with seed controls, check signed bounds, zero, repeated
rolls and switching to a recorded view during generation. Resolve a random
link to its actual seed after success. Check the same layer against the
[pinned model](../../civ7-mapgen-recipe/references/verification.md), missing
worker files and the return path to the chapter. Load only trusted builds.
Never infer a script to execute from a Markdown entry. Keep app links
relative under a path prefix.

Test Back from the second occurrence of a repeated photo. If focus returns
to the first, check the reader’s plate lookup with the same URL in two
chapters. On readers that match only by URL, link to the original section
as a workaround. Keep enlarged plates outside other links.

## Before handoff

1. Serve just the selected static tree on loopback using the approved local
   preview path. Check for missing files and server rewrites: an absent
   plate must not return the reader HTML with a success status.
2. At phone and desktop widths, follow shelf, book, chapter, plate, Back
   and any study link. Check overflow, readable captions and correct
   orientation. Verify missing-book recovery. Compare one location with
   its underlying record, not just the thumbnail.
3. Hand over the book folder and shelf addition separately from the shell.
   Keep hashes, rebuild instructions, media permissions and the previous
   edition outside the served directory.

## Delivery

For an authorized publication, confirm the edition and destination.
Include the exact reviewed worker files if the study uses a worker.
Follow [Local Study Viewers](../../../../docs/process/LOCAL-VIEWERS.md) for
a local deployment. Private network access is one delivery choice.
Preserve other routes and verify the selected files at the intended
address. A loopback check cannot establish access from another device.

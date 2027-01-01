---
name: civ7-recipe-book
description: |
  Use in Civ7 to "write a recipe book", "turn a map into an illustrated guide", "explain this watershed to a player", "add photos and an interactive plate", "revise an Atlas edition" or "compose an Atlas chapter". For a causal investigation use civ7-mapgen-workstream. Publishing to a running site is separate.
---

# Compose a map recipe book

To [open an existing book](../../../apps/civ7-atlas/README.md) or
[check a river-density claim](../../../docs/process/LOCAL-VIEWERS.md#compare-river-density),
start with the reader or the study.

For a new chapter, make one real place legible to a player. Let a second
reader follow the same place down to the algorithm, its inputs and what actually happened.
Write from evidence you can identify. If the question is whether the recipe
reproduces a photographed site, [investigate the map](../civ7-mapgen-workstream/SKILL.md#route-the-request)
before attributing a cause. A trusted browser study can illustrate an
existing model. See [photos and interactive plates](references/atlas.md#photos-and-interactive-plates).
For a new generator, use [recipe authoring](../civ7-mapgen-recipe/SKILL.md).

1. **Choose an edition.** Identify the recipe revision, settings, seed,
   dimensions and available evidence. Pick one question that can be answered
   at a particular location. If only model output exists, describe the
   model and leave turn one open. Use [edition notes](assets/edition.md)
   privately to connect the examples, raw evidence and rebuild commands.
2. **Walk the landscape.** Follow a feature across scales, from world to
   region to hex. Put a consequential choice or a surprising comparison
   before implementation detail. Use [the writing guide](references/compose.md)
   for a worked example, matched comparisons and the technical companion.
3. **Build the smallest useful book.** Start with [the book template](assets/book.md).
   Replace the braces and remove sections with nothing to show. Write ordinary
   Markdown directly, or assemble chapter sources into the same file. Group by
   the reader's questions, not by source directory. Keep build scripts,
   private evidence and original captures outside the served tree.
4. **For an Atlas copy, check the real reader.** Follow [Atlas assembly](references/atlas.md)
   and the [app contract](../../../apps/civ7-atlas/README.md#add-a-book). A fresh directory
   with a shelf and one book is enough. Verify the place, figures, units,
   navigation, and the limits of the strongest claim. A missing image or
   unavailable explorer must not erase the explanation.
5. **Deliver the requested work.** A chapter, plate or staged copy can
   stand alone. Publishing a selected edition on a running site needs its
   own scope and destination. Follow the [delivery guidance](references/atlas.md#delivery)
   only for that request.

When revising, start from the changed output. Rerun the affected comparison,
revisit hero locations, regenerate linked plates and check the captions.
Preserve the earlier edition's identity. Do not retrofit new results onto
old screenshots.

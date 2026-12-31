---
name: civ7-recipe-book
description: |
  Use in Civ7 to "write a recipe book", "turn a map into an illustrated guide", "explain this watershed to a player", "publish an explorable book", "add a book to the Atlas", "revise an Atlas edition" or "prepare a private Atlas reading copy". For readers, not for implementing a recipe or diagnosing a bad map.
---

# Compose a map recipe book

Make one real place legible to a player. Let a second reader follow the
same place down to the algorithm, its inputs and what actually happened.
The book is an independent publication: it can cover an existing recipe
and need not ship a generator. For a new procedural model, start with
[recipe authoring](../civ7-mapgen-recipe/SKILL.md).

1. **Choose an edition.** Identify the recipe revision, settings, seed,
   dimensions and available evidence. Pick one question that can be answered
   at a particular location. If only model output exists, publish a model
   account, not an imagined turn one. Use [edition notes](assets/edition.md)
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
4. **Check the draft in the real reader.** Follow [Atlas assembly](references/atlas.md)
   and the [app contract](../../../apps/civ7-atlas/README.md). A fresh directory
   with a shelf and one book is enough. Verify the place, figures, units,
   navigation, and the limits of the strongest claim. A missing image or
   unavailable explorer must not erase the explanation.
5. **Release only within scope.** A draft request ends with a staged copy.
   For an authorized publication, agree the edition and destination with
   the reader and delivery owners. Check the actual route and report what
   someone can open, what was measured and what remains unknown.

When revising, start from the changed output. Rerun the affected comparison,
revisit hero locations, regenerate linked plates and check the captions.
Preserve the earlier edition's identity. Do not retrofit new results onto
old screenshots. For a suspected generation defect, use
[civ7-mapgen-workstream](../civ7-mapgen-workstream/SKILL.md).

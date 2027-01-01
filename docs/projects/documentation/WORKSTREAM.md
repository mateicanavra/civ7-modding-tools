---
id: civ7-documentation
---

# From a first map to a working change

[Documentation and skills](https://linear.app/mateic/issue/CIV-161) covers
the paths a new reader can follow from the repository. The test is whether
a player or their agent can make a choice, see its effect and know what did
**not** change. Editing a map, installing a pack and starting an unsaved
draft are different choices, not steps in one installation.

## Decisions

- Start with a world in [the repository](../../../README.md). Offer the
  shortcut to play a pack before introducing the editor. Use one repeatable
  Heartlands example to connect a setting to a visible result. Link the
  component guide for the next action.
- Keep one set of current instructions. The [product guide](../../PRODUCT.md)
  helps people choose an action. The [system guide](../../SYSTEM.md) traces
  it to the components responsible. The component or runbook owns the steps,
  recovery and observable result. Link that procedure from skills.
- Treat the Markdown in Git as the manual. The local reader is another view
  of it, not a generated directory of project records. The modding reference
  has a different job: distinguish game guidance and community examples
  from workspace instructions. Atlas publishes books, not a copy of the manual.
- Preserve decisions, dated investigations and working deep links. Move
  superseded guidance out of current navigation. Record status in Linear.
  Do not change the game, publish a site or add a new content framework.

## Stages and checks

| Stage | What would make the result wrong? | Acceptance |
| --- | --- | --- |
| Discovery | A valid index hides a broken command or a different checkout. | Trace the player, author and contributor routes in source. Include the two local readers, skills, examples and historical routes. |
| Design | Several pages own one procedure or an optional plugin is required to get started. | Identify one durable home per task. Distinguish local from shared guidance and keep a working route without host skills. |
| Guides | A first run needs private files, or following a link changes the wrong installation. | Run the setup, try the verified preview and CLI, stage the pack without writing to a player profile and exercise a real recipe example. |
| Readers and skills | A preview changes tracked files or a near miss sends an author to the wrong SDK. | Check repository links and the selected site roots, verify representative requests and counterexamples, preserve the distinction between the reader and its content. |
| Acceptance | Only the authors of a guide can follow it. | Ask a fresh reader to challenge the integrated paths. Repair reproducible failures. Run the workspace checks and inspect the landed tree. |

## Who decides

[Domain owners](../../process/STEWARDS.md) verify behavior and examples.
Documentation maintains the route between guides. Skills owns task selection.
Architecture traces decisions across applications. Platform checks preview
and tooling. Testing challenges the resulting journey. The director resolves
overlap, integrates the changes in dependency order and verifies the result.

The [documentation guide](../../DOCS.md) owns the enduring conventions.
This workstream records why these changes belong together, not a second
table of contents or a release checklist.

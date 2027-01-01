<toc>
  <item id="before-you-change-a-recipe" title="Before you change a recipe"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# MapGen policies

## Before you change a recipe

| Decision | Check |
| --- | --- |
| Where should this calculation live? | [Module responsibilities](MODULE-SHAPE.md) and [public imports](IMPORTS.md) |
| Can a missing value use a default? | [Schemas and validation](SCHEMAS-AND-VALIDATION.md). An imported document is not an edit to the defaults. |
| Should a step read a field or wait for an effect? | [Dependencies](DEPENDENCIES.md) and [artifact ownership](ARTIFACT-MUTATION.md) |
| When should a setting become a calculation input? | [Configuration and plan compilation](CONFIG-VS-PLAN-COMPILATION.md) |
| Is this field a model result or a view of one? | [Truth and projection](TRUTH-VS-PROJECTION.md) |
| Which checks establish the boundary? | [Normalization checks and limits](NORMALIZATION-GUARDRAILS.md) |

[Make a change](../how-to/HOW-TO.md) · [Look up a contract](../reference/REFERENCE.md) · [Choose an experiment](../MAPGEN.md)

## Ground truth anchors

- Public imports: `packages/mapgen-core/package.json`
- Step and stage declarations: `packages/mapgen-core/src/authoring/index.ts`

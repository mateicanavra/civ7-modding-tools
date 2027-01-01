<toc>
  <item id="follow-a-river" title="Follow a river"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# How MapGen works

## Follow a river

Suppose you see water flowing across a dry valley in Studio. Changing
the color scale, changing the rainfall model and changing what the
game places there are three different decisions.

1. [Architecture](ARCHITECTURE.md) separates the generator, host and
   renderer. [Domain modeling](DOMAIN-MODELING.md) explains which
   calculation belongs in a domain and what a step coordinates.
2. The [pipeline model](PIPELINE-MODEL.md) connects upstream fields to
   downstream steps. [Compilation](PIPELINE-COMPILATION.md) explains why
   resolving the settings and preparing the execution plan are separate.
3. [Model results and projections](TRUTH-VS-PROJECTION.md) explain why a
   displayed layer isn't the underlying field. [Reproducibility](DETERMINISM.md)
   explains what to hold fixed before attributing a difference to an edit.

[Inspect a run](../how-to/debug-with-trace-and-viz.md) · [Look up a contract](../reference/REFERENCE.md) · [Choose an experiment](../MAPGEN.md)

## Ground truth anchors

- Core compilation: `packages/mapgen-core/src/compiler/recipe-compile.ts`
- Standard composition: `packages/swooper-physics/src/recipes/standard/recipe.ts`

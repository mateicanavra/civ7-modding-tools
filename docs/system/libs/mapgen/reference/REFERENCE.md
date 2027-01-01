<toc>
  <item id="inputs-and-plans" title="Inputs and plans"/>
  <item id="steps-and-outputs" title="Steps and outputs"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# MapGen reference

To follow one setting from a draft to a map, start with its inputs and
check which step consumes the compiled value. See the [glossary](GLOSSARY.md)
for terms or [MapGen](../MAPGEN.md) for a worked example.

## Inputs and plans

| What do I need to know? | Where to look |
| --- | --- |
| What does the host supply? | [Map setup](MAP-SETUP.md) and [Civ VII size and player data](CIV7-MAP-POLICY.md) |
| What does a recipe declare? | [Stage and step authoring](STAGE-AND-STEP-AUTHORING.md) and [recipe schema](RECIPE-SCHEMA.md) |
| Where does a setting become a step input? | [Configuration compilation](CONFIG-COMPILATION.md) |
| Which steps will execute, in what order? | [Plan compilation](PLAN-COMPILATION.md) and [dependencies](DEPENDENCIES.md) |
| How is Standard organized? | [Stage order and configuration](STANDARD-RECIPE.md) and [domain contracts](domains/DOMAINS.md) |

## Steps and outputs

- [Operations and strategies](OPS-MODULE-CONTRACT.md) describe the calculation.
- [Artifacts](ARTIFACTS.md) carry results from one step to another.
- [Observability](OBSERVABILITY.md) and [visualization](VISUALIZATION.md)
  describe what you can record or display.
- [Studio integration](STUDIO-INTEGRATION.md) describes how the browser runs a preview.

For the reasoning behind a contract, see [how the pipeline works](../explanation/EXPLANATION.md).
Before changing a contract, check the [policies](../policies/POLICIES.md).

## Ground truth anchors

- Public package entry points: `packages/mapgen-core/package.json`
- Compiled settings: `packages/mapgen-core/src/compiler/recipe-compile.ts`

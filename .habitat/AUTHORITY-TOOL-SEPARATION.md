# Habitat Authority Tool Separation

Status: active consumer reference

## Core Split

Habitat policy lives in `.habitat`. The installed Habitat CLI/SDK owns policy
resolution, shared blueprints, Grit and structure execution, Nx projection, and
hooks. Civ7 does not implement those mechanics locally.

## Proof Owners

| Concern | Owner | Habitat role |
| --- | --- | --- |
| Shared project-kind topology | Installed `@habitat-ai/sdk` blueprint | Select the released kind; never copy its structure |
| Qualified filesystem topology | Habitat `structure.toml` | Express a closed tree with required and explicitly allowed members |
| Source relationships | Grit through Habitat `pattern.md` | Express generic positive shape, imports, exports, calls, and exclusions over exact acquisition roots |
| Project graph and task order | Nx | Project direction, target dependencies, affected execution, and caching |
| Type and contract assignability | TypeScript / TypeBox | Static contracts and schema-derived types |
| Formatting and general lint | Biome / ESLint | Mechanical hygiene and project boundaries |
| Dead code and dependencies | Knip | Unused files, exports, and dependencies |
| Product and package behavior | Owning tests and runtime proof | Semantics, generated equivalence, integration, and live outcomes |

## Review a proposed rule

Describe the next instance first. What must every author of that kind
connect, and what should the author be free to change?

1. **Find the owner.** If the same relation belongs in any Habitat service,
   plugin or app, use the installed blueprint. Take a missing generic
   capability to Habitat. A map recipe's stage boundary is Civ7-specific.
   The files a Civ7 mod must ship are a different question from how a map
   author builds that recipe.
2. **Choose the proof.** Use the table above. If a type, closed directory,
   project edge or existing test already makes the mistake impossible or
   observable, do not add a second check. A product can have a single public
   operation without needing a source pattern for that operation.
3. **For Grit, name one visible relationship.** Select the owners precisely.
   An exact path can select one owner today. The matcher should still make
   sense for a differently named owner tomorrow. Match the declared API or
   dependency direction, not a local variable, private helper chain or
   entire method body.
4. **Try to disprove it.** Try a second valid authoring example. Rename local
   bindings and vary unrelated code. Break just the relationship, check
   that the intended rule reports it, then repair it. Check that the actual
   owner ran. If a harmless edit fails, or an unused call passes, reconsider
   the proof before adding more exceptions.

For example, [each recipe stage uses its own private steps](blueprints/recipe-stage/prohibit_sibling_stage_private_step_imports/pattern.md).
The rule works for a new recipe without knowing any step names. In contrast,
whether cancellation stops the requested run exactly once is a product test.
Checking for a method call could pass even when its Effect never runs.

For the installed platform, inspect the selected blueprint and its subject
roots together. For example, in the SDK's `service@7` blueprint,
`service_v7_contract_composition` checks how operations compose into modules
and the service. It does not enumerate a consumer's procedures.

Release references: [evaluator responsibilities](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.35.0/.habitat/AUTHORITY.md#evaluator-law),
[extending policy](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.35.0/docs/product/extend-policy.md),
[design philosophy](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.35.0/docs/system/HABITAT_DESIGN_PHILOSOPHY.md#blueprints-make-the-supported-path-legible)
and [Grit design notes](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.35.0/.habitat/blueprints/grit-pattern/skill.md).
These explain the design; the installed pack and the selected local rules
determine what runs. The design notes are not an installed skill.

## Decision Rules

1. Use the selected shared blueprint for generic kind law.
2. Use `structure.toml` only for filesystem topology. Structures are closed by
   default; required members define the spine and allowed members are the full
   exception set.
3. Use Grit only for source relationships. Acquire the exact admitted roots;
   do not broad-scan and recover membership with filename predicates.
4. Use Nx for project direction and proof scheduling. Habitat's projected
   targets are leaves in that graph, never a second scheduler.
5. Keep runtime behavior and generated equivalence with the product owner.
6. Delete retired assertions that cannot recur through a live authoring rail.

Every local packet is closed to `rule.json`, `baseline.json`, and one of
`pattern.md` or `structure.toml`. Script, Nx, file-layer, mutation, and private
support runners are not admitted on the consumer face.

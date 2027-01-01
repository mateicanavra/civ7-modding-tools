# Pipeline And Ownership Map

Use this reference to locate a map-generation change. It describes durable
roles and discovery points, not a frozen stage inventory.

## Capability Chain

```text
Selected definition + MapGen Core
  -> admitted authored configuration
  -> deterministic recipe execution
  -> causal artifacts, diagnostics, metrics, trace, and visualization evidence

Selected map + game integration
  -> map-releases stages one standalone mod or a selected pack
  -> installation receipt
  -> separate loader and gameplay evidence

Studio draft -> browser worker -> selected program with the headless adapter
Studio shared action -> authenticated Local API -> Civ 7 Operations
  -> daemon adapters for source, storage, rendering, installation or Start
  -> operation receipt and status in the caller
```

## Durable Owner Map

| Concern | Owner |
| --- | --- |
| Standard domains, settings and diagnostic meaning | [Swooper Physics](../../../../packages/swooper-physics/AGENTS.md) |
| Generic authoring and deterministic execution | [MapGen Core](../../../../packages/mapgen-core/AGENTS.md) |
| Diagnostic, metric and visualization mechanics | `packages/mapgen-diagnostics`, `packages/mapgen-metrics`, `packages/mapgen-viz` |
| Static legality and generation from the official corpus | `packages/civ7-map-policy` and `packages/civ7-map-policy-tools` |
| Adapter contracts and offline simulation | `packages/civ7-adapter` |
| Game bindings, shared map program and file plans | [Game integration](../../../../packages/mapgen-game/README.md) and [map realization](../../../../packages/map-realization/README.md) |
| Selectable recipes and presets | `@civ7/mapgen-catalog` |
| Standalone maps and mixed pack | [Map releases](../../../../apps/map-releases/AGENTS.md) and [pack membership](../SKILL.md#build-a-mixed-map-pack) |
| Studio Play registration and UI | [Controller add-on](../../../../apps/civ7-controller-mod/AGENTS.md) |
| Map editing and preview | `plugins/web/app/mapgen-studio` mounted by `apps/mapgen-studio` |
| MapGen CLI | [MapGen topic](../../../../plugins/cli/topics/mapgen/AGENTS.md) mounted by `apps/cli` |
| Local API and host composition | `plugins/server/internal/civ7-local` and `apps/civ7-daemon` |
| Save and Studio Play admission, ordering, receipts and recovery | [Civ 7 Operations](../../../../services/civ7-operations/AGENTS.md) |
| Run manifest, correlation and workspace layout | `packages/studio-run-workspace` |
| Native game observations and player-facing reads | `services/civ7-controller` and `services/civ7-play` |

## Definition Source Grammar

For Standard, start at `packages/swooper-physics`. For an independent
model, follow [Windward](../../civ7-mapgen-recipe/SKILL.md#build-one-complete-path).

```text
src/domain/<domain>/
  contract.ts
  router.ts
  index.ts
  modules/<module>/
    contract.ts
    router.ts
    index.ts
    model/                     # owner-local facts/policy when earned
    artifacts/                 # module-owned immutable products
    ops/<operation>/
      contract.ts
      index.ts
      rules/                   # operation-private mechanics
      strategies/
        index.ts
        <semantic-id>/{config,index}.ts

src/recipes/standard/
  contract-manifest.ts         # stage and step order authority
  recipe.ts                    # recipe composition
  stages/<semantic-path>/
    index.ts
    steps/<step>/{config,step}.ts

src/authoring/{config,index,targets}.ts
src/maps/{catalog,configs}/
test/{domains,recipes}/
```

Verify this grammar against live source before copying it. Qualified Habitat
law and tests, not this reference, decide which optional leaves are admitted.

## Vocabulary

- **Domain:** pure semantic concern composed from module contracts. It has no
  recipe or host lifecycle authority.
- **Module:** cohesive capability within a domain. It owns its operation
  contracts, router, model, and immutable products.
- **Operation:** one semantic input/output transition. Its contract owns the
  shared envelope; its executable strategies implement that same transition.
- **Strategy:** replaceable semantic model satisfying one operation contract.
  A model with different inputs, outputs, or transition timing is another
  operation, not a strategy.
- **Artifact:** typed, write-once causal product owned by the module that
  produces it. Diagnostic, metric, trace, and visualization evidence is not a
  causal artifact merely because it is recorded.
- **Step:** recipe execution boundary declaring exact operations and artifact
  requirements/provisions.
- **Stage:** recipe-level composition of ordered steps and any earned public
  authoring translation.
- **Recipe:** global composition and order of stages plus the one canonical
  executable operation collection.

Use `assets/recipe-scaffolds.md` only after checking the nearest live example.

## Re-Derive The Pipeline

Do not preserve stage counts, operation counts, strategy lists, or artifact
inventories in planning prose. Rebuild the map from current owners:

1. Read `src/recipes/standard/contract-manifest.ts` for ordered stage and step
   identities.
2. Read `recipe.ts` for composition and executable domain collection.
3. Read a domain's `contract.ts` and `router.ts` for module symmetry.
4. Read a module's `contract.ts`, `router.ts`, and `ops/` leaves for operation
   symmetry.
5. Read an operation contract and `strategies/index.ts` for admitted strategy
   identities and default authority.
6. Search an artifact definition by id/name through recipe step contracts to
   find all producers and consumers.
7. Read tests and Habitat rules for the closed structural and behavioral law.

## Truth, Planning, Projection, And Realization

Classify each step before moving it:

- **Truth:** computes portable causal products without a live Civ7 adapter.
- **Planning:** converts admitted truth and policy into intents without
  claiming the host effect happened.
- **Projection:** applies or observes truth through the engine adapter. It does
  not become the truth owner.
- **Realization:** generates, installs, loads, or executes the engine-bound mod.
  It returns receipts/evidence for its exact effect.

Names such as `projection` are hints, not authority. Read imports, operations,
artifacts, and effects. A tile-space projection can still be pure truth; a
placement step can combine planning and engine materialization. Split facts by
what they mean, not by directory names alone.

## Strategy Selection

An operation contract owns the available semantic strategies and the default.
Selection enters through the authored operation envelope or an earned stage
compiler that translates a genuinely different public surface. Before tuning:

1. Find the operation contract and its shared transition.
2. Find the authoring point that supplies its envelope.
3. Confirm no compiler overwrites that value.
4. Decide whether the request is a re-tune, existing-strategy selection, new
   strategy, or new operation.
5. Add a behavioral comparison that keeps the incumbent visible whenever a
   new physical model is introduced.

## Artifact Discipline

- The producing module owns definition, schema, semantic refinement, and
  catalog membership.
- Step contracts select exact artifact authorities, not copied ids or parallel
  payload interfaces.
- Publication is write-once per invocation; consumers read the admitted value.
- Engine state is observed at the adapter boundary, not copied into an artifact
  to make it look portable.
- Metrics, trace, diagnostics, and visualization observe; they do not silently
  become causal state.

## Save and Studio Play

Trace the selected action through [daemon adapters](../../../../apps/civ7-daemon/src/runtime/adapters)
and the matching [operation](../../../../services/civ7-operations/src/service/modules).
The service’s public entry is `@civ7/operations/client`.

- Save writes the named configuration and installs the catalog with that
  specific revision. Interactive Save does not run the release build.
- [Studio Play](../../civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable)
  uses the Controller’s registered draft script. The daemon replaces only
  that script. A named Save and its installed catalog are independent.
- A named map reads Civ’s map seed. The draft script embeds the requested
  map seed. Compare both effective seeds and the complete setup when
  investigating Restart.

## Verification Routing

- Definition structure -> definition contract/type/Habitat checks.
- Domain behavior -> focused semantics tests and deterministic recipe runs.
- Product expectation -> named metric study over a stable cohort.
- Diagnostic comparison -> the diagnostic leaf selected from native MapGen CLI
  help.
- Generated realization -> shared renderer tests and release artifact checks.
- Installation -> selected producer’s receipt and installed bytes.
- Save or Studio Play -> Civ 7 Operations tests, daemon adapters and Studio acceptance.
- Loader or native surface -> [verification limits](facet-verification.md)
  and independently correlated evidence within the authorized scope.
- Browser display -> web projection/UI tests after raw values are proven.

Discover current targets with Nx and CLI help rather than recording remembered
syntax here.

## Boundary Smells

- Domain logic imports a recipe, adapter, host API, or app.
- A projection recomputes product truth.
- A definition writes files or installs itself.
- A service acquires a provider or imports an app.
- An app authors a second service contract.
- A caller imports a private router or constructs a hidden live dependency.
- A diagnostic result is promoted to a causal artifact.
- A generated/install receipt is called live proof.
- A new root exists only to preserve an old import or directory.

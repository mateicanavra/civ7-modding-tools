# Civ7 Domain Facet

Open this reference when MapGen needs an official identifier, legality rule,
setup fact, runtime row, placement constraint, or gameplay-intent judgment.

## Authority Split

- The identified official-resource corpus owns source facts for that revision.
- Generated policy packages own their public derived static contracts.
- The Swooper definition owns product-specific use of those facts in domains,
  recipe, configuration, diagnostics, metrics, and visualization semantics.
- `packages/civ7-adapter` owns the portable contract and headless simulation.
- `packages/mapgen-game` binds the map to game globals. `packages/map-realization`
  prepares file plans. `apps/map-releases` stages the selected release.
- The Tuner provider owns raw runtime acquisition, transport, and epoch facts.
- The in-engine controller owns typed native Civ7 app/game/map/UI facts and
  exposes realm/boot identity through its public client.
- Play owns gameplay choice and next-action meaning.
- Generated, installed, loader, and live evidence remain separate.

Read `civ7-product-authority` and the sealed capability packet before changing
one of these contracts.

## Evidence Modalities

### 1. Official Resource Corpus

Start with `.civ7/outputs/resources` for deterministic facts from the identified
source revision. Useful source families include terrain/biome/feature/resource
tables, setup and map-size definitions, leader start biases, discovery and
narrative rules, and official map scripts.

Use [resource setup and provenance](../../../../docs/process/resources-submodule.md)
and inspect `bunx --no-install nx show project civ7-map-policy-tools --json` for policy generation.
The [data topic](../../../../plugins/cli/topics/data/AGENTS.md) explores the
corpus. Refreshing it from an installed game is a separate operation.

Record the corpus revision with every claim. Corpus evidence does not prove the
installed game has the same patch/DLC state.

### 2. Generated Static Policy

Use `packages/civ7-map-policy` when the product already needs a distilled
identifier, legality table, setup rule, start bias, or resource policy. Confirm
the generator source and generated-currentness target before relying on it.

Generated policy is authoritative for the package contract derived from its
recorded source. It is not runtime acquisition and does not own Swooper product
thresholds or placement outcomes.

Before authoring a new table inside the Swooper definition, search the policy
package and official-source generator. Duplicate tables drift.

### 3. Runtime Information

Check the [game topic](../../../../plugins/cli/topics/game/AGENTS.md)
and [built CLI help](../SKILL.md#command-currency) for a supported observation.
If an exact runtime table row is unavailable, name the missing evidence.
Do not substitute a corpus row or issue raw Tuner expressions.

### 4. Installed-State Forensics

When authorized, [local data inspection](../../../../plugins/cli/topics/game/src/commands/game/local-data/inspect.ts)
can inventory SQLite databases, saves and logs. Keep disk observations
separate from current game state.

### 5. Controller Observation

The [Controller game module](../../../../services/civ7-controller/src/service/modules/game/AGENTS.md)
checks the original document boot. The [map grid command](../../../../plugins/cli/topics/game/src/commands/game/map/grid.ts)
reads through Play for the identified actor. Terrain and biome keys cover
visible plots only. Preserve the observation’s scope and correlate it to
the intended generation before comparing it with the recipe.

## Evidence Order

Use the cheapest sufficient modality:

1. Current repo product source and tests.
2. Generated policy with source/currentness receipt.
3. Identified official corpus.
4. Qualified installed-state diagnostic.
5. Controller-identity and access-epoch-correlated native observation.
6. Exact live realization proof.
7. External/community material as discovery only, followed by corroboration.

The order is not a claim that one modality can replace another. Use the one
that matches the fact being asserted.

## Legality, Physical Habitat, And Gameplay Intent

A placement is acceptable only when three independent questions pass:

1. **Physical habitat:** Does the generated climate, relief, water, substrate,
   and topology support it?
2. **Civ7 legality:** Does the identified policy/runtime permit it on this
   terrain, biome, feature, age, and adjacency state?
3. **Gameplay intent:** Does the distribution or start create fair, legible,
   strategically useful play?

Encode reusable source-derived legality in `packages/civ7-map-policy`. Encode
Swooper-specific habitat/demand/fairness policy in the owning definition domain.
Keep engine materialization and readback in projection/realization owners.

For a placement/resource change, the expectation ledger should contain:

- habitat-regime targets;
- legality rejection/acceptance measures;
- fairness and spatial-distribution measures;
- hold guards for adjacent resources, starts, coast/river occupancy, and map
  size;
- exact live-readback comparison when the claim crosses into Civ7.

## Official Algorithm Reading

Official map scripts are valuable for intent and native constraints. When
reading them:

- identify the exact source revision and module;
- separate data lookup, candidate generation, scoring, mutation, and engine
  side effects;
- promote reusable static facts into the policy generator, not copied code;
- implement Swooper product behavior at its definition owner rather than
  mirroring an official script line for line;
- prove live compatibility at the realization owner.

## Community Research

Community docs and forum posts are hypothesis sources. They may reveal native
APIs, patch changes, or undocumented constraints, but they do not close a
product claim. Record the lead, then corroborate it against official corpus,
installed state, provider-scoped runtime evidence, current repo source, or a
bounded live proof.

## Quick Routing

| Need | First owner/surface |
| --- | --- |
| Static terrain/resource/start legality | `packages/civ7-map-policy` and its official-source generator |
| Field not captured by policy | identified official-resource corpus |
| Exact installed table row | supported observation if available, otherwise unresolved |
| Installed SQLite/save/log fact | installed-state diagnostic projection and app adapter |
| Current setup/game/map/UI native fact | public controller client |
| What action is best or lawful for the actor | public play client |
| Swooper habitat, fairness, or threshold | Swooper definition domain/metric study |
| Did Civ7 accept the generated surface | correlated installation, generation and native surface evidence |

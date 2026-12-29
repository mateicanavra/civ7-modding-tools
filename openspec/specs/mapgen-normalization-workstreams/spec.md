# MapGen Normalization Workstreams

## Purpose

Record the OpenSpec operating requirements for converting the accepted MapGen
architecture normalization packet into reviewable implementation workstreams.
## Requirements
### Requirement: Authority Freeze Precedes Migration Work

OpenSpec workstreams SHALL preserve the architecture normalization packet as
the current baseline before implementation slices modify source topology,
recipe config contracts, or stage ownership.

#### Scenario: First normalization workstream starts
- **WHEN** the first OpenSpec change for this normalization program is drafted
- **THEN** it treats Domino 0 as complete only if the packet is the single
  root-level architecture-normalization decision artifact
- **AND** source review, comparison, and debate documents remain labeled as
  source material rather than active authority

### Requirement: Product Surface And Import Policy Are Early Slices

OpenSpec workstreams SHALL sequence the flat stage-config surface and initial
scoped import policy before broad stage topology movement.

#### Scenario: D1 work starts
- **WHEN** a change touches recipe config schema, defaults, presets, Studio
  config export, or stage `public + compile` surfaces
- **THEN** the change follows the flat default shape
  `{ knobs?, [stepId]?: stepConfig }`
- **AND** it does not introduce a persisted SDK-native `advanced` wrapper

#### Scenario: Import guardrail work starts
- **WHEN** a change adds import enforcement for recipe/domain boundaries
- **THEN** it begins with the narrow recipe deep-import guard after public
  surface remediation
- **AND** it does not broad-ban legitimate internals before public surfaces
  exist

### Requirement: Ecology Topology Uses Real Stage Surfaces

OpenSpec workstreams SHALL model Ecology truth as recipe-level stages only
where the accepted packet names real input/handoff surfaces.

#### Scenario: Ecology topology change is drafted
- **WHEN** a change moves, merges, or creates Ecology stages
- **THEN** it uses `ecology-pedology`, `ecology-biomes`, and
  `ecology-features` as truth stages
- **AND** it treats `map-ecology` as projection/materialization only

### Requirement: Terrain Morphology Authorship Predeclares Ranges

Terrain morphology workstreams SHALL predeclare expected terrain bands before
changing shipped map config, morphology thresholds, or projection behavior.

#### Scenario: Earthlike terrain relief work starts
- **WHEN** a change claims Earthlike terrain relief, flatness, rough land,
  hills, mountain belts, volcanoes, cliffs, or engine elevation behavior
- **THEN** it records the terrain corpus and expected Earthlike bands before
  implementation or tuning
- **AND** it distinguishes Civ7 impassable ridge mountains from the broader
  hills/rough-land footprint
- **AND** it does not derive success ranges from current output alone

### Requirement: Terrain Relief Proof Separates Truth Projection And Readback

Terrain morphology workstreams SHALL keep Morphology truth, map projection,
Hydrology terrain mutation, and engine readback as separate proof surfaces.

#### Scenario: Terrain proof is recorded
- **WHEN** a change reports planned or final terrain shares
- **THEN** it compares planned Morphology masks with final terrain readback
- **AND** it separates volcano-stamped mountains from ridge/belt mountains
- **AND** it reports lake and navigable-river terrain mutation as Hydrology or
  engine projection evidence rather than Morphology truth

#### Scenario: Cliff or elevation success is claimed
- **WHEN** a change claims Civ7 elevation or cliff behavior
- **THEN** it includes readback after `TerrainBuilder.buildElevation()`
- **AND** it does not treat Morphology heightfields or local projection plans
  as proof of engine cliffs

### Requirement: Rough Land Needs A Dedicated Morphology Owner

Earthlike rough-land work SHALL NOT rely only on ridge foothill skirts,
volcanoes, projection fallback, or noise-only fill.

#### Scenario: Hill coverage remains below the predeclared band
- **WHEN** diagnostics show planned or final hills below the Earthlike
  rough-land band
- **THEN** the next implementation slice adds or reshapes a Morphology-owned
  operation for non-foothill hills, rolling uplands, old highlands, plateaus,
  escarpments, basin margins, or craton relief
- **AND** shipped map config changes wait until that causal surface exists or
  the change records source evidence that config is the real bottleneck

#### Scenario: Feature-family wrappers are folded
- **WHEN** feature-family stage wrappers are merged into `ecology-features`
- **THEN** the change includes output-equivalence or golden artifact checks for
  feature plans, occupancy, and final projection inputs

### Requirement: Projection Truth Corrections Follow Capability

OpenSpec workstreams SHALL add projection/materialization capability before
fail-hard parity gates.

#### Scenario: Lake truth work is drafted
- **WHEN** a change claims Hydrology deterministic lake truth
- **THEN** it first provides or cites lake stamping/readback capability
- **AND** placement migration and parity gates wait until materialization can
  prove the planned mask

#### Scenario: map-* stage audit runs
- **WHEN** a change keeps a `map-*` stage
- **THEN** the stage owns projection/materialization, effects, adapter writes,
  projection knobs, parity evidence, or handoffs through immutable domain
  products selected from their owning catalogs
- **AND** Studio grouping or internal implementation seams alone are
  insufficient justification

### Requirement: Placement Splits At Product Or Effect Contracts

OpenSpec workstreams SHALL split placement at real product/effect boundaries
and SHALL NOT manufacture fake dependency chains that only encode ordering.

#### Scenario: Placement decomposition is drafted
- **WHEN** a change splits placement
- **THEN** each promoted step names its product/effect contract, artifact or
  effect surface, verification boundary, and consumer impact
- **AND** maintenance operations remain transactional unless they gain an
  independent contract or consumer

#### Scenario: Resource reconciliation is drafted
- **WHEN** a change gates resource placement
- **THEN** it uses typed placement outcomes and typed rejection reasons
- **AND** it does not gate on naive `placed === planned` equality

#### Scenario: Discovery placement is drafted
- **WHEN** a change invokes Civ7's official discovery generator
- **THEN** Civ7 remains the selection and materialization authority
- **AND** Swooper retains attempted, placed, and rejected totals as successful
  observation evidence without inventing a discovery plan or causal artifact

### Requirement: Guardrails Encode Achieved Structure

OpenSpec workstreams SHALL enable guardrails only after the corresponding
cleanup has landed or the proposal explicitly scopes the guard to currently
passing behavior.

#### Scenario: Guardrail change is drafted
- **WHEN** a change adds G1-G9 style enforcement from the normalization packet
- **THEN** it cites the cleanup slice that makes the guard pass
- **AND** it records what the guard proves and what remains outside its proof

### Requirement: Authority Routing Change Closes Domino 0

The normalization train SHALL include an explicit authority-routing change that
proves active work enters through the accepted packet and not through source
review artifacts.

#### Scenario: Authority routing is verified
- **WHEN** implementation work for later normalization changes begins
- **THEN** the authority-routing change has verified that the packet is the
  only active root-level architecture-normalization decision artifact
- **AND** source review, comparison, and debate artifacts are labeled as
  provenance rather than normative authority

### Requirement: Source Materials Remain Audit Evidence

Authority routing SHALL preserve review and debate materials as audit evidence
while preventing them from competing with the accepted packet.

#### Scenario: A stale source artifact disagrees with the packet
- **WHEN** a source artifact under `architecture-normalization-sources/`
  disagrees with the packet
- **THEN** later OpenSpec changes follow the packet
- **AND** they cite the source artifact only as evidence or provenance

### Requirement: Flat Config Migration Owns All Persisted Consumers

The D1 config-surface change SHALL migrate all first-party persisted config
consumers to `{ knobs?, [stepId]?: stepConfig }` in the same change that
removes wrapper-only stage compiles.

#### Scenario: Wrapper-only compile is removed
- **WHEN** a standard stage deletes a `public.advanced` wrapper that only
  unwraps step config
- **THEN** first-party map configs, presets, tests, Studio config readers, and
  examples that targeted that wrapper are migrated to top-level step IDs
- **AND** no dual persisted config shape is introduced

### Requirement: Genuine Public Transforms Remain Explicit

The D1 migration SHALL preserve explicit `public + compile` stages only when
the public surface is a genuine transform rather than an `advanced` passthrough.

#### Scenario: A stage keeps public compile
- **WHEN** a standard stage keeps `public + compile`
- **THEN** the design records the public keys, internal step keys, and reason
  the transform is product-visible
- **AND** the stage is excluded from G9 wrapper-only enforcement

### Requirement: Flat Schema Feasibility Is Dispositioned

The D1 migration SHALL disposition every flat step-key schema that cannot be
derived from declared stage steps in the same slice.

#### Scenario: A flat step key remains late-validated
- **WHEN** a flat stage config key cannot be schema-derived during D1
- **THEN** the implementation records the reason and the remaining runtime
  validation gate
- **AND** tests still prove the flat persisted config behavior

### Requirement: Import Guard Follows Public Surface Remediation

The import-boundary change SHALL create or repair required public surfaces
before enabling the first recipe deep-import guard.

#### Scenario: Recipe deep-import guard is enabled
- **WHEN** the guard for `src/recipes/**` imports is enabled
- **THEN** every blocked import has a named public owner surface or an explicit
  accepted exception
- **AND** sanctioned domain surfaces are not broad-banned

### Requirement: Scoped Matrix Separates Policy From Enforcement

The import policy SHALL distinguish documented target policy from guardrails
that are actually enforceable in the current slice.

#### Scenario: Broader import policy is documented
- **WHEN** the policy names future cross-domain or internal import restrictions
- **THEN** the proposal records which restrictions are not yet enforced
- **AND** later guardrail work cites the cleanup slice that makes each
  restriction pass

### Requirement: Core Purity And Studio Contracts Are Separate From D1

Consumer/package-boundary repairs SHALL be specified separately from the D1
config-shape migration unless the only changes are direct config callsite
fallout.

#### Scenario: Pure core owns a Civ7-bound helper
- **WHEN** a helper under pure MapGen core imports adapter values or runtime
  globals
- **THEN** the consumer-boundary change moves it to an explicit runtime owner
- **AND** pure core retains only pure authoring, typing, or recipe contracts

### Requirement: Studio Contract Source Is Explicit

Studio SHALL consume recipe config schema/default contracts from an intentional
source-visible or generated-contract owner.

#### Scenario: Studio reads recipe config contracts
- **WHEN** Studio imports schema or default config for a recipe
- **THEN** the owning source or generated-contract path is documented
- **AND** generated artifacts are not treated as editable product policy

### Requirement: Catalog Cleanup Distinguishes Shared Surfaces From Drift

The morphology/catalog owner change SHALL classify broad catalogs before
moving or deleting them.

#### Scenario: A domain or recipe catalog is retained
- **WHEN** a broad catalog remains after owner cleanup
- **THEN** it is a thin barrel or an explicit shared surface
- **AND** its invariant and concrete consumers are documented

### Requirement: Milestone Tags Are Retired Before G1

Milestone-prefixed tag identifiers SHALL be renamed, retired, or explicitly
excluded before the G1 guardrail is enabled.

#### Scenario: G1 is proposed
- **WHEN** the milestone-tag guard is enabled
- **THEN** active source no longer uses milestone-prefixed tag identifiers
- **AND** any remaining occurrence is historical, archived, or explicitly
excluded

### Requirement: Lake Truth Waits For Adapter Materialization

The lake projection change SHALL provide or cite adapter lake stamping/readback
before enabling fail-hard parity for Hydrology lake intent.

#### Scenario: Lake parity is enforced
- **WHEN** a lake parity gate fails the pipeline on drift
- **THEN** adapter materialization and readback for the planned lake mask are
  already implemented and tested
- **AND** the gate compares planned truth to observed projection evidence

### Requirement: Engine Lake Generation Is Replaced By Stamping

The lake projection change SHALL stamp Hydrology lake intent through an
adapter capability instead of calling Civ7 engine lake generation from the
standard recipe.

#### Scenario: map-hydrology projects lake intent
- **WHEN** `map-hydrology/lakes` materializes lakes
- **THEN** it calls `stampLakes(...)` with `artifact:hydrology.lakePlan`
- **AND** it does not call `generateLakes(...)`
- **AND** rejected/stamped lake masks are recorded as projection evidence

### Requirement: Placement Lake Inputs Move After Lake Readback

Placement SHALL consume Hydrology lake truth only after lake intent can be
materialized and read back.

#### Scenario: Placement lake inputs are migrated
- **WHEN** placement input derivation stops consuming projection lake
  diagnostics
- **THEN** Hydrology lake intent has an adapter materialization/readback path
- **AND** the change does not split unrelated placement products

### Requirement: Ecology Topology Fold Preserves Observable Feature Products

The ecology topology change SHALL prove that folded feature-family wrappers
preserve feature plans, occupancy, and projection inputs unless the proposal
records an intentional product change.

#### Scenario: Feature-family wrappers are folded
- **WHEN** `ecology-ice`, `ecology-reefs`, `ecology-wetlands`, or
  `ecology-vegetation` logic is folded into `ecology-features`
- **THEN** output-equivalence or golden checks cover feature planning,
  occupancy cascade, and final projection inputs
- **AND** any output drift is explicitly classified as intentional or blocking

### Requirement: map-ecology Does Not Own Truth

The ecology topology change SHALL keep `map-ecology` limited to projection,
materialization, effects, diagnostics, and parity evidence.

#### Scenario: map-ecology retains a step
- **WHEN** a `map-ecology` step remains after topology normalization
- **THEN** its contract consumes upstream ecology truth artifacts
- **AND** it writes only engine-facing fields, effects, diagnostics, or
  projection evidence

### Requirement: Placement Step Promotion Requires Product Evidence

The placement contract change SHALL promote placement work into separate steps
only when each promoted step has a product or effect boundary.

#### Scenario: Placement work becomes a step
- **WHEN** a placement concern is promoted to a step
- **THEN** the step names its artifact or effect surface, verification
  boundary, and consumer impact
- **AND** the step is not justified only by helper function boundaries or
  internal ordering

### Requirement: Maintenance Work Remains Transactional Without Consumers

Maintenance placement operations SHALL remain transactional unless they gain
independent artifacts, effects, or consumers.

#### Scenario: Maintenance operation is considered for promotion
- **WHEN** terrain validation, area recalculation, restamping, water cache
  storage, or fertility recalculation is considered for a new step
- **THEN** the proposal names the independent contract or leaves the operation
  transactional

### Requirement: Resource Reconciliation Uses Typed Outcomes

Resource placement SHALL reconcile planned intent against typed projection
outcomes instead of comparing total planned and placed counts.

#### Scenario: Engine rejects a planned resource
- **WHEN** the engine does not place a planned resource
- **THEN** the reconciliation records a typed rejection reason
- **AND** the pipeline fails only if the rejection is untyped, unexplained, or
  contradicts the planned type/location contract

### Requirement: Discovery Generation Is Observed, Not Reimplemented

Discovery placement SHALL invoke Civ7's official narrative-coupled generator
after resources and starts are materialized. The successful step SHALL retain
attempted, placed, and rejected totals through typed metrics and live log
evidence.

#### Scenario: Civ7 rejects discovery attempts
- **WHEN** the official generator attempts more discoveries than the live
  narrative system accepts
- **THEN** rejected count equals attempted count minus placed count
- **AND** the observation remains evidence rather than a Swooper-authored plan,
  per-tile outcome artifact, or alternate generator

### Requirement: Guard Enablement Cites Completed Cleanup

Each normalization guard SHALL cite the cleanup change that makes the guarded
structure true before the guard is enabled.

#### Scenario: A G1-G9 guard is added
- **WHEN** a guardrail from the normalization packet is enabled
- **THEN** the guard cites the completed cleanup slice it encodes
- **AND** the guard either passes current intended source or explicitly scopes
  itself to already-passing behavior

### Requirement: Promotion Follows Evidence

OpenSpec archives and evergreen spec promotions SHALL follow implemented and
verified behavior rather than proposal-only target shape.

#### Scenario: A normalization change is archived
- **WHEN** an OpenSpec normalization change is archived
- **THEN** implementation tasks are complete
- **AND** source gates, downstream realignment, and proof records support the
  promoted requirements

### Requirement: Authority Promotion Names Superseding Records

Authority promotion SHALL identify which evergreen doc, ADR, or OpenSpec spec
supersedes each promoted packet section.

#### Scenario: A packet decision is promoted
- **WHEN** a packet decision becomes long-lived authority outside the packet
- **THEN** the promotion records the superseding file and decision scope
- **AND** the packet is updated or cross-referenced so later agents do not
  treat both records as competing authority

### Requirement: Visualization Contracts Use Owner Surfaces

Standard recipe visualization contracts SHALL live at the nearest real owner:
stage/phase-level contracts at the stage surface, and step-private helpers in
the owning step only.

#### Scenario: A visualization helper has multiple consumers
- **WHEN** a visualization category, geometry converter, or palette is consumed
  by multiple steps or by a different stage
- **THEN** the helper is exported from `stages/<stage>/viz.ts` for the owner
  stage
- **AND** consumers do not import from another stage's private `steps/**`
  paths

#### Scenario: A visualization helper is step-private
- **WHEN** a visualization helper is imported only by files in its owning step
- **THEN** it may remain under `stages/<stage>/steps/<step>/viz.ts`
- **AND** any new external consumer must first promote the helper to the owner
  stage surface

#### Scenario: A stage-level visualization surface exists
- **WHEN** a stage-level visualization contract has replaced an old private
  path
- **THEN** wrapper-only re-exports at the old step path are removed
- **AND** guardrails reject private-step visualization hubs or cross-step
  imports

### Requirement: SDK Remains Runtime-Neutral

The SDK SHALL remain safe for Node/Bun build-tool consumers and SHALL NOT own
or load Civ7 map-script execution, official runtime API, adapter, or Swooper
runtime modules from any public or private subpath.

#### Scenario: A build-tool consumer imports SDK root
- **WHEN** a package imports builders, nodes, constants, files, or `Mod` from
  `@mateicanavra/civ7-sdk`
- **THEN** that import does not transitively load `@civ7/adapter`,
  `@civ7/game-api`, or a Swooper map runtime
- **AND** it does not require Civ7 `/base-standard/...` modules to resolve

#### Scenario: A map definition is realized in Civ7
- **WHEN** a deployable map application realizes a portable map definition
- **THEN** the application owns its engine adapter, setup capture, entrypoint,
  and final-bundle compatibility
- **AND** it does not route that execution through the general mod-authoring SDK

#### Scenario: A guardrail protects the boundary
- **WHEN** normalization guardrails run
- **THEN** they reject SDK imports or exports that reintroduce map-script
  execution into `@mateicanavra/civ7-sdk`
- **AND** the qualified deployable map application remains the sole admitted
  owner of its Civ7 runtime realization

### Requirement: Studio Preset Wrappers Keep Stage Config Under Config

Built-in Studio preset wrapper files SHALL keep recipe stage configuration
under the wrapper `config` object and SHALL reject stale stage keys at the
wrapper root.

#### Scenario: A topology migration changes stage ids
- **WHEN** a built-in preset is migrated to new stage ids
- **THEN** the migrated stage keys appear under `config`
- **AND** wrapper metadata remains limited to `$schema`, `id`, `label`,
  `description`, and `config`

#### Scenario: Preset wrapper tests run
- **WHEN** tests validate a built-in Studio preset wrapper
- **THEN** the reusable preset wrapper helper rejects unknown root keys
- **AND** schema validation runs only after the wrapper boundary is valid

### Requirement: Residual Standardization Removes Compensation Paths

Follow-on normalization work SHALL remove old owner paths after the rightful
owner exists, rather than preserving aliases, fallbacks, dual ids, or
compatibility wrappers.

#### Scenario: A config or artifact owner moves
- **WHEN** a persisted config key, artifact id, or helper path moves to the
  normalized owner
- **THEN** active first-party callers, configs, docs, and tests use the new
  owner
- **AND** the old owner is not kept as an alias or fallback

### Requirement: Artifact Authority Is Domain-Module Owned

Artifacts SHALL represent immutable domain/module products. Each artifact
definition and catalog SHALL live with the direct producing domain module;
recipe steps may select, read, and publish those exact authorities, but recipe
stages SHALL NOT define artifact catalogs.

#### Scenario: A projection step publishes an immutable product
- **WHEN** map-rivers derives a stable navigable-river selection for downstream
  consumers
- **THEN** its step contract selects the product from the Hydrology hydrography
  module's artifact catalog
- **AND** the stable runtime id
  `artifact:map.rivers.projectedNavigableRivers` denotes the product lane rather
  than assigning catalog ownership to the recipe stage

#### Scenario: A projection or placement step observes current engine state
- **WHEN** the step reads current Civ7 terrain, water, biome, feature, river, or
  placement state through its declared adapter capabilities
- **THEN** that mutable state remains an invocation-local observation
- **AND** completed scalar or component evidence may flow through metrics,
  trace, or visualization facets without becoming a pipeline artifact

### Requirement: map-* Stages Do Not Plan Domain Truth

`map-*` stages SHALL consume upstream truth artifacts and immutable domain
products, project them into engine state and effects, and observe current
engine state locally. They SHALL NOT own artifact catalogs or publish mutable
engine snapshots as pipeline artifacts.

#### Scenario: A projection step needs ridge or foothill masks
- **WHEN** map-morphology stamps mountains, ridges, or foothills
- **THEN** Morphology truth stages produce the ridge/foothill intent first
- **AND** map-morphology only materializes that intent into engine terrain and
  projection evidence

### Requirement: Placement Product Effects Have Step Owners

Placement product/effect contracts SHALL be represented as explicit steps when
they own a distinct gameplay product or engine effect.

#### Scenario: Placement applies resources, starts, discoveries, or advanced starts
- **WHEN** a placement product writes engine state, publishes typed outcomes,
  or records successful engine-owned materialization
- **THEN** the product has a named step contract with its own provides/effects
- **AND** observation-only results may flow through metrics/log evidence rather
  than a fake artifact consumed only to encode ordering

### Requirement: Strategy Config Schemas Stay With Real Owners

Operation, strategy, or family-specific config schemas SHALL live with the
owning op/strategy contract or a named family invariant, while domain-root
config surfaces remain thin facades unless a shared invariant is documented.

#### Scenario: A domain-root config file contains strategy schemas
- **WHEN** the schemas are specific to separate narrative, morphology, ecology,
  hydrology, or placement concerns
- **THEN** the schemas move to the owning concern or named family owner
- **AND** the domain-root config file only aggregates or documents a concrete
  shared invariant with concrete consumers

### Requirement: Ecology Feature Scores Become Sparse Intents

Ecology feature-family planners SHALL convert continuous per-tile suitability
scores into sparse feature intents through a documented planner admission
policy while preserving feature-family-specific habitat rules.

#### Scenario: A tile has only weak positive suitability
- **WHEN** a feature score is positive but does not satisfy the owning
  feature-family admission policy
- **THEN** the planner does not emit a feature placement for that tile
- **AND** the tile remains available for later feature families according to
  the current occupancy chain

#### Scenario: Feature families share the score-to-intent category
- **WHEN** reef, wetland, vegetation, or ice planning consumes continuous
  suitability scores and occupancy snapshots
- **THEN** tests cover the shared weak-positive category rather than only one
  named feature
- **AND** each family owns a local policy instead of routing through generic
  feature-planner shared machinery
- **AND** those policies do not replace reef, wetland, vegetation, or ice
  habitat physics

#### Scenario: A planner evaluates a tile
- **WHEN** a feature-family planner evaluates a candidate tile
- **THEN** feature-family habitat eligibility is evaluated before the
  family-local admission policy
- **AND** occupancy/reservation claim and artifact publish happen after the
  admitted feature intent is selected

### Requirement: Reef Intent Planning Uses Reef-Specific Habitat Eligibility

Reef-family feature planning SHALL apply reef-specific habitat eligibility
rather than treating every shallow or temperature-suitable water tile as reef
intent.

#### Scenario: Broad water has weak reef structure
- **WHEN** water tiles have broad positive temperature/depth suitability but no
  reef-family habitat structure
- **THEN** reef planning does not emit blanket reef placements

#### Scenario: Reef-family features differ physically
- **WHEN** warm reefs, cold reefs, atolls, or lotus features are planned
- **THEN** each feature follows its named physical habitat rule
- **AND** reef-family planner admission does not erase those distinctions

#### Scenario: Atolls are evaluated
- **WHEN** `FEATURE_ATOLL` is considered for a water tile
- **THEN** the tile must satisfy isolated shallow-bank habitat rather than
  generic reef or near-coast water habitat
- **AND** atoll density is bounded by the same sparse-intent proof as other
  reef-family features

### Requirement: Wetland Intent Planning Uses Wetland-Specific Habitat Partitions

Wetland-family feature planning SHALL distinguish hydromorphic, intertidal,
cold-bog, and arid water-point habitats instead of treating broad near-river
moisture as generic wetland intent.

#### Scenario: Humid highland is near a river
- **WHEN** a land tile is moist and river-adjacent but lacks wetland habitat
  eligibility such as lowland, floodplain, waterlogged, or intertidal context
- **THEN** marsh planning does not emit a marsh intent for that tile

#### Scenario: Wetland-family features differ physically
- **WHEN** marsh, tundra bog, mangrove, oasis, or watering-hole features are
  planned
- **THEN** each feature follows its named habitat partition
- **AND** wetland-family planner admission does not erase those distinctions

#### Scenario: Wetland substrate is shared
- **WHEN** feature substrate publishes hydromorphic or well-drained eligibility
- **THEN** the field names represent physical invariants with concrete wetland
  and vegetation consumers
- **AND** feature-specific wetland rules remain in owning wet feature ops

### Requirement: Shipped Map World Balance Is Measured

The MapGen normalization workstream SHALL verify shipped map identities through
full standard-recipe world-balance stats that measure product-visible geography
rather than isolated implementation details.

#### Scenario: A shipped map config is generated

- **WHEN** a shipped map identity is run through the public standard recipe and runtime
- **THEN** the resulting stats include pre-lake land, projected water, planned
  lake tiles, wetland tiles, reef-family tiles, and feature counts
- **AND** tests assert ratios or presence properties appropriate to the map
  identity instead of exact tile counts

#### Scenario: Lakes are planned

- **WHEN** Hydrology converts routing sinks into lake intent
- **THEN** sink tiles are admitted by accumulated discharge and an explicit
  lakeiness budget
- **AND** `map-hydrology` only projects the Hydrology lake plan and records
  engine acceptance or drift

#### Scenario: Ecology feature scores become visible features

- **WHEN** reef, wetland, vegetation, or ice planners convert score layers into
  feature intents
- **THEN** the score-to-intent policy is owned by the feature-family planner
- **AND** configs may tune family-local admission policy for shipped map identity
- **AND** feature-specific habitat physics remain in the owning score op or
  strategy rather than a generic shared planner bucket

#### Scenario: Hydrology artifacts are validated

- **WHEN** Hydrology publishes climate or hydrography artifacts
- **THEN** each exact Hydrology module artifact authority owns its payload
  schema and semantic refinement, applied by generic MapGen-core machinery
- **AND** the direct module's `artifacts/index.ts` is the sole catalog while
  recipe stages define no artifact registry
- **AND** broad domain helper buckets do not become the default owner for
  unrelated artifact payload validation

#### Scenario: Engine sea-level behavior is investigated

- **WHEN** official resources expose only schema/UI sea-level artifacts without
  active map-script usage or adapter API
- **THEN** MapGen does not add a compatibility layer or dedicated sea-level
  OpenSpec change
- **AND** MapGen `seaLevel` remains morphology truth while water-fill mismatch
  remains projection/readback evidence

### Requirement: Shipped Maps Reject Visual Lake Scatter

The MapGen normalization workstream SHALL test player-visible lake shape and
projection state for shipped map identities, not only aggregate lake area.

#### Scenario: Lake area is split into isolated dots

- **WHEN** a shipped map identity is run through the public standard recipe and runtime
- **THEN** world-balance stats measure engine lake connected components,
  one-tile lake share, largest lake component size, projection mismatch, and
  water-fill drift
- **AND** the proof rejects maps where acceptable lake area is mostly isolated
  one-tile basins

#### Scenario: Lake projection is accepted by the engine

- **WHEN** Hydrology lake truth is projected by map-hydrology
- **THEN** engine-accepted lake tiles remain water in adapter readback
- **AND** rejected lake tiles stay within the shipped-map mismatch budget

#### Scenario: Current strategy selections are available

- **WHEN** a shipped map config has a named current strategy that better matches
  the map identity than an older/simple selection
- **THEN** the config selects the named strategy
- **AND** broad replacement of every `default` selection is not required because
  current advanced implementations may be registered as `default`

### Requirement: Engine Terrain Materialization Order Is Explicit

The MapGen normalization workstream SHALL encode Civ7 engine terrain materialization order in the standard recipe rather than hiding it in repair helpers or local compensation paths.

#### Scenario: Static water exists before elevation shaping

- **WHEN** the standard recipe projects gameplay terrain into the Civ7 engine
- **THEN** static morphology terrain projection runs before lake projection
- **AND** Hydrology lake projection runs before `TerrainBuilder.buildElevation()`
- **AND** engine river modeling runs after `TerrainBuilder.buildElevation()`

#### Scenario: Materialization order is guarded categorically

- **WHEN** map projection tests inspect the standard recipe
- **THEN** they assert the relative order of lake projection, elevation building, and river modeling
- **AND** the guard is not tailored to one map config or one seed

### Requirement: Ecology Vegetation Families Remain Distinct Product Outcomes

Ecology vegetation scoring and planning SHALL preserve distinct habitat
outcomes for forest, rainforest, taiga, savanna woodland, and sagebrush steppe
instead of collapsing all visible vegetation into the highest generic score.

#### Scenario: A cold forest habitat is evaluated
- **WHEN** taiga suitability is scored for cold land with enough moisture and
  biomass to support boreal cover
- **THEN** cold evidence is not counted as both required habitat and a
  duplicate penalty that erases the score
- **AND** the score can exceed the owning taiga planner admission policy

#### Scenario: A dry shrub-steppe habitat is evaluated
- **WHEN** sagebrush steppe suitability is scored for semiarid, well-drained
  land with low-to-moderate biomass
- **THEN** aridity evidence is not counted as both required habitat and a
  duplicate penalty that erases the score
- **AND** the score can exceed the owning sagebrush planner admission policy

#### Scenario: Vegetation feature intents are selected
- **WHEN** the vegetation planner evaluates forest, rainforest, taiga, savanna
  woodland, and sagebrush candidates for a tile
- **THEN** each candidate is filtered by its own owner-local admission policy
- **AND** selection remains deterministic among admitted physical candidates
- **AND** the planner does not emit fallback, quota, alias, or generic
  vegetation placements

#### Scenario: Shipped map identities are tested
- **WHEN** shipped map configs and presets run through the standard recipe
- **THEN** world-balance tests assert required vegetation-family presence and
  density bands by map identity across seeds
- **AND** aggregate vegetation counts alone are insufficient proof

### Requirement: Lake Projection Is Proven At Runtime Lifecycle Boundaries

MapGen lake projection SHALL prove that Hydrology lake intent remains visible
as Civ7 water/lake runtime state after the engine terrain lifecycle, not only
immediately after adapter terrain writes in tests.

#### Scenario: A planned lake tile is projected
- **WHEN** `map-hydrology/lakes` asks the Civ7 adapter to stamp a planned lake
  tile
- **THEN** projection diagnostics record terrain type, water state, lake state,
  area evidence, and elevation evidence where the runtime exposes them
- **AND** the diagnostic distinguishes terrain-write failure, water
  classification failure, lake classification failure, and later drying

#### Scenario: Later engine calls can rewrite terrain or water caches
- **WHEN** elevation, river modeling, validation, placement preparation, or
  cache refresh runs after lake projection
- **THEN** a final lifecycle check compares accepted lake projection against
  final runtime state
- **AND** unexpected lake drying is reported as a bounded projection failure
  rather than silently accepted

#### Scenario: Sea-level behavior is suspected
- **WHEN** official resources or runtime DB state show an active Civ7 sea-level
  setup control
- **THEN** a dedicated OpenSpec change defines how that control affects MapGen
  water projection
- **AND** this lake proof change does not bake in speculative sea-level logic

### Requirement: World Balance Proof Covers Feature Families And Map Identity

World-balance tests SHALL prove product-visible geography through standard
recipe/runtime execution across shipped map identities and representative
seeds.

#### Scenario: Vegetation exists only as an aggregate
- **WHEN** a generated map has rainforest or any vegetation but lacks required
  forest, taiga, savanna, or sagebrush outcomes for its map identity
- **THEN** world-balance tests fail with the missing family named
- **AND** aggregate vegetation presence is not sufficient proof

#### Scenario: Feature density is within broad budgets
- **WHEN** shipped configs run through the standard recipe
- **THEN** lake, wetland, reef-family, rainforest, and total vegetation metrics
  stay within broad map-identity bands
- **AND** rare required features may be asserted across N-of-M seeds instead
  of every seed

#### Scenario: Configs compile but drift from product identity
- **WHEN** shipped map configs or presets use stale strategies, invalid current
  properties, or values that contradict the map identity
- **THEN** config identity tests fail even if schema validation passes
- **AND** implementation updates configs/presets in the same workstream as
  code changes

### Requirement: Shipped Ecology Balance Has Map-Identity Minimums

World-balance proof SHALL assert the vegetation-family outcomes that define
each shipped map identity, not only aggregate vegetation coverage or broad
upper budgets.

#### Scenario: Earthlike vegetation distribution regresses
- **WHEN** Swooper Earthlike or the standard Earthlike preset runs across
  representative seeds
- **THEN** forest, rainforest, taiga, savanna woodland, and sagebrush steppe
  remain visible as distinct product outcomes
- **AND** no single vegetation family is allowed to stand in for overall
  ecology balance

#### Scenario: Non-earthlike identities have narrower expected families
- **WHEN** a shipped specialty identity such as archipelago, ring, or desert
  mountains is generated
- **THEN** tests assert the vegetation families and density bands appropriate
  to that identity
- **AND** aggregate vegetation presence alone is insufficient proof

#### Scenario: Ecology tuning preserves hydrology quality
- **WHEN** ecology config or feature-family policy is tuned
- **THEN** existing lake share, lake component, projection mismatch, and final
  lake drift assertions remain active
- **AND** ecology balancing does not weaken hydrology proof to pass

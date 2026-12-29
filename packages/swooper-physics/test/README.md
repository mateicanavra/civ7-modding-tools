# Swooper Maps Test Topology

This file defines how Swooper Maps tests are classified and placed.
Core engine, SDK, adapter, and platform behavior belongs in the package that
owns it rather than in this mod's test tree.

## Ownership Roots

- `semantics` owns the public package proofs selected by `habitat.toml`.
  Authoring tests check portable plans and emitted files. The Standard replay
  checks that a consumer receives the shipped recipe's configured behavior.
  These selections do not replace the full domain and recipe test suites.
- `domains/<domain>/*.test.ts` owns behavior that genuinely spans the domain
  aggregate or multiple modules.
- `domains/<domain>/<module>` owns algorithm, policy, and artifact behavior for
  one semantic production module. Descend further by the concern or operation
  behavior under test; generic `operations`, `runtime`, `support`, and `testing`
  cabinets are not owners.
- Artifact admission tests live under the exact module's `artifacts/`
  directory. Reusable test setup lives under the smallest common semantic
  owner's `fixtures/` directory rather than a domain-wide support cabinet.
- `recipes/swooper-physics-standard` owns concrete Standard config,
  composition, cross-stage orchestration, and whole-product behavior.
- `recipes/swooper-physics-standard/fixtures/standard-recipe.ts` is the sole
  direct Standard recipe test runner. Whole-recipe tests select a static Civ7
  map-size preset through this fixture; they do not invent product dimensions.
- `setup.ts` owns the suite-wide Civ7 preset, map seed, and game seed for tests
  where those inputs are incidental rather than part of the behavioral oracle.
- `recipes/swooper-physics-standard/metrics` owns Standard scenario capture and
  map-product metric behavior.
- `recipes/swooper-physics-standard/trace` and `viz` own the recipe's optional
  evidence emissions without turning those projections into product or SDK
  behavior tests.
- `recipes/swooper-physics-standard/stages/<stage>` owns concrete stage
  authorship and orchestration, grouped first by stage family. Step behavior
  lives under `stages/<family>/<stage>/steps`.
- `maps` owns the map catalog, map config, generated-map metadata,
  run-manifest, and file-plan behavior.
- `scripts` owns behavior of the private analysis commands under `src/tools`.
- `build` owns behavior observable only in built artifacts.

`@swooper/mapgen-metrics` owns pure count, summary, component, and target
evaluation contracts. The Standard recipe owns its scenario capture, map product
sample and cohort shapes, measurements, and concrete product targets under
`src/recipes/standard/metrics`; tests assert those shared targets rather than
hiding thresholds in incidental fixtures. One captured generation may be evaluated by
multiple targets without rerunning it.

Classify a test by its SUT and behavioral owner. Execution labels such as unit,
integration, conformance, offline, and live do not create ownership roots.
Structural and import topology belongs to Habitat, not source-string tests.
Habitat closes the generic physical shape of domain test trees; matching a test
directory to its actual production module remains semantic review until
first-class blueprint membership can prove that relationship without a
source-to-test allowlist.

Direct operation, step, artifact, and fault-mechanics tests may use a small
synthetic grid when its cardinality is the subject or fixture. Such dimensions
must be named as synthetic and never presented as a Civ7 product map size.

Map-size-independent behavior tests use `TEST_MAP_SIZE` from `test/setup.ts`,
which defaults to Civ7 Tiny. The same fixture exports deliberately distinct
`TEST_MAP_SEED` and `TEST_GAME_SEED` values so tests cannot silently conflate
map generation with game setup. `TEST_ALIVE_MAJOR_PLAYER_IDS` supplies exact
ordered identities for tests whose oracle does not exercise player composition;
tests that do exercise it must provide their own explicit identities. Switch
the broad regime with `SWOOPER_TEST_MAP_SIZE`, `SWOOPER_TEST_MAP_SEED`, and
`SWOOPER_TEST_GAME_SEED`.
Keep an explicit preset or seed only when that input participates in the oracle,
such as a cross-size matrix, seed cohort, deterministic RNG test, admission
boundary, or exact coordinate evidence.

## Test Claims

- Domain tests may exercise a stable algorithm unit directly when it has an
  independent mathematical or policy contract. Otherwise they exercise the
  public operation.
- Domain metrics and benchmarks evaluate domain outcomes across declared
  regimes or seed cohorts. They do not become recipe tests merely because a
  recipe supplies the fixture.
- Recipe, stage, and step tests own authorship and orchestration: selected
  operations, dependency chains, artifact flow, materialization, projection,
  and whole-recipe outcomes.
- A generic contract or runtime law is tested once by its owning SDK or engine.
  Concrete Swooper tests add only behavior that requires Swooper domain or
  recipe knowledge.

Tests must not freeze a complete config property inventory unless that exact
schema is the SUT. Config fixtures begin from a recipe-produced complete config
and modify only the behavior under examination.

## Admission Ownership

Authored operation execution admits typed-array constructors and declared
cardinality before strategy code runs. Artifact modules admit published values
before they enter the pipeline. Tests call those production surfaces and add
only the semantic oracle owned by the domain, stage, or recipe.

Runtime-neutral helpers come from `@swooper/mapgen-core/testing`: operation
input admission, artifact publication, declared step dependencies, and one-step
lifecycle execution. Swooper's canonical whole-recipe fixture remains local
because it owns Civ7 setup, the Standard runtime, and the shipped config.

Do not duplicate generic admission checks, inspect `x-runtime` metadata, or
pin generic admission-message formatting. Core owns those mechanics. A semantic
validator may assert a discriminating message fragment when it exposes no typed
issue code.

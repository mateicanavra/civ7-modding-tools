# Derived Tag Taxonomy

Change the tags, the matching constraints in `eslint.config.mjs`, and this
reference together. For each changed relationship, check a real consumer and a
forbidden import against the resolved Nx graph. A project must satisfy every
matching source row. One matching target tag within each row is sufficient.

Two enforcement planes — do not conflate them:

- **Project plane (Nx tags + `enforce-module-boundaries`):** rules between
  workspace projects. Tags live in resolved Nx project metadata (`project.json`
  or a package's `"nx": {"tags": [...]}` configuration).
- **Intra-project plane (GritQL / file layer):** rules inside a single project
  (domain/recipe/steps structure inside `mod-swooper-maps`, contract files,
  generated zones). Nx cannot see inside one project; these are grit/file rules
  and are listed here only as `scope:*` rule families for provenance.

## 1. Project-plane tags

| Tag | Definition | Provenance (existing rule/doc) |
|---|---|---|
| `kind:workspace` | Repo-root orchestration and proof entrypoints: owns root Nx aggregate targets and root `scripts/**`; consumes public package surfaces only | root `AGENTS.md` Tooling Defaults; Habitat `workspace-entrypoints`; Nx DAG normalization |
| `kind:app` | User-facing applications and entry surfaces (CLI included): own caller-specific transports/workflows; consume public surfaces only | `apps/*` layout; `docs/system/ARCHITECTURE.md`; Habitat `workspace-entrypoints` |
| `kind:sdk` | Runtime-neutral high-level authoring and builder APIs for mod generation; owns no Civ7 map-script execution surface | `packages/sdk/AGENTS.md`; Habitat `preserve_civ7_sdk_runtime_neutrality` |
| `kind:engine` | Pure TS engine/domain logic (no Civ7 runtime values, no engine globals) | Habitat `mapgen-core-runtime-civ7`; normalization guardrail G3 |
| `kind:mapgen-tool` | Reusable Node/Bun MapGen development capabilities over neutral engine and library contracts | `docs/projects/engine-refactor-v1/package-ownership-migration.md` |
| `kind:adapter` | Reusable runtime-free boundary contracts, static metadata, and deterministic test doubles; the private Swooper game program owns concrete engine lowering | `packages/civ7-adapter/AGENTS.md`; Habitat `require_civ7_adapter_package_topology` |
| `type:service` | Semantic operations over ready capabilities, not provider acquisition. `role:servicepackage` marks the service package; it confers no import rights. | `services/*/AGENTS.md`; Habitat `service@7` |
| `role:play` | Actor decisions and reconciliation over a supplied Controller port | `services/civ7-play/AGENTS.md` |
| `role:civ7-operations` | Admission, cancellation, operation records and reconciliation over supplied clients | `services/civ7-operations/AGENTS.md` |
| `role:mapgen-game` | Selects portable authored maps and provides separate compiler and game entry points | `packages/mapgen-game` |
| `role:mapgen-catalog` | Composes shipped map choices and deferred recipe bindings for hosts | `packages/mapgen-catalog` |
| `role:map-realization` | Binds each authored map to the same native entry and renders file plans from supplied inputs | `packages/map-realization` |
| `role:controller-binding` | Host link over an app-supplied transport | `packages/civ7-controller-link/src/index.ts` |
| `role:controller-wire` | Shared closed data and codec for the Controller and its callers | `packages/civ7-controller-wire/AGENTS.md` |
| `role:official-api` | Generated official declarations and catalog | `packages/civ7-game-api/AGENTS.md` |
| `role:local-api` | Local API server projection and caller client | `plugins/server/internal/civ7-local/src/api.ts` |
| `role:web-plugin` | Browser and worker code, not server composition | `plugins/web/app/mapgen-studio/src/index.ts` |
| `kind:library` | Pure leaf libraries: config, generated policy/API facts, metrics/viz contracts and evaluators; no domain orchestration, broadly importable | `config`, `civ7-game-api`, `civ7-map-policy`, `mapgen-metrics`, `mapgen-viz` package docs |
| `kind:plugin` | Reusable CLI/SDK helper libraries, leaf-local | `packages/plugin-files`, `packages/plugin-git`, `packages/plugin-mods`; `apps/cli/AGENTS.md` |
| `kind:cli-topic-plugin` | Independently buildable oclif topic surfaces registered by the CLI shell; own command adapters and behavior tests but no binary, startup hooks, or reusable capabilities | `plugins/cli/topics/*`; ADR-017; Habitat `cli-topic-plugin` blueprint |
| `kind:package-tool` | Package-owned, non-runtime build, generation, and currentness programs; callable through Nx targets but not imported by product source | private sibling package, e.g. `packages/civ7-map-policy-tools/project.json`; root `AGENTS.md` task ownership |
| `kind:mod` | Reusable authored mod definitions: domains, recipes, product config, and public mod contracts; deployable realization belongs to an app | `packages/swooper-physics/AGENTS.md`; `docs/system/ADR.md` (ADR-016) |
| `kind:tooling` | Repo-local dev tooling (the habitat harness itself) | new with this workstream |
| `type:resource` | Provider-neutral contract for one managed foreign capability; owns no provider selection or product semantics | `docs/projects/civ7-capability-realization/KIND-LAW-MATRIX.md`; shared Habitat `resource@1` |
| `type:provider` | One concrete acquire/use/release realization of its matching resource contract | `docs/projects/civ7-capability-realization/KIND-LAW-MATRIX.md`; shared Habitat `provider@1` |
| `runtime:civ7-v8` | Orthogonal whole-project admission to Civ7's embedded V8. Every workspace dependency repeats the tag; runtime npm imports are admitted by an exact positive set; qualified Civ7 law closes source forms Nx cannot classify. Mixed host/isolate projects split. | `docs/projects/civ7-capability-realization/SYSTEM-MODEL.md`; `WORKSTREAM.md` Container 1 |

### Game access and projection

The daemon and CLI app select providers and bind the host Controller link.
Only the Controller mod realizes the in-game service. Play consumes the
supplied Controller port and wire values, not the link or the in-game service.
Civ 7 Operations owns writes through Play. The authenticated Local API binds one
Play reader for `control.reportedSeeds`. For each explicit read the daemon verifies
the local player and checks the connected game before and after `map.summary`.
Both settings come from the same observation. They cannot establish which inputs
generated the map. The Local API has no Controller binding. Browser and CLI consumers use
`@civ7/local-api/client`. A CLI topic may declare a resource requirement, not
select or acquire its provider.

Nx checks project edges and resolved npm imports. It cannot distinguish two
exports of one workspace project, type-only from runtime use, or Node built-ins
from unresolved imports. The public export, source and runtime checks must
establish those claims separately. See
[proof ownership](../../../.habitat/AUTHORITY-TOOL-SEPARATION.md).

For `runtime:civ7-v8`, the npm ceiling is `@habitat-ai/sdk/service/schema`,
`@orpc/contract`, `@orpc/server`, `typebox` and `typebox/value`. The wire admits
only the two TypeBox entries. The official API admits none. Generated
declarations may reference official virtual modules and the Solid declaration
entries. The Controller can reference the type from
`/core/ui/context-manager/context-manager.js`; its mod imports the runtime
value. These virtual modules are not workspace projects.

### Habitat internal boundary tags

These historical constraints apply only to the former in-repo Habitat
implementation. Civ7 consumes the published Habitat CLI. Its internals are not
projects in the Civ7 graph.

| Tag | Definition |
|---|---|
| `habitat:cli` | Thin command surface and bin-facing command classes. CLI code calls the Habitat service; it does not own domain execution. |
| `habitat:service` | Effect/oRPC service contracts, implementers, routers, and owned modules for checking, fixing, classifying, verifying, graph routing, hooks, and scaffolding. |
| `habitat:runtime` | Effect resources/providers and runtime composition for config, typed errors, filesystem/time/cache, command execution, and delegated vendor tools such as Grit, Biome, Nx, Git, Graphite, and reporters. |
| `layer:service-entry` | Public caller entry for a service package or command surface. |
| `layer:service-shell` | Root service contract, Effect-oRPC implementer, root router composition, and initial context. |
| `layer:service-model` | Service-wide DTOs, read models, facts, and policies intentionally shared by modules. |
| `layer:service-module` | One named service module with its contract, module implementer, router, local model, local policy, and local middleware. |
| `layer:resource-provider` | Resource/provider implementation and runtime layer composition for delegated tools and host capabilities. |

## 2. Per-project assignment

| Project | Path | Tags |
|---|---|---|
| civ7-workspace | `.` | `kind:tooling` |
| resource-civ7-tuner | `resources/civ7-tuner` | `type:resource`, `resource:civ7-tuner` |
| provider-civ7-tuner-local-socket | `resources/civ7-tuner/providers/local-socket` | `type:provider`, `resource:civ7-tuner`, `provider:local-socket` |
| resource-window-capture | `resources/window-capture` | `type:resource`, `resource:window-capture` |
| provider-window-capture-macos-screencapturekit | `resources/window-capture/providers/macos-screencapturekit` | `type:provider`, `resource:window-capture`, `provider:macos-screencapturekit` |
| civ7-atlas | `apps/civ7-atlas` | `kind:app` |
| civ7-cli | `apps/cli` | `kind:app` |
| civ7-daemon | `apps/civ7-daemon` | `kind:app` |
| civ7-controller-mod | `apps/civ7-controller-mod` | `kind:app` |
| cli-data | `plugins/cli/topics/data` | `kind:cli-topic-plugin` |
| cli-docs | `plugins/cli/topics/docs` | `kind:cli-topic-plugin` |
| cli-game | `plugins/cli/topics/game` | `kind:cli-topic-plugin` |
| cli-git-mod | `plugins/cli/topics/git-mod` | `kind:cli-topic-plugin` |
| cli-mapgen | `plugins/cli/topics/mapgen` | `kind:cli-topic-plugin` |
| civ7-docs | `apps/docs-authoring` | `kind:app` |
| civ7-playground | `apps/playground` | `kind:app` |
| mapgen-studio | `apps/mapgen-studio` | `kind:app` |
| civ7-api-materializer | `apps/civ7-api-materializer` | `kind:app` |
| civ7-game-api | `packages/civ7-game-api` | `kind:library`, `role:official-api`, `runtime:civ7-v8` |
| civ7-sdk | `packages/sdk` | `kind:sdk` |
| mapgen-cartography | `packages/mapgen-cartography` | `kind:library` |
| mapgen-game | `packages/mapgen-game` | `role:mapgen-game` |
| orison-heartlands | `packages/orison-heartlands` | `kind:mod` |
| mapgen-catalog | `packages/mapgen-catalog` | `role:mapgen-catalog` |
| orison-heartlands-mod | `apps/orison-heartlands-mod` | `kind:app` |
| mapgen-core | `packages/mapgen-core` | `kind:engine` |
| mapgen-diagnostics | `packages/mapgen-diagnostics` | `kind:mapgen-tool` |
| mapgen-metrics | `packages/mapgen-metrics` | `kind:library` |
| civ7-adapter | `packages/civ7-adapter` | `kind:adapter` |
| civ7-controller | `services/civ7-controller` | `type:service`, `role:servicepackage`, `runtime:civ7-v8` |
| civ7-controller-wire | `packages/civ7-controller-wire` | `role:controller-wire`, `runtime:civ7-v8` |
| civ7-controller-link | `packages/civ7-controller-link` | `role:controller-binding` |
| civ7-play | `services/civ7-play` | `type:service`, `role:servicepackage`, `role:play` |
| civ7-operations | `services/civ7-operations` | `type:service`, `role:servicepackage`, `role:civ7-operations` |
| civ7-local-api | `plugins/server/internal/civ7-local` | `role:local-api` |
| web-civ7-atlas | `plugins/web/app/civ7-atlas` | `role:web-plugin` |
| web-mapgen-studio | `plugins/web/app/mapgen-studio` | `role:web-plugin` |
| mapgen-config | `packages/mapgen-config` | `kind:library` |
| studio-run-workspace | `packages/studio-run-workspace` | `kind:library` |
| mapgen-studio-ui | `packages/mapgen-studio-ui` | `kind:library` |
| civ7-config | `packages/config` | `kind:library` |
| civ7-map-policy | `packages/civ7-map-policy` | `kind:library` |
| civ7-map-policy-tools | `packages/civ7-map-policy-tools` | `kind:package-tool` |
| mapgen-viz | `packages/mapgen-viz` | `kind:library` |
| plugin-files | `packages/plugin-files` | `kind:plugin` |
| plugin-git | `packages/plugin-git` | `kind:plugin` |
| civ7-mod-format | `packages/civ7-mod-format` | `kind:library` |
| civ7-mod-install | `packages/civ7-mod-install` | `kind:library` |
| plugin-graph | `packages/civ7-xml-graph` | `kind:library` |
| plugin-mods | `packages/plugin-mods` | `kind:plugin` |
| map-realization | `packages/map-realization` | `role:map-realization` |
| swooper-physics | `packages/swooper-physics` | `kind:mod` |
| swooper-physics-mod | `apps/swooper-physics-map-mod` | `kind:app` |
| mod-dacia | `apps/dacia-civ-mod` | `kind:app` |
| habitat | `scripts/habitat` | `type:tool`, `role:architecture-policy` |

## 3. Dependency constraints (project plane)

Encodes current enforcement generalized to tags. Current proof compares this
table against workspace manifests, resolved Nx project metadata, the quarantined
ESLint boundary config, and the resolved Nx project graph. File-level debts such
as adapter-boundary allowlists are outside this project-plane taxonomy and stay
owned by their Grit/file-layer rules.

| sourceTag | onlyDependOnLibsWithTags | Generalizes |
|---|---|---|
| `kind:workspace` | `kind:sdk`, `kind:engine`, `kind:mapgen-tool`, `kind:adapter`, `kind:library`, `kind:plugin`, `kind:mod`, `kind:tooling`, `type:provider`, `type:resource` | orchestration uses public packages, not apps |
| `kind:library` | `kind:library` | leaf purity (types/config/policy/viz import nothing higher) |
| `runtime:civ7-v8` | `runtime:civ7-v8` | workspace dependencies stay in the isolate; npm admission is further constrained by role |
| `role:official-api` | none | generated official API is a leaf |
| `role:controller-wire` | none | codec stays independent of both endpoints |
| `role:mapgen-game` | `kind:engine`, `kind:adapter`, `kind:library` | Game registration depends on engine contracts, adapter operations and neutral facts. The authored map supplies product choices. |
| `role:map-realization` | `role:mapgen-game`, `kind:mod`, `kind:engine`, `kind:adapter`, `kind:library`, `kind:plugin` | The renderer uses public map definitions, engine, adapter contracts, policy and file-plan types. Its build and game script use the shared compiler, hooks and adapter. |
| `role:controller-binding` | `role:controller-wire` | host transport is supplied, not acquired |
| `kind:adapter` | `kind:library` | reusable adapter contracts and test doubles depend only on leaf policy/value libraries; the qualified game program owns concrete engine lowering |
| `kind:engine` | `kind:adapter`, `kind:library` | core purity: mapgen-core sees adapter *types* only, never runtime values (`mapgen-core-runtime-civ7`, G3) |
| `kind:mapgen-tool` | `kind:engine`, `kind:library` | neutral execution and projection stay independent of live game access |
| `kind:plugin` | `kind:plugin`, `kind:library` | plugins stay leaf-local (`cli/AGENTS.md`) |
| `kind:cli-topic-plugin` | `kind:sdk`, `kind:engine`, `kind:mapgen-tool`, `kind:adapter`, `kind:library`, `kind:plugin`, `role:play`, `role:local-api`, `type:resource`, `kind:mod` | topics project public clients and declare resource requirements; they cannot import providers, the shell or other topics |
| `kind:package-tool` | `kind:library`, `kind:plugin` | package build/generation programs consume only leaf contracts and reusable CLI/file helpers; no source kind may import package tools |
| `kind:sdk` | `kind:library`, `kind:plugin` | SDK composes runtime-neutral authoring capabilities only; map-script execution is categorically app-owned (G11) |
| `type:service` | `kind:library`, `role:controller-wire`, `role:play` | services consume ready capabilities, never provider or Tuner packages |
| `role:play` | `role:controller-wire` | Play depends on wire evidence, not a host transport or native implementation |
| `role:civ7-operations` | `kind:library`, `role:play` | operation policy uses Play and portable values |
| `role:local-api` | `kind:library`, `kind:engine`, `role:civ7-operations`, `role:play` | Operations owns all writes. The authenticated Local API uses one Play reader for the current game's reported seeds. The daemon authority tests reject direct Play writes and additional readers. |
| `role:web-plugin` | `kind:library`, `kind:engine`, `kind:adapter`, `kind:mod`, `role:local-api` | browser uses definitions and clients; no services, bindings, providers, Habitat server plugins, Habitat runtime or oRPC server/Effect imports |
| `kind:mod` | `kind:sdk`, `kind:engine`, `kind:mapgen-tool`, `kind:adapter`, `kind:library`, `kind:plugin` | authored definitions do not bind live game access |
| `kind:app` | `kind:sdk`, `kind:engine`, `kind:mapgen-tool`, `kind:adapter`, `kind:library`, `kind:plugin`, `kind:cli-topic-plugin`, `role:controller-binding`, `role:controller-wire`, `role:local-api`, `role:web-plugin`, `type:service`, `kind:mod`, `kind:tooling`, `type:provider`, `type:resource` | apps own provider selection, scoped acquisition, service binding and mounting; never import another app |
| `type:resource` | `kind:library` | resource contracts may reuse product-free value types but never import providers, services, projections, or apps |
| `type:provider` | `type:resource`, `kind:library` | providers implement their matching resource contract and may reuse product-free packages, but never import service or app policy |
| `kind:tooling` | `kind:tooling`, `kind:library` | harness stays out of product graph |
| `habitat:runtime` | `habitat:runtime`, `habitat:service` | runtime owns resource/provider integration and may consume service-owned structural facts needed to translate Habitat requests into vendor calls |
| `habitat:service` | `habitat:runtime`, `habitat:service` | service modules own Habitat logic and consume runtime resources/providers |
| `habitat:cli` | `habitat:runtime`, `habitat:service`, `habitat:cli` | CLI commands parse user flags, acquire runtime-backed service context, and call service routers while keeping command output at the edge |
| `layer:service-entry` | `layer:service-shell`, `layer:service-entry` | public service/CLI entry code may call the service shell but not service module internals directly |
| `layer:service-shell` | `habitat:runtime`, `layer:service-model`, `layer:service-module`, `layer:resource-provider` | root service composition owns contract/implementer/router assembly over modules, shared service model, and the Effect/oRPC managed runtime |
| `layer:service-module` | `layer:service-shell`, `layer:service-model`, `layer:resource-provider` | modules use the service implementer seam, shared service model, and runtime resources; module-local `model/` trees stay inside their owning module project, while sibling module imports are red because `layer:service-module` cannot depend on `layer:service-module` |
| `layer:service-model` | `layer:service-model`, `layer:resource-provider` | service-wide facts, DTOs, and read models may reuse resource contracts but do not import module internals |
| `layer:resource-provider` | `layer:resource-provider`, `layer:service-model` | runtime providers may consume shared service model facts but must not import service module internals |

The catalog consumes authored maps, public Core and game contracts, libraries
and headless adapter support. The CLI topics, web plugins and apps consume
the catalog. No map imports a sibling map or the catalog, and the game
runtime never needs the list of other products to run the selected one.

The daemon, map release apps and Controller assembly use the shared renderer.
Each map release stages its own catalog. In the Controller app, only
`src/build.ts` may import the renderer. It stages the UI and registered
starter map together. For each draft the daemon replaces only
`maps/studio-run.js`. These producers remain independent and never execute
the game program on the host. The generated official declarations retain
their type-only module references.

Map definitions use the portable contract of `role:mapgen-game`. The
renderer compiles the shared game loader with the selected definition.
Only the adapter, loader and official bindings in `mapgen-game` resolve
official map modules. Studio's editor consumes only the metadata entry.
Its worker and the CLI supply the headless adapter to the selected recipe.

The same constraints apply to test imports and production imports. A
dependency's classification in `package.json` does not grant import rights.
The import boundary has no baseline exceptions.

## 4. `scope:*` rule families (intra-project plane — grit/file-layer owned)

Not Nx tags. These name rule families inside `mod-swooper-maps` (and
mapgen-core) for provenance and grit-pattern grouping:

| Family | Rules | Provenance |
|---|---|---|
| `scope:domain-surface` | recipes import domain only via `@mapgen/domain/<d>`, `/ops`, `/config.js`; step contracts only the entrypoint; no deep ops/rules/strategies imports; no domain-root `export *` facades | Habitat Grit catalog, `grit-contract-export-all`, guardrails full profile |
| `scope:runtime-purity` | steps/strategies: no TypeBox runtime (`Value.*`, `TypeCompiler`), no `runValidated`, no helper redeclarations, no config merges (`?? {}`, `Value.Default(`) | eslint blocks; guardrails full profile |
| `scope:stage-isolation` | no sibling-stage step imports (G5); no milestone-prefixed recipe IDs (G1); stage-order doc sync (G6) | Habitat `grit-sibling-stage-step-imports` and `normalization-guardrails` |
| `scope:rng-authority` | no engine RNG / official generators in authored generation | Habitat `rng-authority-static` command-check plus runtime `standard-rng-authority.test.ts` |
| `scope:generated-zone` | generated paths are regenerate-only | root `AGENTS.md` promise (new enforcement, slice H5) |

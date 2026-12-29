# Civ VII on Habitat: file-level migration design

**Destination, not deployment evidence.** Use `cb93c27fa` as the last
comparison before managed Tuner. The historical baseline is `a1418d209`.
The [standing owners](../../process/STEWARDS.md) own design, replacement and
verification within their domains. Architecture works ahead of changes
with those owners. When a game update or a supported Habitat primitive
changes a boundary, trace a real caller through success and interruption.
Update the runtime, responsibility and file views together. Platform
owns supported construction; the director decides cross-domain tradeoffs
and accepts integrated workflows. Architecture is not an approval step.

Start with the [sequence and architecture views](habitat-architecture.md).
Use the [source review](pre-migration-reconciliation.md#recovered-source-review)
to distinguish recovered behavior from proposals, and the
[qualification record](workspace-qualification.md) for executable evidence.

## Decision

**Build the destination directly.** Remove the competing owners on the
integration stack. Keep their Git revision as evidence, not a compatibility
path. Repair the intended workflows at their new owners. Compare a real
consumer and its observable effects, not just exported names or old tests.
Admit a stack to main only when the affected workflows work together.
Release independent improvements separately. Do not ship an intermediate
branch that breaks a caller.

| Outcome | Responsible owner and consumer | Acceptance at the destination |
| --- | --- | --- |
| Offline map preview | MapGen supplies the headless adapter. Studio and CLI consume it. | A real worker and CLI dump change and restore the two river layers. Neither imports test instrumentation. Neither result proves native equivalence. |
| Save and shared operations | Map Operations owns admission and receipts. The Local API projects them to Studio and CLI. | A lost response and reconnect cannot cause a second write. A competing writer cannot enter during cleanup. |
| Native player actions | Live Control supplies observations and conditional sends. Play owns intent. CLI and the daemon consume them. | Distinguish check from send. No cross-boot credit, fabricated readback, UI automation fallback or replay. |
| Managed hosts | CLI owns the five topic projections. Studio owns web and worker. Platform verifies the selected graphs. | Built callers use the actual selected owners. No Effect 3, patched integration, direct-control, Control, Studio Server or standalone Studio contract remains. |

Use Effect 4 only. Removed checks need a named replacement or evidence
that the behavior itself was rejected. Restore the previous tree as a unit
if needed. Never restore a second execution path within a running host.

Use [the system model](SYSTEM-MODEL.md), [source reconciliation](SOURCE-RECONCILIATION.md)
and [public dispositions](PUBLIC-SURFACE-DISPOSITION.md) for intent.
[CORPUS](CORPUS.md) is an older inventory, **not** a set of move commands.
Keep the [prior discovery](habitat-migration-discovery.md) and
[native review](habitat-native-review.md) as evidence, including failed
experiments. The following paths are repository-relative.
The candidate uses `services/civ7-operations` in place of `services/mapgen-runs`.
Verify both consumers and all four required checks. Braces expand to
named files. New paths are Civ proposals unless explicitly attributed to a
generator. Preserve unmentioned files in place. No deletion follows just
because a target is named.

Start with the [runtime, system and workspace diagrams](habitat-architecture.md).
One Civ 7 daemon hosts the Civ 7 Local API for Studio and CLI. The
Civ 7 Operations service authorizes shared operations. The Controller service
runs in the game. [Native execution findings](native-execution.md) refine
the August model on probing, Explore and asynchronous work. These proposals
supersede the Studio-specific host and blanket preflight in earlier plans.

## Workspace | Platform and Testing Design

See [the qualification record](workspace-qualification.md) for the isolated
toolchain stack, checks already run and the remaining product and release gates.

**Session 05.** Use Node 26.15.1, Bun 1.5.0 and native Nx 24.2.1.
Use the [published Habitat 0.38.0 pair](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52397551560)
for integration. The [paired 0.37.1 builds](workspace-qualification.md#shipping-boundaries-and-the-paired-upgrade)
are comparison inputs only. Shipping at `7d0926f96` uses the 0.37.0 CLI
and has no Habitat service descriptors. The replacement has three.
Follow the [integration order](migration-resumption.md#integration-order).
Verify both registry archives, the frozen lock and the installed copies.
Keep TypeScript 6.0.3. The CLI now requires the compiler as a peer;
remove the temporary discovery override when both packages move together.
Use a repeated checks-only preview on the replacement, not full init.
The [checks contract](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.37.0/apps/habitat/README.md#check-production-project-locations)
covers production placement as well as scheduled work.

**Upgrade the two consumers separately.** For Node 26 adoption
([HAB-253](https://linear.app/mateic/issue/HAB-253)), use a paired
published CLI and SDK. Do not override an engine range.

- On shipping main, keep the native Nx plugin and compare the exact
  owner, instance, rule and execution results against the independent
  baseline. A passing owner check does not prove correct placement.
  Report placement findings separately.
- On the replacement branch, keep the reviewed policy, placement
  verifier and product checks. Confirm that every service, plugin and
  application resolves the same SDK as the CLI. Preserve the Effect 4
  graph. Do not copy rules for retired packages onto these owners.

For both, test the shell and child processes, install frozen, compare
the actual task graphs and run the ordinary checks and local CI. Lose a
required check deliberately, prove the loss is detected, then restore it.
If a resource build emits a nested provider's code, include the provider
sources in the build's inputs. Nx assigns them to a different project.
Change only the provider, compare warm output with a fresh compile, and
check that the sibling still hits. Do not add a reverse project dependency.

| Surface | Owner and proof |
| --- | --- |
| Toolchain | Review `package.json`, participating manifests, `.nvmrc`, `.bun-version`, CI and publish inputs. Regenerate `bun.lock`; install frozen. Expect one Effect 4, no patched Effect 3 bridge. |
| Shared checks | Keep Habitat's generated `scripts/habitat/{check.mjs,project.json}` and root check and CI modes. Require a workspace confirmation, not merely a zero Nx exit. Do not launch a nested scheduler. |
| Source rules | Compare the original 16 owners, 10 shared applications and 96 local rules by identity, not count. Keep qualified Civ overlays. Verify the Tuner and window-capture providers as separate owners. A private application declaration is not a substitute for an exported package or selected web plugin. |
| Boundaries | Preserve `requireBoundaryGraph` in `eslint.config.mjs` and exclude generated artifacts precisely. An authored source under a mod must still be evaluated. |
| Local requirements | Keep explicit edges in `nx.json` and each owner. Require hygiene, privacy, dead code, docs, API and adapter contracts, materializer, Map Policy and `packages/civ7-map-policy-tools`, Swooper and its realization. Check the built Studio worker and UI artifacts through their owning projects. |
| Independent approval | Check `scripts/habitat/required-policy.json` against an approval prepared outside the candidate. Use the [0.38.0 release caller](https://github.com/rawr-ai/rawr-hq-template/blob/2747acd71efaa5b20e13a33c043d23784e0fd05a/apps/habitat/test/fixtures/required-policy.mjs) on a clean revision for uncached CI. This is local evidence, not hosted enforcement. Keep pre-push on ordinary check, hosted CI disabled and the Stop hook absent. |

**Control tests.** Remove a required edge and then its task. Both must fail
against the retained requirement. If the candidate also deletes the
requirement, the protected comparison must still fail before running Nx.
The candidate cannot approve its own omissions. Check restored files and
the original task after repair.

At `02ffdfc00`, seeded TS and TSX attribution violations exposed unevaluated
sources. The later `cc02ebb58` retired the single-implementation rules.
Test the real producer, installer and reconciliation outcomes instead.
For current Grit rules require evaluated passes, a warm refusal on changed
source and successful repair without changing the selector.

In `packages/swooper-physics/src/recipes/standard/recipe.ts`, an
import from the Tuner resource must fail while the valid Standard self-import
passes. Test a missing graph, a missing UI artifact and a warmed docs cache
with only a referenced source changed. Compare actual task execution against
independently expected checks. Restore the original pins, lock, patches,
configs, hook and workflow together, reinstall frozen and repeat baseline
controls. A known old failure is not a candidate pass.

## Native access | Game Knowledge, Live Control and Delivery

Keep `apps/civ7-api-materializer/src/{snapshot,materialize,projection-receipt}.ts`
as producers. Regenerate `packages/civ7-game-api/src/{provenance.ts,app-ui-shell.d.ts,app-ui-game.d.ts,map-script.d.ts}`
from the pinned corpus; retain `packages/civ7-map-policy/src/index.ts` as the
policy entry. Shipping [#2395](https://github.com/mateicanavra/civ7-modding-tools/pull/2395)
includes the 1.5.1.38 source (`9cca6c652`) and both projections. The
control still pins 1.5.0.43 (`9f6b93e12`). Preserve that baseline for
comparison. Integrate the producers, generated outputs and gitlink as a unit;
check provenance against the same source before relying on a declaration.
Recheck affected symbols in the actual ruleset and realm;
a matching private method is not a public API.

**Generating native signatures.** Start with the
[terrain read](native-execution.md#terrain-read-across-two-realms)
independently of offline map integration. Keep the existing package and
realm entries. The retired `@civ7/types` combined handwritten globals,
module declarations and generated river values. Do not restore that
[ambient surface](SOURCE-RECONCILIATION.md). Map policy tools separately
derive reusable rules for `@civ7/map-policy` from pinned data and reviewed
evidence. The daemon's internal oRPC Local API projects shared operations.
Civ 7 Operations owns their authorization and execution. This work needs
no additional service, resource or plugin.

1. **Game Knowledge** extends the materializer's source analysis and
   projection receipt first. Record the build, source span, receiver,
   ordered arguments, result use and evidence for each realm. Regenerate
   twice from the pin and compare inventories. Swap two arguments and
   require the inventory to show the change even when the declaration
   stays identical. Keep ambiguous calls unverified. This step needs
   no new public export.
2. **MapGen and Live Control** qualify their uses independently. For a
   verified signature, Game Knowledge generates a type only in the matching
   realm entry. Test that an isolated consumer in an unverified realm
   cannot use it. If the binding evidence changes, recheck the affected
   claim before emitting it again. Keep `Civ7GameplayMap` and
   `Civ7TerrainBuilder` local wherever proof is missing.
3. **Each consumer** adopts only the verified members it uses. Preserve
   headless preview and the release adapter's readback checks. For
   Controller, retain receiver and visibility checks in
   `game/model/policy/{native,map-grid}.ts` and challenge them in
   `apps/civ7-controller-mod/test/runtime/realm.test.ts` by changing sight
   during method lookup. Fixtures prove refusal behavior. Native availability
   still requires independent evidence in the intended build and realm.

**Service shape.** Select [service v8](https://github.com/rawr-ai/rawr-hq-template/tree/2747acd71efaa5b20e13a33c043d23784e0fd05a/.habitat/blueprints/service/versions/8)
in `services/{civ7-controller,civ7-play,civ7-operations}/habitat.toml`.
Move the [client surfaces and consumers](#service-and-caller-contracts)
together. Updating the CLI alone leaves each existing v7 selection intact.
Recheck generated layout, version and policy independently. Each root has
`AGENTS.md`, `habitat.toml`, `package.json`, `project.json`, `tsconfig{,.build}.json`,
public `src/client.ts` and private `src/service/{base,contract,impl,router}.ts`.
Below, `module/operation` means
`src/service/modules/<module>/{contract,router}/<operation>.ts` plus that
module's `AGENTS.md`, `contract/index.ts`, `module.ts` and `router.ts`.
Keep the router private. Do not invent a shared client factory.

Controller's `createClient({ deps })` takes ready dependencies in the game.
Play and Operations also expose sealed definitions from `src/client.ts`.
The host passes the same `makePlay` result into `makeCiv7Operations`.
The CLI topic or server plugin consumes a managed binding, not a second
instance. A test of this path must exercise the real composed graph.

1. **Game.** Start with Controller `instance/ping`, returning protocol,
   realm, boot and lifecycle evidence correlated to this request. Verify
   the running game build and loaded artifact revision independently of
   the protocol version and the files installed on disk.
   In the mod application projection under
   `apps/civ7-controller-mod/src/`,
   register two entries, install one bootstrap per realm and accept only
   admitted operations. Construct the local client **inside** that realm.
   Expose one versioned entry on the realm global. It validates the
   envelope and invokes that client; it does not publish the mutable
   client, private router or arbitrary method lookup to Tuner.
   No HTTP, public raw evaluator or second router.
2. **Build.** `apps/civ7-controller-mod/src/build.ts` emits
   `dist/mod/{civ7-controller.modinfo,ui/shell.js,ui/game.js}` under the app.
   Model UI script registration from game manifests in the Civ-owned
   renderer, not the community SDK's action list. The app's
   `test/runtime/realm.test.ts` exercises emitted scripts with synthetic
   globals. Mod Authoring checks the emitted manifest independently:
   resolve each group's criterion to `AlwaysMet`, require exactly one
   matching `UIScripts` entry per realm and verify the files and imports.
   A conditional, swapped or import-only entry can leave both bundles
   runnable in isolation yet prevent startup in the intended realm.
   Still qualify the real globals, installed tree, loader and
   answering revision separately. No deployment or live proof follows
   from the offline test.
   The installed `Base/modules/core/core.modinfo` uses `UIScripts` in separate
   shell and game action groups. The current SDK action list lacks this
   registration. Reject swapped scopes and missing script targets; an
   `ImportFiles` entry is not proof of UI startup. The [mod build](habitat-architecture.md#game-mods)
   exists on the candidate. The remaining question is installed activation,
   not whether to create the build project.
3. **Host.** Keep `resources/civ7-tuner/contract.ts` and
   `providers/local-socket/{index,session,protocol,socket,config}.ts` under
   that resource. Replace `packages/civ7-direct-control/src/session/` mechanics
   only after matching lazy acquisition, leases, reset, raw output and release.
   Use the epoch on the command result, never a subsequent status read.
   [Loopback evidence](habitat-native-review.md) covers interruption,
   reset and lost replies. Game identity remains the host's responsibility. Keep window capture separate at
   `resources/window-capture/{contract.ts,providers/macos-screencapturekit/index.ts}`.
4. **Crossing.** `packages/civ7-controller-wire` owns a closed versioned
   request and reply codec shared by the mod and host. This is the protocol
   over Tuner, not a second service contract. Do not ship the game router
   into the host. The two hosts use `packages/civ7-controller-link` to
   project typed operations over a supplied executor. This code has no
   acquisition, policy, registry or lifetime. Only the daemon supplies
   contested sends. The controller's local client stays in the game.

**Why the projection is necessary.** On 0.36.0 both forms of the v7
service contract re-export retained or loaded the handler in all eight
Node/Bun build variants. The host does not need the aggregate. Adding an
internal operation must not publish it over the wire. Service v8 keeps
the aggregate private; the separate allowlist still controls exposure.
[HAB-247](https://linear.app/mateic/issue/HAB-247) needs no new platform API.
Test both the emitted bundle and the resolved runtime imports.

**Managed composition.** The plugin declares `useService(operations)`.
Civ 7 Operations declares `serviceDep(play)`. The app supplies a cold projection
to Play's service definition over a ready `resourceDep`. Only the typed
capability reaches player policy. No second router, supplemental bind,
service override or Controller resource is required.

A loopback with the published SDK, real socket provider and a separate
process running the realm-local oRPC client qualified this construction.
A replaced boot produced zero native reads. Malformed and miscorrelated
replies did not count. Losing a reply did not retry. The simulated peer
cannot establish how Civ VII loads the mod or returns a promise.

**Cancellation test.** Hold a reply after dispatch and disconnect the first
caller. A second writer must be refused until settlement. An ordinary
finalizer alone released admission too early in this test. Make the bounded
send through settlement interruption-safe; keep cancellation before
dispatch responsive. A stop deadline can elapse during drain. Close each
acquired connection once, after its last possible use. Persist uncertainty
if the outcome cannot be known.

### Managed Tuner: first consumer

**Outcome.** An offline CLI command or Studio preview uses no game socket.
Callers in one runtime that select the same binding share one logical
session. A host stop permanently releases the session, even if
another caller kept the value.

**Authority.** [Live Controller Access](PRODUCT-AUTHORITY.md#live-controller-access)
and its [outcomes](OUTCOME-MODEL.md#live-controller-access) govern the
[internal handoff](ACTOR-ROLE-OUTCOME-MODEL.md#internal-handoff-reach-a-controller-instance).
Use [the host path](TOPOLOGY.md#host-invocation) and
[service boundaries](SYSTEM-MODEL.md#service-shape).

| Owner | Change | Proof |
| --- | --- | --- |
| Tuner | Keep the provider-neutral contract. Declare the same resource in `resources/civ7-tuner/runtime.ts` and export `./runtime`. | Both provider and caller resolve one descriptor and one Effect 4 runtime. No acquisition by importing it. |
| Local socket | In `providers/local-socket/index.ts` select a disconnected session for managed acquisition. Share the existing implementation, not a singleton. | No connection during acquisition, inspection or unused shutdown. Concurrent first reads open one connection. Reconnect after reset, never after release. |
| Host | The selected profile names the provider. Dispose it through the application. | Real managed acquisition and finalization; no additional scope or separate Controller resource. |

The allowed changes include the Tuner manifest, descriptor, TypeScript
inputs and execution tests, resolved dependencies, required policy and the
consumer guidance for the released SDK. Leave the existing explicit
acquisition eager. Align the SDK and Effect 4.2.2 at Tuner, not in a
root override. The other resource keeps its existing catalog. Include
the provider test directly in its check and required policy. At
`cb93c27fa`, only CI scheduled that test. Disconnect it, require the
verifier to fail and restore it. Do not move the CLI, game, worker, window
capture or operation registry here. The provider cannot identify a game
boot, authorize a player action or retry a command.

Stop if the published resource and provider shapes do not admit the
declaration, if ready dependencies cross Effect runtimes, or if ordinary
coverage changes without an owning replacement. A working connection
does not verify the game loader, Controller, Play or a caller cutover.

**Migration boundary.** At `e5ef9d8c2`, only the provider and tests call
the explicit acquisition in this repository. Its `Effect` needs a caller
scope. The managed provider must return its own release plan, not wrap
that call in a scope that closes before the first use. Keep both paths
on the same session implementation. Select [resource v3](https://github.com/rawr-ai/rawr-hq-template/blob/cb422057f/.habitat/blueprints/resource/versions/3/skill.md)
for Tuner alone, retain provider v1, and verify the new error-authority
subject. No live consumer switches here. A lost reply stays uncertain,
with its write epoch intact. Do not retire the existing session, expose
raw evaluation to users or infer native readiness from an open socket.

### Native invocation

**Native evidence.** On `9f6b93e`, ContextManager.isGameActive returns a
boolean. False is evidence, not an absent method or a readiness verdict.
Normal end turn checks more than `canEndTurn()`. In
`base-standard/ui/action/panel-action.js` compare lines 691-702, 750-759,
818-835. Test disabled, active autoplay and unready states with no send.
Private force-completion and endgame advancement are not normal completion.
Missing autoplay readbacks do not imply default turns or players. A setter
can return without changing its value: preserve the partial result and
withhold activation. A native property read may replace the document
or the Autoplay object. Recheck both identities after reading settings
and before invoking the next setter. Losing the target before the first
write is a refusal. Losing it after a write leaves a partial result;
do not activate or apply the remaining settings to the new target.

**Native first.** Do not require a round trip or a previous observation
for every operation. Use the current route while valid; rediscover on
change. If a request depends on a particular realm, boot or prior decision,
carry that original target unchanged. Discovery cannot replace it. Validate
the envelope at ingress. Inside the Controller handler, compare the expected
identity at the last synchronous point before acting, after any asynchronous
handoff. Test replacement before dispatch and again between client return
and handler entry. Keep state ID, player and turn identical. Expect zero
native sends on mismatch, one on the admitted path. Never infer permission
to repeat from a missing reply.

```mermaid
flowchart LR
    A["Action bound to game A"] --> Test{"Same game at invocation?"}
    Test -->|"A"| Send["Send once"]
    Test -->|"B or unknown"| Stop["Refuse without a send"]
    classDef good fill:#216044,color:#fff,stroke:#62cb95
    classDef bad fill:#862f39,color:#fff,stroke:#fa808a
    class Send good
    class Stop bad
```

Prefer an immediate result. Use the in-game Effect service for genuinely
asynchronous work. Prove how the actual game returns completion with the
[native qualification cases](native-execution.md); do not preselect a
mailbox or poller. Hold state discovery, interrupt before
write, release the reply and require zero command writes, a working sibling
and one eventual release. A lost reply after write is uncertain. Test offline
help and preview with zero socket attempts, unavailable live read, online
read, replacement, shell/loading/game/return and asynchronous completion.
Ping replaces **zero** status operations. Roll back the caller and mod as a
pair to the verified previous build or absence; retain unresolved receipts.

## Player actions | Play and Live Control

The baseline `services/civ7-control/src/service/router.ts` imported 15 modules.
The table accounts for each. Paths below the module name are file stems
under its `contract/` and `router/` directories. These are **groups of code**,
not commitments to port each procedure. Preserve the supported workflow;
change its first-party callers with it.
Only Play has top-level player concepts. For Controller the proposed
`game/turn-send` means `src/service/modules/game/{contract,router}/turn-send.ts`.
Grouping native operations by noun happens **inside** the realm, never
as peer modules beside it. The instance probe is common to both realms.

| Current module and stems | Proposed destination in the service shape above |
| --- | --- |
| attention: current, priorities | Play `attention/priorities` and any retained `current` projection share observations from Controller `game/attention-observe`. Preserve coverage, truncation and ranking separately. |
| city: population-placement, production-choice, town-focus | Play `city/{population-placement,production-choice,town-focus}`. Controller `game/city-{population-placement,production-choice,town-focus}` for exact native checks and sends. |
| diplomacy: first-meet-response, response; government: celebration-choice, choice; narrative: choice | Play retains these module and file names for choices. Controller `game/{diplomacy-first-meet-response,diplomacy-response,government-celebration-choice,government-choice,narrative-choice}` holds native atoms. |
| notifications: advisor-warning-viewed, dismiss, queue | Play `notifications/{advisor-warning-viewed,dismiss,queue}`; Controller `game/notifications-{observe,dismiss,mark-viewed}`. The existing advisor router file is `advisor-warning-request.ts`. |
| progression: attribute, choice, dashboard-current, target, tradition, traditions-current | Play retains the six stems and decision logic. Controller `game/progression-{observe,attribute,choice,target,tradition}` supplies facts and admitted sends. |
| strategy: civilian-route-triage, formation-snapshot, front-summary, tactical-reads | Play retains all four. Use Controller world and unit observations, not a game-side strategy service. |
| unit: command, target-action | Play `unit/{command,target-action}` owns intent and reconciliation; Controller `game/unit-{observe,command,target-action}` owns exact operands and actions. |
| turn: complete | Play `turn/{check,request}` and `src/service/modules/turn/model/policy/completion-postcondition.ts`. Controller `game/turn-{observe,send}`. |
| readiness: current; world: current, map-reads | Controller `instance.ping`, `game.mapVisibility` and `game.mapGrid`. Use a 1x1 grid for a plot. A full world summary is separate. The host reports Tuner availability. |
| lifecycle: single-player-start; display: explore-request, queue | Qualify the native start realm; keep direct lifecycle start refused by the Local API. No queue dependency for Explore or capture. |
| view: camera-focus, appshot-capture | Controller `ui/camera-focus` only. Capture belongs to the selected host provider. |

Split `packages/civ7-direct-control/src/{play,runtime,setup}` by effect.
Native reads and sends move into those Controller operations. From
`setup/{reads,prepare,start}.ts` separate `shell/readiness` from
`game/setup-{read,prepare}` and the lifecycle operation. Follow the
[capability map](../../../.agents/skills/civ7-orpc-control-architecture/references/civ7-procedure-map.md).
Module name does not select an execution realm: verify setup/start in
the shell before launch. Map and UI are native API groups, not extra
bootstrap processes. OS restart stays in the host's `src/runtime/adapters/game-process.ts`.
Keep saved-file parsing on the host. Preserve signed seeds, resolved options
and player readback. Replace generic mutation wrappers with operation-specific
checks, preserving correlation. Never use raw JavaScript as a fallback.

**Explore is an outcome to recover.** The [retired implementation](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/services/civ7-control/src/service/modules/display/router/explore-request.ts)
is not the reference algorithm. The CLI's `game map visibility` calls
Play in process. Play uses the Controller link to reach `game.mapVisibility`
over Tuner. The Controller counts `getRevealedState` results for at most
512 plots. It requires the current participant to be the local observer.
Reject a different boot or viewer before reading plots. Discard partial
counts on an unknown state or a change of turn, map size or viewer.

For terrain, use `game map grid --bounds x,y,width,height`. Play calls
`game.mapGrid` once for the same local player. A 1x1 rectangle reads a
single plot. Two views can have identical counts with different visible
plots. Never use an earlier count to authorize a detail read. Check sight
before each terrain and biome lookup. For revealed or hidden plots return
coordinates and visibility only. Discard the entire result on drift.
The source for the lookups is `base-standard/ui-next/tooltips/plot-tooltip/helpers.js`
at resource revision `9f6b93e12`. Return the keys, not UI interpretations:
a coast key alone cannot identify a lake.

Neither read restores Explore. Reserve a write for a verified native
equivalent. Neither Play nor an adapter should orchestrate the display
queue or grant sight as a fallback. A player reveal is a distinct mutation. See the
[comparison and capture tests](native-execution.md). No route removal or
silent change of meaning before caller review.

**Turn test:** trace `plugins/cli/topics/game/src/commands/game/play/end-turn.ts`
through Play. Run the packaged command without `--send`, without a host
Controller implementation, against a recording Tuner peer. Require a
correlated turn observation through `apps/cli/src/runtime/adapters/play.ts`
and no send. This proves routing, not that the game loaded the mod.
Today `--send` refuses before connecting. The old private `sendEndTurn`
also serves the force hotkey. A direct `GameContext.sendTurnComplete()`
call would bypass the normal action's decision. Keep ordinary completion
open until a native path is qualified. A shared send belongs to the
daemon service. Revalidate the player and
operands, send at most once and reconcile using the original request.
The [baseline comparison](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/services/civ7-control/src/service/modules/turn/model/policy/completion-postcondition.ts)
can confirm a higher turn for the same player. Pair turn 41 in boot A with
42 in B. Require unverified, no repeat. A correlated A receipt can establish
dispatch but not advancement. Check the positive case within A and preserve
the original observation across disconnect and restart.
Prefer native results. Only a caller explicitly requesting advancement
needs further evidence; use an engine signal where possible. Play interprets
that evidence. A send does not wait for the display to catch up.

## Callers | CLI and Studio

### Which calls warrant a destination?

**Migrate the decisions people use, not the shape of a spread operator.**
At `a1418d209` the [Studio declaration](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/contract/index.ts)
includes all 70 control procedures. Only Explore has a direct browser
call among those 70. The CLI consumes control in process, not through
Studio. The following rows partition the 91 declarations, counting
Explore once. These are historical names, not a list of routes to restore.

| Evidence | Paths | Recommendation |
| --- | ---: | --- |
| Browser and CLI | 1 | Review `civ7.display.explore.request` against the native result. Preserve the intended outcome, not the queue workaround. |
| Other browser calls | 11 | Keep `civ7.{setupConfig,autoplay,savedConfigs,setupCatalog}`, `mapConfigs.saveDeploy`, `runInGame.{start,diagnostics}`, `recipeDag.get` and `studio.{events.watch,operations.current}`. The old `civ7.live.snapshot` call is now daemon-only. |
| CLI control calls without a browser match | 67 | Move required behavior to the owning service or host. CLI use does not require a corresponding Studio route. |
| Studio workflow, not a direct command | 1 | Keep `civ7.lifecycle.singlePlayer.start` behind [Run](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/ports/Civ7WorkflowControl.ts). Preserve the [refusal](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/handler.ts) for direct Studio requests. |
| Neither client matched | 1 | Consolidate the underlying reads for `civ7.attention.current` and priorities. Check API consumers and readiness hints before retiring the former. |
| Other Studio-specific declarations | 10 | Review as diagnostics, manual operations or server dependencies below. |

For the static census, enumerate [contract paths](#contract-comparison).
Walk TypeScript call expressions in tracked TS/TSX under
`plugins/cli/topics/game/src` and `apps/mapgen-studio/src`. Match the
callee's dotted suffix (strip whitespace and trailing `.queryOptions`)
against control paths for CLI and Studio paths for the browser. Inspect
the receiver and adapter for each match. A match shows a call site, not
execution. Dynamic, manual and external calls can be absent. Check those
and the mounted handler against the [public ledger](PUBLIC-SURFACE-DISPOSITION.md#closure)
before changing a public contract.

**Updated boundary.** At `772310ab0` the browser has ten of the other calls
above, plus Explore. The old background 8 x 8 tile sample could overwrite
the ID and hash of a pushed game observation without rendering the grid.
That pair described a snapshot, not a game identity or permission to act. A newer push, invalidation or unmount
supersedes the previous setup request, including a late response for the
same snapshot ID. The Run verifier still needs the actual map grid.
This supersedes the sample requirement in the older Studio shell plan.

**Ten without a browser call.** Keep keyed `mapConfigs.status`,
`runInGame.{status,cancel}` and `studio.serverInfo` for recovery and process
identity. Share readiness observations for `civ7.status` and
`civ7.live.status`, preserving HTTP failure versus an embedded error.
Run verification uses live status even though browser polling was removed
in `5b6454d9f`. Check `civ7.mapSummary` and `civ7.live.entities` against
the [manual diagnostics](../../../openspec/changes/mapgen-studio-game-door-invariant/workstream/status-endpoint-corpus.md).
Keep `civ7.gameInfo` for single-table diagnostics. Recommend retiring
`civ7.live.gameInfo` if consumer review confirms only tests use it. It
batches up to eight tables; the single-table response is not a substitute.

**CLI gaps hidden by the baseline contract.** Of 64 canonical game commands,
45 reach control, 17 use direct-control alone and two use neither. Two
of the 45 also bypass control: `map/visibility.ts` reads and reveals
directly and `play/choose-narrative.ts` reads notifications directly.
The [client adapter](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/plugins/cli/topics/game/src/adapters/control/service-client.ts)
supplied direct-control. Trace watch, rehydrate, restart and autoplay
from the commands, not the router. The 16 hidden aliases and map flags
are evidence of callers, not new service operations or preservation requirements.

**Consolidate execution, not decisions.** Reuse one dismissal executor
(`f8b537123`). Single dismissal, capped reviewed batches with partial
results and advisor acknowledgement have different safety conditions.
Preview cannot authorize a later send. Choosing research and setting a
target also differ. Do not revive generic dispatch (`dee89905a`,
`8f836dd52`), the old visibility command (`a4755ac03`) or the notification
view absorbed into attention (`758af05fb`). Preserve the [original reasons](../../../openspec/changes/civ7-control-orpc-native-slice/design.md)
when reviewing their replacements.

### Application boundaries

Choose the process that already owns the inputs, authority and lifetime.
RPC is a consequence of crossing that boundary. It does not determine
which service owns the behavior.

| Work | Where it runs | How the caller reaches it |
| --- | --- | --- |
| Draft edits, schema feedback, preview and trace display | Studio browser and preview worker | Local pure imports and worker messages. No service or daemon needed for these computations. Revalidate privileged requests on the host. |
| Pipeline diagram | The daemon's `src/runtime/adapters/recipe-dag.ts` replaces the [server reader](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/server/recipeDag/service.ts) | Request `authoring.recipeDag` lazily over internal RPC. [Building the DAG](../../../packages/mapgen-core/src/authoring/recipe/dag.ts) is pure, but the host selects the sources. Do not bundle recipe implementations in the browser or create a new service for this. |
| Saved files, installed setup catalog | Civ 7 daemon | Project host adapters through `control.savedConfigs` and `control.setupCatalog`. No game connection for local files. |
| Current game observation | Civ 7 daemon to game | Only explicit `studio.liveWatch` demand starts polling. A healthy sample can carry the target, turn and autoplay state. It does not bind a Studio run, supply a setup snapshot or enable Explore. |
| Save, Run, cancellation, diagnostics, operation status, events and conflicting autoplay | One Civ 7 daemon for the shared targets | Use that daemon's projection from other processes. Its local Civ 7 Operations instance owns admission and records. The browser owns draft adoption, not execution. |
| CLI health, diagnostics and independent reads | CLI process | Local adapters or managed service clients. A live command still crosses Tuner. Neither help nor offline file diagnostics require Studio. |

**What a connected Studio can say.** The active document can change
without the turn changing. Compare the observed targets, not the turn.
Show a change in visible and accessible text when two observations
establish it. Do not fill in missing seeds from a draft. Local setup
catalogs and saved files are not observations of the current game.

Losing the observation withdraws a Start offer, but it does not prove
the game changed. A late review answer cannot restore that offer, even
if the same target reappears. Process every observation: React can
render loss and recovery together, so comparing only the screen before
and after misses the interruption. Only a matching receipt can clear
a pending request ID. Resolving the old request does not authorize a
new one. A new decision requires a fresh review. The service still
validates the target at dispatch.

**Offline data commands.** Resolve a profile once per invocation. The
`@civ7/config` package validates supplied JSONC and chooses profile values;
it never probes the machine. The CLI locates inputs and resolves local
paths. File helpers receive the selected paths and filters, not a config
filename. Only the [official materializer](../../process/resources-submodule.md)
can refresh the resource snapshot. A generic extract goes to a scratch
directory. XML search still reads the snapshot by default; an explicit
dataset can serve both operations without changing that default.

The data topic discovers XML paths and streams one layer at a time. The
`@civ7/xml-graph` package indexes supplied rows in caller order, keeps
source identifiers on surviving nodes and renders the result. Only the
caller interprets those identifiers as local paths. The manifest supports
copying contributing files, not reconstructing historical layer order.

```mermaid
flowchart LR
    C["CLI: read JSONC once"] --> P["Config: select values"]
    P --> H["CLI: resolve paths"]
    H --> F["Archive tools"]
    F --> S["Scratch dataset"]
    M["Official materializer"] --> R["Official snapshot"]
    R -->|default read| L["CLI: read XML layers"]
    S -->|explicit read| L
    L -->|ordered documents| X["XML graph"]
    X -->|graph and manifest| O["CLI: write or slice"]
    classDef calc fill:#205a8c,color:#fff,stroke:#9ed1ff
    classDef effect fill:#704916,color:#fff,stroke:#f6bf72
    classDef data fill:#175b46,color:#fff,stroke:#67d2a8
    class P,X calc
    class C,H,F,M,L,O effect
    class S,R data
```

**One writer across callers.** Studio and the CLI call
`plugins/server/internal/civ7-local/src/api.ts`. Its allowlist forwards
shared actions to the one Civ 7 Operations instance. The CLI reads its endpoint
and credentials in `apps/cli/src/runtime/adapters/local-api.ts`. It may
read independently through Play. It cannot instantiate a second writer,
send directly if the daemon fails or force a turn when ordinary end-turn
is unavailable.

The production daemon binds only `127.0.0.1:5174` and mounts `/rpc`. Refuse an
alternate server address. Bind before serving and hold the listener until
admitted effects and cleanup have finished. Test ports are injected only
in isolated fixtures. A stopped service does not prove a previous action
failed. Persist exact requests and outcomes under the OS account, not the
launcher's current directory or overridden home.

**Shared action proof.** The Local API owns its caller contract and calls Civ 7 Operations.
It does not reserve a slot and call Play separately. Civ 7 Operations calls
the public Play client and holds exclusion through the last possible
effect, including cancellation cleanup. A terminal UI state or lost
connection cannot release the target. Block a second writer rather than
queue it for later execution. Keep uncertain dispatch evidence across
restart; require a new decision before another start.

- Give the internal projection only `useService(operations)` for contested
  actions. Civ 7 Operations declares `serviceDep(play)`. Test the selected
  application with a direct Play root added and then with two separately
  named writer instances. Both graphs must fail the composition test.
  Habitat permits aliases; it does not authorize them. Test service denial
  with an actual call. A second process still needs target exclusion.
- Pause Run cleanup after cancellation. CLI and Studio must refuse
  autoplay without contacting the game. Hold autoplay and try Save too.
- For an explicit one-turn start, require readable prior inactivity and
  verify the requested limit, players and pause state before activation.
  If a setter took effect but a later check failed, report that change.
  An omitted limit is not proof of unbounded play. Activation does not
  prove a turn completed. Stopping requires evidence that control returned
  to the intended player, not a missing value coerced to false.

**Prove the boundary in order.** Keep the target and player fixed. Bind
a reader, then an operator at the authenticated host. Only the operator
may request activation. Reject invalid settings without recording admission.
Hold a standalone install claim while Stop runs, drop its reply, then
restart without Mods or Tuner. Recover the exact original result without
a second dispatch. Corrupt the receipt: require the declared record error,
keep the request ID, restore the bytes and recover. Next hold Save cleanup,
including a failed installation release. Verify that no new writer enters
before the warning is durable. Finally repeat through the built clients and reject forged
authority and private operations at the Local API. A transport test alone
cannot distinguish a policy refusal from a missing game.

Plugins authenticate. Services authorize every entry, including in-process
calls, before effects. Key exclusion by actual game and install destination,
not port or checkout. Test different worktrees aliasing one Mods directory
and different installations targeting one game. An expired heartbeat is
not fencing: the former writer must no longer be able to commit. Include
[CLI mod deploy](../../../plugins/cli/topics/git-mod/src/commands/mod/manage/deploy.ts)
with explicit directory or ID. A different path spelling must not bypass
the service. Never grant the browser arbitrary destination paths.

Hold the installer during Save, then request autoplay from the packaged
CLI. Require one RPC, `active-operation-conflict`, `not-dispatched` and
zero Tuner connections. The CLI must not construct its own writer. Resume
the first operation; require one install. With an idle owner, drop the
reply to Start after it has taken effect. Even after the turn ends, a new
ID must return `prior-start-review-required` without a second activation.
See [the service's review sequence](habitat-architecture.md#failure-ownership).
Offline help and file diagnostics make zero connections.

**Composition.** For the managed host, follow the [released CLI example](https://github.com/rawr-ai/rawr-hq-template/tree/habitat-cli-v0.36.0/apps/habitat/generators/example/files/apps/greeting).
Its `app@2` entrypoint selects a process and profile, derives runtime
artifacts and passes them to `createOclifSourceBundle`. That is a change
in how the host composes its commands, not a requirement for placing
the [existing oclif shell](workspace-qualification.md#cli-shell-placement).
Propose `apps/cli/{civ7.app.ts,cli.ts,src/index.ts}` and
`apps/civ7-daemon/{civ7-daemon.app.ts,server.ts}`. In each host
add `runtime/{processes.ts,profiles/local.ts}` for selection and
`src/runtime/composition.ts` for qualified host inputs. Choose local socket
only for a live operation and macOS capture only for a capture operation;
a provider that connects on acquisition must not make offline startup fail.
One host lifetime per shared lease. Stop admission before draining and
releasing. Prove a working consumer before extracting any common link code.

**CLI.** Replace class discovery. Select one managed command surface and
verify the real entry for commandless startup, cold help, unknown commands,
errors and linked execution. Keep the five private packages in
`plugins/cli/topics/{data,docs,game,git-mod,mapgen}`. Each publishes
its own topic descriptor from `src/index.ts`. Keep command implementations
in their topic. Do not register command classes twice.

- `apps/cli/civ7.app.ts` selects the five descriptors for one CLI process.
- `apps/cli/cli.ts` defines the entrypoint, derives artifacts for its
  selected profile and creates one source bundle. Export the bundle's
  exact `COMMANDS` and the public `FINALLY_HOOK` from `@habitat-ai/cli/host`.
- `apps/cli/package.json` replaces topic discovery with explicit
  `./dist/cli.js` targets: `commands` selects `COMMANDS`; `hooks.finally`
  selects `FINALLY_HOOK`. Test the help plugin independently.
- `apps/cli/src/index.ts` passes that same bundle to `createOclifHost`
  and starts the app with its integration. The native host owns dispatch
  and finalization. Do not call a descriptor's command class directly.

```mermaid
flowchart LR
  T["Five topic exports"] --> S["One CLI process and profile"]
  S --> B["Derived source bundle"]
  B --> C["Root COMMANDS"]
  C --> O["oclif discovery"]
  B --> H["Habitat host"]
  O --> H
  H --> I["Selected command"]
  I --> F["Native finally hook"]
  classDef topic fill:#d7eee4,stroke:#297758,color:#123429
  classDef host fill:#dfebff,stroke:#3e64a1,color:#20395a
  class T,I topic
  class S,B,C,O,H,F host
```

### CLI comparison

The [ownership contract](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.36.0/openspec/specs/app-runtime-realization/spec.md#requirement-cli-source-bundles-preserve-topic-ownership)
uses selected `(ownerId, commandId)` pairs. Native oclif reports the
root as `pluginName`. The baseline had 96 commands, 9 aliases and 16
hidden aliases, plus help. At `9ec8e35e7`, `apps/cli/test/pre-migration.json`
accounts for each command. The five topics select 47, retire only
`game:exec` and leave 48 gaps: 37 with Play and Live Control, eight
with Live Control, two with Live Control and Capture and one with
Map Operations and Live Control. The new `game:operations:current`
brings the selection to 48 commands and 61 identities including help.

Selection does not establish parity. For example, `game:play:end-turn`
checks readiness but refuses `--send`. A force command is not a
substitute. Compare actual behavior: cold help, alias resolution, errors,
exit status, exact machine output and release of acquired resources.

For acceptance, rerun the [five-topic comparison](habitat-migration-discovery-replay.md#compare-managed-cli-discovery).
[HAB-237](https://linear.app/mateic/issue/HAB-237) shipped in 0.35.0.
Omit JSON support by default. For native JSON, set `enableJsonFlag: true`
and return a JSON-ready value. Use `cli.log` for human output. For
presenter-owned output, declare the flag explicitly and leave native
mode off. A rejected request must not start the application. Before
switching, verify native errors do not serialize the discovery catalog
and compare the real command bodies as well as the [inert replay](workspace-qualification.md#managed-cli-qualification).

Keep `oclif.topics` descriptions with the topics, not a duplicate
list in the app. Project only metadata from those native packages; do not
expose a second command tree, old manifests or topic-owned hooks. Preserve
the independent shell inventory, including aliases: removal from both the
selected app and its derived discovery table must still fail the check.

Keep the nested source IDs, including `src/commands/docs/serve.ts`.
The [0.36.0 structure check](workspace-qualification.md#managed-cli-qualification)
accepts all 96 paths and detects broken names. The earlier parent-directory
restriction in [HAB-236](https://linear.app/mateic/issue/HAB-236) no longer
blocks this layout. Do not insert placeholder commands. Topic adoption
and real command behavior still need separate proof.

Add `src/services.ts` for service consumers.
For example, replace game `src/adapters/control/service-client.ts`
and `src/adapters/play/direct-control.ts` construction with supplied clients.
For independent calls the topic declares `useService`; a command uses
per-call invocation context. For shared operations, the daemon plugin
uses the managed service. The CLI consumes the typed Local API client,
never `useService(operations)` in a second process.
A local Play call enters its exported client, private router and policy
before it needs game facts. Use `apps/cli/src/runtime/adapters/{diagnostics,local-mods}.ts`
for diagnostics and independent local work only. Keep offline
dump file I/O in `apps/cli/src/runtime/adapters/mapgen-diagnostics.ts`.
[Mod Git status](workspace-qualification.md#local-mod-git-status) reads the
local link through the Git owner. An installed mod directory and a Git
subtree are independent. Neither checking that link nor displaying push
settings requires remote access or installation authority.
The Git topic owns branch selection, output and explicit permission to
update trunk. The [shared Git package](workspace-qualification.md#shared-git-operations)
provides native subtree and local configuration operations. A managed
topic must receive an authorized host operation; it cannot substitute
a new native process for that capability. Do not restore automatic
pull requests, merges or local source deletion.
Check refused, not dispatched and uncertain results separately, including
exit and JSON.
Do not promise standalone distribution; see [CLI operations](../../system/cli/OPERATIONS.md#distribution-boundary).

**Civ 7 Local API.** There is no destination package named
`studio-server` or `studio-contract`. Treat them as source locations in the
[historical proof inventory](PROOF-CORPUS.md#studio-contract-and-server).
Split `apps/mapgen-studio/src/server/daemon/daemon.ts`.
Move health, startup and disposal to `apps/civ7-daemon/server.ts`.
Keep `apps/mapgen-studio/{mapgen-studio.app.ts,web.ts}` for the web entry,
assets and development proxy. The daemon must work without the browser. Test the
[internal RPC mount](https://github.com/rawr-ai/rawr-hq-template/blob/a661eecd6b501ee973cbca0f906ceac13c01ab40/packages/core/runtime/process-runtime/src/adapters/elysia.ts#L46-L71)
with trusted ingress and one `/rpc` base. Do not infer authorization from a
prefix or choose OpenAPI because an old folder said API. The 0.30 pack admits
`plugins/server/internal/civ7-local` and `plugins/web/app/mapgen-studio`.
Its [plugin shell](https://github.com/rawr-ai/rawr-hq-template/blob/a661eecd6b501ee973cbca0f906ceac13c01ab40/.habitat/blueprints/plugin/versions/2/structure.toml)
does not admit a top-level `test/`. The selecting app owns mounted proof:
`apps/civ7-daemon/test/` exercises the public RPC surface and
`apps/mapgen-studio/test/` exercises the built web client and worker.
Keep service tests at the service. Preserve private hook ordering and
worker type tests until the pack admits a private owner; do not ship
them under `src` or export private helpers to satisfy placement. Verify
test discovery and the new owners' required checks before moving files.

At the first runnable Habitat daemon, Platform owns process-level telemetry
and Testing Design verifies the receiving end. Use the supported provider and
the existing local collector. Trace one harmless Local API request to its
service, then find the same test trace in local HyperDX storage with stable
service and instance identity. Use only approved operation names and outcome
categories. Do not record parameters, configurations, file paths or payloads.
Check that normal execution works with collection off. An exporter reporting
success does not show which process served a request.

Use [the internal plugin's native status configuration](https://github.com/rawr-ai/rawr-hq-template/blob/a661eecd6b501ee973cbca0f906ceac13c01ab40/packages/core/sdk/README.md#L831-L870)
to preserve public codes at the actual HTTP mount. Test the response status
as well as the typed client error. A custom code can otherwise default
to 400. Check a competing Save (409), absent request (404), refused
Tuner admission (503) and post-dispatch timeout (500), with no native
diagnostics or automatic replay. Verify `/healthz`, `/rpc`, browser assets
and unknown paths at the composed origin, not just each plugin in isolation.

The [old browser client](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/lib/orpc.ts)
depended on a server package. In the web plugin, `src/lib/orpc.ts` uses
`@civ7/local-api/client` at the same origin's `/rpc`. It derives UI query
types from the client. The host supplies credentials outside the browser.
No router imports, web-visible daemon token or browser-owned copy of the API. Check both
the development proxy and the packaged mount, including a wrong base.

- **Local API.** In `plugins/server/internal/civ7-local/src`, `actions.ts`
  and `autoplay.ts` define the twelve public action procedures. `reads.ts`
  defines authoring, setup, events and live reads. Use one transport
  representation for the observed and expected target. `api.ts` binds
  the authenticated actor and calls the selected service through
  `useService`. `client.ts` exposes the oRPC client for Studio and CLI.
  Own the permitted inputs, results and [public errors](habitat-architecture.md#failure-ownership)
  here, even for a one-to-one call. Neither a new service procedure nor a
  new option on an existing one should become reachable by accident.
- **Lifetime.** In `apps/civ7-daemon/src/runtime`, `composition.ts` binds
  one authority. `observations.ts` serves passive hello and operation
  events separately from demand-driven live samples. Only live subscribers
  share a poller. Leaving the last subscription aborts the pending sample.
  Reconnect an idle editor and open Pipeline. Require DAG loading and
  operation adoption with zero Tuner requests. The retired
  [event replay](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/services/StudioEventHub.ts)
  could start [setup reads](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/app/hooks/useLiveRuntime.ts)
  even with polling stopped. Never replay an old sample as a new target.

- **Studio.** Move the editor, draft recovery, typed Local API calls and
  dedicated preview worker directly into `plugins/web/app/mapgen-studio/src`.
  Keep web selection, assets, the development proxy and built caller tests
  in `apps/mapgen-studio`. Keep `packages/mapgen-studio-ui` as a library.
  Remove the Studio daemon mount and server contract import. Submit Save A
  once, edit B, then reconnect with C active. Only a matching retained A
  receipt can settle the submitted revision. Preserve B and C. Buffered
  progress must not undo steps already confirmed or hide a final rollback.

### Service and caller contracts

**Call the client; do not take the contract.** The 0.37.1 control used
service v7, which required a public contract. Habitat 0.38.0
[`service@8`](https://linear.app/mateic/issue/HAB-252) keeps the aggregate
contract, router, schemas and procedure DTOs private. Export the native
client or sealed service and the named ports a host must implement.
Consumers use the callable client or Habitat's managed service types;
they do not inspect the runtime definition or construct a sealed service.
Exercise managed composition through the runtime in tests.
A real shared value, such as the authored map configuration, has a domain
owner outside either service. Do not create a package to share a router.

| Change in Play | Required result |
| --- | --- |
| An internal option is added. | Existing RPC and operation inputs still reject it. Forward only named gameplay settings, never authority or review fields. |
| An object-level rule rejects a combination of valid fields. | The bound Play client evaluates the whole candidate before admission. No controller write, new row or spent review. |
| An observation gains a field. | No automatic publication or persistence. An unsupported identity cannot be silently projected into one that matches. |
| A diagnostic disappears. | The operation owner can still read an outstanding attempt, including evidence of partial execution, without loading a new Play result. |

The service binds the actual player once for a new write. Its private
`autoplay.checkSettings` call asks Play about the exact values to be
submitted. No extra Controller call, public validator or RPC route.
The answer confers no permission to send. Play still checks the live
player and actual settings, and Controller checks the target at dispatch.
An admitted but unsent gameplay refusal advances the review revision.
A missing reply after possible dispatch is uncertainty, not a failed
preflight. See [writer ordering](habitat-architecture.md#which-work-needs-a-writer).

## Map workflows | Map Operations, MapGen and Mod Authoring

Under `services/civ7-operations/src/service`, the operation record lives in
`model/entities/record.ts`. Admission, workflow and recovery belong to
`model/policy/{ownership,operations,save,run,autoplay,start-history}.ts`.
The `save-deploy`, `run-in-game`, `autoplay` and `operations` modules
declare their own contracts and route to these policies. Do not create
an operation resource or a proxy registry in a client.

`model/ports/adapters.ts` defines the service's effect boundary.
`apps/civ7-daemon/src/runtime/adapters/operation-records.ts` implements
durable conditional writes. `target-ownership.ts` separates the shared
writer from the installation claim. Only the latter supplies a map
realization. Hold both through file compensation. Do not use an expiring
heartbeat as proof that a writer can no longer act. Relative
adapter paths below are under `apps/civ7-daemon/`.

| Request | Source and destination | Failure that changes the answer |
| --- | --- | --- |
| Preview | Keep the compiler and execution SDK in `packages/mapgen-core`. Keep Standard, its stages and configured maps in `packages/swooper-physics/` using [package@2](habitat-architecture.md#what-habitat-must-support). Use the portable file format in `packages/mapgen-config/src/map-config-envelope.ts`. No API, Studio types, recipe selection or Standard defaults there. | With identical worker artifacts, trace `packages/mapgen-viz/src/projection.ts` and Studio layer selection before touching generation. |
| Save and Deploy | Swooper authoring emits data. The daemon binds `src/runtime/adapters/swooper-map-config-source.ts` once at composition. Civ 7 Operations owns admission. The daemon asks the release app to build only, then installs with its own acquired handle. Standalone release commands acquire their own claim. See [source and output ownership](habitat-architecture.md#source-and-build-outputs). | Restoring authored source does not restore installed bytes after a failed copy. A caller ID is not durable deduplication across daemon restart. |
| Run in Game | The daemon binds per-request materialization in `src/runtime/adapters/map-realization.ts`. Keep the private manifest writer in `studio-run-files.ts` and observations in `maps/fresh-log-files.ts` under the same adapters root. Preserve the separate generator read. | Kill the daemon after the game starts but fail the starting-game record write. Disk can still say deploying. A missing record does not authorize another launch. |

**Offline execution.** Supply a new `createHeadlessAdapter` from
`@civ7/adapter` to the preview worker, CLI diagnostics dump, Standard
`metrics/capture.ts` and `parity/replay.ts`. Preserve the caller's RNG
choice unless equivalence is demonstrated. Attach execution evidence to
the run ID or worker generation. Preserve unavailable discovery counts
through placement metrics. Keep comparison reports separate from
corrections and safeguards that actually run during generation.

Vary only river density on Earthlike Tiny with map/game seeds 1780185340
and 1780185341, players 0 and 1. Compare the built hosts' river class and
projected mask for normal, dense and normal again. Require change and
restoration, not historical counts. Run for relevant changes to these
inputs, producers or consumers. Do not use this as native verification.

Launch inputs, materialization evidence and authorship evidence now have
separate portable entries in `packages/studio-run-workspace/src/`
(`launch-envelope.ts`, `materialization-evidence.ts`, `authorship-evidence.ts`).
The root exports the format, logical names, serialization and verification.
The daemon binds `adapters/studio-run-files.ts` in its map realization
under `apps/civ7-daemon/src/runtime/`. The generator reads the file in its own
process in `apps/swooper-physics-map-mod/src/runtime/run-manifest.ts`.
Keep lease, diagnostics and retention I/O private to their current host;
they have a different lifetime from a single generation request.
See [delivery checks](habitat-architecture.md#run-in-game-delivery) and
[the browser and worker boundary](habitat-architecture.md#studio-execution).

**Release ownership.** The [release application](workspace-qualification.md#map-release-placement)
at `apps/swooper-physics-map-mod/` keeps the Nx name `swooper-physics-mod`.
Paths inside the app are relative to its root, not to a checkout selected by Studio.
Keep the shared Standard export independent of that app. The daemon now
replaces [the Studio launcher](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/server/studio/engines.ts)
but still invokes `swooper-physics-mod:gen:run-manifest`. Before retiring that
target, exercise the daemon adapter with the production app unavailable.
Require the same manifest and referenced files, the existing stable mod
dependency and no writes to the stable installation.

**Keep Save stable and Run ephemeral.** The baseline
[Save](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/server/mapConfigs/deploy.ts)
invoked a stable deployment. The daemon passes the saved ID and
SHA-256 of the serialized bytes to both the build and the installer. A
[matching plan](habitat-architecture.md#source-and-build-outputs) establishes
the selected inputs and expected files, not the result of a lost request.
Do not switch Save to the ephemeral target, silently add catalog membership,
or let Studio import a realization app. Hold removal of that invocation
until the stable producer has an approved external invocation and receipt,
or the product promise changes. Run uses only `mod-swooper-studio-run`;
it depends on, but must not overwrite, `mod-swooper-maps`.

### Lost Save reply

**Bind the submission before the write.** Studio verifies the stream hello
against `operations.current` and freezes `serverInstanceId` and
`serverStartedAt` with the request ID, intent and canonical draft. Only
that daemon can admit a new write. The host selects paths. Operations
checks actor, game endpoint, installation and source, then matches the
stored issuer and submission fingerprint. At `b0cb2ec8b` a different
store could return its own receipt for the same request and draft.

**Recover by issuer, not reader.** A reconnect verifies the current daemon,
not who admitted the write. The Game bar may show a newer operation C.
Even on the same daemon, `src/app/hooks/useSaveDeploy.ts` asks
`saveDeploy.status` for A with the original submission. Ignore superseded
lookups. A replacement may report the old receipt, not replay the request.
An absent or mismatched receipt leaves the result unknown. No polling or
resubmission.

**Proof for goal 4.** Exercise both a restart retaining A and a different
store answering with the same ID and payload. A historical receipt does
not prove what is installed now. Compare installed bytes separately.
Advance the submitted baseline only on confirmation of both write and
installation, and only for the original document generation. Keep later
edits dirty. Never rename or replace a different document.

```mermaid
sequenceDiagram
    participant S as Studio
    participant M as Map Operations
    participant C as CLI
    M-->>S: Matching hello and current (issuer I)
    S->>M: Save A with request ID, issuer I and draft
    Note over S: Continue editing B
    M--xS: A completed but reply lost
    C->>M: Start C
    M-->>S: Reconnect hello
    S->>M: Read current operations once
    M-->>S: C active, current daemon identified
    S->>M: Look up A with issuer I and original draft
    alt Matching retained A
        M-->>S: Historical result from I
    else Absent or different issuer, target or draft
        M-->>S: Cannot establish A
    end
    Note over S: Keep C visible and B dirty. Never repeat A.
```

### Rollback must still own the target

The [pre-migration installer](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/plugins/plugin-mods/src/index.ts)
replaces a directory wholesale. Studio admission does not exclude a
separate production deploy. In the stable install adapter, exclude other
writers through replacement or condition restoration on the deployment
identity under the same exclusion. Save A installs X and loses its
receipt. Production B then installs byte-identical X. A's recovery must
not restore the previous tree over B. Assert zero destructive writes on
uncertain ownership and report the conflict to Civ 7 Operations. A digest
identifies content, not the writer.

The stable map and temporary run both use `packages/civ7-mod-format/src`.
`manifest.ts` renders ordered, scoped item actions and validates references.
`text.ts` renders English localization. `paths.ts` indexes relative file
names shared with the installer. The release app still owns map database
rows, map scripts, loader choices and output. Test the resulting registrations
against product intent, not just emitted files: a manifest and its directory
can agree while omitting a whole contribution. The community builder in
`packages/sdk/src/core/Mod.ts` still serves legacy consumers; it is neither a
dependency of the new renderer nor the authority for game actions.
The [private Dacia release](workspace-qualification.md#dacia-release) keeps
its choices in `apps/dacia-civ-mod/src/civilizations/dacia.ts`. Its
`src/mod.ts` assembles the selection; `src/build.ts` writes `dist/mod/`.
Validate the asset URI against the emitted imports before blaming deployment.
Keep the pure plan in `packages/civ7-mod-install/src/{index,installation-plan}.ts`.
The CLI, release adapter and temporary run each supply the native
installer (`packages/plugin-mods/src/index.ts`) with a destination.
An explicit directory bypasses profile lookup. For a default, the host
provides the platform and profile. The installer must not infer either
from its process or silently follow a different parent after staging.
Preserve the tests that damage the staging tree after a successful
copy, replace the destination mid-copy, and fail promotion and restoration.
A verified tree is not a receipt for ownership of a later rollback.
Use `packages/studio-server/test/operationRuntime.test.ts` as baseline,
then exercise `services/civ7-operations/test/behavior/recovery.test.ts` and preserve Studio
caller tests. Fail at write, deploy, rollback, launch and record persistence.
Count launches independently of the record. Reconnect with server identity
and the specific request. Never settle a lost reply with the latest row.

**Expose uncertainty to the author.** The [baseline test](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/test/operationRuntime.test.ts)
accepts private `uncertain` and public `failed` after ownership loss.
The [retired projection](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/operationRuntime/projection.ts)
can therefore erase an [outcome distinction](OUTCOME-MODEL.md#actor-outcome-composition).
Compare known failure before materialization with a crash after simulated
dispatch before acknowledgement. Count zero and one launches independently.
Require keyed status, current operation and the reconnecting UI to
distinguish "did not launch" from "launch unconfirmed" without private
diagnostics. Disabling Retry alone fails this test. Review the public
response change before cutover. This test cannot prove a live launch.

## Contract comparison

Run with Bun at the built `a1418d209` root, not on the replacement stack. The first
line should read `91 70 21`; the second should be empty (`[]`).
Keep the sorted names for a set comparison, not a count assertion.
Compare the candidate's public export against that set minus approved
retirements and with any approved translations. Report unexpected additions
as well as omissions. This is
introspection of the pinned oRPC representation, not runtime evidence.

```sh
bun -e '
import { contract } from "./packages/studio-server/src/contract/index.ts";
import { Civ7ControlOrpcContract } from "./services/civ7-control/src/contract.ts";

function paths(node, prefix = "") {
  if ("~orpc" in node) return [prefix];
  return Object.entries(node).flatMap(([key, child]) =>
    paths(child, prefix ? prefix + "." + key : key)
  );
}
const studio = new Set(paths(contract));
const control = new Set(paths(Civ7ControlOrpcContract, "civ7"));
console.log(studio.size, control.size, studio.difference(control).size);
console.log([...control.difference(studio)]);
console.log([...studio].sort().join("\n"));
'
```

## What remains open

1. **Workspace:** the [offline candidate](workspace-qualification.md#shared-offline-workflow-at-9ec8e35e7)
   passed placement, policy and the local caller graphs. Repeat those
   checks on the integrated tree. Follow the [map-first sequence](migration-resumption.md).
   Do not enable hosted CI as part of qualification.
2. **Controller:** qualify the emitted V8 closure, loader registration and two-realm evidence. Confirm
   a typed map read on the target boot. Controller owns native execution;
   Play interprets viewer-scoped reads, not launch attribution. Operations
   must link its admitted Run to the loaded map independently of grid contents.
3. **Applications:** qualify stable Save delivery, contract placement,
   consumer-specific readiness and streaming. Preserve the currently supported
   build, both mod trees and pending operation evidence. Never redispatch
   an unresolved request during recovery.

The previous command and procedure inventories are comparison inputs.
Keep offline operator guidance about shipped actions. Retire speculative
commands and stale links. Check retained invocations through the real host.
When dropping a command, distinguish a deliberate retirement from a gap
that still blocks release. Do not manufacture placeholder implementations.

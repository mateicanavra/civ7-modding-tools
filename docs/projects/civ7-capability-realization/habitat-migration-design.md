# Civ VII on Habitat: file-level migration design

Start with the [runtime, system and workspace views](habitat-architecture.md).
Use this file to find the implementation a change belongs to:

- [Workspace and checks](#workspace--platform-and-testing-design)
- [Native access](#native-access--game-knowledge-live-control-and-delivery)
  and [player decisions](#player-actions--play-and-live-control)
- [Studio and CLI](#callers--cli-and-studio), including [service clients](#service-and-caller-contracts)
- [Map authoring and installation](#map-workflows--map-operations-mapgen-and-mod-authoring),
  [installation check](#check-installation), [Save recovery](#lost-save-reply),
  [Run evidence](#what-a-run-can-report) and [named launch and Restart](#named-launch-and-restart)

Use the [source review](pre-migration-reconciliation.md#recovered-source-review)
for earlier decisions, the [delivery sequence](migration-resumption.md#integration-order)
for remaining work and the [qualification record](workspace-qualification.md)
for evidence. A destination is not a deployment claim.

The [standing owners](../../process/STEWARDS.md) own design, replacement and
verification within their domains. Architecture works ahead of changes
with those owners. When a game update or a supported Habitat primitive
changes a boundary, trace a real caller through success and interruption.
Update the runtime, responsibility and file views together. Platform
owns supported construction; the director decides cross-domain tradeoffs
and accepts integrated workflows. Architecture is not an approval step.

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
| Try an unsaved draft | Studio and the daemon select local authoring. Operations admits each Start. Controller checks the shell. | [Test the built pair](#what-a-run-can-report) across two revisions without changing the named catalog. Keep unverified loads explicit. |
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
The offline workflow uses `services/civ7-operations` in place of `services/mapgen-runs`.
Verify both consumers and all four required checks. Braces expand to
named files. New paths are Civ proposals unless explicitly attributed to a
generator. Preserve unmentioned files in place. No deletion follows just
because a target is named.

Start with the [runtime, system and workspace diagrams](habitat-architecture.md).
One Civ 7 daemon hosts the Civ 7 Local API for Studio and CLI. The
Civ 7 Operations service authorizes shared operations. The Controller service
runs in the game. [Native execution findings](native-execution.md) refine
the August model on probing, Explore and asynchronous work. Do not restore
a Studio-specific host or a blanket preflight.

## Workspace | Platform and Testing Design

See [the qualification record](workspace-qualification.md) for the isolated
toolchain stack, checks already run and the remaining product and release gates.

Use Node 26.15.1, Bun 1.5.0 and native Nx 24.2.1. Take the matched
Habitat CLI and SDK pins from the checked-out manifests and `bun.lock`.
Verify both registry archives and the installed copies. Controller,
Play and Operations select [`service@11`](#service-and-caller-contracts).
Keep TypeScript 6.0.3 as a direct compiler dependency. The installed
CLI uses it as a peer without a discovery override. Repeat the checks-only
preview and verify production placement as well as scheduled work.
Keep setup sync on hold. Skip full initialization.

**Check source coverage.** Compare the files Grit loaded with the selected
paths in Git. In [the encoding trial](https://github.com/mateicanavra/civ7-modding-tools/pull/2416),
0.43.0 falsely passed a selected UTF-16LE map source. With 0.43.1 both
the focused rule and the owner check rejected the unread file. Encoding
the same forbidden re-export as UTF-8 exposed the rule violation.
Keep [earlier qualification](workspace-qualification.md#offline-map-authoring-on-main)
as comparison evidence.

**Qualify one workspace.** Keep the native Nx plugin, independent policy
approval, placement verifier and product checks. Compare owner, instance,
rule and execution results. A passing owner check does not prove correct
placement. Do not override engine ranges. Verify that each service, plugin
and application resolves the same SDK as the CLI. Keep the Effect 4 graph
and leave checks for retired hosts retired.

Test the shell and child processes, install frozen, compare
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
| Independent approval | Protect the caller, package pins and approved `required-policy.json` outside the candidate. Keep pre-push on ordinary check, hosted CI disabled and the Stop hook absent. |

For an independent local check, use `apps/habitat/test/fixtures/required-policy.mjs`
from the Habitat release tag `habitat-cli-v<version>` matching the installed
CLI and SDK. On a clean revision, pass the independently approved file
as the sole argument. The caller compares it with `scripts/habitat/required-policy.json`
before invoking `runWorkspaceCheck` in CI mode with Nx caching disabled.
On success it checks that the same revision is still clean. This proves
only the local run.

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

**Service shape.** Select [`service@11`](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.43.0/packages/core/sdk/README.md#migrate-a-service-and-its-consumers-to-version-11)
in `services/{civ7-controller,civ7-play,civ7-operations}/habitat.toml`.
Move the [client surfaces and consumers](#service-and-caller-contracts)
together. Updating the CLI alone does not change the service descriptors.
Recheck generated layout, version and policy independently. Each root has
`AGENTS.md`, `habitat.toml`, `package.json`, `project.json`, `tsconfig{,.build}.json`,
public `src/client.ts` and private `src/service/{base,contract,impl,router}.ts`.
Below, `module/operation` means
`src/service/modules/<module>/{contract,router}/<operation>.ts` plus that
module's `AGENTS.md`, `contract/index.ts`, `module.ts` and `router.ts`.
Keep the router private. Do not invent a shared client factory.

Only the in-game realm entry calls Controller's `createClient({ deps })`.
It supplies `deps.instance` to read the current document on each invocation.
Play and Operations also expose sealed handles from `src/client.ts`.
The CLI topic receives the Play reader. The daemon passes the
[session and autoplay selection](#service-and-caller-contracts) to
`makeCiv7Operations`. The Local API calls Operations for shared actions.
Exercise these selections in the composed graph.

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
internal operation must not publish it over the wire. The service keeps
the aggregate private. The wire allowlist controls exposure.
[HAB-247](https://linear.app/mateic/issue/HAB-247) needs no new platform API.
Test both the emitted bundle and the resolved runtime imports.

**Managed composition.** The plugin declares `useService(operations)`
for shared actions and binds the [Play reader](#manual-map-summary) for
seed inspection. Civ 7 Operations declares `serviceDep(play)`. Both Play
selections share one Controller link over the ready Tuner resource. Only the typed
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

The [local provider](../../../resources/civ7-tuner/providers/local-socket/index.ts)
owns the socket inside the managed Effect scope. A replacement must wait
for the connection to close before host shutdown or an interrupted reset
can complete. Exercise both held-close cases in the [loopback suite](../../../resources/civ7-tuner/providers/local-socket/test/execution/lifecycle.test.ts).
A caller returning is not proof that its provider released the socket.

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

Prefer an immediate native result. Use the in-game Effect service for
asynchronous work. The real console does not await promises. Collect the
[specific reply](native-execution.md#controller-discriminate-three-boundaries)
without resending the action or waiting for UI quiescence. Hold state discovery, interrupt before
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
| readiness: current; world: current, map-reads | Controller `instance.ping`, `game.mapVisibility`, `game.mapGrid` and [one manual summary](#manual-map-summary). Use a 1x1 grid for a plot. A full world summary is separate. The host reports Tuner availability. |
| lifecycle: single-player-start; display: explore-request, queue | Qualify the native start realm; keep direct lifecycle start refused by the Local API. No queue dependency for Explore or capture. |
| view: camera-focus, appshot-capture | Controller `ui/camera-focus` only. Capture belongs to the selected host provider. |

Check [application boundaries](#application-boundaries) for placement and
[service and caller contracts](#service-and-caller-contracts) for grants.
Retired Direct Control handlers are historical evidence. The **shell**
prepares and starts a single-player game. Read selection and module state
through the Controller's [shell operations](#map-realization). Map and UI
are native API groups, not extra bootstrap processes. Restarting Civ is
not part of trying a draft.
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
| Other browser calls | 11 | Assess `civ7.{setupConfig,autoplay,savedConfigs,setupCatalog}`, `mapConfigs.saveDeploy`, `runInGame.{start,diagnostics}` and `studio.{events.watch,operations.current}`. Replace `recipeDag.get` with bundled Pipeline data, not another endpoint. The old `civ7.live.snapshot` call is now daemon-only. |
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

**Earlier Studio at `fb78ad066`.** In
`plugins/web/app/mapgen-studio/src/app/StudioShell.tsx`, use `useRunInGame`
to observe previous runs. The editor does not consume `useRunInGameLaunch`
or supply `onRunInGame` to
`packages/mapgen-studio-ui/src/components/panels/GameConsole.tsx`.
The panel can show the last request ID, status and diagnostics without
a launch callback. Keep [the editor and connected story](workspace-qualification.md#studio-controls-at-fb78ad066)
consistent. The Local API still refuses an unsupported start independently
of the UI. The [target workflow](habitat-architecture.md#run-in-game-delivery)
separates one guarded attempt from verified completion.

**Ten without a browser call in the original census.** Recheck the need
for recovery and process identity at the service, not by restoring the
old routes. The former verifier used live status even after the browser
stopped polling at `5b6454d9f`. A status read is not proof of a launch.
Check `civ7.mapSummary` and `civ7.live.entities` against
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
| Pipeline diagram | Each product publishes its [Core graph](../../../packages/mapgen-core/src/authoring/recipe/dag.ts) through catalog metadata. | Studio's `src/recipes/catalog.ts` reads `@civ7/mapgen-catalog/editor`. Load the selected graph without the daemon or recipe executable. [Evidence](workspace-qualification.md#bundled-pipeline). |
| Saved game setups and installed setup catalog | Civ 7 daemon | `control.savedConfigs` reads game setup files, not authored map configurations. `control.setupCatalog` reads installed content. Neither needs a game connection. |
| Open a project map | Daemon: `map-config-source.ts` reads from Save's binding. Local API: `reads.ts` exposes the authenticated `authoring.mapConfigs({})` snapshot. | Studio's `useMapPicker.ts` retains the chosen copy until confirmation. The UI's `MapPicker.tsx` distinguishes project and bundled choices. No caller path, status lookup or second read by name. See [opening a map source](habitat-architecture.md#opening-a-map-source). |
| Current game observation | Civ 7 daemon to game | Only explicit `studio.liveWatch` demand starts polling. A healthy sample can carry the target, turn and autoplay state. It does not bind a Studio run, supply a setup snapshot or enable Explore. |
| Save, Run, cancellation, diagnostics, operation status, events, installed Start, autoplay and session actions | One Civ 7 daemon for the shared targets | Use that daemon's projection from other processes. Its local Civ 7 Operations instance owns admission and records. The browser owns draft adoption. |
| CLI health, diagnostics and independent reads | CLI process | Local adapters or managed service clients. A live command still crosses Tuner. Neither help nor offline file diagnostics require Studio. |

**Opening a source.** Expose `authoring.mapConfigs`
in the Local API's `src/reads.ts` and `src/api.ts`. Bind the same resolved
root in daemon `src/runtime/composition.ts`. The host reader admits
direct, regular files through `mapCatalog.admit`. Require the recipe to
match the owning directory and the ID to match the filename. Return only valid envelopes.
Do not read through a redirected directory or file. The read needs
neither a Mods claim nor game access. It does not attest Save history.

In Studio, `useConfigAuthoring.ts` installs the explicit choice as a
whole document. Show name, ID and description for ambiguous matches.
Treat the response as a snapshot, not a permanent file binding. Confirm
replacement, including after reload. Session drift is not proof that the
discarded contents are saved. Ignore stale results after a later request,
disconnect, dismissal, edit or document replacement. A pending Save keeps
its original **Check status** action. Neither Save action can submit
again while unresolved; a late receipt cannot replace another draft.

**Importing a file.** In the same hook, only a real selection supersedes
a pending read. After `File.text()`, compare the selection with the latest
one and the store's revision and document generation with the ones at
selection. Retire pending reads on unmount. A later choice wins even if
invalid. A current read error allows retry; an edit keeps the newer work.
[The browser trial](workspace-qualification.md#studio-import-order)
covers a shared filename and map ID. No server or worker is involved.

**Naming a draft.** The web plugin's `stores/authoringStore.ts` marks a
new recipe as unnamed. Files carry content, not project history.
`features/configAuthoring/canonicalConfig.ts` recognizes the recipe's
default ID, name and description on import and standalone recovery.
Keep the edits and offer [Save As](../../../apps/mapgen-studio/README.md#save-a-map)
with a blank name. A matching label on an opened or confirmed project
map does not make it unnamed. Operations still checks creation conflicts.

**Protecting the open copy.** In the web plugin, `stores/authoringStore.ts`
captures the complete document digest and whether the file must exist.
`app/hooks/useSaveDeploy.ts` snapshots these with the edits. Local API
`src/actions.ts` passes them to Operations. Its `model/policy/operations.ts`
includes them in request identity. The daemon's `map-config-source.ts`
compares them with the source it would replace. `model/policy/save.ts`
returns a terminal `source-conflict` without staging or writing. Studio
keeps the edits. A [separate Save As](workspace-qualification.md#two-editors-one-map)
can create a different ID. Do not refresh the opening version on dispatch
or create a second writer.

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

Use the [Studio origin](#one-listener-for-local-studio) for local authoring.
Explicitly managed clients can still select a separate loopback daemon.
Never fall back to discovery after invalid explicit settings. Keep the
listener available through drain and cleanup. A stopped service cannot
settle a lost request. Persist exact requests and outcomes under the OS
account, independent of the launcher's current directory or overridden home.

**Shared action proof.** The Local API owns its caller contract and calls Civ 7 Operations.
It does not reserve a slot and call Play separately. Civ 7 Operations calls
the selected Play action and holds exclusion through the last possible
effect, including cancellation cleanup. A terminal UI state or lost
connection cannot release the target. Block a second writer rather than
queue it for later execution. Keep uncertain dispatch evidence across
restart; require a new decision before another start.

- Give the internal projection only `useService(operations)` for contested
  actions. Civ 7 Operations declares `serviceDep(play)`. Allow one reader
  binding for the authenticated Local API. Reject direct plugin access to
  the Play action client, an extra reader or a second named writer. Check
  that both Play selections share the same Controller link in either
  construction order. Test service denial with an actual call. A second
  process still needs target exclusion.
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

### Manual map summary

After Restart, use one explicit read to answer which seeds the game
reports now. CLI calls Play's `map.summary`. Controller reads the game
realm through `game.mapSummary` for the expected local player. Preserve
`Configuration.getMap().mapSeed` and `Configuration.getGame().gameSeed`
as [signed 32-bit values](native-execution.md#which-launch-produced-this-map),
including zero. Report both with dimensions, player, turn, the exact
configured script and the observed native loading state. Reject missing
evidence or a change in viewer, target or any reported field during the
read. Only `GameStarted` confirms the started state. Neither
`WaitingForUIReady` nor `WaitingToStart` authorizes Begin.
If the turn panel is absent, the caller may be unable
to verify the player even with a matching game ping. Report the summary
as unavailable instead of inferring a loading state.

The script path cannot identify the bytes Civ executed. A summary alone
cannot prove a Restart occurred or connect this game to a launch receipt.

**Studio.** One click calls `control.reportedSeeds` on the authenticated
Local API. The daemon checks its instance, confirms the target and uses
`game.turnObserve` to verify the local player. It supplies the actor,
request ID and read permission only. Call Play's `map.summary` once on
that same target and recheck the target before returning the pair.
Controller requires a local participant who is also the observer, with
autoplay inactive. It needs no autoplay grant, plot or visibility data.

Withhold both values if either is missing or if the daemon, connection
epoch, game realm or boot changes. Discard late replies after disconnect.
Use the turn from the summary and the observation time from the daemon.
A later watcher update cannot refresh the displayed pair.

Show both labeled Civ settings together. Preserve zero and negative
values. Copy locally without another read, editing the draft or attaching
the pair to a Start receipt.
The [turn watcher](../../../apps/civ7-daemon/src/runtime/observations.ts)
never requests seeds. The explicit read replaces the unused
`control.setupConfig` route and its empty suggestions. Local setup editing,
the setup catalog and saved configuration reads remain independent.

### CLI comparison

The [ownership contract](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.36.0/openspec/specs/app-runtime-realization/spec.md#requirement-cli-source-bundles-preserve-topic-ownership)
uses selected `(ownerId, commandId)` pairs. Native oclif reports the
root as `pluginName`. The baseline had 96 commands, 9 aliases and 16
hidden aliases, plus help. The [command inventory](../../../apps/cli/test/pre-migration.json)
records a decision for each: 48 selected, four consolidated, two retained
study needs without commands, 35 deferred and seven retired. The five
topics also provide `game:operations:current`. The [shell test](../../../apps/cli/test/shell.test.ts)
checks 49 managed commands and 62 identities including aliases and help.
Use the [operating guide](../../system/cli/OPERATIONS.md#legacy-game-commands)
for narrower replacements and the evidence needed to revisit a decision.

Selection does not establish parity. For example, `game:play:end-turn`
checks readiness but refuses `--send`. A force command is not a
substitute. Compare actual behavior: cold help, alias resolution, errors,
exit status, exact machine output and release of acquired resources.

For offline authoring, the relevant consumer is the CLI reading a saved
configuration. At `3ff5e7a67`, it reproduced the two editors' site
coordinates and areas from their separate files. The planned seats in
`placement.starts.startPosition` do not establish where a running game
placed its founders. Nor does a local terrain rectangle replace a full
world summary. Keep native confirmation, other viewers, restart and
camera capture separate. The [visual audit](../native-map-controls/visual-audit.md)
is a real caller of the old capture command. Its existing pictures remain
usable, but the offline workflow cannot refresh them.

Compare the active five topics with and without the discovery manifest.
Check aliases, command metadata and invalid arguments through the built CLI.
Keep the [historical comparison](habitat-migration-discovery-replay.md#compare-managed-cli-discovery)
as evidence for the earlier loader.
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

**Civ 7 Local API.** The [daemon](../../../apps/civ7-daemon/server.ts)
owns the internal oRPC plugin and drains admitted work at shutdown.
Check the daemon with an authenticated `operations.current`
request. A successful reply identifies the daemon instance. Game readiness
requires separate evidence. The daemon declares no `/healthz` route.
The former Studio server and
contract belong to the [historical proof inventory](PROOF-CORPUS.md#studio-contract-and-server).

**Studio hosting.** In `apps/mapgen-studio`, `web.ts` resolves the editor
selected for `/`. The web plugin's `src/lib/orpc.ts` derives query types
from `@civ7/local-api/client` and calls same-origin `/rpc`. Keep the
router and daemon token out of the browser.

| Mode | What the host serves |
| --- | --- |
| Local authoring | [Start the editor once](migration-resumption.md#local-studio-session). Habitat serves the built editor and streamed RPC from one loopback listener. |
| Source development | `mapgen-studio:hmr` uses Vite for hot reload. Keep developer proxy tests separate from local launch acceptance. |
| Static distribution | `src/railway.json` configures Caddy to serve `dist` for editing and offline preview only. `src/Caddyfile` excludes API, RPC, `/healthz` and missing assets from the HTML navigation fallback. |

The host adds the `civ7-studio-rpc` marker for `/rpc` to the local
document. The static build contains neither a marker nor a credential.
The marker selects UI features. It grants no permissions.

Without the marker, `StudioShell` keeps local files, bundled maps, worker
preview and Pipeline. It does not subscribe to events, fetch project data,
offer a project Save or try to connect to a game. With the marker, a
temporary failure remains recoverable. Once the hello and
`operations.current` identify the same daemon, `useSetupDataQueries`
retries only failed, idle reads. A replacement instance invalidates
both setup lists, including outstanding reads, not the draft. See the
[host checks](workspace-qualification.md#studio-host-capabilities).

**Draft provenance.** Under `plugins/web/app/mapgen-studio/src`,
`features/studioState/persistence.ts` validates the saved working draft
and independent starting document. `stores/authoringStore.ts` keeps
that pair through edits. `app/hooks/useSaveDeploy.ts` uses the original
document for Current, never the edited draft as a substitute. The writer,
not the UI, authorizes a replacement. Preserve local editing and export
when provenance is lost. `features/mapConfigSave/session.ts` keeps a
separate record for the submitting tab. See [lost Save reply](#lost-save-reply).

Keep hook tests in the app and worker type checks in
`web-mapgen-studio:check:worker`. Service tests stay with their owners.

**Mounted errors.** `civ7-daemon:test:runtime` checks typed failures.
Also verify HTTP statuses at the daemon for a Save conflict (409), missing
receipt (404), unavailable setup data (503) and unreadable operation
records (500). `civ7-daemon:test:controller` distinguishes a refused
autoplay Start from uncertain dispatch after a lost Stop reply. Preserve
those outcomes without exposing native diagnostics or retrying.

- **Local API.** In `plugins/server/internal/civ7-local/src`, `actions.ts`,
  `autoplay.ts`, `game-action.ts` and `start.ts` define the caller contracts
  for Operations. `reads.ts` defines authoring, setup, seeds, events and
  live reads. Use one transport representation for the observed and
  expected target. `api.ts` binds the authenticated actor and calls
  the selected service through
  `useService`. `client.ts` exposes the oRPC client for Studio and CLI.
  Own the permitted inputs, results and [public errors](habitat-architecture.md#failure-ownership)
  here, even for a one-to-one call. Neither a new service procedure nor a
  new option on an existing one should become reachable by accident.
- **Lifetime.** In `apps/civ7-daemon/src/runtime`, `composition.ts` binds
  one authority. `observations.ts` serves passive hello and operation
  events separately from demand-driven live samples. Only live subscribers
  share a poller. Leaving the last subscription aborts the pending sample.
  Open Pipeline twice in each mode. Expect one local graph import and no
  extra RPCs. Reconnect an idle shared editor and verify operation adoption
  without any Tuner requests. The retired
  [event replay](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/services/StudioEventHub.ts)
  could start [setup reads](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/app/hooks/useLiveRuntime.ts)
  even with polling stopped. Never replay an old sample as a new target.

- **Studio.** The editor, draft recovery, typed Local API calls and
  dedicated preview worker live in `plugins/web/app/mapgen-studio/src`.
  The composition app in `apps/mapgen-studio` owns web selection, assets,
  the development proxy and built caller tests. `packages/mapgen-studio-ui`
  is a library. In `apps/mapgen-studio/src/vite.config.ts`, scan both the
  editor and preview worker before first Run. Resolve the compiled authoring
  entry only in the production bundle check. Loading the config must not
  require a prior MapGen build. Keep the server contract out of the browser.
  Submit Save A
  once, edit B, then reconnect with C active. Only a matching retained A
  receipt can settle the submitted revision. Preserve B and C. Buffered
  progress must not undo steps already confirmed or hide a final rollback.

### One listener for local Studio

[Habitat 0.44.1](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.1/packages/core/sdk/README.md#serve-a-built-web-app-and-internal-rpc-on-one-port)
supports the shared mount. Use one `createWebRpcHarness` descriptor for
`web/app` and `server/internal`. Bind the same web plugin instance selected
by the app. Take `rpcBase` from the internal plugin. Keep Vite as the
builder. Everyday launch needs no preview server.

| Owner | Contract |
| --- | --- |
| Studio and Delivery | Supply the matching read-only `index.html` and `assets/` tree, including the worker, lazy chunks, CSS and fonts. Preserve the served files for the host lifetime. Keep source maps private. |
| Habitat | Serve `/`, `/index.html` and explicitly selected HTML navigations. Reserve `/rpc` and descendants before navigation, including errors. Missing assets return 404 even when the caller accepts HTML. |
| Civ host | Declare the `/maps/draft` navigation test path explicitly. Apply Host and Origin policy in `admitHttp` to the parsed pathname before dispatch for documents, assets and RPC. Use `transformIndex` to mark only local, private, uncached HTML. Keep the built index portable. |
| Local API and Operations | Authenticate browser and CLI calls separately. Keep the bearer out of the browser. Operations authorizes each mutation and records its outcome. |

[HAB-291](https://linear.app/mateic/issue/HAB-291#comment-cccf759c-d6e4-4c8e-b7ec-f71bbc17482f)
qualified the SDK. [CIV-146](https://linear.app/mateic/issue/CIV-146)
checks the actual Studio launch. With Civ closed, load a map through
the worker and verify its grid. Reject a foreign origin and an
unauthenticated direct request. Check a streaming hello, cancellation,
[reuse and recovery](habitat-architecture.md#open-local-studio-again)
and shutdown. A test that injects its own preview proxy cannot establish
this path.

### Trace a Local API read

**Existing path at `fb78ad066`.** Tracing defaults to off.
In `apps/civ7-daemon`, `runtime/processes.ts`
requires the telemetry resource. `runtime/profiles/local.ts` selects the
Habitat 0.38.0 OpenTelemetry provider. `server.ts` supplies `runtime/telemetry.ts`
with the daemon instance ID and optional port. Use this one process
provider for traces only. The method list covers shared actions, including
`operations.current` and `saveDeploy.status`. It omits `studio.liveWatch`.
Keep the [caller boundaries](habitat-architecture.md#what-a-hyperdx-trace-can-tell-us)
intact without global instrumentation or a second exporter.

**Stored evidence.** At `fb78ad066`, a separate Bun process used the
built `@civ7/local-api/client` to read `operations.current` once from an
isolated compiled daemon. Before shutdown, Platform found both spans
in local HyperDX storage under the returned instance and followed their
parent chain. Both statuses were `Unset`. The read opened zero Tuner
connections. This proves the daemon path. The packaged CLI remains a
separate caller check.

**To inspect a CLI read**

1. At daemon startup, set `CIV7_OTLP_TRACE_PORT` only in that process to
   the trusted local OTLP HTTP port. It targets `http://127.0.0.1:<port>/v1/traces`.
   Reserve the selected Local API port, the configured Tuner port and its default
   4318. Since `0ef28045a`, `src/runtime/config.ts` disables export for
   absent, invalid or reserved ports even when Tuner moves elsewhere.
2. With other callers idle, run `civ7 game operations current --json` once
   through the authenticated CLI. Record the time window and
   `result.serverInstanceId`. A restart creates a new instance. The CLI
   response contains no trace ID, so concurrent identical reads can be
   ambiguous.
3. Allow for batching while the daemon is running. In HyperDX, filter
   `ServiceName:"civ7-daemon"` by that window and match `service.instance.id`
   to the returned daemon ID.
   Find `server.operation` and `service.operation` with
   `rpc.method=operations.current` in one trace. Follow parent span IDs
   from service to server through any intermediate spans. Siblings or
   coincident timestamps cannot demonstrate this call chain.

**Collector failure.** At `c92b856a9`, `civ7-daemon:test:runtime` checks
`operations.current` with a receiver returning 200 or 400, bounded stop
and a restart with export off. The fixture in `test/runtime/telemetry.ts`
inspects batches after shutdown. It cannot establish storage or behavior
with no receiver. Unset the variable and restart to disable export.

**If a grid read needs timing**, measure the existing CLI path separately.
Distinguish target discovery in `apps/cli/src/runtime/adapters/play.ts`
from Play's grid request. Time the host exchange through
`packages/civ7-controller-link` up to reply validation. Preserve the
distinction between no dispatch, uncertain delivery and a matched reply.
Keep trace context out of the Controller wire contract.

### Trace one Studio game read

**Qualification target from `c92b856a9`.** Use the existing Studio client
in `plugins/web/app/mapgen-studio/src/lib/orpc.ts`. In the served editor,
call `orpcClient.autoplay.status({ requestId })` once. Observe one same-origin
POST to `/rpc/autoplay/status` on the local listener. Keep
the fresh request ID in memory for reply validation. Leave Live Watch
off because it polls. Check Start only reads history.

**Trace the existing calls.** Platform owns the daemon's Habitat spans.
Follow the [stored parent chain](#trace-a-local-api-read) from one
`autoplay.status` server span on the isolated daemon during the browser
request. Competing roots or detached exchanges leave correlation unresolved.
In `apps/civ7-daemon/src/runtime/observations.ts`, carry only the current
tracer and parent from `observePlayer` into its two Effect runs. Keep the
subscriber poller independent.

| Nearest service ancestor | Expected Controller calls in order | Purpose |
| --- | --- | --- |
| Civ 7 Operations | `instance.ping`, then `game.autoplayObserve` | Bind the player to an active game document and connection. |
| Play, inside Operations | `game.autoplayObserve` | Check the player and return the fresh sample. The binding read cannot answer for Play. |

Live Control owns host timing in `packages/civ7-controller-link`. For
success require three `controller.exchange` spans with
`controller.outcome=observed`. Each has one ticketed `tuner.begin` and
one to seven `tuner.take` calls on the same epoch and App UI state.
Every take before the final ready result must be a correlated pending
response. Never resubmit.
An unsent take after submission leaves the exchange `indeterminate`.
A ready take still requires a valid nested reply for the original request
and boot. Classify an unsent begin or a validated report of unavailability
as `unavailable`. The Tuner spans distinguish these cases. Keep blocked,
changed or replaced targets `refused`. Preserve the typed reply unchanged.

**Decide at the caller.** Require a matching ID, `confirmed`, and an
`active` or `inactive` reason consistent with a boolean `before.isActive`.
Require unchanged configuration and no `attempted`, `applied`,
`preActivation` or `after` fields. Here `dispatch: "not-dispatched"` refers
to mutation. Even three observed
exchanges can yield `refused/wrong-player`. Keep a missing or malformed
browser reply distinct from a typed refusal.

**Offline controls.** Corrupt the nested ping reply and require
`refused/unavailable` before Play. Corrupt only the final nested reply
and require `failed/unavailable` without `before` or a repeat. Both faults
must show an indeterminate exchange despite a ready take. Disabled export
and an unreachable collector must preserve the read, call counts and
bounded shutdown. Inspect stored spans before claiming live coverage.
Limit telemetry to process identity, timing, technical status and fixed
method, stage and outcome labels. Exclude user and operation identifiers,
tickets, configuration, paths, arguments, returned data and error text
from attributes, events and status messages.

**Transport qualification.** Start with the [actual negative control](workspace-qualification.md#one-live-studio-read-at-72fa6fe58).
After Habitat qualifies its transport, check the existing browser
RPC link and the actual Bun/Elysia daemon. The browser's HTTP CLIENT
must inject its own parent context only for the trusted route. The daemon's
HTTP SERVER must have that CLIENT as its direct parent. Verify that the
handler and service calls also descend from the SERVER: extracting the
incoming context again inside oRPC can detach them. Check the waterfall,
then both service maps. Do not rename internal operations, add another
provider or export browser credentials. This check never requires a new
game action.

### Service and caller contracts

**Use the service's `./client` entry.** Keep the aggregate contract,
router, schemas and procedure DTOs private. Export the native client,
sealed handles where needed and the named ports a host must implement.
Consumers use the callable client or Habitat's managed service types.
A real shared value, such as the authored map configuration, has a domain
owner outside either service. Do not create a package to share a router.

With `service@11`, Play and Operations each declare `@orpc/client` directly
for exported types. Controller uses its direct client inside the game
without a direct `@orpc/client` dependency.
For comparison, the 0.37.1 control required a public contract under v7.
Habitat 0.38.0 [moved it inside the service](https://linear.app/mateic/issue/HAB-252)
in v8. The v9 upgrade at `fecc3fe8e` preserved the grants. The
[managed caller tests](workspace-qualification.md#managed-play-callers)
at `e5973a84e` checked the separate selections.

**Two selections, one private Play router.** In
`services/civ7-play/src/client.ts`, each `sealService` call selects
[individual procedures](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.43.0/packages/core/sdk/README.md#give-managed-callers-different-operations)
inline from the final guarded router under their original paths.
Habitat builds the runtime client from that same `view`. Adding a sibling
procedure cannot expand either selection. Direct `createClient` retains
the full router.

| Caller | Construction | Actual selection |
| --- | --- | --- |
| CLI game topic | `apps/cli/src/runtime/adapters/play.ts` supplies `makePlayReader` to `plugins/cli/topics/game/src/services.ts` via `useService`. | `attention.priorities`, `city.ready`, `map.grid`, `map.summary`, `map.visibility`, `notifications.current`, `planning.previewPath`, `turn.check`, `unit.ready` |
| Local API | The daemon supplies `makePlayReader` over its managed Controller. | Same nine reads internally. Project only `map.summary` through `control.reportedSeeds`. |
| Operations | `apps/civ7-daemon/src/runtime/composition.ts` supplies `makePlay` to `services/civ7-operations/src/client.ts` via `serviceDep`. | `session.begin`, `session.restart`, `session.returnToMenu`, `autoplay.status`, `autoplay.checkSettings`, `autoplay.configure`, `autoplay.start`, `autoplay.stop` |

Neither selection includes `turn.request`. The [managed client tests](../../../services/civ7-play/test/mechanics/client/managed.test.ts)
check that even a reader with action permissions cannot send. Reaching
the handler with the direct client does not establish native support.
Play projects the ready connection once per binding. On each
`withInvocation`, Play's `captureInvocation` copies the target and
permissions along with the actor and player ID. The selected procedure
still enforces its own policy.

**Who may act?** Follow [Habitat's internal RPC path](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.1/docs/system/plugin-invocation.md#internal-rpc).
The [Local API](../../../plugins/server/internal/civ7-local/src/api.ts) authenticates
each request using the host's verifier. Studio and the CLI enter as the
same local operator. Neither supplies an actor in the request body.

```mermaid
sequenceDiagram
    participant API as Local API middleware
    participant Ops as Operations
    participant Game as Game observation
    participant Play as Play
    API->>Ops: Bind authenticated actor to this call
    Ops->>Ops: Check membership and identify request
    alt Matching receipt for this actor
        Ops-->>API: Return recorded outcome without sending
    else New session action
        Ops->>Ops: Require read and the requested action
        Ops->>Game: Observe the selected participant
        Game-->>Ops: Player, target and applicable turn
        Ops->>Play: Bind actor, player, target and narrow grant
        Play->>Play: Check grant and current action requirements
    end
```

[Operations](../../../services/civ7-operations/src/service/model/policy/operations.ts)
copies each actor's Play permissions once when the daemon constructs its
writer. These permissions govern player actions, not Save or deployment.
Autoplay status binds only `read`, even for an operator who may start it.
Observing a player supplies facts, never authority. An old receipt cannot
authorize a new action.

**Session transitions.** Keep the [caller contracts](../../../plugins/server/internal/civ7-local/src/game-action.ts)
stable. Each row lists observation or preparation, send and receipt in
that order. Only a newly admitted send calls the selected Play procedure.

| Local API | Operations `session` procedures | Play procedure |
| --- | --- | --- |
| `begin.prepare`, `begin.send`, `begin.receipt` | `prepareBegin`, `sendBegin`, `beginReceipt` | `session.begin` |
| `restart.target`, `restart.send`, `restart.receipt` | `restartTarget`, `sendRestart`, `restartReceipt` | `session.restart` |
| `returnToMenu.prepare`, `returnToMenu.send`, `returnToMenu.receipt` | `prepareReturnToMenu`, `sendReturnToMenu`, `returnToMenuReceipt` | `session.returnToMenu` |

[Operations](../../../services/civ7-operations/src/service/model/policy/game-action.ts)
shares the actor, game writer and recovery rules across these procedures.
Play shares the player context and dispatch checks in
`modules/session/model/policy/dispatch.ts`.
Pass `read` and only the chosen action in each invocation. Keep eligibility
specific to that action. Controller rechecks the live document in its
named `game` procedures. For example, Return to Menu can work without a
turn panel. A turn readiness check would reject that valid case.

Installed Start also claims an installation and uses the shell. Studio
Play uses `runInGame.start` for a configured draft. Autoplay tracks a
controlling player and a decision revision across calls. Keep those
lifetimes separate from a single session transition.

**One writer across calls.** `makeCiv7Operations` creates one Operations
instance per daemon composition and registers its shutdown drain before
`sealService`. The full `view: router` retains the service guards.
The [ready projection](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.43.0/packages/core/sdk/README.md#choose-who-calls-the-service)
passes that instance and the bound Play client as `deps.operations` and
`deps.play`. Keep registration outside `project`, which runs per binding
while assembly can still fail. Habitat supplies a fresh `provided` record
per call. The Local API binds the authenticated actor with `withInvocation`.
Operations captures the actor by value and authorizes each request before
adapter access. Studio and the CLI share the same admission decision.

| Change in Play | Required result |
| --- | --- |
| An internal option is added. | Existing RPC and operation inputs still reject it. Forward only named gameplay settings, never authority or review fields. |
| An object-level rule rejects a combination of valid fields. | The bound Play client evaluates the whole candidate before admission. No controller write, new row or spent review. |
| An observation gains a field. | No automatic publication or persistence. An unsupported identity cannot be silently projected into one that matches. |
| A diagnostic disappears. | The operation owner can still read an outstanding attempt, including evidence of partial execution, without loading a new Play result. |

For a new autoplay write, Operations binds the controlling player. Its private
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
`model/policy/{ownership,operations,action,game-action,start,save,run,autoplay,start-history}.ts`.
The `save-deploy`, `run-in-game`, `session`, `start`, `autoplay` and `operations` modules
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
| Preview | Keep the compiler and execution SDK in `packages/mapgen-core`. Load the selected Standard or Heartlands definition through `@civ7/mapgen-catalog`. Use the portable file format in `packages/mapgen-config/src/map-config-envelope.ts`. No API, Studio types, recipe selection or Standard defaults there. | With identical worker artifacts, trace `packages/mapgen-viz/src/projection.ts` and Studio layer selection before touching generation. |
| Save and Deploy | The author supplies the full map envelope. The daemon binds `src/runtime/adapters/map-config-source.ts` once at composition. Civ 7 Operations owns admission. The daemon installs the selected project's complete plan under its own claim. Standalone release commands acquire their own claim. See [source and output ownership](habitat-architecture.md#source-and-build-outputs). | Restoring authored source does not restore installed bytes after a failed copy. A caller ID is not durable deduplication across daemon restart. |
| Run in Game | The daemon binds per-request materialization in `src/runtime/adapters/map-realization.ts`. Keep the private manifest writer in `studio-run-files.ts` and observations in `maps/fresh-log-files.ts` under the same adapters root. Reread the exact admitted manifest before rendering. | Kill the daemon after the game starts but fail the starting-game record write. Disk can still say deploying. A missing record does not authorize another launch. |

**Offline execution.** The preview worker and CLI diagnostics call
`createMapHeadlessAdapter(facts)` through the catalog. Supply the same
facts to the selected product's compiler. Keep Standard's metrics and
parity runs on the headless simulation. Preserve the caller's RNG
choice unless equivalence is demonstrated. Attach execution evidence to
the run ID or worker generation. Preserve unavailable discovery counts
through placement metrics. Keep comparison reports separate from
corrections and safeguards that actually run during generation.

**Compare the current preview.** [Studio exports the map config](../../../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump).
Keep the setup separately. `useBrowserRun` captures the draft revision
and inputs when it starts the worker. `StudioShell` shows those inputs
only after the current run finishes successfully and the revision still
matches. A pending, canceled or superseded run cannot supply them.
Run again after changing setup or replacing the draft, even if the map
ID stays the same. Before exporting, check the map ID, both seeds, map
size ID and player IDs in order under **Preview inputs and limits**.
History copies only the map seed. CLI `--override` changes recipe config
and cannot supply map, game or player setup overrides.

In the desktop change at `14969cf1b`, **World → Seed** sets the map
seed and **Game setup → Game seed** sets the game seed independently.
Re-roll changes only the map seed. Capture both values for each attempt.

In [the CLI comparison](https://github.com/mateicanavra/civ7-modding-tools/pull/2418),
both exports were identical and the map seed stayed at `-456`. Repeating
game seed `123` changed none of 238 comparable grids. After restoring
a draft that differed only in game seed (`789`), eight start-placement
grids differed. These CLI runs establish neither browser nor game fidelity.

**Reading evidence.** Studio shows [counts per preview layer](workspace-qualification.md#what-water-stats-measures).
The water rows can share layers, and masks from different steps may
mark the same tile. Producer labels such as "Engine" refer to the
adapter used for that run. They do not identify a running game.
`@civ7/mapgen-viz` owns layer identity. For CLI dumps,
`@civ7/mapgen-diagnostics` [checks the selected binary](workspace-qualification.md#compare-saved-grids).
Its `diffComparableLayerPair` records [the first differing scalar](migration-resumption.md#6n-check-the-selected-grid)
while counting differences in each comparable grid. Only matching full
tile layouts support coordinates. Storage order cannot identify the
causal step, a live world or the launch that produced it.

For a [requested dump](workspace-qualification.md#delivering-a-diagnostic-dump),
the same package records trace and visualization failures per run.
The CLI checks `outputs.assertNoFailures(runId)` after generation, before
printing a receipt. Require a persisted start and successful finish, not
a fixed list of layers. This does not turn optional instrumentation into
a condition for generating a map.

When an investigator reads a dump, `readDumpTrace` checks the manifest,
every event and the run boundaries **before** the CLI applies a filter.
The run ID distinguishes attempts with the same plan. A trace-only step
need not have a visualization layer. A failed run remains readable;
[inconsistent evidence](workspace-qualification.md#reading-one-dump-attempt)
does not. Use `readTraceEvents` only for best-effort recovery.

The river contract probe under `packages/map-realization/test`
is a test fixture, not a production instrumentation source or a release gate.

Vary only river density on Earthlike Tiny with map/game seeds 1780185340
and 1780185341, players 0 and 1. Compare the built hosts' river class and
projected mask for normal, dense and normal again. Require change and
restoration, not historical counts. Run for relevant changes to these
inputs, producers or consumers. Do not use this as native verification.

### Offline package resolution

A workspace package name must select the same runtime implementation
from the CLI and from the built recipe. The CLI loads Map Policy and the
adapter through their package exports. At `632c6341b`, Bun also applies
`packages/swooper-physics/tsconfig.json` to emitted recipes. Standard
loads policy source and its metrics entry loads adapter source. Those
redirects date to standalone compiler checks at `367f43e0c`. Nx now builds
the dependencies before the recipe, generators, tests and type checks.

At `7eeede101` the two aliases are gone. Keep Swooper's intentional
authored exports. The CLI, Standard and metrics use the built policy
and adapter. No second resolver or filename rule is needed. Compare
[the emitted maps as well as the grids](workspace-qualification.md#package-resolution-and-staging):
a worker can be byte-identical while a release script changes.

Save no longer starts a child build. In the daemon's
`src/runtime/adapters/`, `map-config-source.ts` reads the
current members in the selected project's order, including the saved revision.
`map-realization.ts` calls the built renderer and passes the files and
a synchronous source check to `Installation.deployFiles` in
`packages/plugin-mods/src/index.ts`. Before replacing the installation,
the installer verifies the staged plan, runs that check and verifies
the tree again under the same claim. Temporary Run remains separate.

### Map realization

Launch inputs, materialization evidence and authorship evidence now have
separate portable entries in `packages/studio-run-workspace/src/`
(`launch-envelope.ts`, `materialization-evidence.ts`, `authorship-evidence.ts`).
The root exports the format, logical names, serialization and verification.
The daemon binds `adapters/studio-run-files.ts` in its map realization
under `apps/civ7-daemon/src/runtime/`. It rereads and verifies the file,
then passes the value to [the renderer](#one-map-program-two-producers).
Keep lease, diagnostics and retention I/O private to their current host;
they have a different lifetime from a single generation request.
See [delivery checks](habitat-architecture.md#run-in-game-delivery) and
[the browser and worker boundary](habitat-architecture.md#studio-execution).

**Independent hosts.** [Map releases](#map-releases) and Controller
install independently. The daemon replaces [the Studio launcher](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/server/studio/engines.ts).
Exercise Play without either named map release. Verify that the installed
Controller includes both UI realms, registration and an initial map script.

**Qualify selection separately from installation.** A
[newly installed row](../../../openspec/changes/studio-live-civ7-proof-gates/workstream/live-proof-ledger.md#running-shell-visibility-before-restart)
once remained invisible after refresh. The only add-on required for local
Play is `civ7-controller`. After applying the requested setup, require
exactly one eligible row for `{civ7-controller}/maps/studio-run.js` and
check that precise script is selected. Do not infer eligibility from a
localized label. Refuse missing or ambiguous selections. Do not enable
mods, restart the game or reload the UI on the user's behalf.

**Read the selection, not a prediction.** Keep `instance.ping` for
discovery. The private `shell.mapSelection` read targets the expected
boot and connection epoch. Controller reads the selected script and
the applied Map parameter in one stable shell document. Count raw
`Maps.File` matches before filtering or deduplication. A change in
`GameSetup.currentRevision` or `Database.changes("config")`, an invalid
selection or a torn sample is not a count of zero. Do not accept a
caller-supplied script as the observation. Operations compares it with
the installed file. In the [catalog trial](workspace-qualification.md#same-map-different-starts),
21 rows with one exact match was valid. A second match hidden from
the menu must still block the start.

**Implemented and tested with the emitted shell.** The Controller's
[`shell.mapEligibility` and `shell.moduleStatus`](../../system/direct-control/GAME-DOOR-INVARIANT.md#shell-module-status)
inspect the candidate without selecting it. A WorldBuilder-only row is
not an ordinary choice. Count matches before filtering and require exactly
one raw row, one standard row, one choice and one eligible choice. Count
configured, installed, explicitly enabled and active mods independently.
The active list was empty before a successful catalog start. Neither
read authorizes a launch. Confirm the temporary row, native choice codes
and module collection shapes in the actual game before relying on them.

**First use.** [Install and enable Controller](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller)
before starting Civ. The initial map is playable without a Studio request.
Play replaces that script at its registered path without reloading Civ.
[Configured Play](native-execution.md#configured-play-with-one-controller)
used that registration for two Heartlands drafts and one Standard draft
with both named releases absent.

#### Configured draft setup

**Setup admission.** The Standard-size, six-player case is a regression
fixture, not a product limit. Both recipes consume the [same size and
player bounds](../../../packages/mapgen-game/src/setup.ts). Regenerate
both products' metadata when changing `studioDraftSetup`. The
[host predicate](../../../apps/civ7-daemon/src/runtime/adapters/map-realization.ts)
checks the recipe and registered slot. [Operations](../../../services/civ7-operations/src/service/model/policy/run.ts)
checks the request. Controller checks the effective shell choices.
The resource label remains [request metadata](../../../openspec/changes/studio-run-browser-originated-contract/workstream/browser-originated-live-check.md)
unless a native effect is demonstrated.

**Submission.** Studio's **Play** action calls `runInGame.start` once.
Freeze one [launch envelope](../../../packages/studio-run-workspace/src/launch-envelope.ts)
from the current draft. Preserve its full settings, both signed seeds,
size, requested player count and setup through admission and recovery.
Use the existing Local API and Operations writer for every caller. The
daemon verifies the Controller's draft registration, pins the main-menu
boot and connection epoch before generation, and verifies the installed
draft under the same claim. Named Start keeps its installed script.
Both paths share [Controller setup and Host](../../../services/civ7-controller/src/service/modules/shell/model/policy/start.ts).

| Input | Apply and verify before Host |
| --- | --- |
| Saved setup, if selected | Recheck the exact ID, filename and display name against host inventory before generation and before load. Require native confirmation on the pinned shell at a new setup revision. A name cannot establish file-byte identity. |
| Ruleset and age | Apply explicit choices over the loaded baseline first. Re-evaluate available sizes and choices under those rules. |
| Map and roster | The draft fixes the registered script, map and game seeds and size. Check native limits. Size can reset slots. Resolve requested count or native default, then read actual active slots and verify the local human before applying player choices. |
| Game, map and player overrides | Check availability, writability and legal values for the requested parameter and player. Preserve unedited saved choices. Report a conflict with a reserved input or missing slot instead of dropping it. |
| Ready | Recheck script eligibility, effective values, roster, human and revision on the same shell immediately before one Host call. Withhold Host on drift or incomplete evidence. |

Skip satisfied steps. After each applied step require a pinned read
showing forward progress. Never repeat a setter to wait for a revision.
Preserve possible or observed setup writes on partial failure and identify
the failed check, parameter and player where known.

**Saved settings and sync.** The [file reader](../../../apps/civ7-daemon/src/runtime/adapters/host-reads.ts)
extracts a partial summary. The [shell lookup](../../../services/civ7-controller/src/service/modules/shell/model/policy/saved.ts)
requires one matching local single-player configuration. Pass the native
row's category and display name, not the query mask or the host's label.
Different names can produce the same ID. Disambiguate before selection.
Before replacing the draft, check the file's enabled add-ons against
Civ's exclusions and installed allowances. Reject a missing or disallowed
add-on without changing setup. Incomplete evidence is not proof that a
particular add-on is missing. Do not change the enabled set.

Wait for a confirmed load, then check the configured Controller and map
again before applying overrides. A successful load alone does not prove
that Civ kept the required modules. Keep inferred values separate from
explicit edits. A guessed leader must never become a player override.
Selecting another saved setup replaces prior overrides. Reading a
pre-Host sample leaves the editor unchanged. Offer explicit adoption
only for verified fields of that attempt. If the author has switched
drafts or edited since the read, preserve those edits and ask again.
Label that sample separately from current game settings and seed reads.

Trace [difficulty and speed](../../../plugins/web/app/mapgen-studio/src/app/hooks/useSetupControls.ts)
through `gameOptions` and leader and civilization through the intended
`playerOptions` row. The [editor](../../../plugins/web/app/mapgen-studio/src/app/StudioShell.tsx)
sets **Start position** through `mapOptions.StartPosition`. The desktop
fixture checks the value at simulated Host. In the [native check](native-execution.md#saved-setup-and-overrides),
Controller read back Balanced before Host. A setting alone does not
prove a change to placement.

**Acceptance.** From the main menu play unsaved Large Heartlands with
seeds `-1486618096` and `-1486618097`, a valid leader and civilization,
difficulty and speed. Verify actual choices and slots. The observed
96 × 60 grid and ten founders are comparison evidence for this case.
Load a saved setup, change one game, map and player option and verify
precedence. Refuse a missing slot or unconfirmed load before Host.
Then play an edited revision from the same tab and compare the unchanged
named installation. Preserve standalone preview and the six-player case.

#### Draft dispatch and recovery

**Admission is not attribution.** [Controller counts the raw Maps rows](../../../services/civ7-controller/src/service/modules/shell/model/policy/map-selection.ts)
and requires a unique matching registration and eligible choice before
hosting. The [setup reply](../../../packages/civ7-controller-wire/src/values.ts)
at the baseline omits those counts. A verified pre-Host sample can
report applied choices to [Operations](../../../services/civ7-operations/src/service/model/policy/evidence.ts)
without claiming a loaded world.
Do not infer the counts from a successful Start or borrow a later shell's
rows to fill in the missing evidence.

**Protect one Start.** Operations claims the writer and installation
before admission. Hold both through verified installation, setup, the
single launch call and cleanup. In a fixture, pause dispatch and try
a conflicting Save, another Run and a standalone deployment to the same
installation. Require no competing writes. In `ownership.ts`, release
the installation after cleanup and keep the writer through the final
record update. A lost reply never schedules another launch.

**Try the next revision.** Keep status recovery read-only. Give the
author a separate action to start a new game with a fresh request ID
and the current settings. Once the writer is free, that request can
replace the temporary script at the same path. Verify the latest bytes
and the effective setup again. Keep A's status separate from B's.

For a controlled comparison, change only the request. Keep version,
settings and seeds identical. Match B's request, artifact, manifest,
configuration and launch digests to one fresh generation and completion
pair. The last two digests also match A. Reject stale A, mixed or
duplicate series and a lost log prefix. This tests which draft executed.
[Which game is current](native-execution.md#which-launch-produced-this-map)
requires separate evidence.

**Keep Save stable and Run ephemeral.** An interactive Save renders the
[complete current catalog](habitat-architecture.md#source-and-build-outputs)
in memory. Use `project.plan(configs)` with all declared members in
order. Append the saved map only if its ID is outside that set.
The daemon checks the selected revision, reads fresh sources and installs
the verified tree. [Reinstalling A after B](workspace-qualification.md#reinstall-a-saved-map-without-editing)
does not require a release build. A standalone catalog build is a separate
caller, not a prerequisite for Save. Neither a file plan nor a receipt
from a previous installation proves the current state. Run uses only
`draft.plan(manifest)` to produce `maps/studio-run.js` in the Controller.
Neither named map installation is consulted or changed.

### Map releases

`apps/map-releases` owns the release declarations, staging and installation.
Each `nx run map-releases:build-<slug>` writes `dist/<slug>/` and an adjacent
`dist/<slug>.json` inventory inside the app. `deploy-<slug>` installs only
that product. Aggregate `build` includes all three. Aggregate `deploy`
installs only Swooper and Heartlands in sequence. The pack is opt-in.
Keep the Swooper reference separate. `build:studio-deploy` stages
`dist/studio-deploy` for comparison. `deploy:studio` requires a saved
revision and an explicit Mods directory. Interactive Studio Save runs
neither target.

| Slug | Module ID in Civ VII | Installed folder | Membership |
| --- | --- | --- | --- |
| `swooper` | `swooper-maps` | `mod-swooper-maps` | Standard’s shipped catalog |
| `heartlands` | `orison-heartlands` | `orison-heartlands` | Heartlands’ rerollable map |
| `pack` | `civ7-map-pack` | `civ7-map-pack` | Explicit selections from both recipes |

**Select sources.** In `apps/map-releases/src/products/releases.ts`,
the Civ VII Map Pack chooses `swooper-earthlike`,
`swooper-desert-mountains` and `sundered-archipelago` from `standard`, plus
`orison-heartlands` from `orison-heartlands`. Resolve each recipe and
configuration ID together. The project file must match both and pass
that definition’s release checks. A saved variant outside the shipped
catalog can be selected explicitly. Use the full `<id>.config.json` created
by Save As in the recipe’s project directory. A browser export alone
does not create that file. A variant can share its parent’s sort index.
Editing a selected source affects the next build. Only deployment changes
the installed pack. Keep the recipe’s membership intact. A second pack
needs its own declaration, identity, build and deployment targets and
proof. It can reuse an existing map ID because the module qualifies the
script. Scope text and effect keys independently across both packs.

Reject a missing member, an incomplete file or a setup-bound continental pin.
Two recipes may save the same ID, but one pack must refuse that pair
before staging because both need `maps/<id>.js`.

**Render once.** `buildMapPackFilePlan` in `@civ7/map-realization` uses
the existing program per recipe and one registration plan. Keep authored
names and hashes in the inputs. Qualify the displayed names and text
keys by pack. Bind Heartlands’ `MapSeaLevel` exclusion to its exact file.
Emit Standard’s hazard data once per pack with matching pack-specific
keys, text and script aliases. Resource placement stays with the selected
recipe. The pack declares only the game’s `base-standard` dependency.

**Check the installed choice.** Match each shell row to exactly one game
import and nonempty script. For `civ7 game start` supply the manifest ID
with `--mod-id` and the configuration ID with `--map-id`. The [installed selector](../../../apps/civ7-daemon/src/runtime/adapters/maps/installed-map.ts)
requires `{<module-id>}/maps/<id>.js`. A label cannot resolve ambiguity.
A changed sibling invalidates the prepared inventory. Manual selection
needs no Controller. The [automated launch](#named-launch-and-restart)
also requires the live shell checks.

**Prove independence.** In a disposable directory, install just the pack,
then compare it alongside both standalone mods and Controller in either
order. Check labels, effect keys and script selection across the union.
Use temporary complete Save variants from each recipe. Compare settings
and envelope hashes with the selected files and the bytes after the input
line with the recipe program digest. Editing a variant changes its input
while keeping that program. These fixtures add no shipped members.
A missing pack-only input must leave named builds usable. Studio Save
must leave the installed pack unchanged until explicit redeployment.

### One map program, two producers

**Original two-producer proof at `b8e0e64b2`.** See the [catalog and installed draft comparison](workspace-qualification.md#catalog-and-temporary-map-installation).
The [run operator](ACTOR-ROLE-OUTCOME-MODEL.md#run-operator) updates a
draft without changing any installed catalog. The daemon consumes the
selected product directly. The Controller app assembles the initial
script, map registration, required data and UI scripts in one build.

Follow [map configuration and operations](PRODUCT-AUTHORITY.md#map-configuration-and-run-operations),
[realization chains](SYSTEM-MODEL.md#mapgen-realization-chains),
[app ownership](TOPOLOGY.md#app-cards) and the
[Run outcome](OUTCOME-MODEL.md#map-run-operation). The second independent
producer is the case anticipated by [ADR-019](../../system/ADR.md#adr-019-concrete-civ7-map-adaptation-belongs-to-the-mod-realization).
Preserve [ADR-016](../../system/ADR.md#adr-016-swooper-physics-definition-and-civ7-realization-are-separate-projects):
neither the daemon nor Studio imports the release application for Save or Run.

| Sole owner | Files and relationships | What stays out |
| --- | --- | --- |
| Map realization | [`packages/map-realization`](../../../packages/map-realization/README.md) uses `package@3`, Nx project `map-realization` and tag `role:map-realization`. Its public `mapHosts` binds each recipe to project and draft plans. | No filesystem effects in the renderer, game exports or copy of the recipe. |
| Release apps | `apps/map-releases` stages each [declared release](#map-releases) independently. `apps/civ7-controller-mod` uses `buildStudioControllerModFilePlan` to assemble the local host. Check each inventory and registration independently. | No Run manifest, daemon dependency or second compiler. |
| Map Operations | `apps/civ7-daemon/src/runtime/adapters/map-realization.ts` uses current sources for Save and the verified request manifest for Run. Both call the built renderer and install under a claim. `services/civ7-operations/src/service/model/policy/{run,evidence}.ts` checks correlation and owns cancellation and settlement. | No Nx child, no per-request bundler, no browser-selected paths. Keep the Local API and host lifetime independent of the release build. |
| Platform | Transfer the embedded-import and file-plan checks with their code. Restrict the new role in `eslint.config.mjs` and the [taxonomy](../habitat-harness/taxonomy.md). Account for every new, moved and removed proof in the independent policy comparison. | No general permission for packages to import engine modules. No new generic plugin kind. |

[The build](../../../packages/map-realization/src/tools/build.ts) compiles
`src/map-script/program.ts` once per recipe. It binds the typed `./definition.js` import
to `@swooper/swooper-physics/map` or `@civ7/orison-heartlands` and embeds
both programs as strings in `dist/index.js`. Select exactly one program
for each script. [The bootstrap](../../../packages/map-realization/src/map-script/bootstrap.ts)
selects the supplied envelope and calls `@civ7/mapgen-game/loader` when
Civ loads the script. Keep static game imports,
the encoder and TypeBox compatibility in that body. Prefix it with one
safely encoded module-local input, after the Run header when present.
Do not search and replace code, share mutable globals, load the game in
the daemon, or install an extra sidecar. The catalog uses native seed
and catalog hashes. A Run uses the requested calculation seed and all
five correlation fields. Neither can grant itself launch authority.

**Proof before acceptance.**

1. Build against the emitted Standard recipe and Heartlands map. Check
   each program against its own digest in `dist/program.json`. Test
   cache invalidation by changing a reachable
   implementation without changing the input schema, then restoring it.
   Both hosts must consume the new program and restore the original.
   Missing output cannot fall back to private source. Check allowed and
   forbidden imports, public types and the final embedded ESM separately.
2. With the release app absent, the emitted daemon adapter must install A
   and then B under fresh claims in a disposable destination. Change only
   request ID. Keep both input digests, change request, artifact and
   manifest identity. Bind paths, sizes and hashes **before** writing.
   Check the script digest before and after replacement. Verify all other
   Controller files are unchanged. Preserve both request records.
3. Independently read the shell row, game import, referenced data and text.
   Evaluate the installed scripts in isolated realms. Check the actual
   envelope, escaped text, hook registrations, correlation and seed source.
   Alter the draft separately to prove sensitivity. A wrong script under
   the expected header, a redirected row, a missing file or cancellation
   observed before promotion must not replace A. Failed or interrupted
   readback after replacement is uncertain. After verified installation
   but before native dispatch, cancellation stops the launch. It does
   not undo the installation. A public Run status is not an inventory.
4. Stop if the runtime needs a host import, two compilers, a weaker check,
   an unreviewed policy change or a release-app fallback. An installed
   artifact proves neither activation nor the identity of the current game.

### Named launch and Restart

**Two separate decisions.** Studio Start cannot perform either action. The
[shell policy](../../../services/civ7-controller/src/service/modules/shell/model/policy/start.ts)
targets the Controller's registered script for drafts. A named launch
must leave the catalog, authored source and draft script untouched.

Use distinct request kinds on the authenticated Local API. Retain the
request ID, action, frozen inputs and daemon-issued target before sending.
The target includes daemon identity, realm, boot and connection epoch.
An epoch from a separate CLI connection has no authority on the daemon's
socket. Operations checks the original actor and request against history,
claims the shared writer without queuing and checks again. A duplicate
returns its existing receipt. Refuse a reused ID with different inputs.
Require a fresh target for a new action.

**Start an installed map.** Call [start.prepare](../../../plugins/server/internal/civ7-local/src/start.ts)
with the request ID, mod ID, map size and both signed seeds. Stop on a
missing result. Retain the returned request intact before calling
`start.send`. Use `start.receipt` on that same request after a lost
response. The selected script is output evidence. A null receipt,
`possible` setup writes or an `unknown` Host requires investigation.
Even `returned-true` only reports the native return value.

[Operations](../../../services/civ7-operations/src/service/model/policy/start.ts)
resolves the requested ID through
the host's selected installation and one registered native `Maps.File`.
For example, `orison-heartlands` belongs to its own mod. The Swooper
catalog cannot establish its identity. Bind the owner, exact script,
installed file inventory digest, size, both signed seeds and shell
target. Reject caller paths, display names and ambiguous rows. Do not
load a release app or maintain a second registry. A digest of observed
files pins that selection. Claiming equality with a published release
also requires a trusted release inventory.

1. Extend [installation ownership](../../../apps/civ7-daemon/src/runtime/adapters/target-ownership.ts)
   to this request. Verify the selected directory and complete file plan
   under the claim. The [idle check](#check-installation) would see its
   own lock. Share the [tree reader](../../../packages/plugin-mods/src/installed-tree.ts)
   inside the Mods provider, checking the held claim in place of idleness.
   A mismatch stops the launch without installing anything.
2. Give Controller a distinct typed shell action. Require the selected
   map and Controller mods, one eligible row and one matching choice. Apply
   script and size before seeds. Record possible setup changes before the
   first setter. After a change, wait for a new setup revision and recheck
   the domain, roster, native settings, installation and target before
   Host. Allow a valid starting roster of six to change to Large with
   ten visible participants and one human. Refuse a final roster of six.
   Withhold Host on partial setup, timeout or drift.
3. Persist possible Host dispatch before calling `Network.hostGame` once.
   Hold both claims through the result. Record the returned Boolean or
   uncertainty separately from any later game observation.

**Restart the observed game.** The authenticated [Local API](../../../plugins/server/internal/civ7-local/src/game-action.ts)
exposes three Restart calls. Keep the request ID and the result of `restart.target({})`
before calling `restart.send({ requestId, expectedTarget })`. A null target
stops the attempt. A target alone makes no promise of eligibility.
[Operations](../../../services/civ7-operations/src/service/model/policy/game-action.ts)
uses the same writer without a file claim. Play checks the actor and
current game under that reservation. Controller
rechecks the same started game and native eligibility immediately before
the call. Follow the Civ 1.5.1 pause menu (`pause-menu-model.js`, lines
71–78 and 335–346). Refuse saved games, multiplayer (including hotseat),
a previous age, a script ending in `huge.civ7map` (case insensitive),
or missing evidence. Record possible dispatch before one
`Network.restartGame()`. Supply no seeds. Neither action triggers Begin.
[The authoring trial](native-execution.md#the-local-authoring-loop)
shows why a changed native seed can coexist with an embedded draft seed.

Use `restart.receipt` with the original pair after reply loss. Observe the
current game separately with the [manual summary](#manual-map-summary).

**Begin deliberately.** Call `begin.prepare({requestId})` only for a
loaded game waiting for manual readiness. Keep the result, including
`action: "begin"`, and stop on a missing response. `begin.send` claims
the game writer and resolves the waiting participant again on the
original target. Play verifies that participant independently before
Controller can call `UI.notifyUIReady()` once. No turn panel, map
installation or Start receipt is required. After response loss use
`begin.receipt` with the retained request. A sent notification does
not prove that play started.

**Return to Menu.** Keep the complete `returnToMenu.prepare` result.
The CLI requires `--discard-unsaved-progress` with `--send`. Operations
keeps one pending review per actor on this daemon. A new send consumes
the matching review and rechecks the target, player and turn. Play checks
the reviewed turn against fresh evidence. Controller can still refuse
after a session transition on the same boot. Dispatch alone cannot
confirm arrival at the menu.

**Recover any of the three transitions.** Use the original request with
the matching receipt route. Operations checks the action kind, request ID,
actor, game endpoint and digest of the original submission, including its
original daemon target. A replacement daemon can read a matching record
without a new review or game connection. `sent` confirms dispatch only.
`not-dispatched` rules out a send for that attempt. A missing or mismatched receipt, failed
lookup or `indeterminate` leaves the caller uncertain. Never resend.
The [CLI and daemon fixture](../../../apps/civ7-daemon/test/runtime/return-to-menu.ts)
checks one native attempt across reply loss and daemon replacement.

**Acceptance checks.** With a disposable installation, admit a named
map without writing a draft, verify unchanged files and count one Host.
Change the choice after setup and count zero Hosts. Replace the observed
game before Restart and count zero calls. Hold either action open and
verify a competing Save or autoplay request cannot enter. Lose the
reply after dispatch and fail the final record write. A replacement
daemon must answer the original status lookup without native access or
replay. A different installation cannot settle the launch. Do not issue
a fresh ID to retry an uncertain action. Missing or inconclusive evidence
stays unknown even if another game reports the same script, dimensions
and seeds.

### What a Run can report

The default daemon supplies no Start adapter. Operations refuses a new
Start before claiming a writer, creating a file or contacting the game.
The [selected local session](habitat-architecture.md#run-in-game-delivery)
can dispatch once per eligible request. Its [Start adapter](../../../apps/civ7-daemon/src/runtime/adapters/studio-start.ts)
returns no separate setup, runtime or log samples. The table distinguishes
what Operations can verify when those observations are available.

| Question | Owner and evidence | Limit |
| --- | --- | --- |
| Did the intended files arrive? | The daemon reads the deployed bytes. Operations checks both scripts and their exact marker sets before launch. | A contradiction stops dispatch. It cannot undo a promotion. |
| What did generation report? | Given fresh, bounded log messages, Operations compares each payload with the admitted manifest. | Missing observations are gaps, not contradictions. Matching messages do not identify a load. |
| Did Civ acknowledge Start? | Operations records the Host return for the exact submission. | A positive return proves acknowledgement. A lost Host reply leaves dispatch uncertain. Neither identifies a load. |
| Which game is open? | Controller reports the current observation. Operations retains it separately from setup and generation. | While `runtime.loadedArtifact` remains unresolved, the map is unverified even if both seeds and dimensions agree. |
| What can a client do? | Read the receipt or copy diagnostics. Studio and the CLI use the same Local API. | Do not retry a launch, expose raw payloads or turn a healthy connection or a successful Save into Run success. |

**Recover a lost reply.** The [tab session](../../../plugins/web/app/mapgen-studio/src/features/runInGame/session.ts)
stores the original daemon identity, UUID and frozen launch inputs, including
both seeds. Start, status and cancellation take the same [attempt](../../../packages/studio-run-workspace/src/launch-envelope.ts).
If the browser cannot retain the submission, stop before sending. Operations
checks the actor, installation, source and game target. A replacement daemon
can return A's original record. Missing, expired or mismatched evidence leaves
A unknown. Reconcile by reading, never by resending.

**Desktop interaction in isolation.** Exercise the built editor and daemon
with `mapgen-studio:test:run`. Use the shipping editor and startup flags
without substituting a test editor or injecting the Start adapter.
Compare the submitted recipe and emitted program with the expected draft.
In the mesh example, eight and nine plates produce 16 and 18 worker sites.
A changed script header alone cannot establish that the edit arrived.

Check both halves independently. Standalone Studio cannot offer Play
even if a daemon is running. Local Studio needs a matching authenticated
host with draft Start enabled. Keep the [original attempt](../../../packages/studio-run-workspace/src/launch-envelope.ts)
available for Check when selection disappears. Confirm default refusal
before writes in `civ7-daemon:test:runtime` and shared editor behavior
in `mapgen-studio:test:shared`.

[The draft panel](../../../plugins/web/app/mapgen-studio/src/app/DraftGameConsole.tsx)
keeps two submissions across reload alongside the current edit. Compare
their normalized launch inputs, not edit counters or the loaded world.
One click can deliver the same POST more than once if the connection
closes before headers arrive. A `beforeWrite` conflict or outage describes
one delivery. It cannot rule out another copy of B. Keep B available for
an exact status check even if the first lookup finds nothing. Count
admissions, deployment attempts, promotions and host calls by request ID.

**Distinguish admission from the outcome.** A normal Start response can
arrive while Operations still owns the writer. Its initial `none` and
`withheld` describe the point of admission. Show **In progress** and offer
**Check** for that attempt. Never turn a running snapshot into a refusal.

**Preserve a positive Host reply.** At `1fae297d5`, [Operations](../../../services/civ7-operations/src/service/model/policy/run.ts)
uses the failure path even when the adapter simply lacks load observations.
At `b583160c5`, the [draft panel](../../../plugins/web/app/mapgen-studio/src/app/DraftGameConsole.tsx)
already recognizes the settled `uncertain` receipt with `host: returned-true`
as acknowledged. Preserve that reading for older receipts. For new attempts,
record acknowledgement directly. Missing attribution alone warrants
**Map unverified**. Report an actual observation or cleanup error separately
without losing the Host result. Check recovery after reload with both
receipt forms. Neither may trigger another Host call.

**A turn answers a different question.** If this tab has a settled
`runtime-control` receipt with `host: unknown` and a current turn,
show the turn and **Map unverified**. Keep the receipt and read-only
check in **History and diagnostics**. Restore the warning when the
observation goes stale. A missing browser response still needs the
original request checked. An unrelated caller's activity cannot settle it.

For a settled `runtime-control` failure with `setupWrites: none` and
`host: withheld`, show **Last Start withheld. No setup commands ran.**
A current turn takes precedence. Control loss and an ineligible setup
can produce the same receipt. It cannot diagnose settings or rule out
file replacement. **Check** in **History and diagnostics** reads the
saved result. It cannot test a corrected setup. When allowed, only a
deliberate new **Start** submits the current draft.

**Control loss at setup.** In the desktop rehearsal a watcher polled
between inspection and the first setup write. With the compiled
Controller's opposite-realm refusal delivered, each draft reached the
simulated host once. Losing that reply to a closed socket withheld the
second Start before setup writes. Reload and History replayed neither.

**Trace a lost host reply.** Run `nx run mapgen-studio:test:run`. Only the
paired fresh Small trial enables the daemon's private loopback collector.
After writer drain and telemetry shutdown, [the trace check](../../../apps/civ7-daemon/test/runtime/start-trace.ts)
follows each `runInGame.start` from `server.operation` through the Operations
`service.operation` by parent ID. Admission can return before the writer
finishes. Follow the same trace through shell ping, inspection, settings
and human changes with readback, then `shell.hostStart`. Each exchange
has one ticketed begin. Only a pending take permits another take.

For A the peer collects a ready host result and closes the socket before
sending it. Both the final `tuner.take` and `controller.exchange` are
`indeterminate`. The receipt leaves the host outcome unknown. Checking A
must send no further command for A. After A settles, the author's second
Start opens a new connection through the same managed provider. B ends
with a ready take and `returned-true`. Neither trace identifies the loaded
world. The browser and game document emit no spans for this check.

**Draft and named Start, Begin and Restart.** The [Controller link](../../../packages/civ7-controller-link/src/index.ts)
continues a sampled host span through `shell.namedInspect`, `namedApply`,
`namedHost`, their draft equivalents and the game observe/send pairs. For installed maps,
Operations binds the daemon adapter once during preparation and again for the
admitted send. Each binding precedes the first installation read for that phase.
Both Start adapters carry only the sampled parent and tracer into Controller calls.
An absent span cannot establish refusal. A ready `tuner.take` still needs a
matching nested reply.

| `controller.outcome` | What the link established |
| --- | --- |
| `returned-true` or `returned-false` | Host acknowledged or declined Start. Neither identifies a loaded map. |
| `unknown-void` or `unknown` | Host returned normally without a value, or Controller gave no specific return evidence. Acceptance remains unknown in both cases. |
| `dispatched-true` or `dispatched` | Begin or Restart returned literal true, or Controller reported dispatch without that detail. Neither proves the resulting turn. |
| `native-indeterminate` | Controller replied but could not confirm Begin or Restart dispatch. |
| `indeterminate` | After possible submission the link could not establish a valid correlated result. Check the ticket, collection and reply validation. |
| `refused` | The target or action failed a check. Inspect the typed receipt for the reason. |

Pair the [Controller](../../system/direct-control/GAME-DOOR-INVARIANT.md)
with the matching wire reader. Older readers reject the additional return
field. Keep the [daemon export list](../../../apps/civ7-daemon/runtime/telemetry.ts)
aligned with the [dispatch tests](../../../packages/civ7-controller-link/test/semantics/dispatch.test.ts)
or a local outcome can disappear during export. Tracing never changes
the receipt, authorizes a retry or gates Play.

**Withdraw a missing request.** Only after a lookup misses on the original
daemon can Studio ask to cancel with `condition: "only-if-unadmitted"`.
Operations records the exact cancellation before accepting any delayed
delivery or returns the existing attempt without cancelling it. Read the
same receipt after a lost response, even after it leaves recent activity.
An empty history or a new daemon cannot close a missing request.

**Report only confirmed effects.** Allow cancellation only before
Operations enters native dispatch for that exact attempt. Cancellation
does not undo installation. A native refusal requires proof of zero native
writes. Partial setup or a lost native reply leaves the outcome uncertain.
Report setup writes separately from the host result. A true return means
the game acknowledged Start, not that the map loaded. A lost host reply
means the game may have started. A progress phase or an empty active list
cannot establish dispatch. Neither status recovery nor a later explicit
game requires attributing the previous world.

Keep the offline comparison separate. A complete archived packet is an
input to Standard's parity analysis, not a service receipt. The renderer's
`build:river-contract-probe` and `build:elevation-contract-probe` produce
instrumented test maps. The generic Studio evidence reader inspects a
catalog script or saved log. It neither runs those fixtures nor measures
native rivers or elevations.

### Check installation

**[Delivered in #2408](migration-resumption.md#6w-check-a-saved-installation).**
The [two-catalog trial](workspace-qualification.md#reinstall-a-saved-map-without-editing)
shows why a receipt cannot answer this question. A and B both saved.
Both project files survived. Only the last selected catalog was on disk.

*Would installing this saved project copy now produce the files at the
configured destination?* Exclude edits in the working draft.
Do not use this check to resolve a lost Save, authorize
a retry or infer which map the game loaded.

The diagram follows an authenticated read that starts while no writer is active.

```mermaid
sequenceDiagram
    participant Studio
    participant API as Civ 7 Local API
    participant Ops as Operations
    participant Host as Daemon adapter
    participant Mods as Installation reader
    Studio->>API: Saved map ID and canonical digest
    API->>Ops: Authenticated saveDeploy.checkInstallation
    Ops->>Ops: Read idle writer generation
    Ops->>Host: Check destination and verify saved copy
    alt Source changed or confirmed removed
        Host-->>Ops: source-changed
    else Verified copy
        Host->>Mods: Compare complete catalog plan with bound files
        Mods->>Mods: Read tree, revalidate sources and read tree again
        Mods-->>Host: matches, differs or unavailable
        Host-->>Ops: Result after destination recheck
    end
    Ops->>Ops: Recheck writer generation
    Ops-->>API: Result, observation time and daemon identity
    API-->>Studio: Observation
    Studio->>Studio: Discard a stale result
```

- **Operations** owns the read next to Save. Forward the authenticated
  actor through the existing Local API. Require the same numeric
  `Ownership.ticket()` at both ends. A writer could start and finish
  during the read. Do not acquire a writer, publish events or add records.
- **Daemon** binds the project and Mods directory at composition. Compare
  the canonical envelope with the submitted starting digest. Derive the
  file digest from those same source bytes for `readDeploymentCatalog`.
  Render the shipped members plus the selected map in memory using the
  same file plan as Save. No caller paths, staging, build, game or Tuner.
  Use the existing daemon telemetry allowlist for the method name only.
  Keep source names, digests, payloads and paths out of exported data.
- **Delivery** compares relative file paths and bytes under the bound
  destination.
  `packages/civ7-mod-install` compares supplied evidence. The `packages/plugin-mods`
  filesystem adapter checks the physical directory, lock absence,
  safe regular files and stable inventories around source revalidation.
  Make no changes, including locks. This is an observation, not exclusion
  of external writers.
- **Studio** labels the checked copy and observation time. Keep an
  unresolved Save separate. Discard a late result after another check,
  document replacement, starting-copy change, write, deployment notice
  or reconnection. Verify the responding instance and start time.

| Evidence | Result |
| --- | --- |
| All expected and installed paths and bytes agree | `matches` at the time checked. |
| A stable difference, including no mod under a verified Mods directory | `differs` even if the selected script matches. |
| A different admitted project copy or confirmed removal | `source-changed`. Review the project list before replacing the draft. |
| Busy, unbound, unreadable, unsafe, incomplete or changing inputs | `unavailable`. Never fall back to a previous result. |

The [daemon test](../../../apps/civ7-daemon/test/runtime/check-installation.ts)
uses empty history, refuses guests and caller paths, and detects a menu
change with the selected script intact. A claim acquired and released
during the read invalidates even a provisional source change. The
[Studio tests](../../../apps/mapgen-studio/test/controllers/openMap.test.tsx)
discard delayed replies even when the reopened ID and digest are identical.

### Lost Save reply

**A draft is not a receipt.** Studio keeps the opening copy and working
values in shared browser storage. Before dispatch, it records the exact
request in the submitting tab's session storage. If it cannot retain the
request, it sends nothing. The record holds no host token or filesystem
path. It grants no permission to write.

While the original document stays open, a verified result may update its
baseline. After reload the draft may belong to a different tab. Show the
submitted map, request ID and historical outcome alongside the editable
map. Never adopt a result into the restored draft. An unreadable record
or an unmatched request cannot establish success. A closed tab or cleared
storage may leave no request to query.

**Keep draft for Save As** discards the local lookup, not the service
operation. Keep Current unavailable across reloads, imports and failed
attempts. Only opening a project copy or adopting a successful Save As
establishes a new target. See the [two-tab trial](workspace-qualification.md#interrupted-save-as-in-two-tabs).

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

**Recovery evidence.** The [isolated Save](workspace-qualification.md#one-shared-save-at-632c6341b)
proved a restart retaining A. A separate daemon test used a different
store with the same ID and payload. A historical receipt does
not prove what is installed now. Compare installed bytes separately.
Advance the submitted baseline only on confirmation of both write and
installation, and only for the original document generation. Keep later
edits dirty. Never rename or replace a different document.

The following interleaving is a design case. The integrated trial used a
replacement daemon with a completed A, not a newer active operation C.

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

**Project source.** Operations admits one Save, but an external editor
does not share that lock. Studio's starting digest protects the opening
copy. The daemon's `map-config-source.ts` separately checks the
file it actually displaces, even when the bytes match. On failure,
Studio's `incompleteSaveMessage` uses the same facts for immediate feedback
and Previous Save. [Preserve competing edits](habitat-architecture.md#if-another-editor-saves-during-publication-or-recovery)
and inspect deployment separately.

**Installed directory.**

The [pre-migration installer](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/plugins/plugin-mods/src/index.ts)
replaces a directory wholesale. Studio admission does not exclude a
separate production deploy. In the stable install adapter, exclude other
writers through replacement or condition restoration on the deployment
identity under the same exclusion. Save A installs X and loses its
receipt. Production B then installs byte-identical X. A's recovery must
not restore the previous tree over B. Assert zero destructive writes on
uncertain ownership and report the conflict to Civ 7 Operations. A digest
identifies content, not the writer.

Named maps and Controller registration both use `packages/civ7-mod-format/src`.
`manifest.ts` renders ordered, scoped item actions and validates references.
`text.ts` renders English localization. `paths.ts` indexes relative file
names shared with the installer. `@civ7/mapgen-game/registration` derives
map rows, scripts and loader actions from the selected contributions.
Release apps and the daemon write their respective plans. Test the resulting registrations
against product intent, not just emitted files: a manifest and its directory
can agree while omitting a whole contribution. The community builder in
`packages/sdk/src/core/Mod.ts` still serves legacy consumers; it is neither a
dependency of the new renderer nor the authority for game actions.
The [private Dacia release](workspace-qualification.md#dacia-release) keeps
its choices in `apps/dacia-civ-mod/src/civilizations/dacia.ts`. Its
`src/mod.ts` assembles the selection; `src/build.ts` writes `dist/mod/`.
Validate the asset URI against the emitted imports before blaming deployment.
Keep the pure plan in `packages/civ7-mod-install/src/{index,installation-plan}.ts`.
The CLI, release adapter and Play each supply the native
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

1. **Workspace:** keep the [offline author workflow](workspace-qualification.md#integrated-offline-workflow-at-632c6341b)
   and [installed draft](workspace-qualification.md#catalog-and-temporary-map-installation)
   reproducible when the SDK or a consumer changes. Check the outputs each
   host actually loads. Neither a graph comparison nor local CI proves a
   hosted run.
2. **Live Control.** The [saved draft](native-execution.md#saved-setup-and-overrides)
   reached Host once. In that trace the [Tuner read](../../system/cli/OPERATIONS.md#trace-a-local-api-read)
   reported `tuner.rejection=non-json`. This explains why the reply was
   unreadable, not whether the game accepted Host. Do not retry.
3. **Map Operations** requires [the link to the first live load](native-execution.md#which-launch-produced-this-map)
   for verified completion. A generation log can identify the draft used in
   that execution. It cannot identify the current game. Keep preview and
   Save independent. A recovered Save proves a past effect, not the current
   installation or permission to write again.
4. **Studio:** retain the [reopened draft](workspace-qualification.md#reopening-a-draft-after-reload),
   [interrupted Save As](workspace-qualification.md#interrupted-save-as-in-two-tabs)
   and [competing edit](migration-resumption.md#6y-preserve-a-competing-edit)
   checks when changing recovery. All passed offline. Keep the submitted
   request separate from later edits. Report source and installation
   outcomes independently, including when either remains unknown.

The previous command and procedure inventories are comparison inputs.
Keep offline operator guidance about shipped actions. Retire speculative
commands and stale links. Check retained invocations through the real host.
When dropping a command, distinguish a deliberate retirement from a gap
that still blocks release. Do not manufacture placeholder implementations.

# Civ 7 migration: restart goals

**Resumed on 2026-12-28.** The standing team owns the offline workflow.
No game launch, live profile or installation, hosted configuration change
or release is authorized. The previous large goal below is historical.

The outcome is one author workflow: edit a map in Studio, verify the
offline preview, save it once, and inspect the same operation from the
CLI. The eventual live extension must identify the game that actually
loaded that map. A matching seed, a successful request or a green build
cannot establish that identity.

## Integration order

Use the [steward directory](../../process/STEWARDS.md)
and send the affected owners only changes since this checkpoint.
Confirm the assignment with each owner. Read **Civ-7-Migration-Restart.md**
in the private Civ director folder and check the refs,
dirty files and independent approval **before** any install or sync.
If they differ, reconcile the differences with the owner first. Never
regenerate an approval from the candidate. Do not substitute a temporary
owner for a paused steward.

**Shipping is the base, not the replacement proof.** [#2396](https://github.com/mateicanavra/civ7-modding-tools/pull/2396)
landed the published pair at `ac8b3dde4`. Keep the [pinned comparison](workspace-qualification.md#shipping-boundaries-and-the-paired-upgrade)
separate. A one-line JSDoc correction (`812f13336`) is the only change
from the original control. Isolate fault injection from the build producer.
Qualify the [integration stack through `startup`](#integration-boundaries)
as one build. Keep later documentation handbacks separate from that identity.

Qualify the [published Habitat 0.38.0 pair](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52397551560)
separately. [HAB-252](https://linear.app/mateic/issue/HAB-252) established
the Play-to-CLI client boundary, not an upgraded workspace. Move Play,
Controller and Operations with their consumers to [service v8](habitat-migration-design.md#service-and-caller-contracts).
Retain independent required-policy coverage. An opaque service cannot be
tested by calling its hidden constructor.

There are two builds, but only one full caller replay. After the pinned
comparison, Platform qualifies the integrated build. Delivery identifies
its actual outputs. Only the director-accepted set goes to the callers.
Run the read-only previews and Controller fixture concurrently. On a shared
checkout, finish those reads before Save: the real producer can rebuild
dependencies that the other callers have open. Recheck the original
inventory both with the new map staged and after removing the fixture.

```mermaid
flowchart LR
  A["1. Shipping patch"] -.-> M["Select accepted main"]
  B["2A. Pinned baseline"] --> I["2B. Integrate and requalify"]
  H["0.38.0: services and consumers"] --> I
  M --> I
  I --> D["Identify the outputs"]
  D --> P["3. Offline preview"]
  P --> S["4. Shared Save"]
  P --> R["5. Accept the map workflow"]
  S --> R
  F["6. Controller map fixture"] --> V["Verify the integrated Controller"]
  D --> V
  V -->|"Release shared checkout"| S
  V --> L["Live Controller with approval"]
  R --> G["Prove Run in Game with approval"]
  L --> G
  classDef control fill:#244e83,color:#fff,stroke:#82bafa
  classDef proof fill:#19583f,color:#fff,stroke:#83bfa8
  classDef live fill:#805311,color:#fff,stroke:#eeb85e
  class A,B,H,M,I control
  class D,P,S,R,F,V proof
  class L,G live
```

**Pace by dependencies and accepted outcomes, not estimated human hours.**
Each owner finishes one testable step before starting its dependent step.
Run independent work concurrently. Share one integrated build rather than
competing builds. Report the result, the next unlocked outcome and any
blocker. Identify the exact main revision used for integration.
Recheck affected evidence when inputs change. No automatic live access.

Prioritize Studio, the map pipeline and their supporting packages, services,
resources, tools and delivery. Player-only design (7) is separate. Bring
forward only a capability the map workflow demonstrably needs.

## Starting evidence

This is the pre-resumption comparison, not the current work queue.
For decisions after this checkpoint, see [integration boundaries](#integration-boundaries).

| Track | Last known state | Do not infer |
| --- | --- | --- |
| Shipping | `main` at `7d0926f96` includes [#2394](https://github.com/mateicanavra/civ7-modding-tools/pull/2394) and the resource refresh below. Node 26.15.1, Bun 1.5.0, Nx 24.2.1, Habitat 0.37.0. | This tree still has legacy owners. Its tests do not qualify the replacement. |
| Delivery | `agent-civ7-delivery-habitat-0371` at `e635f5436` plus uncommitted `package.json` and `bun.lock`. A fresh check passed 190 tasks and 106 policy applications. CI stopped with exit 130. | The patch is neither committed nor tested on the new main. Preserve the worktree. |
| Replacement | `agent-civ7-cli-habitat-0371` at `b0cb2ec8b`, above Studio `c4300a35e`. Habitat CLI and SDK 0.37.1, Effect 4.2.2. Frozen install, placement, five-topic CLI checks (267 tests) and graph comparisons passed. | The hook stopped with exit 130. No completed integrated CI or served proof on this revision. |
| Earlier proof | [Shared offline workflow](workspace-qualification.md#shared-offline-workflow-at-9ec8e35e7) at `9ec8e35e7`; subsequent Studio review invalidation at `c4300a35e`. | Neither proves current artifact identity, engine fidelity or live operation. |

The historical goal below combined a structural move, caller acceptance
and continuing release obligations. Split by independently observable
outcomes, not by package or branch count. Keep the [design](habitat-migration-design.md)
and [architecture](habitat-architecture.md) as context. The [standing peers](../../process/STEWARDS.md)
own implementation and evidence in their domains; the director accepts
integrated results. Use Linear for changing status.

## What the evidence supports

| State | Scope at the pause | Decision |
| --- | --- | --- |
| Verified | Shipping import boundaries on the merged tree. At `9ec8e35e7`, browser and CLI agreed on six offline grids and observed the same Save in isolated trials. At `c4300a35e`, loss and recovery invalidated stale reviews. | Keep the original revisions and fixtures as controls. None ran Civ VII. |
| Unqualified | Both 0.37.1 changes. Replacement placement and graph membership are known, but the interrupted hook is not a pass. The earlier caller checks are not current artifact evidence. | Complete goals 1 and 2 separately. Repeat 3 and 4 on one identified build, including Save recovery in 4. |
| Designed | One managed daemon hosts the Local API. Operations, not Studio or CLI, authorizes shared writes. Play owns player intent; Controller executes native calls in the game through the host's Tuner connection. | Keep the [ownership and runtime views](habitat-architecture.md). A fixture is not qualification in embedded V8. |
| Unresolved | Launch attribution. Native Explore, ordinary turn completion and player command selection are later questions. | No UI fallback, forced turn, guessed dispatch or blind retry. Keep unsupported operations unavailable. |

### Stack ownership

The original private index is historical (163 heads, eight checkouts and two
fixtures). Use `consolidation.json` to recover the pre-integration stack,
not for new work. Check Git, Graphite and PRs before integration.

| Root off main | Accountable owner | Preserve |
| --- | --- | --- |
| `codex/civ7-habitat-migration-design` | Director | Two documentation branches through `codex/civ7-project-memory`. Reconcile separately from code. |
| `agent-civ7-integration-projection` | Director for integration; Platform for build | Seven branches through `startup` on `ac8b3dde4`. Keep Delivery's shipping receipts separate. |
| `agent-civ7-toolchain-native-nx24` | Director for integration; Platform for build | 48 branches on the path to `b0cb2ec8b`, plus the CLI side leaf below. Main has 14 commits and this path has 172 since `a1418d209`. No blanket restack. |

CLI's `agent-civ7-cli-path-preview` (`c96c7a0b3`) and integrated
`42140ac96` share parent `0637630d9`. All eleven paths changed by the
side leaf have identical contents in the integrated commit. Do not apply
them twice. CLI confirmed that the move-preview handler and test also
survive at `b0cb2ec8b`. Retire the leaf only after CLI confirms them
on the accepted tree. No other replacement branches are independent
merge candidates merely because their own tests passed.

### Integration boundaries

[Resource PR #2395](https://github.com/mateicanavra/civ7-modding-tools/pull/2395) merged at `7d0926f96`. It
pairs [the published 1.5.1 snapshot](https://github.com/mateicanavra/civ7-official-resources/commit/9cca6c6521aa7e5ae2f78d90982acd5d96c2cc18)
with the API and map-policy projections. All 190 local pre-push tasks passed.
Only the pinned control uses `9f6b93e`. The integrated tree uses the new
gitlink and both projections. Replay the consumer checks for Donut sea level, Fish as a staple,
and the changed Ivory and Hides weights. Earlier installed-game evidence
does not qualify the new build.

The director consolidated 158 local branches into 48 on the candidate
path plus the separate CLI leaf (49 total). Each group retained its tip
and all intervening commits. The Graphite parent changed, not the Git
history. The fork remains at `0637630d9`; the 172 commits since the old
base, tip `b0cb2ec8b` and candidate tree are unchanged. The private
`consolidation.json` records original names, survivors, bases and labels.
The original index and bundle preserve pre-consolidation identities.

**Integrate the reviewed destination, not 172 intermediate revisions.**
An ordinary merge at `7d0926f96` conflicts on 67 paths, including 33 in
retired Direct Control. Preserve the source refs and compare every change
since the fork. Do not fold those refs again or replay the duplicate CLI
branch. The reviewed trees form a short Graphite stack on `ac8b3dde4`.
All branch names below start with `agent-civ7-integration-`.

1. `projection` (`1aa8e1dea`): generate the 1.5.1 API projection from Game Knowledge.
2. `owners` (`0ba555d84`): move the matching map-policy producer, authored
   map checks, services, resources, projections and applications as one
   ownership change. Review it by domain. Do not ship a state where a
   removed server, contract package or Direct Control is still needed.
   Select Habitat 0.38.0 and service v8 with their actual consumers.
3. `grid` (`058db2181`): prove both realm registrations and the CLI grid path through the emitted
   Controller. Keep this test independent of browser startup and game access.
4. `save` (`4267ab2f2`): integrate issuer-bound Save in Operations, the Local API and Studio
   together. A browser without its matching service cannot establish recovery.
5. `game-api` (`1fed20fce`): use `@civ7/game-api` for generated game
   declarations. Retain `civ7-api-materializer` as the producer, not an alias.
6. `guide` (`6391af712`): carry the ownership model, project memory and
   working instructions alongside the product.
7. `startup`: include Studio's cold preview repair (`e521354ea`) and the
   [operator guide](../../../OPERATIONAL-FIELD-GUIDE.md#studio-and-mapgen-flow)
   (`b7812c934`). Build this tip, not the preceding guide. A successful
   first Run in development does not qualify the distributed worker.

Compare the complete Git tree with the independently composed owner inputs
before qualification. Retain shipping fixes by behavior: nested recipe
stages must still be checked, but the old attribution rule for two removed
Studio server roots has no subjects. Operations tests now reject mismatched
launch evidence and the Local API exposes closed responses. Check the
combined build, then use its exact outputs in both callers. Neither this
comparison nor a passing fixture authorizes live access or release.

### Linear handoff

[I-7](https://linear.app/mateic/initiative/deliver-civ-vii-capabilities-on-supported-habitat-5a56a78c78e2)
is the existing initiative. Its active label is not permission to resume.
The Linear steward verified the sequence CIV-81 → CIV-82 → CIV-83.
Use the exact issue links below if search returns no records. Check for
later comments before adding evidence. Do not reopen completed
baseline work or promote projects based on a setup or graph comparison.

| Record at pause | Evidence to reconcile |
| --- | --- |
| P-CIV-45, Discovery. CIV-79 and [CIV-80](https://linear.app/mateic/issue/CIV-80) done | CIV-80's last receipt covers #2393. Reconcile [#2394](https://github.com/mateicanavra/civ7-modding-tools/pull/2394) and #2395 as shipping evidence only. |
| [CIV-81](https://linear.app/mateic/issue/CIV-81), in progress | The setup preview was on 0.37.0. Distinguish the two 0.37.1 installs and resulting revisions from an accepted upgrade. |
| [CIV-82](https://linear.app/mateic/issue/CIV-82), backlog | Retain the completed negative controls and the interrupted anchor check separately. Require the new protected run. |
| [CIV-83](https://linear.app/mateic/issue/CIV-83), backlog | [Studio's review invalidation is recorded](https://linear.app/mateic/issue/CIV-83/m1-verify-caller-compatibility-and-rollback#comment-9fd42b1f). Record actual caller and Save recovery evidence. The previous rollback rehearsal is out of scope, not a pass. |
| P-CIV-46 and P-CIV-47, planned | Prioritize map delivery and the Controller capabilities it needs. Defer player-only work. Keep the holds until the director accepts the applicable evidence. |

## Migration goals

Activate one bounded objective per owner at a time. Independent peers may work in
parallel on their own worktrees. Before starting, verify the recorded
revision, inputs and authority. If evidence already satisfies a goal on
the selected tree, reuse it. If a dependency is missing, name the owner
and missing proof; do not silently widen the goal.

### 1. Qualify the shipping patch

**Delivery, then director.** Start with the preserved two-file patch.
Confirm it matches the backup and finish the local CI comparison. Use that
0.37.1 result as a control. Qualify 0.38.0 directly for shipping: this
tree has no service selections to migrate. Submit a single two-file
change through Graphite, not two successive version bumps.
Require the supported pair, frozen install, ordinary hook, CI and unchanged
shipping coverage on the combined tree. Return the verified group to the
director for a separate landing decision. Verify the merged tree before
removing its worktree. Stop on
any lost shipping check, including [authored path coverage](workspace-qualification.md#shipping-boundaries-and-the-paired-upgrade).

### 2. Qualify the replacement build

**Platform, with Testing Design and the director.** Independent of 1.
**Pinned control.** Start at `b0cb2ec8b`. Verify the frozen install,
empty repeat setup preview, hook, uncached check and local CI against
the independently retained approval, never an approval copied from the
candidate. Account for the 374/381 task plans, 158 evaluated applications
across 46 owners and Effect 4 throughout the resolved graph. Of 130
requirements, 128 are direct dependencies of their owner's check. The
other two are `civ7-cli:build:manifest` and `civ7-cli:build:bin-mode`,
both direct dependencies of `civ7-cli:build` under the CLI check.
Explain differences by identity, not totals.
Testing Design warms an isolated copy of this candidate, removes only the
`SPIKE.md` target linked by `docs/system/libs/mapgen/MAPGEN.md` and
requires the hook to fail only on `civ7-workspace:verify:mapgen-docs`.
Restore the file, require a passing hook and compare an uncached check.
Do not repeat the interrupted historical trial just to finish its log.
Keep the earlier task-removal and actual worker fault results tied to their
tested revision.

**Integrated build.** After [integration](#integration-boundaries), repeat
qualification on the combined revision. Explain changes to the control
by owner and input. Build Storybook separately. Record the revision, lock,
resource pin, CI receipt and file digests for app, worker, CLI, daemon,
Controller and workbench. Require a clean revision before and after CI.
Stop on any missing or unevaluated check, unapproved policy change or
artifact drift. Do not publish the handoff digest for a partial build.

### 3. Prove offline authoring

**Studio, with MapGen and CLI.** Requires the integrated build from 2. Use the same identified
artifacts for the served workbench, app, worker and installed CLI. Change
and restore a seed separately from river density. For the [fixed Tiny
Earthlike case](workspace-qualification.md#shared-offline-workflow-at-9ec8e35e7),
compare river class and projected mask for normal, dense and restored
normal. Require byte agreement, sensitivity and restoration, not historical
counts of changed cells. Reject bad
input and require clean machine output. Confirm the production import
path excludes the test recorder. A repeatable simulation is not an engine
fidelity claim. Stop if either client uses another build, if the original
input does not reproduce its grids or if the changed input has no effect.
Map Studies owns the interpretation of any claimed simulation result;
MapGen owns the calculation. Do not infer native river quality.

### 4. Prove one shared Save

**Map Operations, with Studio and CLI.** Requires the integrated build
from 2; can run alongside 3. Architecture works with the owners on the
[original target across reconnect](habitat-migration-design.md#lost-save-reply),
not a second implementation or approval. Include a same-ID, wrong-installation
control and preserve edits across document changes. Bind the operation to
the original issuing daemon before dispatch. A replacement may read that
issuer's retained receipt; an unrelated store with the same operation ID
and payload must not settle it. A receipt proves a historical result, not
what is installed now or permission to write again.
Edit Earthlike in the browser, save as River Trial into a disposable
fixture and read the same receipt from the real CLI. Interrupt the reply,
restart the daemon and preserve later edits. Require one installation,
matching authored and installed content, no competing writer and no replay.
Studio and CLI must not become independent admission authorities. Stop if
the exact request cannot be recovered; never repair uncertainty by retrying.

### 5. Accept the integrated map workflow

**Director, with Studio, MapGen and Map Operations.** Join 3 and 4 on the
same revision. Trace one authored change from Studio preview to the saved
configuration, installed output and CLI receipt. Reuse matching evidence;
exercise only missing links. Check that each supporting package, utility,
service and resource has an owner and a working consumer. Report the first
unproven link, not a percentage. There is no separate release rollback
rehearsal. Save recovery and protection against overwriting a later writer
remain part of the operation itself. Offline acceptance does not enable Run.

### 6. Qualify the Controller through a map read

**Live Control, with Game Knowledge, CLI and Play.** Start independently
on fixtures. Trace packaged `game map grid` with explicit bounds through
Play's viewer-scoped read, the host's managed Tuner connection and the
emitted Controller's `game.mapGrid` handler. Verify the intended realm,
boot, viewer and returned cells. Reject stale targets before dispatch and
mismatched replies before use. Do not expose hidden terrain. Distinguish
fixture evidence from embedded V8. Mod Authoring and Delivery verify the
mod and both realm registrations. Recheck affected inputs on the integrated
build. A valid grid cannot identify which launch produced it.

### 7. Later: close one retained player workflow at a time

**Play, with CLI and Live Control.** Not a prerequisite for map delivery.
Qualify the relevant native operation before relying on it. For end-turn,
keep the existing read and refusal of unsupported `--send` distinct from
proof of ordinary completion. Partial settings or a lost reply never
authorize a retry.
Choose one player outcome from the [caller inventory](habitat-migration-design.md#cli-comparison).
At pause, 47 of 96 legacy commands were selected, 48 were gaps and
`game:exec` was retired. Selection is not parity. Decide whether to retain,
combine, retire or defer the outcome with evidence. For retained behavior,
prove the real caller's output, refusal and recovery through its service.
Do not restore UI-driven Explore or substitute force for ordinary end turn.
Stop on an unowned difference or missing consumer proof. Play leads the
37 shared gaps, Live Control the eight native and two capture gaps, and
Map Operations the remaining shared gap. CLI owns the command inventory
and the caller proof in every case. Repeat only for the next justified outcome.

### Separate authorization: live and release

These are downstream decisions, **not permissions inherited from a restart**.

- **Live Control and Game Knowledge:** after 6, integrated verification and explicit live approval,
  qualify the installed Controller in both realms and prove a typed call
  on the intended boot. Simulation cannot close this goal.
- **Map Operations:** after 5 and live qualification, establish launch
  attribution. An unrelated same-seed reload must fail the comparison.
  Keep Run unavailable until an accepted launch can be tied to the loaded
  instance. Require explicit authorization for any deployment or live test.
- **Director and Delivery:** after map workflow acceptance and the
  applicable live gates, reconcile the coupled stack with main.
  Verify the final tree, preserve original-to-survivor accounting, and
  obtain release clearance before promotion. Never publish intermediate
  broken revisions. Retire only proven superseded branches and worktrees.

## Original paused objective

Verbatim from the goal tool on 2026-12-28. The version and revisions
below identify the original assignment. They are not current pins or
instructions to downgrade. The goals above supersede its scope and order.

```text
Move the hand-authored Civ 7 systems into their actual Habitat 0.36 owners and prove the first complete shared workflow from real Studio and CLI consumers. Use 6be443f0f as comparison and rollback evidence, design a1d4f6842 as guidance. Retire Studio Server, Control, Direct Control, class discovery and patched Effect 3 at the structure change, not by creating another wrapper. Rebuild at destination only. Use v7 services, one projected Local API and managed daemon; clients do not own operator authority. Verify no Effect 3 anywhere in active workspace, including resolved transitive graph. One real CLI selects the five topics. Web and offline worker are a plugin selected by the app. A cold headless engine has no test recorder and reports only what it can simulate. Controller runs inside the game; use the official-source wire projection and one managed Tuner resource, carry the requested epoch to dispatch and preserve uncertain outcomes. Verify no mutation on changed target, overlapping writes, partial settings or dropped acknowledgement; distinguish ordinary end turn from a force command. Owners deliver through tests plus handback. Maintain owner-based dependency, test and check policy at the new destinations. Don't blindly preserve every route, invent unqualified engine methods, make unused tests disappear, or treat a simulated process as live proof. Remove transient machinery and don't add special rules to appease the verifier. Qualify offline and shared flows on fixtures, integrated graph and negative tests. Track each intended capability gap. No live game, profile, deployment, unrelated worktree changes or hosted settings. Use small purpose-led Graphite branches; accept and land independent verified groups through the normal protected path, hold coupled changes if necessary until the tested result is safe on main. No pushing intermediate red revisions to main. Keep the workspace clean and hand back exact remaining risks. Focus on the critical user workflows rather than unrelated Dacia or historic documentation cleanup.
```

# Civ 7 migration: scope and verification

**Start from the checked-out main revision.** Use [local Studio](#local-studio-session)
to preview and play one draft. The local launcher starts the editor and
Local API without opening Civ VII. The standalone web editor can preview
and exchange files but cannot start a game.

On macOS, [`civ7 game launch`](../../system/cli/OPERATIONS.md#launch-civ-vii-on-macos)
asks Steam to open Civ VII. [Check the session](../../system/cli/OPERATIONS.md#inspect-the-current-session)
separately. At the interactive main menu, choose **Play** once in local
Studio to start the configured draft. Edit in the same tab and return
to the menu before playing a revision.
[Exit to Desktop](../../system/cli/OPERATIONS.md#exit-civ-vii-from-the-main-menu)
is a separate request. A receipt cannot confirm a clean shutdown.

For a project map, use the authenticated daemon to Open, Save or Save As.
Inspect the same request from the CLI. If the reply is lost,
[recover that request](habitat-migration-design.md#lost-save-reply)
without resubmitting. [Check installation](#6w-check-a-saved-installation)
separately to compare the saved catalog with disk.

Keep automatic setup sync off. CI and hosted previews must never start
Civ VII or change a player's profile. Local verification does not authorize
a live trial, a release or changes to hosted checks.
The [catalog read](workspace-qualification.md#river-trial-in-the-installed-game)
and [local authoring loop](native-execution.md#the-local-authoring-loop)
establish different facts. Neither identifies the world currently on screen.

## Integration order

**One authoring loop.** [Install the Controller](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller)
once. Open the [local Studio session](#local-studio-session), preview,
start an unsaved draft, inspect it, revise and start again from the menu.
Keep the same editor and registration. Use **Read Civ seeds** and **Copy
Civ seeds** before leaving the game. The CLI and Studio use the same
[Play map summary](habitat-migration-design.md#manual-map-summary).
The automatic turn check never requests the seeds. Reading or copying
does not edit the draft.
[Restart can change the game seed](habitat-architecture.md#live-game-demand)
even when the script keeps its embedded map seed.

**Integrated qualification.** The [checked build](workspace-qualification.md#integrated-local-authoring)
and [live comparison](native-execution.md#the-local-authoring-loop) cover
two different drafts, the unchanged catalog, target refusal and recovery
after a lost reply. Preserve the distinction between what Studio sent,
what Civ generated and what is currently on screen. Only the last needs
[current-world attribution](native-execution.md#which-launch-produced-this-map).

Use the matched Habitat CLI and SDK from the
[checked-out manifests and lockfile](habitat-migration-design.md#workspace--platform-and-testing-design).
Keep policy expectations independent of the candidate. The older builds
below are [offline authoring evidence](workspace-qualification.md#offline-map-authoring-on-main).

| Author or operator question | Supported answer |
| --- | --- |
| Can I change just the game seed? | Edit **Game setup** without changing the map seed. Preview again to see the completed run's inputs. Neither seed is part of the exported config. |
| Can I compare this preview with a CLI dump? | [Copy the completed preview’s setup](../../../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump) from **Preview inputs and limits** and export the unchanged config. The export omits setup. If Studio warns about option overrides, the dump cannot reproduce them. |
| Where did the preview change? | [Inspect the same hex in two Heartlands previews](controlled-geography.md#inspect-a-coastline-in-studio). For diagnostics, [compare saved grids](#6n-check-the-selected-grid) or [inspect a run trace](#6x-inspect-one-attempt). A difference alone cannot establish its cause. |
| What if another editor saves? | Studio retains the opening copy. The daemon protects [a competing replacement](#6y-preserve-a-competing-edit) during publication and rollback. Recover [an interrupted Save As](#6v-separate-pending-save-as-from-the-draft) separately from the draft. |
| What is installed now? | [Reinstall a saved map](#6l-reinstall-an-earlier-saved-map) explicitly or [compare the full catalog](#6w-check-a-saved-installation) without writing. A Save receipt describes the earlier operation. |
| Which caller can use autoplay? | [Play gives Operations the autoplay methods](habitat-migration-design.md#service-and-caller-contracts) and the CLI a separate read client. Operations authorizes each request and owns the shared writer. The [Start fixture](#6r-limit-managed-play-callers) distinguishes shutdown from a lost response. |
| Did faster checks drop coverage? | [MapGen checks](workspace-qualification.md#mapgen-source-checks) still require matching subjects and finding ranges. [#2412](https://github.com/mateicanavra/civ7-modding-tools/pull/2412) checked both test import families against 434 files and retained all 87 fixture ranges. One matcher's timing cannot predict total CI time. |

### Local Studio session

**Start Studio.** Run `nx run mapgen-studio:dev --outputStyle=stream` and open the
[editor URL](../../../apps/mapgen-studio/README.md#local-draft-session)
it prints. Edit and preview before starting Civ. The [local host](habitat-migration-design.md#one-listener-for-local-studio)
serves the editor and authenticated `/rpc` on the existing editor origin
(`http://127.0.0.1:5173` by default). Use `nx run mapgen-studio:hmr`
for source reloads. Standalone web keeps preview and file exchange.

[Open Studio again](habitat-architecture.md#open-local-studio-again) with the
same command and settings. Reuse the running host and its Operations
owner from the CLI. For a pending Save or Play, reload the **submitting
tab** at the same origin and check the original attempt. Export moves
the draft only. A fresh tab has its own session storage.

Choose a recipe and configure the world and players in Studio. With Civ
at its main menu, choose **Play** in Studio. Preview is optional. Inspect
the turn, edit the draft, then return to the menu before choosing **Play**
again. [Three drafts ran in one Civ process](native-execution.md#configured-play-with-one-controller).
There is no per-edit application restart, Save or named installation.

- **First use.** Delivery and Mod Authoring cover [installation](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller).
  Controller registers the draft map. No named catalog is required.
  Preserve any existing catalogs. Reuse the registered script path
  for subsequent drafts and check eligibility each time.
- **Selection.** Studio checks [launch capability](habitat-architecture.md#run-in-game-delivery).
  A static page or a daemon without launch capability cannot start a draft.
  Operations authorizes each attempt. To [use a saved setup](../../../apps/mapgen-studio/README.md#configure-a-draft-for-play),
  select it before editing the settings you want to override.
- **Acceptance.** Studio and Testing Design exercise the local host and standalone editor
  with disposable roots and a simulated game. Check the [actual draft program](habitat-migration-design.md#what-a-run-can-report),
  one dispatch per eligible Start and unchanged catalog bytes. Preserve
  later edits across a lost reply, reconnect and an exact status check.
  Test a host without launch authority and a disconnect during submission.
  Compare the [saved setup and overrides](native-execution.md#saved-setup-and-overrides)
  with the explicit setup. An inherited speed is not an explicit edit.

After a lost browser reply, [check the submitted attempt](../../../apps/mapgen-studio/README.md#recover-a-play-request)
in the same tab. After reload, check both retained attempts when present.
A replacement daemon can return an exact receipt but cannot withdraw a
missing request. Checking never repeats Start. Verify both [settled outcomes](habitat-migration-design.md#what-a-run-can-report)
after editing B while A is in flight.

- **Host returned true for A.** Show the acknowledgement for A and
  **Map unverified**. Keep B editable. Missing load evidence alone cannot
  mean Play failed.
- **Host reply lost.** Keep the uncertainty in **History and diagnostics**.
  A fresh turn takes precedence with **Map unverified**. Restore the
  warning when the turn goes stale.

The [desktop check](../../../apps/mapgen-studio/verification.md#verify-play-and-lost-replies)
uses the built editor and daemon with simulated game bindings. Verify two
distinct installed programs, then replace the daemon with an ordinary one.
Both original requests must remain readable without offering another Start.
The [live check of the launcher](native-execution.md#the-local-authoring-loop)
reused one registration, including across native Restart. Compare the
settings in the pause menu with the explicit read, not with the embedded
generation seed. Neither check [identifies the current world](native-execution.md#which-launch-produced-this-map).

### Earlier comparisons

The two flattened comparison commits are not the delivery history.
`5626ac2b1` reproduces `873716dd0`; `1744f8b95` reproduces `3ff5e7a67`.
Keep the original commits. The guide at `1458fe03b` changed no product
files. Compare each subsequent tree and explain base changes separately.

**Earlier qualification.** At `632c6341b`, goals 1–5 and the
[Controller fixture](#6-qualify-the-controller-through-a-map-read) passed.
[Package resolution and staging](workspace-qualification.md#package-resolution-and-staging)
and [Studio controls](workspace-qualification.md#studio-controls-at-fb78ad066)
were separate checks. [Two starts, Restart and reload](workspace-qualification.md#same-map-different-starts)
distinguished reproducible content from a particular load.

**Historical base.** [#2396](https://github.com/mateicanavra/civ7-modding-tools/pull/2396)
landed the [published Habitat 0.38.0 pair](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52397551560)
at `ac8b3dde4`. The [pinned control](workspace-qualification.md#shipping-boundaries-and-the-paired-upgrade)
at `812f13336` differs from the original control only by a JSDoc correction.
Neither tree supplies the callers. The [integrated revision](#integration-boundaries)
at `632c6341b` has its own [verified inventory](workspace-qualification.md#what-the-readers-receive).

[HAB-252](https://linear.app/mateic/issue/HAB-252) established the Play-to-CLI client
boundary. The integrated build used v8. Follow the current
[service and caller contracts](habitat-migration-design.md#service-and-caller-contracts)
for Play, Controller and Operations. Test these services through their
public clients. Keep independent required-policy approval outside the candidate.

Use the same verified build for preview, Controller and Save. Use
isolated source and installation fixtures for writers. Do not let
a new build replace the readers' files. Check those files again after
Save. Older revisions through 6e still build during Save: serialize
those historical trials.

**Historical dependencies.** This shows the path to offline authoring,
not the current work order. Live and release approvals remain separate.

```mermaid
flowchart LR
  A["1. Shipping patch"] -.-> M["Select accepted main"]
  B["2A. Pinned baseline"] --> I["2B. Integrate and requalify"]
  H["0.38.0: services and consumers"] --> I
  M --> I
  I --> D["Identify the outputs"]
  D --> P["3. Offline preview"]
  D --> S["4. Shared Save"]
  P --> R["5. Accept the map workflow"]
  S --> R
  F["6. Controller map fixture"] --> V["Verify the integrated Controller"]
  D --> V
  V --> R
  V --> L["Live Controller read"]
  L --> T["Qualify actual shell selection"]
  R --> X["6a. Compare installed draft and catalog"]
  X --> Y["Install again without the release app"]
  Y --> U["6b. Keep uncertain launches uncertain"]
  U --> T
  L --> J["Bind dispatch to generation and current load"]
  U --> J
  U --> K["6c. Separate tooling from the authored maps"]
  K --> O["6d. Locate the missing step after two saves"]
  O --> Open["6e. Open the earlier source by name"]
  O --> Save["6f. Install directly from fresh sources"]
  Save --> Join["Reopen A after deploying B without a build"]
  Open --> Join
  Join --> Protect["6g. Protect an intervening Save"]
  Protect --> Pair["6h. Qualify the CLI and SDK together"]
  Pair --> Local["6i. Review the offline workflow against main"]
  Local --> Reinstall["6L. Reinstall an earlier saved map"]
  Local --> Water["6m. Read preview measurements"]
  Water --> Grids["6n. Check the selected grid"]
  Grids --> Dump["6o. Report missing dump evidence"]
  Dump --> Pins["6p. Qualify service v9 with its callers"]
  Pins --> Import["6q. Protect a newer draft"]
  Pins --> Views["6r. Limit Play by caller"]
  Import -->|"Verify together"| Views
  Views --> HostMode["6s. Distinguish static and shared hosts"]
  HostMode --> Diagram["6t. Bundle the authored Pipeline"]
  Diagram --> Restore["6u. Keep the opening document"]
  Restore --> Pending["6v. Separate pending Save As from the draft"]
  Pending --> Review
  Review --> Observe["6w. Compare the saved catalog with disk"]
  Reinstall --> Observe
  Local --> Scope["Offline authoring and inspection only"]
  Local --> Checkout["6j. Select only Civ sources and resources"]
  Checkout --> Inputs["Verify pinned resources and game declarations"]
  Scope --> Review["Check and deliver the offline workflow"]
  Inputs --> Review
  T --> Trial["Attempt one Start from the shell"]
  J --> G["Verify the first load for that attempt"]
  Trial --> G
  classDef control fill:#244e83,color:#fff,stroke:#82bafa
  classDef proof fill:#19583f,color:#fff,stroke:#83bfa8
  classDef live fill:#805311,color:#fff,stroke:#eeb85e
  class A,B,H,M,I control
  class D,P,S,R,F,V,L,X,Y,U,K proof
  class O,Open,Observe proof
  class Save,Join proof
  class Protect proof
  class Pair,Local,Checkout,Reinstall,Water,Grids,Dump,Pins,Import,Views,HostMode,Diagram,Restore proof
  class Scope,Inputs,Review,Pending control
  class T,Trial,J,G live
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
| Delivery | `agent-civ7-delivery-habitat-0371` at `e635f5436` plus uncommitted `package.json` and `bun.lock`. A fresh check passed 190 tasks and 106 policy applications. CI stopped with exit 130. | Superseded by [the shipping proof](workspace-qualification.md#shipping-boundaries-and-the-paired-upgrade). The original worktree has been retired. |
| Replacement | `agent-civ7-cli-habitat-0371` at `b0cb2ec8b`, above Studio `c4300a35e`. Habitat CLI and SDK 0.37.1, Effect 4.2.2. Frozen install, placement, five-topic CLI checks (267 tests) and graph comparisons passed. | The hook stopped with exit 130. No completed integrated CI or served proof on this revision. |
| Earlier proof | [Shared offline workflow](workspace-qualification.md#shared-offline-workflow-at-9ec8e35e7) at `9ec8e35e7`; subsequent Studio review invalidation at `c4300a35e`. | Neither proves current artifact identity, engine fidelity or live operation. |

The historical goal below combined a structural move, caller acceptance
and continuing release obligations. Split by independently observable
outcomes, not by package or branch count. Keep the [design](habitat-migration-design.md)
and [architecture](habitat-architecture.md) as context. The [standing peers](../../process/STEWARDS.md)
own implementation and evidence in their domains; the director accepts
integrated results. Use Linear for changing status.

## What the evidence supports

| State | What the tested revision established | Next evidence |
| --- | --- | --- |
| Verified locally | At `632c6341b`, [build and policy](workspace-qualification.md#integrated-build-at-632c6341b), [two offline readers](workspace-qualification.md#offline-readers-at-632c6341b), [one shared Save](workspace-qualification.md#one-shared-save-at-632c6341b) and the [Controller fixture](workspace-qualification.md#controller-and-local-api-fixtures-at-632c6341b) passed. | Use [the staged comparison](workspace-qualification.md#package-resolution-and-staging) for the new scripts. Do not repeat the successful Save to settle a lost reply. |
| Verified in Civ VII | At `72fa6fe58` both installed Controller realms answered, the CLI [read a grid](workspace-qualification.md#river-trial-in-the-installed-game) and Studio [read status](workspace-qualification.md#one-live-studio-read-at-72fa6fe58). | Keep these read checks separate from the identity of a launch. No gameplay mutation is implied. |
| Verified in isolation | At `b8e0e64b2` [the real catalog build and temporary installation](workspace-qualification.md#catalog-and-temporary-map-installation) ran the same map program on different inputs. | Neither a second producer nor a matching file establishes that the game loaded it. |
| Verified on controlled inputs | At `16c3a4157` [Run recovery and refusal](workspace-qualification.md#run-receipts-and-offline-replay) distinguish matching generation from a confirmed load. | A recovered Save cannot prove Run. That build had no managed Start. |
| Verified locally | At `94014b9d6` [the six shared packages](workspace-qualification.md#shared-map-tooling) resolve with one Core. CLI, Studio and the two emitted map programs passed their comparisons. | The renderer still depends on Swooper's authored content. Matching offline bytes do not establish engine fidelity. |
| Verified in the built editor | At `a954cbf13`, Studio [reopened the earlier map](workspace-qualification.md#reopening-a-project-map) from the project with a fresh daemon, without Import, history or Mods. | The direct trial below supersedes the supplied staging step. |
| Verified on isolated sources | At `39d3bccca`, Studio [installed directly](workspace-qualification.md#direct-catalog-installation), picked up a sibling edit and reopened Earthlike. CLI and worker meshes matched. | [Intervening Save](workspace-qualification.md#intervening-saves): a second editor silently replaced newer work. |
| Verified with two editors | At `873716dd0`, a [stale Save](workspace-qualification.md#two-editors-one-map) left 29 intact. The author saved 30 separately. | This protects the starting document. It does not attribute an installed map to a game. |
| Verified in isolation | At `6d3bd1138`, Studio [checked the full catalog](#6w-check-a-saved-installation) for a saved project copy without writing. | Check again after a replacement. The observation applies only to the displayed time. |
| Verified in isolation | [Attempt Start once](#6b-bind-the-launch-to-the-first-load) through the compiled Controller and report its reply. The next explicit game can use the latest revision. | Game bindings are simulated. A matching seed, boot or CLI receipt alone cannot verify completion. |
| Verified in Civ VII | [Local Studio, Restart and a revision](native-execution.md#the-local-authoring-loop) reached turn one three times. Both callers agreed with the pause menu. | Restart retained the draft's map seed. Both Host replies remained unknown. Neither generation nor an observed turn identifies the current world. |
| Unresolved | Native Explore, ordinary turn completion and the selection of player-only commands. | Defer those decisions. No UI fallback, forced turn or unobserved retry. |

### Stack ownership

The original private index is historical (163 heads, eight checkouts and two
fixtures). Use `consolidation.json` to recover the pre-integration stack,
not for new work. Check Git, Graphite and PRs before integration.

| Root off main | Accountable owner | Preserve |
| --- | --- | --- |
| `codex/civ7-habitat-migration-design` | Director | Two documentation branches through `codex/civ7-project-memory`. Reconcile separately from code. |
| `agent-civ7-integration-projection` | Director for integration; Platform for build | Nine branches through `discovery` on `ac8b3dde4`, followed by separately checked changes below. Do not substitute the latest tip for the tested build. |
| `agent-civ7-toolchain-native-nx24` | Director for integration; Platform for build | 48 historical branches on the path to `b0cb2ec8b`. Main has 14 commits and this path has 172 since `a1418d209`. No blanket restack. |

The duplicate CLI leaf `agent-civ7-cli-path-preview` was retired.
Its original commit `c96c7a0b3` and `42140ac96` share the same parent
and agree on all eleven changed paths. The handler remained identical
at `632c6341b`; the linked move preview passed on a fixture. Keep the
original tip for comparison, not as another change to replay.

The Studio and Operations changes are already in the integration stack.
The service v8 integration adapted three test files from `16f615533`.
All seven paths from `e86cf1584` are present with only the later startup
instructions added to the README. The JSDoc from `348ab37ee` is present
in both the corrected control and the integrated candidate. Both Save
checkouts were retired after retaining the original tips and comparing
their evidence with the integrated behavior.

### Integration boundaries

[Resource PR #2395](https://github.com/mateicanavra/civ7-modding-tools/pull/2395) merged at `7d0926f96`. It
pairs [the published 1.5.1 snapshot](https://github.com/mateicanavra/civ7-official-resources/commit/9cca6c6521aa7e5ae2f78d90982acd5d96c2cc18)
with the API and map-policy projections. All 190 local pre-push tasks passed.
Only the pinned control uses `9f6b93e`. The integrated tree uses the new
gitlink and both projections. Replay the consumer checks for Donut sea level, Fish as a staple,
and the changed Ivory and Hides weights. Earlier installed-game evidence
does not qualify the new build.

**Historical source map, not an active queue.** The old branch names
below describe where each change originated. They do not describe the
current [delivery sequence](#integration-order).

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
Short branch names below start with `agent-civ7-integration-`; names
starting with `agent-` are shown in full.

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
7. `startup` (`afd7cd841`): include Studio's cold preview repair (`e521354ea`) and the
   [operator guide](../../../OPERATIONAL-FIELD-GUIDE.md#studio-and-mapgen-flow)
   (`b7812c934`). A successful first Run in development does not qualify
   the distributed worker. This tip failed the ordinary pre-push check.
8. `qualification` (`52b6f65c0`): expose the Controller compiler test to
   Knip, preserve its seven independent negative cases, order the imports
   and manifests, and keep Operations' six private adapter types local.
9. `discovery` (`632c6341b`): defer the compiled authoring lookup to Vite's
   bundle hook. Verify [cold configuration discovery](workspace-qualification.md#cold-configuration-discovery)
   without a prior MapGen build. This is the accepted offline revision.
10. `resolution` (`7eeede101`): use the [package exports](habitat-migration-design.md#offline-package-resolution)
    from CLI, Standard and metrics. Recompare raw grids and packaged scripts.
11. `producer` (`69cf6db39`): keep both local build requests off the Nx
    daemon and Nx Cloud. [Restage the saved input](workspace-qualification.md#package-resolution-and-staging)
    without another Save or installation.
12. `studio-controls` (`fb78ad066`): retain offline preview and diagnostics,
    show Run in Game as unavailable, and [check the actual controls](workspace-qualification.md#studio-controls-at-fb78ad066)
    both offline and in a connected fixture.
13. `agent-civ7-platform-trace-port` (`0ef28045a`): keep OTLP traffic off
    the default Tuner port, even with a different configured game port.
14. `live` (`7598e36cd`): build both Controller scripts for the embedded
    parser and supply the UTF-8 operation TypeBox uses without changing
    game globals.
15. `completion` (`c92b856a9`): submit one Controller call and collect
    its typed result on the issuing connection. Never resubmit after loss.
16. `status-trace` (`72fa6fe58`): [qualify the combined build](workspace-qualification.md#live-trial-build-at-72fa6fe58).
    Follow the real [Studio read](habitat-migration-design.md#trace-one-studio-game-read)
    to the host's last validated reply. Treat launch identity separately.
17. `agent-civ7-ops-log` (`8301ff3f7`): reject mixed or incomplete
    generation intervals, including a rewritten start during a concurrent
    append. The 59 independent checks cover sampled bytes, not a later load.
18. `agent-civ7-ops-selection` (`b2a473fc2`): Operations checks the actual
    selected script and its raw matching row count. Its independent fixture
    kept 16 invalid observations uncertain across recovery, including 10
    the parent accepted.
19. `agent-civ7-game-selection` (`edb816361`): Controller reports the
    selected shell script and raw count through its existing client.
20. `agent-civ7-studio-binding` (`e7658ac54`): Studio distinguishes a
    connected game, a historical draft comparison and map identity.
    [Affected integration](workspace-qualification.md#selection-and-studio-at-e7658ac54)
    covers 17 through 20, not a new live trial.
21. `agent-civ7-shared-map-program` (`b8e0e64b2`): [one map program, two producers](habitat-migration-design.md#one-map-program-two-producers).
    Catalog staging and draft installation share a package, not an
    application. The six owner tips in the commits reconstruct the tree
    exactly. The local hook checked the combined tree, not the owner branches.
22. `agent-civ7-habitat-381` (`38a3cb8b4`): matched CLI and SDK.
    [One real violation and repair](workspace-qualification.md#habitat-0381-on-the-replacement)
    tested the service rule in isolation.
23. `agent-civ7-run-verdict` (`16c3a4157`): Operations alone judges
    what a Run can prove. The Local API, Studio and CLI consume that result.
    The map release no longer depends on the Local API for offline replay.
24. `agent-civ7-mapgen-sdk` (`4df25452b`): six reusable MapGen packages
    move to the Civ 7 namespace, with consumer imports and policy examples.
    Swooper keeps the recipe, authored maps, renderer and mod identities.
25. `agent-civ7-cli-diff` (`94014b9d6`): exercise the public diagnostic
    comparison on identical and changed grids. A missing field must not
    count as zero differences.
26. `agent-civ7-source-read` (`ae771fb7b`): read the current source
    directory through the authenticated Local API using Swooper admission.
27. `agent-civ7-open-map` (`a320e40aa`): present the actual document and
    open a confirmed project or bundled copy.
28. `agent-civ7-feedback` (`dd4959dac`): keep moving notifications clear
    of Run and document the picker's snapshot guarantee. The
    [joint trial](workspace-qualification.md#reopening-a-project-map)
    covers 26 through 28. Only the source map changed after that trial.
29. `agent-civ7-install-files` (`f9749e13d`): install a complete file plan
    under the existing claim.
30. `agent-civ7-install-fresh` (`b398ba3ce`): check inputs after staging
    and verify the incoming files again before promotion.
31. `agent-civ7-direct-save` (`0ad3da724`): read the selected source and
    current catalog, render and install directly. Remove the Nx child.
32. `agent-civ7-standalone-compare` (`f8392825c`): distinguish standalone
    verification of a selected script from proof of the whole installation.
33. `agent-civ7-save-result` (`23a3f1a94`): distinguish a restored source
    from the state of the installation in Studio.
34. `agent-civ7-save-boundary` (`39d3bccca`): verify the daemon, installer
    and CLI together when a sibling changes before replacement.
35. `agent-civ7-current-guard` (`67d5584d4`): compare the opening
    document with the file under the existing writer.
36. `agent-civ7-current-proof` (`abb1a3a8a`): recover the exact conflict
    after restart and check an independent Save As.
37. `agent-civ7-studio-starting-copy` (`cebcef0bf`, `873716dd0`):
    keep the opening version with the Studio draft and explain how
    authors can keep both copies.
38. `agent-civ7-platform-390` (`3ff5e7a67`): Habitat CLI and SDK
    0.39.0 together. No application, policy or owner change.

Compare the complete Git tree with the independently composed owner inputs
before qualification. Retain shipping fixes by behavior: nested recipe
stages must still be checked, but the old attribution rule for two removed
Studio server roots has no subjects. Operations refuses contradictory
script markers and keeps [a different game with the same settings](native-execution.md#which-launch-produced-this-map)
uncertain. Build before exercising callers: direct scripts can still
load old package outputs. No fixture authorizes live access or release.

### Linear handoff

[I-7](https://linear.app/mateic/initiative/deliver-civ-vii-capabilities-on-supported-habitat-5a56a78c78e2)
tracks the migration. Use Linear for current status and dependencies.
Local acceptance does not authorize changing hosted checks or releasing.

| Issue | Evidence and limit |
| --- | --- |
| [CIV-80](https://linear.app/mateic/issue/CIV-80) | Shipping changes through [#2396](https://github.com/mateicanavra/civ7-modding-tools/pull/2396) do not qualify the replacement. |
| [CIV-81](https://linear.app/mateic/issue/CIV-81) | Compare the pinned control at `812f13336` with [0.38.0 on the integrated stack](workspace-qualification.md#integrated-build-at-632c6341b). Use the [workspace instructions](habitat-migration-design.md#workspace--platform-and-testing-design) for the checked-out pair. |
| [CIV-82](https://linear.app/mateic/issue/CIV-82) | Preserve [independently approved requirements and refusal tests](workspace-qualification.md#proving-the-graph-can-fail). A locally executed CI graph is not a hosted run. |
| [CIV-83](https://linear.app/mateic/issue/CIV-83) | [Preview, Save and recovery](workspace-qualification.md#one-shared-save-at-632c6341b) establish the local author workflow. Distinguish the [installed Controller](workspace-qualification.md#river-trial-in-the-installed-game) from a managed Run and general command parity. |

## Migration goals

Activate one bounded objective per owner at a time. Independent peers may work in
parallel on their own worktrees. Before starting, verify the recorded
revision, inputs and authority. If evidence already satisfies a goal on
the selected tree, reuse it. If a dependency is missing, name the owner
and missing proof; do not silently widen the goal.

### 1. Qualify the shipping patch

**Delivery, then director.** [Accepted at `ac8b3dde4`](workspace-qualification.md#shipping-boundaries-and-the-paired-upgrade).
The 0.37.1 control was not an intermediate shipping release. Only the
0.38.0 pair landed. Check this tree before reusing its evidence. Do not
reuse the shipping result for the replacement's three services.

### 2. Qualify the replacement build

**Platform, with Testing Design and the director.** The pinned control
is independent of 1. The integration depends on both.

**Pinned control.** The [accepted correction](workspace-qualification.md#shipping-boundaries-and-the-paired-upgrade)
at `812f13336` replaces `b0cb2ec8b` for the comparison. Verify the frozen install,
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

**Integrated build.** [Accepted at `632c6341b`](workspace-qualification.md#integrated-build-at-632c6341b)
for offline trials. If inputs change, compare the combined revision to the
control by identity. Build Storybook separately. Record the revision, lock,
resource pin, CI receipt and file digests for app, worker, CLI, daemon,
Controller and workbench. Require a clean revision before and after CI.
Stop on any missing or unevaluated check, unapproved policy change or
artifact drift. Never hand off part of a build.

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

**Map Operations, with Studio and CLI.** Prepare the fixture alongside 3.
Use the build from 2 with isolated writer fixtures. Architecture
works with the owners on the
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

### 6a. Install the exact temporary draft without a release build

**Verified in isolation.** MapGen, Mod Authoring and Map Operations,
with Platform, Architecture and Delivery. See the [installed files, actual
hooks and cache checks](workspace-qualification.md#catalog-and-temporary-map-installation).
Use [one map program, two producers](habitat-migration-design.md#one-map-program-two-producers).
Render the stable catalog and a temporary draft with the same prebuilt
game program. The daemon must not invoke the release application. Verify
the full installed output with two request IDs, a changed draft and an
implementation-only program change. Keep the stable catalog intact.
No launch or installation into the user's profile.

### 6b. Bind the launch to the first load

**Answered locally.** Map Operations, Studio, CLI, Architecture and Map
Studies removed the unsupported success result and preserved offline
analysis. The [counterexample](workspace-qualification.md#run-receipts-and-offline-replay)
passes through the public client and after recovery. It establishes
that a matching generation is insufficient. It does not establish which
world loaded. Platform qualified the paired patch separately.

**Dispatch is distinct from verification.** The [desktop check](../../../apps/mapgen-studio/test/acceptance/studio-run.ts)
loses the reply and reloads Studio with a changed draft. The old request
remains recoverable. A new request can use the same path after cleanup.
The [compiled shell](habitat-migration-design.md#map-realization) receives
simulated native bindings. No assertion here identifies the loaded world.
The [two native generations](native-execution.md#two-drafts-in-one-civ-process)
used one enabled registration. Neither returned a Host acknowledgement.
For verified completion, challenge [the first-load witness](native-execution.md#which-launch-produced-this-map)
with a missed first read, Restart, reload and a fresh start. Never launch
just to collect telemetry.

### 6c. Name the reusable map tooling

**Accepted locally at `94014b9d6`.** MapGen owns the
[SDK and product boundary](habitat-architecture.md#map-authoring-contract).
Platform and Testing Design verified the graph and a real failing import.
Studio, CLI, Map Studies and Delivery checked the actual consumers.
See [qualification and upgrade guidance](workspace-qualification.md#shared-map-tooling)
before using a checkout that still has links under the old package names.

### 6d. Return to an earlier saved map

**Gap reproduced at `94014b9d6`.** Operations, Studio and Delivery
proved [two saves and a file import](workspace-qualification.md#opening-a-saved-map).
A and B both survived. An author with just A's name could not reopen
it. This is a missing source read, not a reason to promote every saved
map into the release.

### 6e. Open a map source in Studio

**Verified in isolation at `a954cbf13`.** Studio and Map Operations
[opened the earlier source](workspace-qualification.md#reopening-a-project-map)
even with a same-name neighbor, no previous receipt and no access to
Mods. Keep the [read](habitat-architecture.md#opening-a-map-source)
independent of deployment. A project map need not be a release member.

### 6f. Install the catalog without an interactive build

**Verified in isolation at `39d3bccca`.** Delivery and Map Operations
[installed the complete catalog](workspace-qualification.md#direct-catalog-installation)
from the current sources with the built map program. Mod Authoring owns
the independent release build. Neither interactive Save nor temporary
Run invokes it. A previous Save is history, not the current source.

### 6g. Protect an intervening Save

**Verified with [two editors](workspace-qualification.md#two-editors-one-map)
at `873716dd0`.** Map Operations compares the opening copy under the
writer. Studio retains the editable draft on conflict. Testing Design
proved that saving a separate copy leaves the first author's work alone.
Keep the [old counterexample](workspace-qualification.md#intervening-saves)
as the reason to check both the source and the installation.

### 6h. Qualify Habitat 0.39.0

**Verified locally at `3ff5e7a67`.** Platform verified the installed
pair and command list. Testing Design repeated the two-editor conflict
and recovery. CLI read both saved files. The [combined build](workspace-qualification.md#habitat-0390-on-the-author-workflow)
passed the hook, independent uncached CI, shared workflow and browser.
That build kept Run unavailable.

### 6i. Review the offline workflow against main

**On main at `2ed119e1e`.** The [proposal](workspace-qualification.md#offline-proposal-against-main)
is a historical comparison. The [landed tree](workspace-qualification.md#offline-map-authoring-on-main)
includes the starting-copy guard and interrupted Save As recovery.
Operations requires the starting copy, and Studio supplies it.

1. **Scope at that revision.** The replacement delivered offline preview,
   Open, guarded Save and Save As, installation and CLI inspection. It did
   not enable Run or setup sync. The [local session](#local-studio-session)
   and [current CLI inventory](habitat-migration-design.md#cli-comparison)
   supersede that initial selection. Camera capture and automatic Restart
   are not part of this workflow.
2. **Delivery.** Keep the external policy approval and pinned resources.
   Use normal Graphite checks on the selected scope, then verify main
   and restack any remaining work. [Hosting](workspace-qualification.md#hosted-checkout-and-preview)
   is separate. Do not enable workflows or publish an artifact.

Keep the verified offline preview available. Coordinate any further game
trial with the current operator. Do not repeat a same-seed start for more logs.

### 6j. Select the CI inputs

[PR #2397](https://github.com/mateicanavra/civ7-modding-tools/pull/2397)
landed the [scoped checkout](workspace-qualification.md#ci-resource-checkout)
on main at `4e7b394d7`. Keep the Bun guard and pinned resources together.
Hosted CI activation and deployment settings remain separate decisions.

### 6k. Generate declarations for two realms

[PR #2398](https://github.com/mateicanavra/civ7-modding-tools/pull/2398)
landed the [two resolutions](workspace-qualification.md#game-ui-declarations-on-main)
and required source file on main at `e2974becf`. They describe imports,
not activation or runtime command support.

### 6L. Reinstall an earlier saved map

**Verified on the proposal.** Studio and Operations [saved A, saved B
and reinstalled A](workspace-qualification.md#reinstall-a-saved-map-without-editing).
Open is read-only. Explicit Save can restore the selected installation
without editing the source. This does not prove which map a game loaded.

### 6m. Read preview measurements

**Verified locally.** [Water stats](workspace-qualification.md#what-water-stats-measures)
reports each measured layer, including zeros. It claims neither a
comparison to an absent baseline nor a count of distinct tiles across
layers. Keep the planning and application jumps independent.

### 6n. Check the selected grid

**Delivered in [#2415](https://github.com/mateicanavra/civ7-modding-tools/pull/2415).**
Keep the [selected grid checks](workspace-qualification.md#compare-saved-grids).
A writer-generated filename declares a slot and digest. Other portable
filenames carry no such guarantee.

For each comparable scalar grid, [`civ7 mapgen diagnostics diff`](../../system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#ab-diff-workflow)
reports the lowest differing element index in storage order and both
values. Only matching full tile layouts give coordinates. In a grid
60 columns wide, moving a single change from index 59 to 60 preserves
the count but moves the sample from `(59, 0)` to `(0, 1)`.

Equal grids return `firstDifference: null`. Unmatched, incompatible and
unsupported layers omit the field. An unreadable selected pair fails
without a partial report. The location tells the author where to inspect
the stored layer. It cannot explain the change or identify a launch.

### 6o. Deliver the requested dump

**Verified locally.** CLI and Map Studies [checked output failures](workspace-qualification.md#delivering-a-diagnostic-dump)
during otherwise successful generation. An explicit dump must fail
without a receipt if its trace or visualizations are incomplete. A real
generation error takes precedence. Optional instrumentation stays optional.

### 6p. Qualify the service upgrade

**Historical comparison.** The [service v9 upgrade](workspace-qualification.md#habitat-0400-on-the-author-workflow)
preserved the callers and passed the hook, uncached local CI, built
Studio and shared Save checks. [#2413](https://github.com/mateicanavra/civ7-modding-tools/pull/2413)
moved Controller, Play and Operations together to [`service@11`](habitat-migration-design.md#service-and-caller-contracts).
Check client selection and authorization independently.

### 6q. Protect a newer draft

Studio [replayed two delayed file reads](workspace-qualification.md#studio-import-order)
in the built editor. A late response can no longer replace a later
selection, an edit or another document. A failed read is local to the
browser. It does not restart Save, look up a file on the host or change
which version a Save can replace.

### 6r. Limit managed Play callers

The [earlier selection tests](workspace-qualification.md#managed-play-callers)
covered eight CLI reads. The [map summary](habitat-migration-design.md#manual-map-summary)
adds a ninth read to the [Play reader](../../../services/civ7-play/src/client.ts).
Operations keeps the separate five-method autoplay client. Neither
client can request a turn.

The [offline fixture](../../../apps/civ7-daemon/test/runtime/interrupted-start.ts)
in [#2414](https://github.com/mateicanavra/civ7-modding-tools/pull/2414)
distinguished three outcomes for autoplay Start.

- Daemon shutdown during discovery prevented dispatch and left no record.
- When only the HTTP caller disconnected, the daemon completed Start
  once. Lookup recovered the receipt without another dispatch.
- After dispatch on Controller document A, observing an inactive
  replacement B left A's uncertain receipt intact. Operations refused
  a new Start without review.

The fixture used a simulated peer. It provides no game launch evidence.

### 6s. Distinguish the host from the daemon

Studio owns [both modes of the same editor](workspace-qualification.md#studio-host-capabilities).
Keep file import, bundled maps, editing and preview independent of the
daemon. On a shared host, test late startup with a known saved map.
Recover the missing choices on the same page without a live subscription,
a second Save or a draft reset.

### 6t. Show the graph that shipped

**MapGen, Studio and Map Operations.** [Bundled Pipeline](workspace-qualification.md#bundled-pipeline)
replaces the host reader. Generate from the same recipe as the worker,
compare every dependency and verify the view loads only on demand.
The daemon still owns the selected project source, not the recipe diagram.

### 6u. Keep the opening document

**Studio and Map Operations.** The [restored editor](workspace-qualification.md#reopening-a-draft-after-reload)
retains a verified starting copy independently of edits. Safe recovery
of an unknown draft permits editing, export, Save As or explicit reopen,
not overwriting a project file.

### 6v. Separate pending Save As from the draft

**Delivered in #2399.** Studio records the exact pending
submission in the sending tab. Operations owns the write and the
retained receipt. A reloaded editor reads that status without adopting
it into the draft. The [two-tab trial](workspace-qualification.md#interrupted-save-as-in-two-tabs)
verified one write, a changed installation, restart and explicit Open.
Keeping the draft permits Save As only, including after another reload.
Leaving review neither cancels nor repeats an operation.

### 6w. Check a saved installation

**Delivered in #2408 (CIV-84) at `6d3bd1138`.** After opening or saving
a project map, authenticated Studio can [check installation](habitat-migration-design.md#check-installation)
without sending draft edits. Map Operations owns the observation, Delivery
reads the bound directory and Studio discards stale replies.

In isolated directories, installing custom maps A, B and then A kept
both project sources. After B, A's catalog differed even though its Save
had succeeded. A sibling change alone also caused a difference. All 13
comparisons left the files unchanged. An intervening writer made the
result unavailable. Use [Check status](habitat-migration-design.md#lost-save-reply)
for a lost Save reply. Neither check identifies the loaded world.

### 6x. Inspect one attempt

**Delivered in [#2410](https://github.com/mateicanavra/civ7-modding-tools/pull/2410).** The packaged CLI
[checks the whole trace](workspace-qualification.md#reading-one-dump-attempt)
before filtering. A foreign event outside the requested prefix still
causes refusal. A valid failed generation remains distinguishable from
a successful run with no matching events.

### 6y. Preserve a competing edit

**Delivered in [#2411](https://github.com/mateicanavra/civ7-modding-tools/pull/2411) (CIV-86).** During
Current publication and rollback of Current or Save As, the daemon
checks the file it moved aside, even when a replacement has identical
bytes. If another writer takes the vacant name, the daemon
[preserves both copies](habitat-architecture.md#if-another-editor-saves-during-publication-or-recovery).
This covers directory entry replacement. An open writer modifying the
displaced file and a crash during publication remain outside that proof.

In two interrupted Save As trials, Studio's **Previous Save** and the CLI
agreed after daemon restart. Each trial used one submission and one
lookup. Removing the provisional source established that the save failed
while deployment remained unknown. A competing replacement survived
and left both outcomes unknown. [Export the draft and inspect the copies](../../../apps/mapgen-studio/README.md#recover-a-save)
before cleanup. Do not repeat the write.

### 7. Later: close one retained player workflow at a time

**Play, with CLI and Live Control.** Not a prerequisite for map delivery.
Qualify the relevant native operation before relying on it. For end-turn,
keep the existing read and refusal of unsupported `--send` distinct from
proof of ordinary completion. Partial settings or a lost reply never
authorize a retry.
Use the [CLI operating guide](../../system/cli/OPERATIONS.md#legacy-game-commands)
for current commands. Check active topic discovery separately from replay of the
[historical inventory](habitat-migration-design.md#cli-comparison).
The [inventory](../../../apps/cli/test/pre-migration.json) names each
owner and the trigger for reopening an unavailable command. The two
retained study needs are an exact unit destination and a verified capture.
Neither is a prerequisite for trying a map. For each selected outcome,
CLI proves the real caller's output, refusal and recovery through its service.
Do not restore UI-driven Explore or substitute force for ordinary end turn.

### Separate authorization: live and release

Integrating a local session authorizes no live trial or release. For a
separately authorized trial, Live Control and Game Knowledge check the
installed Controller, intended boot and typed response. Diagnostic traces
can explain a failure. They cannot authorize a transition.

Map Operations requires [launch attribution](native-execution.md#which-launch-produced-this-map)
to verify completion. An unrelated same-seed reload must fail the comparison.
That proof can follow delivery of a guarded Start attempt.

Director and Delivery verify the final tree and original-to-survivor
accounting. Obtain separate release clearance before promotion.

## Original paused objective

Verbatim from the goal tool on 2026-12-28. The version and revisions
below identify the original assignment. They are not current pins or
instructions to downgrade. The goals above supersede its scope and order.

```text
Move the hand-authored Civ 7 systems into their actual Habitat 0.36 owners and prove the first complete shared workflow from real Studio and CLI consumers. Use 6be443f0f as comparison and rollback evidence, design a1d4f6842 as guidance. Retire Studio Server, Control, Direct Control, class discovery and patched Effect 3 at the structure change, not by creating another wrapper. Rebuild at destination only. Use v7 services, one projected Local API and managed daemon; clients do not own operator authority. Verify no Effect 3 anywhere in active workspace, including resolved transitive graph. One real CLI selects the five topics. Web and offline worker are a plugin selected by the app. A cold headless engine has no test recorder and reports only what it can simulate. Controller runs inside the game; use the official-source wire projection and one managed Tuner resource, carry the requested epoch to dispatch and preserve uncertain outcomes. Verify no mutation on changed target, overlapping writes, partial settings or dropped acknowledgement; distinguish ordinary end turn from a force command. Owners deliver through tests plus handback. Maintain owner-based dependency, test and check policy at the new destinations. Don't blindly preserve every route, invent unqualified engine methods, make unused tests disappear, or treat a simulated process as live proof. Remove transient machinery and don't add special rules to appease the verifier. Qualify offline and shared flows on fixtures, integrated graph and negative tests. Track each intended capability gap. No live game, profile, deployment, unrelated worktree changes or hosted settings. Use small purpose-led Graphite branches; accept and land independent verified groups through the normal protected path, hold coupled changes if necessary until the tested result is safe on main. No pushing intermediate red revisions to main. Keep the workspace clean and hand back exact remaining risks. Focus on the critical user workflows rather than unrelated Dacia or historic documentation cleanup.
```

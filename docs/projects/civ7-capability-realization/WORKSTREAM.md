# Civ7 Capability Realization Workstream

**Follow one draft from preview to Play.** Start a
[local Studio session](migration-resumption.md#local-studio-session).
In the [Heartlands coastline example](controlled-geography.md#inspect-a-coastline-in-studio),
turn on **Keep continents**, pin the first preview, raise the sea and
run again. Inspect land and river channels at `71:43` on both maps.
The pin is a reference. From Civ's main menu, [play the current draft](#play-the-configured-draft)
without saving a named map.

- For a named map, [open the project copy](../../../apps/mapgen-studio/README.md#open-a-map)
  and save against it.
  Inspect the same operation from the CLI. Recover a [lost Save reply](habitat-migration-design.md#lost-save-reply)
  without submitting another write. The submitting tab's receipt and
  the latest draft can refer to different maps.
- For the [desktop and session controls](native-execution.md#what-can-i-do-in-this-session),
  distinguish opening Civ from starting a map. Return to the menu for
  another draft. A [sent Exit request](../../system/cli/OPERATIONS.md#exit-civ-vii-from-the-main-menu)
  can leave the menu open. [Check what happened](native-execution.md#exit-and-shutdown)
  without sending a second quit.
- Before leaving a game, choose **Read Civ seeds** in the Game bar or run
  [`civ7 game map summary --json`](../../system/cli/OPERATIONS.md#recover-the-current-map-and-game-seeds).
  Both read Civ's settings through Play. Neither edits the draft or
  identifies the script that generated the world.
- In authenticated Studio, [Map → Check installation](migration-resumption.md#6w-check-a-saved-installation)
  compares the full catalog for the opened or last confirmed project copy
  with the files on disk. Unsaved edits stay out of the comparison. Use
  **Check status** for the original Save, even if the files matched.
- See [delivery order and owners](migration-resumption.md#integration-order)
  for accepted changes and the evidence needed for another caller.
- [Architecture](habitat-architecture.md) and [file-level design](habitat-migration-design.md):
  follow a request through Studio or the CLI, the Local API and Operations.
- [Qualification](workspace-qualification.md): compare the tested tree,
  built callers, installed files and independent expectations. The private
  director handoff **Civ-7-Migration-Restart.md** indexes the receipts.

**The standalone editor cannot start games. Automatic setup sync stays off.**
The [local authoring session](migration-resumption.md#local-studio-session)
reached turn one with A, a native Restart and B in one Civ process.
Restart reused A's embedded map seed even though the pause menu showed a
different one. Start B used the revised script at the same registered path.
Neither a current turn nor
a generation record proves [which launch produced the current world](native-execution.md#which-launch-produced-this-map).
Operations owns that verdict. Gameplay-only decisions do not gate the map
pipeline. Neither hosting nor a live trial follows from a code merge.

**Owner:** Civ 7 migration director

## Play the configured draft

**One add-on, one draft.** [Install Controller](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller)
once. In [local Studio](migration-resumption.md#local-studio-session),
edit the map and players. With Civ at the main menu, choose **Play** in
Studio. Return to the menu to try a revision. Do not relaunch Civ, reinstall
the mod or save a named map for each edit. **Run** previews in the browser;
**Save & Deploy** updates a named map independently.

| Boundary | Responsibility |
| --- | --- |
| [Map authoring](SYSTEM-MODEL.md#mapgen-realization-chains) | Both recipes use the same realization path. A named release is optional. |
| [Controller](TOPOLOGY.md#controller-construction) | Register one script and both UI realms. Check the actual menu setup and issue Host. |
| [Operations and daemon](PRODUCT-AUTHORITY.md#map-configuration-and-run-operations) | Admit the attempt, replace only the registered script, preserve the receipt and never repeat an uncertain Start. |
| [Editor and CLI](habitat-architecture.md#open-local-studio-again) | Reuse the same authority. Check the original request without discarding later edits. |

[Two Large Heartlands drafts and the six-player Standard case](native-execution.md#configured-play-with-one-controller)
reached turn one in one process. Check the effective setup, generated
program and current turn independently. An unreadable Host reply stays
uncertain even when Civ is playable.

**Saved setup.** [Play with overrides](native-execution.md#saved-setup-and-overrides)
kept the saved speed, applied the draft options and generated all eight
starts. An incompatible file left the draft script and setup untouched.
The [built editor and Local API](workspace-qualification.md#integrated-local-authoring)
shared one listener. The earlier lost-reply checks used a simulated game.

**Named map.** [Install Heartlands](../../system/mods/orison-heartlands.md)
to play through normal game setup. [Start and native Restart](native-execution.md#named-heartlands-and-restart)
each generated ten starts on Large. Check generation even if Civ shows
turn one: an interrupted script can still leave a playable unit.

**Map pack.** [Install the four maps together](../../system/mods/map-releases.md)
or choose saved configurations from either recipe. The release app builds
one add-on from those selections. Saving a project map does not change pack
membership. [Installation and script checks](workspace-qualification.md#catalog-and-temporary-map-installation)
are separate from the standalone Heartlands game result.

## One map contract

[P-CIV-52](https://linear.app/mateic/project/play-orison-heartlands-in-civ-vii-and-explore-the-world-in-studio-f7246acd4f13)
is about playing a shipped recipe and inspecting the same world model while
authoring it. A standalone game must not depend on Studio, Controller or Atlas.
The common path is the acceptance target, not a claim that every caller is
already qualified.

```mermaid
flowchart LR
  recipe["Authored map and settings"] --> catalog["Shipped map choices"]
  catalog --> editor["Studio or CLI"]
  editor --> plan["Core plan"]
  recipe --> release["Registration and file plan"]
  release --> install["Verified mod"]
  install --> game["Civ VII map script"]
  game --> plan
  plan -->|headless adapter| preview["Layers and optional views"]
  plan -->|native adapter| world["Playable world"]
  classDef authored fill:#173e60,color:#fff,stroke:#78aed7
  classDef output fill:#155546,color:#fff,stroke:#64bd98
  class recipe,catalog,plan authored
  class preview,world,install output
```

1. **MapGen and Mod Authoring:** compile once from complete settings and the
   recipe's declared setup. Run the resulting plan once. Preserve the order
   of native effects and keep model estimates distinct from game observations.
2. **Studio, CLI and Map Studies:** load the selected definition. Preserve
   direct control paths, step traces and optional inspection by key. Re-roll
   changes the draft; switching views does not generate a second map.
3. **Delivery and Operations:** use one file plan for the selected installation.
   Saving one choice preserves its siblings. A draft changes neither membership
   nor source. Validate the active registration before a script replacement.
   Reconcile a lost reply before admitting a new write.
4. **Independent proof:** register Windward only in a test catalog. Changing
   west to east must change rain without moving the ridge, with no edit to a
   consumer. Reject partial files and substitutes for a real Core plan.
   Check the two named releases and the optional pack independently. Use
   typed game controls for live observation. A generated map or a current
   turn alone cannot prove replay.

File acquisition belongs to the host. Atlas reads relative to its selected
web shelf. Local game evidence uses the host's file resource, not a disk path
picked by a recipe, book or CLI topic.

## Original migration plan

The August plan below records the original acceptance questions. Its
0.5.5 hold, staffing, transitional code and delivery order are historical.

## Objective

Realize the Civ7 modding platform on the shared Habitat substrate as one
cohesive set of product capability chains. Each container closes one complete
semantic story, removes the displaced mechanism, and leaves stronger ground for
the next container.

The destination authority is read in this order:

1. [Actor, Role, And Outcome](./ACTOR-ROLE-OUTCOME-MODEL.md)
2. [Product Authority](./PRODUCT-AUTHORITY.md)
3. [System Model](./SYSTEM-MODEL.md)
4. [Outcome Model](./OUTCOME-MODEL.md)
5. [Topology](./TOPOLOGY.md)
6. [Source Reconciliation](./SOURCE-RECONCILIATION.md)
7. [Public Surface Disposition](./PUBLIC-SURFACE-DISPOSITION.md)

## Director Frame

### Attractor Cubes

- Selection: Outcome. Corpus. Disposition. Falsifier.
- Structure: Owner. Kind. Relation. Boundary. Constructor.
- Descent: Admit. Migrate. Prove. Delete. Seal.

### Layer Weight

The platform moves from slow, trusted foundations toward flexible interaction:

```text
official knowledge
  -> packages and resource contracts
  -> providers and services
  -> definitions and projections
  -> apps and workflows
  -> actor interaction
```

An upper layer may compose lower authority. It may not reinterpret ownership or
push actor policy downward for convenience.

## Stack Law

Give each independent outcome to its [standing owner](../../process/STEWARDS.md)
in a separate worktree. Start a Graphite stack from main for a change that
can ship alone. When work needs a new interface, start from the branch
that supplies it. Coordinate the interface, not turns at one checkout.
Owners design, implement and verify their changes. The director integrates
the revisions and checks the whole workflow through its actual callers.

Land verified stacks as they become ready. Keep coupled replacements together
until the combined result is safe for main. For example, ship a supported
runtime upgrade independently; do not land the removal of Studio Server
without its service, Local API and client replacements. Merge bottom to top,
then sync once and remove only confirmed merged branches and released, clean
worktrees. Leave unrelated work alone.

## Container 0: Model Ground

**Purpose:** prevent transition code from choosing the platform model.

**Inputs:** exact pre-substrate estate at
`fd60a16ad7605ad34c8afa9668aa847b52931022`, official Civ7 resources, current
vendor contracts, actor outcomes, and direct product-owner decisions.

**Outputs:** internally consistent Product, System, Outcome, Actor/Outcome,
Topology, Source Reconciliation, and exact Public Surface Disposition
authorities.

**Required decisions:**

- generated official knowledge, Controller, host access and Play are
  distinct authorities;
- controller TypeScript executes inside Civ7 shell/game App UI realms;
- Tuner owns foreign lifecycle and transports bounded envelopes;
- Play consumes only the public controller client;
- `packages/civ7-direct-control` and its facade have no destination;
- the deleted controller experiment is neither product nor implementation
  authority.

**Seal:** product, system, outcome, runtime-realm, vendor, and topology reviews
agree; every baseline behavior has one disposition; the owner graph is acyclic;
the final descent is resequenced against this model.

## Final-Descent N=1 Capability Loop

Every remaining capability chain crosses the same monotone loop. The loop is
process law, not a second product model or a backlog. A later observation may
falsify an earlier gate; work returns to that gate rather than adding an
exception below a broken premise.

### 1. Select And Frame

Select one unresolved model-authorized outcome from the difference between the
normative models and the observed estate. The unit is one complete actor-facing
chain or one independently constructible system handoff that preserves its
enclosing actor receipt and claims only its narrower result. It is never a file
batch, module, project shell, or visible violation class. Freeze the controlling
model receipts, source and destination boundaries, exterior, accepted behavior,
non-goals, falsifier, and closure condition.

**Admission evidence:** one authorized actor outcome or system handoff, its
semantic owner, its enclosing actor receipt, and no contradictory Product,
System, Outcome, or Actor/Outcome receipt.

**Smallest falsifier:** the capability meaning, owner, execution realm, or
promised result is unsettled.

### 2. Extract And Classify

Build a bounded row corpus for every behavior, state, contract, caller,
runtime/build concern, protected fact, evidence source, deferral, and residue in
the selected chain. Preserve the sealed capability decomposition; split only
the source inventory into stable rows needed for one-destination accounting.
Trace every row's meaning, owner, relation, and disposition to a stable parent
receipt. Give every source row exactly one `preserve`, `reshape`, `replace`,
`retire`, or `defer` disposition, or mark it as a blocking decision gap that
cannot enter migration. Every row records its intentional destination or
absence, source consequence, proof or deletion obligation, and controlling
receipt. Deferred rows also name an owner and re-entry trigger. Admitted rows
add their destination kind or role, public relation, allowed dependencies,
forbidden owners, enforcement owner, proof class, and migration slice. Grouping
may reduce explanation but cannot hide a row.

Classification may refine source accounting, not the accepted capability
meaning, owner, relation, or disposition. A conflict returns to the earliest
controlling model rather than becoming local classification authority.

**Admission evidence:** a row-complete mapping over a commit-identified source
and destination snapshot, with rejected alternatives, no unresolved decision
gap, and every exterior deferral owned and triggered.

**Smallest falsifier:** one row lacks a controlling receipt, intentional
destination or absence, owner, dependency direction, source consequence, proof
or deletion obligation, or required defer trigger.

### 3. Profile And Rail

Translate the accepted mapping into one legal Habitat realization chain. Name
each independently sealed link, its constructor, public face, positive
structural and dependency law, red corpus, write and protected sets, and
independent proof. Shared kind law must already be published and selected;
qualified Civ7 law may constrain only Civ7-owned variance. Rails and
constructors land before product source moves.

**Admission evidence:** the destination is constructible from installed Habitat
and repository-native Nx, TypeScript, diagnostic, test, and hook owners.
Missing generic construction or check orchestration is routed upstream as one
sealed substrate proposal; it is not approximated locally.

**Smallest falsifier:** a missing shared kind, reciprocal edge, unqualified
container, stale snapshot, or proposed local substitute for generic Habitat law.

### 4. Migrate The Chain

Build each link in dependency order as one bounded semantic sub-container. Move
only mapped behavior, migrate every admitted caller, and apply each row's mapped
source consequence in the same N=1 iteration. Deletion is authorized only by an
explicit retirement or replacement obligation and its required proof; `defer`
creates no destination implementation but does not itself delete existing
source. Each link may close its own structure and behavior proof, but no link
claims the actor outcome before the complete chain does. A transition path may
exist only inside its assigned slice and must be absent when that slice seals.
Habitat and the owning Nx graph run throughout construction, not only at final
acceptance. Before a link or declared semantic slice seals, its focused red
corpus reaches zero, no baseline or exception grows, and the owning Nx graph is
green.

**Admission evidence:** the frozen map remains applicable; every mutating row is
inside the declared write set; every protected, nonmutating, and external row
has explicit accounting and proof; and destination law is already red or green
for the expected reason.

**Smallest falsifier:** implementation requires a compatibility switchboard,
unmapped helper, weakened rail, second mature path, or adjacent capability.

### 5. Accept And Seal

Prove the selected result through the installed realization while keeping the
Outcome model's claims independent: Generated, Installed, Loaded,
Controller-ready, Admitted, Dispatched, Immediate evidence, Observed,
Reconciled, and Behavior-confirmed. An internal system chain proves only its
narrow handoff and never claims its enclosing actor outcome. Run focused checks
plus the owning Nx graph, reconcile every row, prove the deletion receipt from
the pre-migration inventory, independently disposition review findings, and
leave one clean Graphite story. Then remove the iteration from rolling focus and
select the next N=1 chain. A refusal or stop condition returns to the earliest
owning model before another capability is selected.

**Acceptance evidence:** the complete chain answers the selected outcome, every
row has its final disposition, superseded authority is absent, and the worktree,
branch, proofs, and initiative index agree.

**Smallest falsifier:** any accepted behavior, caller, proof axis, deletion row,
or P1/P2 finding remains unresolved.

Apply this loop per outcome. Independent owners can work concurrently.
Ask a neighboring owner to challenge the result when a decision crosses
their boundary. Bring gaps in generic platform behavior to Habitat.

## Container 1: Controller Foundation

This is the structural Jenga piece. It proves the selected execution model
without first porting the entire live-control estate.

### 1.1 Official API Authority

Replace partial ambient knowledge with a systematic, state-scoped,
provenance-bearing Civ7 API generation chain. The complete accessible official
corpus is classified; unknown and runtime-only facts remain explicitly marked
rather than hidden behind wildcard `any`.

`apps/civ7-api-materializer` owns the one-shot host process: installed-root
selection, exact staged `Base`/`DLC` acquisition, source/install identity,
snapshot comparison, deterministic projection, and physical replacement. It is
an `app@1` realization, not a scripts drawer, CLI-topic owner, or reusable
package invented without a second consumer. `packages/civ7-game-api` owns only the
emitted static authority.

**Seal:** exact source revision, deterministic generation, provenance and
currentness proof, state-qualified exports, no competing handwritten API
authority. The complete production project is the first `runtime:civ7-v8`
member and activates the qualified closure with executable counterexample
proof; an API package mixing host generation code with emitted authority must
split before admission.

### 1.2 Controller Service Kernel

**Admission:** use the published service blueprint. The old structure-only
`service@1` candidate was never accepted. Recheck the selected version and
policy on the integrated tree. Passing a service check does not prove that
the deployed client can run in the game.

Construct the smallest complete service authority:

```text
contract -> private router/implementation -> public client
```

Its first operation set is identity/readiness only: API version, realm, boot
identity, lifecycle state, and a typed ping. It is not an empty scaffold and it
does not claim gameplay capability.

**Seal:** native oRPC 2 construction under shared `service@7`, with Effect 4
used only where operation semantics require it; qualified Civ7 contract and
semantic proof; and an active `runtime:civ7-v8` closure. The controller and
generated API projects carry that tag. The same cut records and proves the
exact isolate-compatible vendor imports actually used by the kernel; qualified
Habitat/Grit law closes production source and categorically refuses `node:` and
`bun:` imports. Host/Tuner code cannot enter by omission or by an ever-growing
denylist.

### 1.3 Controller Mod Realization

Create the portable controller mod definition and qualified mod app. The
tagged definition owns the shell/game registrations, realm-local bootstrap,
and versioned global ingress around the controller router. The untagged host
app bundles that definition with the service, installs the exact artifact, and
keeps build, install, load, and live receipts separate.

The portable controller definition carries `runtime:civ7-v8` only when its
whole production project is isolate-admissible. The mod app does not: it owns
host build, install, and live proof. Any project mixing those two realms must
split before admission rather than receive an exception.

### 1.4 Host Typed Ingress

The host uses the managed Tuner resource to reach the Controller client
running in the game. The transport carries envelopes, correlation,
realm/boot checks, and only the completion mechanism selected by live proof. It
does not contain operation implementations and is not a facade or new resource.

### 1.5 Live Realm Proof

Record shell publication, every loading observation, game publication,
return-to-shell behavior, all boot/global transitions, idempotent bootstrap
behavior, Tuner state discovery, Promise handling, continued async work, and
later global visibility. Select direct completion or a mailbox only from that
evidence.

**Container seal:** a caller invokes typed ping/identity through the public
client in both shell and game and receives exact realm evidence. A host
diagnostic alone does not establish readiness.

## Transition Quarantine

Use `6be443f0f` for comparison and rollback. On the integration stack,
replace the old owners and implement retained behavior at the destination.
Record missing outcomes explicitly. Do not bridge to the retired hosts,
restore `game:exec` or substitute a raw command for an unqualified native call.

## Container 2: Controller Capability Burndown

For each retained outcome, check the original
[surface disposition](./PUBLIC-SURFACE-DISPOSITION.md) against the current
actor and caller. A CLI name alone does not establish a native operation.

Each vertical is one N=1 iteration and contains:

```text
generated official API evidence
  -> controller contract
  -> in-engine TypeScript implementation
  -> controller behavior proof
  -> typed host invocation proof
  -> complete consumer migration
  -> deletion of host-generated implementation
```

The descent proceeds from observation and readiness, through shell/game setup
and lifecycle, then map/UI evidence, then native gameplay operations. Gameplay
nouns remain nested below the controller's game authority.

**Per-vertical seal:** focused Habitat, TypeScript, Effect diagnostics, Biome,
behavior tests, import boundaries, and exact consumer/dead-code proof pass
before the next vertical begins.

**Container seal:** native operations execute in Civ7. Public callers use
typed operations and cannot send caller-authored JavaScript.

## Container 3: Civ7 Play

Reconstruct Play from actor scenes rather than moving legacy service modules.
Play consumes only the public controller client.

The service owns situation, attention, actor checks, intent admission,
multi-operation coordination, post-dispatch observation, reconciliation,
no-repeat, and next action. City, diplomacy, government, narrative,
notifications, progression, strategy, turn, and unit are Play modules only
where baseline behavior proves an actor-facing capability.

**Seal:** every retained gameplay command reaches Play, every Play operation
uses public controller facts, uncertain dispatch cannot repeat, and no Play
source imports Tuner, provider state, raw execution, or private controller code.

## Container 4: Interactive Platform

### 4.1 Host Composition

The daemon owns the lifetime of shared operations and resources. Studio and
the CLI use the same Local API for those operations. Independent CLI work
can use in-process clients. Neither caller creates a second admission authority.

### 4.2 Civ 7 Operations

Extract accepted operation intent, phase state, adoption, retention,
cancellation, autoplay exclusion, diagnostics, and terminal reconciliation from
the Studio hybrid. Civ 7 Operations decides which effects are authorized.
Host providers perform filesystem, installation and process work.

### 4.3 Local API And Studio Web

Project the operations actual callers need through the Local API. Studio's
web plugin owns the editor and offline worker. Use the earlier
[surface inventory](./PUBLIC-SURFACE-DISPOSITION.md) to find lost behavior,
not as a requirement to re-export every historical procedure.

### 4.4 Live Run Closure

Re-run the failed Studio realization with the current Civ7 application and
resource revision. Separate setup admission, controller readiness, map loading,
map-generation behavior, logs, and readback. Repair the owner that actually
fails; do not compensate in the projection.

### 4.5 Direct-Control Deletion

Prove zero consumers, delete `packages/civ7-direct-control`, its facade,
compatibility types, old tests, stale rules, and all mature host-generated
operation bodies. A missing capability does not authorize a raw fallback.

**Container seal:** CLI and Studio use the same public semantic clients, the
live run has an honest terminal outcome, and the false package is absent.

## Container 5: Mod Products

### 5.1 Swooper Seal

Retain the already completed definition/realization split. Close remaining
live map behavior, generated API/currentness, adapter boundary, and Studio run
proof without reopening portable authorship.

### 5.2 Dacia Product

Check authored contributions against the release app's output. A successful
build alone does not establish completeness, loader selection or game
behavior. Do not require a new plugin kind merely to place private content.
Do not copy Swooper-specific policy.

## Container 6: Estate Reconciliation

Resolve remaining false packages, plugins, apps, stale authorities, duplicated
schemas, obsolete tests, local vendor guidance, and dead rules. Every subject
receives preserve, correct, retire, or explicit defer-with-trigger disposition.

This is semantic cleanup after normalized product planes exist. It is not an
opportunity to invent generic owners for isolated helpers.

## Container 7: Platform Seal

- update canonical product, system, process, and domain docs;
- remove consumed notes and superseded project artifacts;
- run complete Nx proof with Habitat, boundaries, TypeScript, Biome, Effect
  diagnostics, Knip, tests, builds, and generated-currentness;
- run product, system, outcome, testing, vendor, runtime, dead-code, and
  documentation reviews;
- run live controller, Play, Swooper, Studio, and mod-loader proofs at their
  honest confidence axes;
- submit and merge each accepted Graphite stack bottom to top;
- after the contiguous merge run, sweep merged branches and detached worktrees
  with the repository's documented non-interactive Graphite process.

## Stop Conditions

Stop and return to the model when:

- a component cannot name one actor outcome or semantic authority;
- a resource has no real acquire/use/release lifecycle;
- a service edge becomes reciprocal;
- a projection needs private implementation access;
- controller and Play meaning begin to merge;
- old and new mature paths require a permanent switchboard;
- live proof contradicts the controller realm model;
- a shared Habitat limitation tempts a local copy of generic law.

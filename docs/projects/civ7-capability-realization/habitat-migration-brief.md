# Resume the Civ VII migration to Habitat

**Director's proposal for review | 2026-12-26 | baseline `f56f6f5dc`**

The first decision is whether a supported Habitat installation can enforce
the existing Civ VII guarantees and express a controller that runs inside
the game. A passing install answers neither question. Prove them separately
before committing the product migration to a service shape.

## Initiative goal

Give CLI and Studio callers the same trustworthy answer about which game
they reached, what action was admitted, and what actually happened. Run the
native operation in the correct Civ VII realm. Keep Play responsible for
player intent and reconciliation, and the host responsible for connections,
installation and process lifetime. A lost reply must not repeat a mutation.
Use released Habitat capabilities, with one owner for each decision and no
second implementation left behind after its callers move.

The initiative ends when the supported CLI/SDK pair and required checks
are reproducible, the retained capabilities work through their intended
callers, and the old paths can be removed without losing behavior. A clean
build cannot substitute for a live game observation. If the shared service
requires a host runtime inside the game, return that constraint to Habitat
and revisit the design. Do not copy its rules or silently move the controller
back to the host.

Two design constraints apply across the sessions:

- **One service client.** Use the service's public `./client` and native
  in-process oRPC composition. Managed consumers declare dependencies;
  they do not supply links. Prove the physical host-to-game crossing
  separately without a second router, public binding helper or in-game HTTP.
- **One verification graph.** Use Habitat's verified caller for check and
  CI. Express Civ VII requirements as Nx tasks and dependencies within that
  graph. Preserve what the old CI command checks, not its command string.

## What to resume

Read [the frame](FRAME.md), [workstream](WORKSTREAM.md) and
[original acceptance record](GROUND-RECEIPT.md) together. The earlier team
retired the local Habitat implementation. It proved official API generation,
separated Swooper's definition from its runtime, and adopted the Tuner and
window-capture resource/provider pairs. Preserve those decisions. Refresh
the evidence against current main; do not repeat the initial adoption.

The pause was specific: the 0.5.5 release did not select a complete service
policy. The next outcome was typed identity and ping in shell and game.
Main still contains `services/civ7-control`, not the intended controller and
Play services. Treat it as behavior to reconcile, not the service to rename.

- [Source reconciliation](SOURCE-RECONCILIATION.md) and [public surface
  dispositions](PUBLIC-SURFACE-DISPOSITION.md) name what to carry, correct,
  retire or defer. Compare changes since the frozen baseline before moving
  a caller. Do not treat every historical proof as a product requirement.
- [Topology](TOPOLOGY.md) and the [system model](SYSTEM-MODEL.md) govern
  ownership. Recheck their version-specific assumptions. The
  [kind matrix](KIND-LAW-MATRIX.md) and [proof census](PROOF-CORPUS.md)
  explicitly disown their old destinations. The old harness project and
  open PRs #1808 and #1809 concern the former producer. Check for unique
  obligations before proposing closure; do not resume that stack by default.
- The migration loop landed in #2187. Reuse it one outcome at a time.
  Refresh old branch names, model pins and review instructions separately
  from the product decisions they encode.

## What changed

The planning candidate is the published CLI and SDK **0.28.2** pair.
Recheck registry, tag and support at execution and pin the accepted pair
exactly. The [release guide](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/README.md#upgrade-the-cli-and-sdk)
and [Nx migrations](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/migrations.json)
are the starting point, not a claim that Civ VII has passed them.

| Area | Baseline and consequence |
| --- | --- |
| Host and graph | Root and `.nvmrc` pin Node 22.22.0; CI selects 22.14.x. The candidate requires Node `^24.18.1`. Nx 23.1.1 is the starting point. Target matched Nx 24.1.1 packages for Habitat 0.28.2 before changing the Bun lock format. Check publish and preview jobs separately. |
| Migrations | Inspect the Nx plan for 0.5.7 repository initialization, 0.25 project checks and 0.26/0.27/0.28 generated pin updates. These have preconditions, not five mandatory installs. Review custom scripts, hooks, catalogs and patched packages explicitly. Do not initialize over the existing workspace as if it were empty. |
| Runtime | Civ VII catalogs oRPC beta.23, Effect beta.101 and TypeBox 1.3.8. Studio Server and control depend on patched `effect-orpc`. The new SDK uses beta.54, Effect 4.2.2, TypeBox 1.4.9 and `@orpc/effect`. Trace direct imports and physical resolution per process. Prove a real handler and client share the correct runtime before retiring the patch. |
| Checks | Main has eight project descriptors, 96 local rule manifests and 38 tracked project.json files. These are **different inventories**, not the expected evaluated count. Match resolved owners, nested providers, actual evaluated rules and required native targets. Review changes against the previous selection, not a file generated from the candidate alone. |
| Enforcement | Root check directly invokes Nx. The new verifier checks for missing owners and tasks. Preserve root hygiene, boundaries, dead code, privacy, tests, builds and generated-output checks. Keep a single scheduler and check pre-push, agent-stop and CI independently. |
| Services | v5, v6 and v7 share native client construction. The generator selects v5. Choose by middleware and storage needs, not client availability. Check the emitted imports and bundle in each game realm. |

At intake GitHub reported [CI](../../../.github/workflows/ci.yml) manually
disabled. It names `habitat:verify:package` although no tracked project
manifest declares that target. Check the inferred graph and original intent
before replacing a retired producer check with installed-consumer proof.
Find out why CI was disabled before proposing reactivation. Do not enable
publishing or deployment as a side effect.

Reconcile the concurrent `codex/civ7-retire-habitat-stop` proposal before
running initialization. A multi-folder session may finish outside this
repository. Do not restore a deliberately removed Codex Stop hook as an
initializer side effect. Test the accepted hook set after a second setup,
including preservation of unrelated hooks. Confirm pre-push enforcement
without assuming that a hosted workflow ran.

## Session briefs

**Before using the intake numbers or the August physical layout**, read
[the reconciliation decisions](pre-migration-reconciliation.md) and the
[native request-flow review](habitat-native-review.md). The initial counts
and release comparisons below are historical inputs, not an execution queue.

Each numbered brief is a separate goal. The director accepts the handoff
or returns the specific disputed decision. Sessions 2 and 3 can start from
the same inventory; session 4 uses both. These briefs authorize no rollout.

### 1. Recover the migration boundary

See [Session 01 findings](habitat-migration-discovery.md) and the
[replay fixtures](habitat-migration-discovery-replay.md) for measured
results. In particular, the root catalog above does not describe the
runtime actually loaded by Studio.

**Goal:** Give the director a reproducible comparison of current main and
the supported release. Determine what already works, what the release
changes, and whether the controller can be expressed without host imports.

Capture a public read through the actual client against a controlled fixture
before any candidate run. Use `civ7.status` if the fixture can distinguish
ready, wrong target and unavailable. Compare results, typed errors, resource
release and timing through the packaged client, not just a router unit test.
Try the supported SDK first; do not import another application's workarounds.
In an isolated worktree inspect Nx's proposed changes, generator previews and service
selection; separate observed failures from predictions. Compare the old and
new policy coverage by owner, rule and required task. Trace the patched
bridge from a Studio or CLI request through the handler. Return the smallest
safe upgrade, rollback inputs, and a minimal upstream reproducer for any
unexpressible requirement. Do not land the experiment or operate the game.

### 2. Establish one CIV focus

**Goal:** Make the migration the only active priority in CIV without
rewriting history. The Linear steward owns inventory and proposed changes;
the director owns scope and sequencing.

At intake CIV had no linked initiative or open issues. Its 78 issues were
75 done, two canceled and one duplicate. The historical engine project
P-CIV-7 was still in Backlog. Refresh these figures before acting.
Reconcile that project against its intended outcome before
changing its status. Check open PRs for unique obligations, not just title
matches. Keep unrelated work out of the migration view without deleting it.
Present a before/after preview, then apply only approved changes and read
back membership, dependencies and active work. Link this packet rather
than copying its narrative. Use one CIV team unless durable ownership proves
otherwise.

Proposed initiative: **Deliver Civ VII capabilities on supported Habitat**.
Use one workspace project for the upgrade, not one project per release.
Add product projects only around independently acceptable outcomes:

1. **Verified workspace:** reproducible install, enforced coverage, proven
   rollback and explicit CI disposition.
2. **Game controller and Play:** identity first, then native operations and
   actor decisions through the public client. No uncertain action repeats.
3. **CLI, Studio and mod delivery:** caller parity, run reconciliation,
   production versus ephemeral installation, loader and live observations,
   and removal of displaced paths. Include final platform checks here.

Only the first project needs an executable backlog now. Preserve the
existing workstream's detailed ordering within and across projects.

### 3. Test who needs standing ownership

**Goal:** Identify the smallest team that can detect a wrong decision,
correct it and hand the result to the next owner. Audit existing role
definitions and reachable people separately. A saved reviewer is not an
active steward. Check the 13 Codex definitions and PRs #2312 and #2348
before duplicating roles. Ten definitions pin an older model; test actual
availability and judgment before revising them.

| Candidate responsibility | Decision that distinguishes it |
| --- | --- |
| Platform and verification | Did the upgrade drop an owner, a native task or a policy check despite a green exit? |
| Game and resources | Does an observation belong to this build, installed mod, realm and boot, or only to generated declarations? |
| Applications and workflows | Can CLI and Studio agree on admission, cancellation and recovery without duplicating business logic? |

Test these boundaries with one wrong-realm request, one interrupted Studio
run and one missing rule. Use existing Earth specialists for domain review.
Split Studio, CLI or MapGen only where decisions repeatedly require different
evidence. Return a keep/revise/retire proposal, a decision owner and backup
for each gap, and a case that would expose a bad handoff. Commission later
with explicit write limits, a project topic, a verified response and a
resumption test. The director resolves disputes; the author does not certify
their own work.

### 4. Review the migration design

**Goal:** Obtain a go/no-go decision on the workspace change and an
independent decision on controller construction. Before designing a delivery
stack, map each retained behavior to the actual destination tree. For each
system, name the exact files to keep, add, move, generate or remove, their
public exports, dependency direction, runtime, owner and callers. Trace a
normal request, refusal, cancellation and shutdown across those files.
Show the app profile and provider selections, the in-game bundle boundary,
the independent proof and the rollback point. Distinguish installed SDK
requirements from product decisions. Only then derive the smallest ordered
Graphite changes. Keep one delivery stack. Require review before
changing CI settings, shared hooks, service policy or live installations.

Trace one managed caller through the exported client to the router. For
the host-to-game hop, identify where execution changes runtime and prove
that Play and plugins never construct transport. Reject a design that
silently runs the controller in the host. See the [discovery comparison](habitat-migration-discovery.md).

The workspace can advance while controller construction remains blocked
only if existing callers and policy coverage stay intact. If the toolchain
forces a runtime change, include the smallest compatible caller change in
the upgrade. Never hide a failing check by shrinking its input.

### 5. Qualify the supported workspace

**Future execution goal:** Land the approved pair and toolchain, with a
frozen install from a clean worktree. Confirm a second generator preview is
empty. Remove a required check in a disposable fixture and prove verification
fails. Restore it and prove the full graph passes uncached, including a real
Grit evaluation. Verify the hook refuses a failing change. Exercise affected
hosts and rollback. Report local, hosted and product outcomes separately;
an inactive workflow cannot be green. Compare Habitat's verified CI graph
against the old full CI graph, including all three Civ VII verify targets.
Prove a missing target and a failing artifact both stop the run.

### 6. Prove the first game interaction

**Future execution goal:** After admission, prove typed identity through
the actual host client in shell, game and return to shell. Reject stale boot,
wrong realm and absent targets. Observe restart and rollback with fresh
evidence and an unchanged unrelated control. Where the transport permits
overlap, leave a read pending while a second request completes or cancels
on the same connection, then settle the read. For the first authorized
write, use disposable state and a reversible action. Disconnect after
acceptance and prove at most one dispatch and an honest result without
resending. Check the observed state independently. Never dual-write.
Remove an old path only after its consumers move and its replacement passes.
Resume the [capability loop](WORKSTREAM.md) for the next outcome, not a
bulk port of host-generated operations.

## Where the work lives

Use the owning repository and a named worktree for every durable experiment
and release. Track inputs that may be shared, recipes, validation and release
manifests. Give each generating target an explicit worktree-relative output
root and cleanup contract. Prefer its existing ignored output directory.
Scratch may use a temporary directory for a short test only.

Before cleanup, distinguish reproducible byproducts from unique evidence.
Require a clean reproduction and check active readers and rollback needs.
Retain official sources, original art, restricted inputs and nonrepeatable
native evidence according to [the custody policy](../../process/CIV-DEVELOPMENT-HOST.md).
Publish accepted releases through their release channel, not from a loose
experiment folder. Keep private locations and receipts outside public Git.
This proposal does not authorize relocation or deletion.

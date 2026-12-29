# Civ VII Habitat migration discovery

**Session 01 | 2026-12-26 | Evidence for review, not an implementation decision**

Upgrade the workspace and construct the controller as **separate decisions**.
A supported workspace looks feasible. A version bump alone cannot deliver
one. A generated service can handle a simulated remote ping, but neither
policy acceptance nor a VM test proves it runs inside Civ VII.

| Question | Observed | Still required |
| --- | --- | --- |
| Can we keep Studio running during tooling discovery? | Four public read cases and socket release matched in three builds. | Full app, other operations, caller compatibility and rollback. |
| Can Habitat run Civ VII checks? | Yes by design. Its verified caller runs Nx. The full preset refused to overwrite our nonstandard script. | Prove all existing obligations survive under the native caller. |
| Can the verifier enforce our graph? | Yes in an isolated Nx 24 graph test, including a deliberate missing edge. Nx 23 misreported existing edges. | Executed checks, protected required targets and independent approval. |
| Can the controller live in the game? | The native local client ran in a VM with TextEncoder supplied. v5 through v7 all export the client. | Prove host delivery to that same implementation, emitted imports and live realm behavior. |

[Planning brief](habitat-migration-brief.md) · [Replay fixtures](habitat-migration-discovery-replay.md) ·
[Accepted workstream](WORKSTREAM.md) · [System model](SYSTEM-MODEL.md)

## Comparison boundary

- Baseline: `f56f6f5dc` (local and origin main at intake), resources
  `9f6b93e129d4`, Bun 1.3.14, v1 lock, Nx 23.1.1, CLI and transitive SDK 0.5.5.
  Node 22.22.0 is the repo pin. **Even the old CLI** declares Node
  `^24.18.1`. Use an admitted Node for the upgrade; probes used 24.19.0.
- Candidate: registry latest CLI and SDK 0.28.2, [release source](https://github.com/rawr-ai/rawr-hq-template/tree/7851d823aa04582de99c12c562b4d26224a5cd4b),
  [upgrade guidance](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/README.md#upgrade-the-cli-and-sdk).
  No existing direct SDK import required a package pin update. Two
  independent frozen installs with lifecycle scripts disabled are dependency
  evidence only. Grit ran from the reviewed pinned package, not a stub.
- Contrast: `834722a95` on the separate Stop-hook retirement branch includes
  two missing Nx dependencies **and** Swooper documentation changes. These
  are not effects of a Habitat upgrade. The checks-only experiments start
  from this commit. The graph comparison on main first isolated the two
  dependencies without taking the other changes.
- All probes used disposable checkouts. No deployment, real game calls,
  shared hook activation, CI mutation, publishing or product migration.

## What the Studio read proved

The [browser client](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/lib/orpc.ts) ran under Bun
with a fixture origin. It called the built [server](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/handler.ts)
over HTTP, not a router mock. The [status handler](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/router/index.ts)
uses the patched Effect bridge, Tuner client and direct-control read over
one loopback TCP peer. The scoped [session](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/services/Civ7TunerSession.ts)
closes on disposal. All three uncached server builds passed 10 tasks.

| Input or observation | All three outcomes | Original ms | Pair only ms | Nx 24 fixture ms |
| --- | --- | ---: | ---: | ---: |
| Playable, hash 987654321 | 200, true, tuner-ready | 36.38 | 40.27 | 30.25 |
| Playable, hash 123456789 | 200, true, different hash | 2.55 | 6.56 | 1.96 |
| Shell | 200, false, shell | 3.46 | 2.70 | 1.27 |
| Invalid App UI JSON | 500, defined CIV7_STATUS_UNAVAILABLE | 2.16 | 3.37 | 1.63 |
| Handler disposal only | One open, one peer end and close checked afterwards | 5.46 | 8.03 | 3.52 |

Single samples, first call cold. No performance inference. The status
contract takes no expected identity. Its boolean and opaque status are
readiness, **not** wrong-target rejection. The baseline consumer type probe
narrowed the defined error but not a distinct wrong-target code. This read
does not invoke the merged control procedures, browser mounting or recovery of writes.

The root catalog is not the process dependency graph:

| Actual consumer | Resolution in the CLI-only candidate |
| --- | --- |
| Studio Server and existing control | oRPC 1.14.6, Effect 3.21.3, patched effect-orpc 0.5.0, TypeBox 1.3.8 |
| Tuner and window capture resources | Effect 4.0.0-beta.101 |
| Installed Habitat SDK | oRPC 2.0.0-beta.54, Effect 4.2.2, TypeBox 1.4.9 |

The successful probe **kept the bridge**. It does not establish that the
old and new SDKs can share a process or that we can drop the patch. Before
changing a caller, compare physical module resolution and exercise its
middleware, typed errors and disposal. Do not replace all catalog pins as a
proxy for this work.

## Where the upgrade stops

To reproduce the [Nx two-stage migration](https://nx.dev/docs/features/automate-updating-dependencies)
refusal, not to upgrade Civ VII, run in isolation from a frozen baseline
with `NX_DAEMON=false NX_NO_CLOUD=true HUSKY=0 CI=true` and Node 24.19.0:

```sh
bunx --no-install nx migrate @habitat-ai/cli@0.28.2 --agentic=false
bun install --ignore-scripts
bun install --ignore-scripts --frozen-lockfile
bunx --no-install nx migrate --run-migrations=migrations.json --agentic=false
```

The plan changed one direct pin. The last command failed at
`0-5-7-repository-foundation`: incompatible root scheduler script `ci`.
Full init dry-run refused the same script. Civ VII includes `verify`;
the recognized predecessor does not. The 0.25 project checks and
0.26/0.27/0.28 generated pin migrations **did not run**. Their generated
project preconditions still need review. Do not remove verification to get
the preset to run.

### Supported route for review

The Habitat director confirmed the [checks-only path](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/README.md#adopt-the-check-while-keeping-your-own-tools)
for this custom workspace on 2026-12-26 (Agent Bus replies at 21:25 UTC).
No intermediate deployment is mandatory. Civ VII owns the pin and source
changes the preset would otherwise make. This is support guidance, not a
successful upgrade run.

- Match participating CLI and SDK versions. Review `habitat resolve --json`
  and the `review-policy` dry run before recording the selection. Preview
  `init --checks-only` separately. This limits installation scope, not CI coverage.
- Keep `check` out of `nx.includedScripts`. Record required targets, retain
  native `verify` under each owner's check, preserve boundaries and Grit,
  and use `bun scripts/habitat/check.mjs --ci` as the root CI command.
  Prove ordinary check and pre-push reject a known failure and pass after
  repair. This does not authorize enabling the hosted workflow.
- Habitat clarified at 21:34 UTC: Nx 23.1.1 with Bun 1.3.14 and the v1
  lock is an entry point, not the verified target. Align Nx packages on
  24.1.1 for 0.28.2 before considering Bun 1.5.0 or a new lock format.
  Habitat owns [HAB-210](https://linear.app/mateic/issue/HAB-210). Do not
  patch the verifier or replace lint to hide the mismatch.
- Review the [SDK changes](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/sdk/README.md#service-authoring-and-orpc-upgrades)
  per consumer. The SDK root is empty; schema helpers live under
  `@habitat-ai/sdk/service/schema` and workspace operations use the CLI.
  Review v1, v2 and custom manifests manually. These changes do not imply
  that Studio can drop its existing bridge.

### Habitat CI with Civ VII extensions

Adopt the [preset commands](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/src/nx/repository-preset.ts#L214-L219),
not a second scheduler. The [verified caller](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/src/nx/check-run.ts)
runs Nx once and rejects a successful exit without a workspace verification
receipt. Root `check` uses that caller; `ci` adds `--ci` for build, check
and test. The hosted workflow supplies the environment and calls `bun run ci`.
Preserve the existing hosted disablement until separately authorized.

The old command selected `verify` globally. Extend each owner's `check`
dependencies without dropping inherited edges. Use Habitat's
[required targets](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/README.md#require-a-local-task)
to protect executable tasks against disappearance, not to duplicate them.

| Owner | Keep reachable from check | Protect the executable |
| --- | --- | --- |
| civ7-workspace | `verify` groups documentation checks | `verify:mapgen-docs`, not the no-op group |
| mapgen-studio | `verify` after the Vite build | Browser bundle verification |
| mapgen-studio-ui | Package-inferred `verify` after build | Published artifacts, exports, declarations, CSS, fonts and import constraints |

The [Studio UI guard](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/mapgen-studio-ui/scripts/verify.mjs#L38)
looks for the word `verify` in the root script. It rejects the standard
caller and accepts `echo verify`. Replace **only this wiring assertion**
with graph enforcement in the same change. Remove an edge, then a required
task, then break a built artifact in separate controls. Verify the right
failure each time, restore and run uncached. Compare the full old and new
CI graphs, not just check. Moving artifact checks under check also brings
builds into pre-push. Compare cold and warm runs and verify that changing
an artifact input invalidates its build. A CI-only command is not a
substitute for a required dependency.

Removing an executable while retaining the reviewed requirement tests the
graph. Removing both tests something different: whether the PR can lower
the requirement itself. Use Habitat's [protected comparison](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/README.md#require-inherited-policy-coverage-in-ci)
against an independently approved record, not a second policy reader in
Studio. The reference comparison already runs the uncached CI check; do
not launch it twice. No full candidate run has passed yet.

### Coverage before and after

Both resolutions selected the same eight instances, ten shared applications
and 96 enforced local rules. Compared owner, instance, rule, lane, runner
and coverage patterns. Equal selection does not prove identical evaluation.
The 38 Nx projects are not 38 policy owners. Nested providers are distinct.

| Experiment | Observed |
| --- | --- |
| Main, then CLI-only | 188 tasks, identical IDs and dependencies. 14 of 16 policy tasks scheduled. Studio (12 rules) and workspace (10) missing. |
| Two explicit policy edges | 190 tasks. Only Studio and workspace policy added. |
| Checks-only defaults, Nx 23.1.1 vs 24.1.1 | Both 223 tasks. Same task IDs, different dependency representation. |
| Nx 24 plus explicit inheritance and root boundary repair | 236 tasks. Original IDs and edges retained by name, all three verify targets scheduled. The original boundary command moved to a distinct ID. Name equality is not behavior or input parity. |

Direct `bun habitat check` (add `--json` on 0.28.2) reported **not OK**
for both versions on unchanged product sources. Of 106 applications,
0.5.5 had 103 evaluated passes, two not applicable and one failure.
0.28.2 had 104 evaluated passes, one not applicable and one failure.
The recipe-stage authoring rule now evaluated. Both reported 16 findings
on the Swooper exported-value JSDoc rule. Do not waive these as new debt.

Studio's attribution rule reported pass **without evaluation** on both.
The new workspace owner check correctly rejected it. In a throwaway copy,
put `export const misplacedReport = { attribution: "outside diagnostics" };`
in a new file under `packages/studio-server/src/operationRuntime/`. Run
`bun habitat check --json --rule grit-studio-run-attribution-report-boundary`.
The original rule missed it. Change only the two directory patterns under
`pathCoverage` to recursive `**/*.ts` and `**/*.tsx` under each same root.
Keep the acquisition roots. The rule then found exactly the violation;
removing it returned an evaluated pass. Do not add an optional exemption.

### Reproduce the checks-only contrast

1. In the separate retirement-branch fixture, remove only the two
   `resource-*` rows from `.habitat/index.json` ownerRoots. Neither owns
   local overlay rules. Keep both descriptors and nested providers.
   Before this change `nx g @habitat-ai/cli:review-policy --dry-run`
   refused missing tuner overlays. Afterwards all 16 owners appeared and
   the candidate's 10 applications and 96 local rule records were identical.
2. With the candidate CLI, add matching `@nx/eslint`, set root
   `nx.includedScripts` to `[]` in the probe, and preserve the check defaults
   plus Habitat lint, boundaries and verify. Install, preview then generate
   `@habitat-ai/cli:review-policy` locally. Never mistake this proposal for
   independent approval. Move Map Policy's scripts exclusion from default
   inputs to a build-specific input. Preview, then run
   `nx g @habitat-ai/cli:init --checks-only --no-interactive`. This retained
   the custom CI command and did not change hooks. The generated ESLint
   config has **empty dependency constraints**, not Civ VII's taxonomy.
3. Compare `nx run-many -t check --graph=.nx/cache/checks.json` using
   matching versions of Nx, ESLint plugin/executor, Storybook and Web.
   In Nx 23 the real wrapper asked to restore even `habitat:lint` on
   `habitat:check`. Nx 23 supplies strings; the [verifier](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/src/nx/verify-graph.ts#L143)
   destructures `{ id }`. Nx 24.1.1 supplies objects. Repeating the
   verifier with that serialized graph removed the false complaints.
4. Eight owners override check dependencies: adapter, API, materializer,
   Map Policy, workspace, Studio and both Swooper projects. In the Nx 24
   fixture use `"..."` plus their native additions. Keep the root's original
   command as `check:civ7-boundaries` and schedule it. Supply the expected
   root `check:boundaries` explicitly (`eslint .`, cwd `.`, same inputs as
   inferred for API). Re-export the graph. The installed verifier accepted
   it. Deleting only Studio's policy edge in memory made it reject that
   edge. This diagnostic did **not** run 236 tasks.

The generated policy record includes no `requiredTargets`. Protect native
work independently, including root hygiene, privacy, dead-code, boundaries
and map documentation; API/adapter contracts and generation; Map Policy
tools and generated checks; Studio browser and UI verification. Preserve
cross-project edges separately from local requirements. Compare nested
provider inputs, not just project names. Use the supported wrapper for the
full run: the raw focused executor skips workspace verification. The
wrapper's CI mode schedules build, check and test; preserve verify through
explicit edges and compare full CI task sets before replacing the caller.

### Full-run failures

The checks-only Nx 23 fixture's `bun run check` ended nonzero with 12
failed tasks. This is the complete failure list by class, not a claim
that every dependent task ran. No full Nx 24 outcome was measured.

| Tasks | Interpretation |
| --- | --- |
| Habitat check and Studio policy (2) | Edge representation and real omissions above; Studio rule did not evaluate. The Swooper JSDoc rule evaluated cleanly on the retirement branch. |
| Boundaries (5) | Control oRPC, window capture, Tuner, Studio UI and docs. The generated defaults object to same-project aliases, including a Tuner test importing its own public contract. Inspect each before changing source. Preserve public-consumer tests and the existing dependency constraints. |
| Studio UI build, tools and test type checks (3) | Declaration failure below plus separate tooling and story diagnostics. The in-memory probe did not clear all three targets. |
| Workspace hygiene (1) | Root manifest sorting failed on the experimental edit. Rerun the full hygiene target after formatting. |
| Materializer API check (1) | Fixture error: a standalone clone contributed its Git directory to the snapshot. With the same gitlink and Git metadata outside the resource tree, uncached API verification passed; 965 modules current. |

## Controller: what changed since the hold

The [original refusal](GROUND-RECEIPT.md) was real. The published pack now
offers service versions 1 through 7. Its [generator](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/generators/service/files/habitat.toml.template)
defaults to v5. The historical acceptance text names v1. Do not substitute
v5 without a version decision and re-attestation of the owner map.

| Disposable identity service | Result |
| --- | --- |
| Default v5 | Nine evaluated passes, build and types passed. Built client returned a Promise resolving to an empty object; extra field rejected as BAD_REQUEST. |
| Same factory plus controller-owned `bindClient(link)` | Nine passed; one host link call to identity/ping, JSON in and out of VM. Error serialization not tested. |
| Rename linked factory to `createClient` and local one to `createLocalClient` | Still built and ran. Only `service_v5_client_lineage` failed. |

The generated factory calls a private router **in process**. It cannot by
itself carry a request to the game. Both the local and contract-only
esbuild browser bundles retained the router. Neither required Node, Bun or
Effect imports in this fixture. Both failed in an empty Node VM at TypeBox
1.4.9 hashing (`TextEncoder`); adding just that global permitted the probe.
This does not establish what Civ VII provides. Without the pinned Grit
executable the same service had eight setup failures, not nine passes.

### Native composition, not a second client API

Reject the supplemental factory as a product design. A passing local
lineage check did not establish a need for that helper. The
[released policies](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/README.md#older-service-policies)
share the same native client requirement. v5 requires the root base export.
v6 permits omission without root middleware. v7 also permits stores without
SQL migrations. These are not successive client generations.

Choose by who owns the dependencies, not by blueprint number:

- **Habitat-managed process:** follow the released
  [v6 dev topic](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/plugins/cli/topics/dev/src/services.ts#L1-L5).
  Its [doctor command](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/plugins/cli/topics/dev/src/commands/stack-doctor.ts#L13-L24)
  calls `clients.dev.withInvocation({ invocation: undefined }).stack.doctor(...)`.
  That command needs no caller data. Where needed, pass admitted data per
  invocation, never as shared state. The [service export](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/services/dev/src/client.ts#L69-L87)
  forwards native client options to the router. Preserve cancellation and
  shutdown behavior when testing this path.
- **Host already owns ready dependencies and their lifetime:** the
  [generated v5 client](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/apps/habitat/generators/service/files/src/client.ts.template#L9-L35)
  exposes `createClient({ deps, scope, config })` for direct local calls.
  This does not give a host access to a router running inside Civ VII.

Trace the boundary before selecting the host integration:

1. The [catalog service](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/services/catalog/src/client.ts) exports
   its contract, local `createClient` and sealed service from `./client`.
   Both local and managed construction use native `createRouterClient`
   over the same private router. Internal SDK `clients.bind` supplies
   invocation context; it is not a transport API for consumers.
2. The [plugin](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/plugins/cli/topics/foundation/src/services.ts)
   declares `useService(serviceRuntimeExport, ...)`. Its
   [command](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/plugins/cli/topics/foundation/src/commands/check.ts)
   receives the client and calls it with invocation context. The
   [managed parent service fixture](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/sdk/test/fixtures/runtime-binding-fixture.ts#L194-L220)
   shows the corresponding `serviceDep` path. Neither caller wires a link.
3. Distinguish that local dependency from the physical Tuner crossing.
   The CLI and Studio host do not share a JS runtime with the game.
   Review how the host delivers one typed request to the existing game
   ingress without moving the controller into the host, exposing transport
   to Play or adding a second router. Prove packaged success and failure,
   one dispatch, and no game implementation imported by the host. A VM
   fixture is not a live realm. HAB-124 is not a prerequisite.

**Discriminating test, not yet run:** with the game offline, call an
operation that needs only local dependencies, then request game identity.
The first must work without contacting Tuner. The second must report an
unavailable target, not a local success. With the game available, require
identity from the intended realm and boot. This tests the boundary without
prescribing the transport.

Keep native execution in the game. Do not import the managed host runtime
into the mod, choose a completion protocol or relax the V8 boundary.
Prove exact vendor imports,
boot and realm identity, wrong-target refusal, async completion and
shell/game transitions later. Play retains intent and no-repeat decisions.

## Handoff and rollback

The proposed workspace project should separate baseline repairs, supported
toolchain selection, verification and the consumer proof. No evidence here
requires rewriting Studio or adopting a controller before those checks.
Two baseline repairs deserve explicit owners:

- The same uncached Studio UI build failed on both pinned dependency sets
  under Node 24 at `SchemaForm.tsx` (TS2607, TS2786, TS7006). React from
  RJSF resolved to JS. An in-memory TypeScript comparison resolving React
  to the UI package's existing declarations reduced four diagnostics to
  zero, including one in the validator. Test a package-level resolution
  repair on a clean normal install. Do not weaken declaration checks.
- Reconcile the Stop-retirement changes and Studio rule above. Preserve the
  custom pre-push input redirect. Full init may reinstall Stop. GitHub CI
  was manually disabled; its [old package check](../../../.github/workflows/ci.yml)
  targets the producer removed in `c1bc09251`. Retain the installed-consumer
  intent, not the absent producer. Determine the disable reason before any
  separate authorization to enable CI.

Rollback must restore the reviewed base revision, Node/Bun and Nx tuple,
manifests, overrides, patch files, lock, project graph configuration, policy
selection, caller, boundary rules, hooks and resource gitlink together.
Reinstall from frozen inputs and repeat the public read, disposal, negative
controls and owner/task comparison. A clean worktree is not a rollback test.

Next review: assess the checks-only route and grouped Nx change,
then the service version and required runtime evidence. Recheck
main, hook ownership and release tags at that time. Do not mark the upgrade,
hosted CI, rollback or live controller green from this discovery.

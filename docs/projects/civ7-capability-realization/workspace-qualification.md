# Civ 7 workspace qualification

Start with [integrated local authoring](#integrated-local-authoring)
and the [delivery order](migration-resumption.md#integration-order).
For policy results, distinguish [one matcher, an owner and the whole check](#mapgen-source-checks).
Use the [design](habitat-migration-design.md) for ownership. The older
shipping workspace and isolated migration starting at `a1418d209` are
comparisons, not two products to maintain. Neither a code merge nor
a successful local check enables hosted CI, live access or a release.

Select the [workspace runtimes](../../process/CONTRIBUTING.md#prerequisites)
in the parent shell, including for Graphite. Check Node both directly
and through Bun. A version file does not change a running process.

| Change | What it establishes |
| --- | --- |
| `2961d7c4a` | Bun 1.5.0 and native Nx 24.2.1, without an Nx 23 workaround. |
| `a95958fa4` | Private React type hoist for isolated dependencies; no Studio source or TypeScript relaxation. |
| `02ffdfc00` | Studio bundle dependencies, cache inputs and evaluated TS/TSX attribution checks. Separate invalid examples failed in each source root. |
| `245f0ccdf` | One Storybook, licensed Bulletproof React guidance and an isolated Stagehand check. `nx run mapgen-studio:verify:browser` built the app and workbench, toggled and restored the story grid, edited and restored the offline seed. This is a separate Chrome check, not hosted CI. |
| `cdce8243e` | Habitat's released Effect compiler target, separate test configs, and editor command. No install-time compiler patch or Biome Effect plugin. Normal TypeScript and Biome remain. |
| `1de7c2521` | The ordinary check exposed a diagnostic location dependency in one MapGen Core type test. An identical valid call now isolates the rejected wrapper. Both compilers accept the test. Core check, build and 369 tests passed. |
| `a7b280997` | CLI host and five topics resolve oclif Core 5.1.18 after frozen install, with help 7.0.13 and manifest tool 6.0.20. Core 4 is confined to Habitat CLI 0.5.5 and its help plugin. |
| `6bd5123c8` | Climate authoring limits and the last 0.5.5 product baseline. |
| `455a48b8d` | The climate compiler applies the preset once at stage admission. |
| `adf4842c8` | Biome formatting only. Compared parsed TypeScript in 39 test files. |
| `22d54ea60` | Habitat CLI and SDK 0.29.0, Node 24.19.0 and required owner policy. Full placement is still blocked. |
| `47b060983` | Habitat CLI and SDK 0.29.1. Nx migration changed the pin without a pending migration plan. Frozen installation and all 111 policy applications passed. |
| `6421aadd3` | Habitat CLI and SDK 0.30.0. Only the root pin and resolved pair changed. Source placement still blocks the native check. |
| `36b243992` | Habitat CLI and SDK 0.31.0 with Biome 2.6.12. No change to task or policy coverage. |
| `14e1481cd` | Habitat CLI and SDK 0.32.0. The same owners, tasks and placements as `67e0f66af`. |
| `91d5d9ec1` | Habitat CLI and SDK 0.33.0. Production references into vendor now fail placement. |
| `24e995e6f` | Habitat CLI and SDK 0.34.0. Checked private application membership outside reserved roots; no change to Civ ownership. |
| `1b10d75ae` | Habitat CLI and SDK 0.35.0. Restored the three CLI JSON modes. No production command moved. |
| `cb93c27fa` | Habitat CLI and SDK 0.36.0. Nested path verification passed; the product launcher is unchanged. |

## Verification

### Integrated local authoring

**One local host.** [Local Studio](migration-resumption.md#local-studio-session)
uses Habitat 0.44.1. Run `nx run mapgen-studio:dev --outputStyle=stream`
again with the same settings. The second command prints the original
URL and exits. Confirm
that **Run** produces a map, **Pipeline** loads the selected graph, and
the [CLI](../../system/cli/OPERATIONS.md#game-commands) sees the same
Operations instance. The first terminal stays in charge of shutdown.

- `nx run civ7-daemon:test:runtime` holds a Save in progress. The editor
  and CLI must see one request, reject a mismatched installation and
  recover the original receipt after the daemon changes.
- `nx run mapgen-studio:test:run` checks the built worker, lazy assets
  and streamed RPC on the shared listener. After a lost response and
  reload, checking Save or Play must not submit again or discard edits.
  The game is simulated. [Live evidence](native-execution.md#configured-play-with-one-controller)
  is separate.
- `nx run mapgen-studio:verify:browser` checks standalone preview.
  Use `nx run mapgen-studio:hmr` for frontend development, not to
  qualify the everyday host.

[PR 2450](https://github.com/mateicanavra/civ7-modding-tools/pull/2450)
merged at `6d059c810` with the tested tree `4b81223c0`. The matched
Habitat 0.43.8 CLI and SDK passed 390 local CI tasks and 383 check tasks.
All 47 owners evaluated the expected 160 policy applications. The only
new graph dependencies connected the Local API to Play. These are local
results, not a hosted deployment or a release.

| Question | Reproduce without a running game | What passed |
| --- | --- | --- |
| Can I use the editor without granting game access? | `nx run mapgen-studio:verify:browser` | The built editor and Storybook ran offline. The [local launcher](../../../apps/mapgen-studio/README.md#local-draft-session) also started without making a Tuner call or a write. |
| Does the original request survive a lost reply? | `nx run mapgen-studio:test:shared` | Studio and the CLI recovered one Save without overwriting later edits. See [interrupted Save As](#interrupted-save-as-in-two-tabs). |
| Can I try a revision and read the game's settings? | `nx run mapgen-studio:test:run` | Two explicit Starts, no replay on an unknown reply, recovery from the ordinary daemon, and no copying a partial or stale pair. The game globals are fixtures. |
| Does stopping a caller prevent a write? | `nx run civ7-daemon:test:controller` | Shutdown during held discovery produced zero commands. Disconnecting HTTP did not cancel an admitted action. The [autoplay test](#managed-play-callers) stopped the writer after activation and observed one activation, not a second dispatch. |

The [installation checks](#catalog-and-temporary-map-installation)
distinguish a saved catalog from the optional draft. All 15 files in the
earlier three-mod installation matched that build. This historical result
does not qualify the [single Controller installation](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller). For observed game behavior, including why
Restart and a fresh Studio Start differ, see the
[live comparison](native-execution.md#the-local-authoring-loop).

### Shipping boundaries and the paired upgrade

[PR 2394](https://github.com/mateicanavra/civ7-modding-tools/pull/2394)
landed at `167f551cc` with the same tree (`3a2f582ea`) as the reviewed
`9eb006ceb`. Broad ignores hid 1,388 authored files. A forbidden Git Mod
import failed and repair passed; a missing graph also failed. Pre-push
passed 190 tasks with 75 cache hits and 106 evaluated policy applications.
On replacement, check authored paths through the owners' `eslint.config.mjs`
and Nx targets. Do not resurrect `eslint.boundaries.config.mjs` to carry
the shipping fix across.

[PR 2395](https://github.com/mateicanavra/civ7-modding-tools/pull/2395)
merged the 1.5.1.38 resource snapshot, materializer, API and map policy at
`7d0926f96`. Its tree `3ff3f6681` matches tested head `b139ef051`.
All 190 local pre-push tasks passed. This is shipping evidence only.

[PR 2396](https://github.com/mateicanavra/civ7-modding-tools/pull/2396)
changed only the root manifest and lock. The 0.37.1 control at `9fdacab0d`
and published 0.38.0 pair at `a4e4f15b0` preserved the check and CI graphs
(190 tasks / 389 direct edges and 237 / 475). The latter passed the cold
hook and local CI with the same 106 policy applications over 16 owners
and 1,388 guarded paths. The merged tree at `ac8b3dde4` equals the tested
tree `c56e2889f`. No shipping owner selected a service blueprint.

**Replacement control.** On `b0cb2ec8b` the hook rejected missing JSDoc
on Studio's `changeLabels`. The only change at `812f13336` supplies that
comment. The corrected hook passed 374 tasks. Removing only the linked
`SPIKE.md` after warming the cache failed only
`civ7-workspace:verify:mapgen-docs` and named the broken link from
`MAPGEN.md`. Restoring the exact bytes passed all 374 tasks. This proves
the link check observes the missing target, not that every check is sound.
Nx history recorded a fresh execution of that validator on all three
hook runs, including the failure with 290 cache hits. Both the isolated
repair and the build producer passed the uncached check at `812f13336`.
The producer ran all 374 planned tasks, with 976 direct edges, 27 Effect
diagnostics and 158 evaluated applications across 46 owners.
Protected local CI ran all 381 tasks uncached on the same revision.
The two graphs retained 48 projects, 116 project dependencies and
130 required targets. CI retained 982 direct task dependencies. All
158 applications ran and passed. The catalog comparison differed only in
absolute checkout prefixes. Native placement also passed independently.

**Integrated inputs.** The first five [reviewed trees](migration-resumption.md#integration-boundaries)
end at `1fed20fce` (tree `90a7ef922`). The independent approval changes
the three service declarations and blueprint assets to v8, then maps the
generated API owner to `civ7-game-api`, including its contract target and
four affected policy overlays. All 1,006 generated files are unchanged by
the rename. The complete build includes the guide and both Studio fixes.
Compare project, target, root and direct dependency identities, not
just the totals. For policy results match owner, instance, rule, runner,
lane and lock status. Only the three sets of nine service rules and the
Game API owner and instance change names. The materializer does not.

### Cold configuration discovery

**Build inputs.** On `afd7cd841`, the pre-push check stopped at workspace
hygiene and dead-code analysis. The repair at `52b6f65c0` retained all
seven Controller type refusals. The Operations build emitted the same
60 JavaScript files and public client declaration. Only the adapter and
its internal index declarations changed.

**Before building any project**, run
`bunx --no-install nx run civ7-workspace:check:dead-code --skip-nx-cache`
on a clean, frozen install. On `52b6f65c0` this incorrectly reported
Studio's entry as unused. Knip could not load the Vite config before
`packages/mapgen-core/dist/authoring/index.js` existed. In an isolated
fixture, restoring only that file made the same check pass.

At `632c6341b`, loading the config for serve or build selects the editor
source without any Core output. The production hooks still resolve the
compiled entry to check that the worker constructs a recipe and the
editor does not. The cold check and Studio bundle verification passed.
Two valid synthetic inputs passed the actual hooks; nine invalid inputs
were rejected. Neither a prebuild nor an unused-file exception is needed.

**Studio cold start.** With no token or daemon, the first Run at
`6391af712` triggered a page reload and a generation error, even without
hot edits. Scanning both the editor and worker at startup (`e521354ea`)
let the first Run reach Ready twice. A fresh frozen installation retained
seed 7331 through hot updates and returned the same 84 by 54 grid as the
run without edits. At `632c6341b`, one browser probe timed out before
Run. Warm and empty-cache repetitions both retained the edit, reached
Ready without a reload and returned identical 84 by 54 grids. The
configuration test checks entry paths, not browser completion. Neither
test establishes engine fidelity.

### Integrated build at 632c6341b

The [nine integration changes](migration-resumption.md#integration-boundaries)
run on `ac8b3dde4` with official resource `9cca6c652`. The installed
0.38.0 CLI and SDK matched the registry archives (117 and 334 files).
All 12 Effect consumers resolved 4.2.2. The checks-only setup preview
proposed no changes, and Habitat resolved native placement. All 49
install inputs match the frozen lock experiment at `52b6f65c0`:
changing only the CLI host's SDK to 0.37.1 failed installation, and
restoring the manifest succeeded without a lock change.

| Local verification | Tasks executed | Direct edges | Roots | Tests reported |
| --- | ---: | ---: | ---: | ---: |
| Cold pre-push hook | 374 | 976 | 146 | 3,802 in 38 suites |
| Uncached protected CI | 381 | 982 | 149 | 3,921 in 42 suites |

Both runs also passed the daemon's shared-operation and Controller
scenarios. CI added the metrics, visualization, diagnostics and macOS
capture provider suites, documentation sync and build, and the workspace
build. It retained every hook task. Against the corrected comparison
CI, Studio added four tests; the CLI, Controller, Controller mod, Operations,
API materializer and map policy added one each.

Both histories matched the planned identities for 48 projects, 116
project edges, all 130 required targets and 27 Effect diagnostics.
All 158 applications across 46 owners ran and passed with the expected
lock status. The three service upgrades account for 27 changed rule keys;
the generated game API accounts for its owner and instance keys. Those
29 changes account for the new policy batch markers. No check was
dropped to make the upgrade pass.

Storybook ran as a separate build. Its two dependencies came from cache,
but the workbench itself was built afresh. The index contained 94 stories
and 46 documentation entries. The other 1,295 output files matched by
path and content before and after. A built story is not a browser test.

### What the readers receive

The offline handoff at `632c6341b` covers 37 projects reached from
Studio, its UI workbench, the CLI, the daemon and the two mod builds.
It initially covered 2,423 source and configuration files, 1,502 files
under 34 output roots and the CLI command manifest. Verify all 3,926
paths **plus** the [35 supplemental source files](#offline-readers-at-632c6341b).
Bundles alone are insufficient. For example, the linked CLI
loads the Standard recipe from built JavaScript, but reads the catalog
and map configuration from authored source. The CLI app supplies the
Local API client to the game topic; the command does not own the client.

The [earlier 187-path receipt](#shared-offline-workflow-at-9ec8e35e7)
is a comparison, not a second source of binaries:

- 171 paths match byte for byte.
- 12 changed in place: five daemon source maps (their JavaScript did not
  change), the CLI Play adapter's read permission, Studio's HTML entry,
  three map scripts and their inventory, and the lockfile.
- Four paths were replaced. Follow the HTML to the editor and then its
  worker, including both source maps. All four have new names and bytes.

Of the 3,743 paths newly covered, four are those replacement assets,
2,421 are additional source inputs, 207 belong to the workbench and
1,111 are other outputs. The broader inventory makes input drift
detectable. It does not prove that two callers agree or that the game
loaded the map.

### Offline readers at 632c6341b

**Inputs.** Keep the 3,926-path manifest and its 35-file source
supplement together. A Bun trace of linked CLI help reached 1,262
first-party modules. Of these, 27 came from source outside the original
inventory: 22 in Map Policy and five in the adapter. The CLI imports
their built packages. Swooper's TypeScript aliases cause the same process
to load source as well. See the [resolution boundary](habitat-migration-design.md#offline-package-resolution).

Both additional source directories matched Git. All 19 CLI snapshots
agreed on bytes, modification times, change times and file identities,
including before and after the six map runs, invalid input, command
inventory and Controller session. Import traces establish reachability,
not a list of every call during each uninstrumented run. The CLI dump,
adapter root and packaged worker did not load recording code. The explicit
testing import reached 19 recording sites and exercised recording and reset.

**Callers.** The served workbench toggled and restored Show grid. The
built editor submitted three seed changes to its actual worker. The Tiny
case sent the fixed input directly to that same served worker. The linked
CLI independently executed both cases. Its trace completed all 53 steps
per run. The visualization index names the 41 steps that emitted layers,
not the entire execution. A seed of `2147483648` returned status 2,
empty stdout, a named error on stderr and no dump.

| Only change | Compared across callers | Cells changed | Return to original |
| --- | --- | --- | --- |
| Standard 84 by 54, map seed 1337 to 7331, game seed 123 | Three river class grids | 415 | Identical |
| Tiny Earthlike 60 by 38, normal to dense | Three river class grids | 89 | Identical |
| Same Tiny runs | Three projected mask grids | 37 | Identical |

All 27,288 compared bytes agreed by layer, size and cell. The CLI also
reported 212 mask differences on Standard; that mask was not captured in
the editor. Tiny used map seed 1780185340, game seed 1780185341, players
0 and 1 and latitude bounds 80 to -80. Of the 89 changed cells, 52 went
from absent to minor, five from absent to major and 32 from minor to major.
At `y * 60 + x`, the projected mask marked class 2 in all three Tiny runs
in both callers. This is Standard's dry-source projection, not a rule for
all Hydrology orders or wet outlets. These numbers are observations, not
quality thresholds.

The two hosts label absent setup options [differently](#swooper-calculation).
Each host changed and restored its own plan fingerprint. Neither supplied
game-owned continent stamping, cliff generation, start placement, official
discoveries, fertility recalculation or advanced start regions. In a
separate copy, the unmodified browser check passed, rejected a worker with
`GameplayMap` added and passed after byte restoration. This checks a
forbidden reference, not general runtime isolation or native fidelity.

### Controller and Local API fixtures at 632c6341b

The built mod registered separate unconditional shell and game UIScripts.
The linked CLI read a map through Play, managed Tuner on loopback and the
emitted game bundle in a synthetic document. A replacement at identification
prevented grid dispatch. Replacement at ingress read zero plots. Viewer 7
read a fresh cell; hidden terrain stayed hidden. Wrong boot, wrong viewer,
missing cells, excess hidden detail and truncated replies failed. A split
32 by 16 response returned 512 ordered cells. The move preview also rejected
a stale document without sending an action. No installed loader, embedded
V8 timing, real game state or launch attribution was exercised.

The mounted Local API client observed `NOT_FOUND` (404) for a missing
receipt, `SERVICE_UNAVAILABLE` (503) for unavailable setup and `CONFLICT`
(409) for a stale issuer before any write. No producer, operation row or
Tuner connection appeared. The 500 for unreadable autoplay history comes
from the uncached controller scenario, not the three-request probe.

### One shared Save at 632c6341b

The served editor initially displayed Studio Current. The trial selected
Swooper Earthlike by name and compared the entire preview input with
the tracked Earthlike configuration. The only change was mantle mesh
plate count, from 28 to 29. The lithosphere count stayed at 42. At 13
cells per plate, the matching worker run and generation produced 377
sites, 3,016 position bytes and 1,508 area bytes. Both seeds were 123 on
the Standard 84 by 54 map. This is distinct from the river sensitivity
comparison above.

| Boundary | Observation |
| --- | --- |
| Studio to Operations | One create request for River Trial. The submitted recipe and settings matched the preview. Only the ID and display name changed for Save As. |
| Swooper to release app | The serialized source matched the submitted draft byte for byte. One real `swooper-physics-mod:build:studio-deploy` used that ID and source digest. |
| Release app to disposable Mods | Nine paths and all bytes matched the staging inventory. The registered map script embedded the entire edited draft and its configuration and envelope hashes. XML registration, title and description agreed. A concurrent deploy via a directory alias failed on installation ownership. |
| CLI to Local API | `game operations current --json` saw the original request saved and deploying, then complete on a replacement daemon. No Run was active. This read alone cannot confirm which draft was saved. |
| Studio recovery | The proxy dropped the successful HTTP response before forwarding its headers. Reconnection alone left the document unchanged. One status lookup with the original issuer, intent and submitted draft established the result. Studio adopted River Trial, kept the later edit to 30 and could Undo to 29. No second write. |

The Local API refused a different issuing daemon, intent or later draft.
A **separate** daemon acceptance test on this revision used a different
store with its own valid receipt for the same ID and payload. It could
not settle the original request. That test uses a fixture producer,
not the installed map above.

The trial used a disposable home, state and installation. It observed
one producer attempt, one completed operation, no Tuner connections and
no live subscriptions. It covers an orderly daemon replacement. It does
not prove recovery from a crash during copying, guarantee the content of
a later installation, or demonstrate that the game loaded this map.
See [issuer-bound recovery](habitat-migration-design.md#lost-save-reply).

### Integrated offline workflow at 632c6341b

**Accepted for local use, not for release.** One build connects the
[grid comparison](#offline-readers-at-632c6341b) and the
[Save trial](#one-shared-save-at-632c6341b). The trials used different
inputs on purpose. The grid comparison asks whether the two callers
agree. The Save trial asks whether the map the author just previewed
was the one installed. Neither asserts that the game loaded that map.

```mermaid
flowchart LR
    I["632c6341b and verified inputs"] --> W["Served Studio worker"]
    I --> C["Linked CLI"]
    W --> G["Nine matching river grids"]
    C --> G
    W --> P["Earthlike edit: 377 sites"]
    P --> S["Original submission and saved bytes"]
    S --> B["Nx staging and isolated install"]
    S --> D["Operations receipt"]
    C -->|"Inspect same ID"| D
    D -->|"Keyed recovery"| U["App keeps the later edit"]
    B -.-> L["Current load: unproven"]
    classDef proof fill:#19583f,color:#fff,stroke:#83bfa8
    classDef hold fill:#805311,color:#fff,stroke:#eeb85e
    class G,B,U proof
    class L hold
```

The worker, served editor and CLI launcher matched the file inventory.
Save used the same distribution. All preview and Controller readers
released it before the real producer ran. With River Trial staged and
again after cleanup, every original byte matched. Nx rewrote 620 built
files with identical contents. All 35 supplemental sources retained their
original file identities. Cleanup removed only the created source,
staging receipt and nine staged files. The installed tree was in a
disposable Mods directory, not the player's profile.

**What the graph covers.** Six roots reach 37 projects and 108 distinct
dependency pairs. Nx reports 110 edges because the CLI and the map
release app each have a static and dynamic reference to the Local API.
The release app references it from a live parity test, not the offline
packager. A graph edge does not prove that a process ran.

| Responsibility | Evidence | Limit |
| --- | --- | --- |
| Studio, MapGen, CLI and Operations | Served app and workbench, worker and linked CLI executions, one real producer, deployment and recovery | One story and selected workflows, not the full UI or every CLI command |
| Controller, Tuner and Play | Separate shell and game registrations, synthetic game grid through managed loopback | No installed loader or native timing evidence |
| Remaining workspace | Hook and CI each ran tasks on 47 of 48 projects. Ten outside the six roots had checks, including the API and policy producers, capture tools, docs and Dacia. | Build, policy or tests as applicable, not proof of user outcomes. The optional `ds-sync-deps` design converter ran in neither graph. |

Operations has no qualified source for [which launch produced this map](native-execution.md#which-launch-produced-this-map).
The daemon binds no observation adapter. The mounted start test requires
`SERVICE_UNAVAILABLE`, `beforeWrite: true` and an empty catalog. Keep
that refusal in place. The [target workflow](habitat-architecture.md#run-in-game-delivery)
requires attribution for verified completion.

### Package resolution and staging

**Two targeted checks, not a second installation.** Keep the
[accepted workflow](#integrated-offline-workflow-at-632c6341b) tied to
its original files. Removing Swooper's source redirects changed the
distributed maps even though Studio's worker and the CLI were unchanged.

| Revision | What ran | What to compare |
| --- | --- | --- |
| `7eeede101` | Frozen install and 291 uncached Nx tasks. Both dependency builds finished before Standard. | Same 48 projects and 116 edges. Of 3,673 compared files, only the recipe tsconfig, three map scripts and their sibling inventory changed. Neither the daemon distribution nor Storybook was in this comparison. |
| `7eeede101` | Six CLI generations, 53 steps each. Invalid seeds and duplicate player IDs were refused. | All 12 grids matched the earlier CLI output. Nine matched the archived worker grids (27,288 bytes). The linked CLI stopped loading 22 policy and five adapter source modules. |
| `69cf6db39` | Both launch-environment tests failed before the change. All 28 producer and snapshot tests passed afterward. One real Studio catalog build used the original River Trial bytes. | All nine paths matched the new inventory. Five non-script files matched the accepted Save. Three stock scripts matched the rebuilt release. The saved script embedded the submitted configuration. No second Save or install. |

The original Save left an Nx background process using the disposable
home. On the corrected producer, test with contrary environment flags,
a foreign workspace and an unapproved credential key. Assert the exact
child environment **before** adding test-only worker and cache limits.
The completed build left no process, socket or open file in the checked
locations on either scan. This does not test a forced timeout.

**What changed inside the maps?** Each script lost 118,272 bytes. The
three release scripts no longer bundled the second copy of Map Policy.
To check all four pairs, load each original and rebuilt module in a
separate VM with inert game imports. Require both registered callbacks
and refusal of generation before initialization. Supply the same map
row, dimensions, seeds, players and latitude bounds to each pair. Stop
at the complete plan receipt, before creating the native adapter. All
four pairs agreed on the entire receipt, including the configuration,
setup evidence and plan fingerprint. Unedited Earthlike did not produce
River Trial's fingerprint at the same setup.

**Why the preview fingerprint differs.** At seed 123, Studio recorded
all 79 missing option values as unavailable. The loader fixture could
distinguish 31 missing getters, 25 options without an authored key and
three ambiguous keys from 20 absent values. Recompiling River Trial
with only those 59 reasons changed to Studio's `value-unavailable`
reproduced the preview fingerprint. Physical setup and all 53 compiled
steps, including configuration and dependencies, were unchanged. Preserve
the actual reasons. Neither the comparison nor the fixture is evidence
of native execution or [which game loaded the map](native-execution.md#which-launch-produced-this-map).

### Studio controls at fb78ad066

**Run** in the footer generates an offline preview. **Run in Game** in
the Game bar shows status and diagnostics, not a launch or retry action.
A live connection alone cannot establish which map the game loaded.

- All 25 panel tests and 53 focused controller tests passed. A connected
  panel with a retryable failure still exposed the previous diagnostics
  without offering a retry. The test with a launch callback exercises the
  reusable component, not a capability supplied by the shipped editor.
- Run `nx run-many -t check:test verify:browser -p mapgen-studio mapgen-studio-ui --parallel=1 --nxBail --outputStyle=static`.
  Use an isolated socket directory, not the shared temporary root. The
  first attempt stopped at that guard. A second caught an assertion that
  confused **Run current map generation** with **Run Current**. Match the
  whole launch label or its tooltip, not the preview button's prefix.
  The final graph passed with 17 of 30 tasks cached. The browser check
  ran fresh.
- Stagehand used isolated Chrome against the built app and Storybook on
  loopback, without a daemon or game. The connected story and offline
  editor both showed **Unavailable**. Watching remained opt-in. The check
  toggled and restored the grid, edited and restored the seed, and received
  a 4,536-byte grid. The river control changed 89 class cells and 37 mask
  cells, then restored both arrays exactly. That tests offline propagation,
  not river fidelity in the game.

Compared with `632c6341b`, 77 of 80 Studio files were identical, including
the worker and its source map. Only the HTML, entry script and its map
changed. The served script retains diagnostics and Save start/status calls
but no longer calls `runInGame.start`. The optional component still contains
launch copy. Test the rendered controls, not the absence of a word from a
bundle. The Storybook index was byte-identical (94 stories, 46 docs); that
does not mean all story bundles matched.

The direct workspace `knip --no-progress` check passed. Separately, compiling
the daemon with its build tsconfig to an isolated directory emitted 23
JavaScript files and 23 source maps. After resolving source paths, only
the map producer and its map differed from the accepted daemon. Calling
the compiled producer with conflicting Nx flags still disabled the Nx
daemon and Nx Cloud and dropped the unapproved environment keys. The
staging command carried the original saved digest. We inspected it
without running another build, Save or installation. We did not run full
CI or launch the game at this tip.

### Live trial build at 72fa6fe58

The first installed Controller failed before registration. The embedded
parser rejected TypeBox's Unicode property escapes. The host also
lacked `TextEncoder`. Separately, App UI returned `{}` for a Promise even
when its callback ran. See [native execution](native-execution.md) for
the distinction between submission and collection.

Run `nx run-many -t check -p civ7-controller-link civ7-daemon civ7-cli mapgen-studio --parallel=1 --outputStyle=static`.
The first run caught an implicit type in the trace test in both TypeScript
and Effect diagnostics. With the explicit type, all 289 tasks passed
(223 cached). Both `civ7-daemon:test:controller` and `civ7-daemon:test:runtime`
ran fresh. This is a selected graph, not a new full workspace acceptance.

The 78 files served in the static editor matched `fb78ad066` exactly.
The isolated trial installation matched the shell and game bundles,
the Controller manifest and all nine files of the [restaged catalog](#package-resolution-and-staging).
These checks qualify the inputs. The live observations below are separate.

### River Trial in the installed game

**Catalog launch, not Studio Run.** In an isolated Civ VII 1.5.1 profile,
the Controller and Swooper were the only enabled community mods. Check
enablement after update prompts. The installed shell and game modules
each answered a typed ping through the real Tuner. After the transition,
the host discovered a different Controller boot. Each ping needed one
submission and one collection. These are observations, not timing bounds.

| Question | Trial A | What it cannot establish |
| --- | --- | --- |
| What did the shell accept? | One guarded local `Network.hostGame` returned `true` with River Trial, Standard and both seeds set to 123. | This was a controlled native call, not a managed Studio launch. |
| What ran? | A new scripting log contained one 14-part start, 24 final river parts, 64 elevation parts and one matching 14-part completion. Removing one part or adding a second series failed the trial check. | A later load can reuse a prior generation. The catalog does not have a Run request ID. |
| Which authored change? | Recompiling the saved input (`310d416d`) with the emitted setup reproduced the inspected plan. Earthlike instead produced 28 plates, not 29. The 53 ordered preview steps matched the native plan. | The preview did not observe the same option availability. This is not proof of identical engine output. |
| What could the viewer see? | At turn one, `game map grid --bounds 33,18,7,7 --json` matched the game boot, player and observer 0 and all 49 coordinates. Seven visible cells carried detail. The 19 revealed and 23 hidden cells did not. | The 7 visible cells agreed with the zero/positive elevation split (3 coast, 4 land). None tests a positive navigable river. A patch is not a launch identifier. |

Keep these observations separate from [attribution to the current load](native-execution.md#which-launch-produced-this-map).

### Same map, different starts

**One process, four game documents.** A second trial added read-only
diagnostics to River Trial, not to the Controller. It kept the same
catalog entry, settings and installed script through D, R, B and C below.
Each action had its own log baseline and Controller boot check. Do not
use this instrumented script to fill in a missing observation in stock A.

| Action, in order | New generation | Compared with D |
| --- | --- | --- |
| D: host locally, then save at turn one | Yes | Both seeds 123, Standard, 84 by 54. |
| R: Restart | Yes | Both seeds changed. Both GUID halves, log frame, campaign and the unsaved flag stayed the same. |
| B: return to shell and host the original settings | Yes | Both seeds matched. All four identifier fields changed. |
| C: load the verified save from D | No new series in the interval | Both seeds and all four identifier fields matched. The game reported a saved load. |

In both shells, `Maps` had 21 rows and the effective Map parameter had
21 choices. Each had exactly one match for the selected file. Both
validity codes were zero. The configuration and installed mods showed
Controller and Swooper enabled. The shell's active-mod list was empty
before D and populated before B. That list alone cannot decide readiness.
This was the catalog file, not the temporary Run mod.

**Authored input.** In D, R and B, the 14-part start and 14-part completion
agreed. Recompiling River Trial with each recorded setup reproduced its
53-step plan. The unedited Earthlike control did not. A, D and B agreed
on the decoded lifecycle, terminal river and elevation payloads, including
all 4,536 final elevations, 129 navigable and 299 minor source rows.
R had 130 navigable and 283 minor rows. Despite the net increase of one,
255 cells changed navigable status and 2,915 elevations changed. The two
seeds changed together. This is not a river density experiment.

**Current view.** D, B and C returned identical plot records for the same
49-cell CLI read, each on its own verified game boot. Only seven plots
exposed terrain and biome. The rest established visibility, not surface
equality. No grid was taken for R. The save digest was unchanged on reload.
Neither identical outputs nor identical views identify a unique start.

**Teardown.** After the normal quit confirmation, macOS reported the same
native access fault as on previous exits. The game and Steam exited.
The trial operator reverted the diagnostic, checked the catalog and
Controller files, and verified the original profile against its pre-trial
digest. Do not classify a successful map read as a clean process shutdown.

### One live Studio read at 72fa6fe58

With Live Watch off, the [Studio client](habitat-migration-design.md#trace-one-studio-game-read)
made one authenticated status request through the local proxy. The
reply matched the request, reported a consistent activity state, and
dispatched no mutation. The daemon's operation history stayed empty.
HyperDX stored a single 32-span trace for the read: Operations pinged and
observed, then Play observed separately. All three host exchanges had
one ticket and one ready response each.

The browser sent no trace context. All 32 spans were internal to
`civ7-daemon`, including `server.operation`. Both the single-trace
Service Map and the aggregate Traces map filtered to the same request at
100% sampling with no grouping showed no services. This is the expected
negative control for [HAB-263](https://linear.app/mateic/issue/HAB-263).
It does not indicate a missing handler or prove a game-side span.

### Selection and Studio at e7658ac54

The [selection and display changes](migration-resumption.md#integration-boundaries)
are newer than the installed trial. No game ran for this proof.

| Question | Result |
| --- | --- |
| What is selected? | The emitted shell and host link ran the typed discovery and selection calls against 21 rows. The result counted one, two and zero exact matches. Replacing the document refused the old target without a fourth query. The emitted shell, game and host link matched the independent Live Control builds. |
| Does it match the installation? | Controller reports the raw count. Operations requires one match for the installed script. A menu with one visible option is insufficient. A continuous generation log still cannot establish the current load. |
| What can Studio say? | The focused 77 cases passed. A healthy connection does not establish a map match. History compares the submitted draft, not the live map. Stale and busy controls refuse an earlier suggestion. |

Run `check` for `civ7-controller-mod`, `civ7-controller`, `civ7-controller-wire`,
`civ7-controller-link`, `civ7-operations`, `civ7-daemon`, `civ7-cli`,
`mapgen-studio` and `mapgen-studio-ui` in one Nx graph. Against the accepted
`632c6341b` dependency closure, all 306 task identities matched (150 ran,
156 cached). All 131 policy applications on 36 owners ran or restored
evaluated passes, with matching lock states. Studio passed 382 tests, the
daemon 97 and the CLI host 36. The focused cases overlap those suites.
The bundle check passed.

Run `mapgen-studio:verify:browser` separately. At the same revision,
Stagehand ran against built Storybook and Studio in isolated Chrome.
The grid toggle restored, the connected story and offline preview kept
Run unavailable, and the live connection stayed opt-in. Editing and
restoring the seed preceded a 4,536-byte preview grid. A **separate**
river-density change on a 60 by 38 worker fixture changed 89 river-class
cells and 37 projected-mask cells. Restoring density restored both fields
byte for byte. This proves that the shipped worker responds to the control,
not that the game generates the same rivers. No live game or full CI here.

### Catalog and temporary map installation

[One renderer](habitat-migration-design.md#one-map-program-two-producers)
supplies two hosts. The [release app](../../../apps/map-releases/AGENTS.md)
builds the named catalogs and optional mixed pack. The [daemon](../../../apps/civ7-daemon/src/runtime/adapters/map-realization.ts)
calls the renderer directly for both Save (current project sources) and
Play (the admitted draft). Neither path invokes a release target.

**Check a mixed pack.** Run `nx run map-releases:test` and follow the
[isolated install](../../system/mods/map-releases.md#choose-a-release).
Compare installed files with the adjacent build inventories. The four-map
pack installed eight files. Selecting two Studio saves outside the shipped
catalogs added two scripts and no other files. Both recipes used the same
compiled bodies as their standalone maps. Check the selected configuration
*and* the module-qualified path: the Heartlands script was byte-identical
in `{civ7-map-pack}` and `{orison-heartlands}`. Neither its bytes nor the
seed identify the selected add-on.

These checks exercise emitted files and host fixtures, not native loading
of the pack. See [named Heartlands and Restart](native-execution.md#named-heartlands-and-restart)
for the separate in-game result.

**Compare the emitted inputs.** Build both hosts together in the current
worktree, without launching Civ VII or touching a player's profile:

```sh
nx run-many -t build -p civ7-daemon,map-releases --parallel=1
bun --no-env-file apps/civ7-daemon/test/runtime/installed-program.ts --catalog apps/map-releases/dist/swooper
```

The second command installs into a disposable directory. The ordinary
`civ7-daemon:test:installed-program` task uses a generated catalog so it
remains independent of the release app. Passing that task alone does not
verify what the release app built.

| Change one input | Result at `f5013c900` |
| --- | --- |
| Withhold the release app | The built daemon still installed the draft. Both hosts worked without the renderer's source. A missing built renderer failed, as did missing built Standard. |
| Change only the request ID | Of the four files, only `maps/studio-run.js` changed. The artifact and manifest identities changed. The config and launch digests and plan fingerprint did not. |
| Change the plate count | Both digests and the plan fingerprint changed. |
| Put the new header and markers on the old script, or redirect the XML row | Both attempts stopped before replacement. The prior installation, stable sibling and retained request records survived. |
| Change only the mesh implementation | The Standard schema stayed the same. Both hosts' embedded program digests changed together from `2a4edca3` to `ef05cebd`. Reverting recovered the original program. |

**Check execution separately.** The isolated script registered
`RequestMapInitData` and `GenerateMap`. Catalog generation read the ambient
map seed once. The temporary map used the requested seed without consulting
that getter. The separate saved River Trial stage contained nine files.
With seed 123, the 53-step plan selected 29 plates rather than Earthlike's
28. These probes stopped before native terrain generation. They do not
establish that the game discovered the temporary mod, loaded this code or
[accepted a particular launch](native-execution.md#which-launch-produced-this-map).

**Check what the cache restored.** The changed strategy ran Standard,
the renderer and both host builds with new task hashes. On restoration
all 27 task hashes returned to their original values. Standard ran again
by design. The three cacheable consumers restored the original outputs,
including the renderer after removal of its entire output directory.
No configuration schema change was needed to invalidate the program.

**Verify the integrated change at `b8e0e64b2`.** The release test now
accepts the ordered readonly dependency list, the VM fixture no longer
depends on interpolation indentation, and the directory binding documents
its identity check. The emitted catalog and installed draft comparison
returned the same report as `f5013c900`. The readable sources for the
renderer and the release app were unnecessary to install the temporary
draft. Removing the built renderer failed as expected.

| Local check | Task results | Task dependencies | Roots |
| --- | --- | --- | --- |
| Ordinary pre-push | 383 passed, 109 executed fresh | 1,022 | 148 |
| Protected CI with caching disabled | 390 passed, all executed fresh | 1,028 | 151 |

The independently predicted graphs matched 49 projects and 125 project
links. Both runs accounted for 47 reviewed owners, 134 required targets
and 160 policy evaluations including 80 locked ones. The import check
allowed six intended paths and refused 16 invalid ones, including four
direct imports of another application's source. An unresolvable package
name alone would not prove a boundary. All 78 served Studio files matched
the accepted `e7658ac54` build. This was local CI, not a hosted run or
another live trial.

### Habitat 0.38.1 on the replacement

**Isolated result at `38a3cb8b4`.** Only 16 pins in 15 manifests and
their lock entries changed from `b8e0e64b2`. The two registry archives
matched the [release](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52422023047/attempts/1).
The frozen install passed. All 16 imports and the CLI's own SDK import
resolved to 0.38.1. Check resolution from the importer, not by assuming
Bun installed a nested directory. The checks-only preview proposed no edits.

With a real Git origin and `TMPDIR` **inside** the checkout, run
`bun habitat check --instance civ7-play --rule service_v8_client_lineage`.
It passed, failed with one evaluated error in
`services/civ7-play/src/client.ts` when the client exported its private
contract, and passed after restoring the original bytes. A runner error
does not satisfy this test. See [HAB-259](https://linear.app/mateic/issue/HAB-259).

The published uncached caller is byte-identical to 0.38.0. Retain the
independent approval from the shared map program. The focused rule check
does not qualify either the full workspace or a hosted CI run.

### Run receipts and offline replay

**Controlled observations, real callers.** With the same setup and fresh
generation A, substitute a different current game B with the same seed
and dimensions, a reload at turn 11, or no first read. At `b8e0e64b2`
the first two produced a false success. At `16c3a4157` all three stayed
uncertain after replacing the service. Each retained the original setup,
both log payloads and the missing link to the loaded artifact. The
missing read added a runtime gap, not a log error. See
[the native limit](native-execution.md#which-launch-produced-this-map).

Build Operations and its consumers before testing the daemon. A direct
script using the previous `dist` still accepted a retired receipt. With
rebuilt packages the SQLite adapter, Local API client and CLI agreed on
an uncertain Run and a complete Save with the same ID. A production
start returned `SERVICE_UNAVAILABLE` before writing. Substituting a
retired `completed` result in storage failed the Run and combined reads
without altering either record. The separate Save read still succeeded.
No Tuner connection, deployment or live trial was involved.

The emitted Studio workbench kept Run unavailable both after offline
preview and in a connected Game bar. A separate story showed the
uncertain Run's diagnostics alongside a successful Save. On the built
app, changing river density and restoring it changed 89 river-class
cells and 37 projected-mask cells, then restored both grids exactly.
All three worker plans and six grids (60 by 38 cells, one byte per cell) matched the
[accepted offline workflow](#integrated-offline-workflow-at-632c6341b).
This tests the browser and shared map tooling, not engine fidelity.

The release no longer needs the Local API to compare captured maps.
Use `map-releases:verify:final-surface-parity` with an archived
private operation (`--evidence-file`) and its `--manifest`. Without an
independent observation, replay can succeed but parity is unqualified
(exit 2). A public status, request ID or diagnostics ID is not the input.

The former river and elevation checks both called the same deployment
reader. Neither ran the named script. The two fixture builders in
`swooper-map-realization` still produce the instrumented maps. Their
outputs test specific native behavior only when run in the game.

**Integrated verification at `16c3a4157`.** Seven affected suites
reported 977 passes, including the two retired selectors. The emitted
catalog and temporary draft still shared the same map program as
`b8e0e64b2`. Reconstruct the exact tree from the five product tips
recorded in the two commits above the 0.38.1 upgrade and the regenerated
lock. All comparisons below use the separate 6a approval.

| Local check | Tasks | Dependencies | Roots |
| --- | ---: | ---: | ---: |
| Ordinary pre-push | 383 (334 fresh) | 1,019 | 148 |
| Protected CI | 390 (all fresh) | 1,025 | 151 |

Removing the release app's unused API dependency removed two project
links and three task edges in each plan. Neither retired command was
scheduled. Both plans kept all 47 policy owners, 134 required targets
and 160 evaluated applications, including 80 locked ones. Check task
identities and dependency order against the prior plan, not just counts.
These local checks do not establish hosted CI or live activation.

### Shared map tooling

At `4df25452b` the six [reusable packages](habitat-architecture.md#map-authoring-contract)
moved together. The project names, export keys, recipe, mod IDs and
saved format did not change. Overlaying the two disjoint sets of changed
files and merging the two tips independently produced the exact committed
tree. The CLI comparison test at `94014b9d6` is the only change above it
in this check.

**Install.** Carry the renamed workspace identities through the lockfile
before asking Bun to resolve it. Resolving new names against the old
lock selected a different `type-fest` for Core and Metrics. Two lockfile
runs against the renamed inputs instead preserved the previous selections.
All four direct consumers resolved 5.7.0 in the clean and upgraded installs.

A frozen install alone left 31 obsolete workspace links in an existing
checkout. On an upgrade, inspect ignored links under each consumer's
`node_modules/@swooper`. Remove only former tooling links that point
to the renamed local packages. Reinstall frozen. Across 44 workspaces,
no retired package resolved. The 14 consumers kept all 30 declared edges,
all 27 export keys resolved after building, and there was one Core.

**Policy.** Only the Map Policy, SDK and Swooper rule fingerprints
changed in the independent approval. In a separate checkout, both
`defineArtifact` and `validateStrict` resolved. The Biomes step passed
with the authoring import, failed on line 1 for
`prohibit_runtime_validation_and_compiler_imports` with the runtime import,
and passed again after restoration. The rejection was not a module error.

**Output.** Reversing only the 932 renamed import specifiers in emitted
Standard reproduced its previous bytes. The schema, renderer and injected
map program did not change. The catalog and temporary map each reached
the same first step and plan fingerprint as their corresponding host
input. A copy of the setup and a separately admitted lookalike were
rejected. This test stops before the step runs in the game.

**CLI and analysis.** The existing three captures each retained 413 layers
and 125 trace events. The typed reader rejected a wrong scalar and space.
An independent byte comparison, not the typed reader, detected swapped
grids of identical shape. See the [later reader fix](#compare-saved-grids).
The linked CLI
reported 89 changed river cells and zero after restoration. For an unsupported
`list --json`, the initial probe expected empty stdout. Replaying the same
command on `632c6341b` confirmed exit 2, one newline on stdout and identical
help on stderr, with no inventory. Successful JSON comparisons stayed strict.

**Browser.** The emitted Studio editor and Storybook ran in isolated
Chrome. A recovered uncertain Run kept its diagnostics alongside a separate
Save. A connected editor still withheld Run. Changing the seed, running
offline and restoring the seed worked. In a separate worker replay the
three generation plans and all six 60 by 38 byte grids matched
`16c3a4157`. Switching density changed 89 river classifications and
37 projected cells. Both grids returned to their original bytes. This
measures offline sensitivity and restoration, not native engine fidelity.

**Graph.** The pre-push hook ran 383 tasks, 345 fresh. All 47 policy owners
and the CLI comparison ran fresh. The six package names changed in Nx
metadata. The 49 projects, 123 typed links, 626 targets, 148 check roots,
1,019 prerequisite edges and cache choices matched the prior graph.
The protected local CI invocation ran all 390 tasks without cache hits.
Its 151 roots and 1,025 prerequisite edges matched, including execution
order. Both runs evaluated all 160 policy applications across 47 owners,
including all 80 locked applications. No required target disappeared.
All 78 files in the verified static preview matched `16c3a4157` byte for
byte. Neither local run attests hosted CI or game execution.

### Opening a saved map

At `94014b9d6`, **Save & Deploy As** kept both authored maps, but the
editor could not find an earlier copy by name. The emitted editor used
the normal authenticated proxy, Local API, Operations and installer with
isolated source and Mods directories. The trial called the release
application's catalog reader and staging functions in place of its
subprocess. It did not test Nx scheduling or start the game.

| Studio action | Preview at the same setup | Saved sources | Installed maps |
| --- | --- | --- | --- |
| Select Earthlike | 28 plates, 364 sites | None in the empty test directory | None |
| Save As River Trial A | 29 plates, 377 sites | A | Three bundled maps and A |
| Save As River Trial B | 30 plates, 390 sites | A and B | Three bundled maps and B |

Each edit changed only the mesh count before Save As. The browser's
worker input matched the submitted config. Each distinct request ID
matched a completed receipt, a source revision, and nine staged files
identical to the installation. The second Save preserved A's file and
bytes. The four final script inputs matched B and the three original
maps. All carried the expected program. A separate release selection
still contained only the three originals.

**Stop at the missing action.** Keep those sources, but give a fresh
daemon no Mods binding or earlier records. Open a clean browser. Config
offered Studio Current and the three bundled maps. Neither copy was
listed. Only then did the operator locate A outside Studio and supply its
file to Import. This restored the exact envelope and repeated the plan
and 377 sites at the original setup. No further Save, new receipt,
installation change or Tuner connection occurred. This proves Import,
not discovery. A plan and a point count do not prove terrain equality.

**Browser control.** Two earlier attempts stopped before any Save. One
read 24 instead of 28. The other exported 29 but observed no completed
second preview. The successful trial checked the settled selection, form,
Export and worker. The export notification temporarily covered the center
of Run before both edited previews. Only an unobstructed click with a new
worker generation counted. This does not establish either earlier cause.

### Reopening a project map

At `a954cbf13` the built editor repeated the two saves above. A new
daemon had the same source directory but no Mods binding or operation
history. A new browser had neither a draft nor a file to import. Both
sessions used the authenticated Local API.

**Choose by identity.** Select **Map**, then **Open project maps**. The
first *River Trial A* was a different document. The editor showed both
IDs and reported a malformed neighbor without hiding valid maps. It
asked for confirmation before replacing the draft. The trial also
opened the other copy and distinguished the project and bundled versions
of `swooper-earthlike` (31 and 28 plates). Each explicit read requested
one list, never a file path. Choosing a result did not fetch it again.

**Check content, not the label.** Opening `river-trial-a` kept the
editor's seed at 731. Restoring the original setup (84 by 54, both seeds
123) reproduced the saved input, compiled plan and 377 sites from A.
The two original saves also matched the earlier trial's source and
installation bytes. The source files and installation did not change
during discovery. B stayed installed. No Save, install or Tuner
connection occurred in the new session.

**Check the click that starts the worker.** At `a320e40aa`, an Export
notification moved over Run between the hit test and the click. The
event went to the notification; no edited preview ran. With the fix,
trusted clicks during visible feedback reached Run on the first attempt
for all four previews. Studio also exercises three stacked Exports in
`mapgen-studio:verify:browser`. The separate shared check recovered one
Save after a lost reply and daemon restart. Opening a source is not a
way to recover a receipt.

The first pre-push run rejected the ordinary comment on the exported
`useMapPicker`. At `dd4959dac` the same guarantee is documented at the
declaration. A fresh 57-task build produced 353 files across six outputs.
Only the editor source map changed: one comment, with identical mappings.
All executable bytes match the two-save trial. The 383-task pre-push
check passed with 342 fresh results. The separate browser check toggled
the Storybook grid, ran the editor under stacked notifications and
restored both changed river grids. Run in Game stayed unavailable.
The protected local run executed all 390 tasks uncached. All 47 reviewed
owners passed. Both graphs retained their expected dependencies and all
six output trees matched their pre-check bytes.

As in the earlier trial, the test supplied the release application's
catalog reader and staging functions. It used the real installer in an
isolated directory. This does not yet prove direct installation without
the release application, or that Civ VII loaded the result.

### Direct catalog installation

At `39d3bccca`, the built Studio used the normal authenticated daemon.
The daemon had a separate source directory and empty Mods, with no
release application in that directory. The test did not substitute a
producer. A fresh build of six outputs contained no retired producer.
The standalone release stayed unchanged.

| Author action | Expected evidence | Observed |
| --- | --- | --- |
| Start with Earthlike at 28 plates. Save to Current at 29. | Same three IDs, changed selected script. | Eight files. Only the Earthlike script differed from the release. |
| Change only the name of Sundered Archipelago in the source folder. Save As River Trial B at 30. | Keep edited Earthlike, pick up the renamed sibling and add B. | Nine files. The sibling script, localized text, configuration XML, manifest and new script differed from the first installation. |
| Start a fresh editor and daemon without Mods or history. Open the project Earthlike. | Choose 29 rather than the bundled 28. | Preserved seed 731, then reproduced the original preview at 123. No third Save or Tuner connection. |

The independent comparison covered the complete loader inventory, every
script input, localized names and all file digests. A second render from
the intended inputs reproduced both inventories. Each installed script
carried the release program, including after the sibling edit. Neither
this comparison nor a successful receipt proves the game loaded a map.

**Compare results, not counts.** In the built CLI, run
`mapgen diagnostics dump --config-file` on the two actual saved files.
Match the editor's Standard 84 by 54 setup, seeds 123 and player IDs 0–5.
For the first Foundation mesh, compare ordered Float32 coordinate pairs,
bounds and areas against the worker. The 377 sites for Earthlike matched
both before and after reopening. All 390 for B matched. Changing one
interior coordinate without changing bounds or changing one area failed
comparison. The hosts report different option availability. This proves
agreement on this mesh, not whole plans or game fidelity.

**Refuse stale inputs during installation.** In
`civ7-daemon:test:runtime`, edit only a sibling name without changing its
length after the daemon reads the catalog. Both clients report the same
failed Save. The new source disappears, the sibling edit survives and
the previous installation keeps its identity. The receipt does not claim
the installed state. The adapter tests also change a file after staging,
substitute an identical copy and redirect it. No replacement is allowed.
The stored-receipt replay now compares the three seeded source files by
identity and bytes. Its earlier empty-directory expectation predated the
fixture's use of real map files.

At this revision 57 build tasks ran fresh. The shared-client and browser
checks passed. The ordinary hook ran 342 of 383 tasks fresh. All 390
tasks in the independent local CI run executed without the cache. The
two plans retained 1,019 and 1,025 dependency edges respectively. Both
evaluated 160 policy applications across 47 owners, with all 134
required targets accounted for. The six output inventories (351 files)
matched before and after verification. This was not a hosted CI run.

### Intervening saves

At `39d3bccca`, two authenticated clients opened the same 28-plate
Earthlike. One saved 29. After that completed, the stale editor saved 30
to the same ID. **Both received success.** The second replaced the first
source and installed script. Both receipts survived daemon restart and
rejected mismatched lookups. A separate Save As of the displaced content
created a 29-plate copy without changing the original's new 30-plate
content. The failure predates staging: an exclusive writer can still
start from a stale document. See [the starting copy](migration-resumption.md#6g-protect-an-intervening-save).

### Two editors, one map

At `873716dd0`, two independent browser sessions opened the same project
copy of Earthlike through one authenticated daemon. Each opened it only
once. Both had 28 plates and the same starting digest.

| Action | What the author saw | What changed on disk |
| --- | --- | --- |
| B saved 29 | Save and deployment confirmed | Earthlike 29 and the eight-file catalog |
| A tried Current with 30 | Terminal `source-conflict`, editable draft, no pending retry | Neither the project source nor any installed file changed, including file identity |
| A chose Save As, River Rescue | A new ID confirmed at 30 | Earthlike still 29, River Rescue 30, nine files installed |

All three terminal responses matched the Local API and exact status
rereads. The refusal reported both `saved: false` and `deployed: false`.
The test checked draft export and preserved editing. No game or Tuner
was involved.

An independent replay compared the intended documents by value, saved
bytes against each submitted serialization, and complete installation
inventories against a new render. JSON member order differed from the
original file. Both previews matched the corresponding CLI coordinates
and areas retained from the direct-install trial (377 and 390 cells).
This comparison used existing CLI evidence. It did not run the game.

Separate tests covered metadata-only changes, deletion, malformed or
redirected files, first publication, an unrelated same-ID import, exact
lookup after restart and edits made while Save was pending. The service
and daemon ran 161 and 115 tests respectively. Studio ran 399. This
protects two clients of the same writer. It is not an atomic comparison
against arbitrary external writers racing the final filesystem rename.

All 57 build tasks ran fresh. The shared-client and browser checks
passed. The ordinary hook ran 342 of 383 tasks fresh. Independent local
CI ran all 390 uncached. Both plans matched the approved 49 projects,
123 typed dependencies, 47 owners, 134 required targets and 160 policy
checks. All 351 files across the six output inventories matched after CI.

### Habitat 0.39.0 on the author workflow

The difference between `873716dd0` and `3ff5e7a67` is exactly the
reviewed change from `dd4959dac` to `fa781dca2`: 15 manifests and
`bun.lock`. Two CLI pins and fourteen SDK pins select 0.39.0. The
installed CLI and SDK matched the registry archives (117 and 334 files).
All four TypeScript consumers resolved `type-fest` 5.7.0. The built Civ
CLI still had 48 commands. Habitat's `agent:plugins:list` was not one.

For each of the check and CI plans, start with the approved 0.38.1
graph. Replace only the 21 versioned Habitat inputs on 18 tasks (three
CLI, eighteen SDK). Compare the full result with both the isolated
upgrade and the integrated plan. Removing one input must fail that
comparison. Do not take an approval from the new tree.

On the isolated pair, the uncached Swooper policy check passed with
an allowed import, rejected `validateStrict` from the compiler in the
biomes step, then passed after repair. The failure named the step and
`prohibit_runtime_validation_and_compiler_imports`. The integrated
change preserved the policy, independent caller and step. It did not
repeat the source mutation.

Two new browser sessions and a fresh daemon repeated the
[two-editor trial](#two-editors-one-map). Both started with 28 plates. Saving 29
succeeded. Saving stale 30 reported `source-conflict` without changing
the source or installed files. The rejected draft could still be
exported and saved as River Rescue. A fresh render matched all eight
files after the first Save and all nine after Save As. The three
operation lookups agreed with their original results.

| Saved file | Plate count | Sites | Independent CLI comparison |
| --- | ---: | ---: | --- |
| Earthlike | 29 | 377 | Coordinates and areas matched the winning preview. |
| River Rescue | 30 | 390 | Matched the rejected preview. Only the ID and name changed for Save As. |

Both CLI runs read the actual saved files with seeds 123/123, Standard
size (84 by 54) and players 0 through 5. This checks those mesh fields,
not the whole generated world, installation in a real profile or which
map the game loaded.

All 57 build tasks ran fresh. The shared workflow passed, including
one Save across a lost reply and daemon restart. The Storybook and
browser checks kept Run in Game unavailable. In the offline worker,
normal to dense river settings changed 89 river-class cells and 37
projected mask cells. Returning to normal restored both grids exactly.

The hook completed 383 tasks (342 fresh). The independent local CI
graph completed all 390 uncached. Both matched 49 projects, 123 typed
dependencies, 47 policy owners, 134 required targets and 160 policy
applications. All 47 owner checks ran fresh in each. The six output
inventories matched the earlier build and remained unchanged through
CI (351 files). The static preview served all 78 distributable files
byte for byte. Neither a hosted check nor a new game trial ran.

### Offline proposal against main

`agent-civ7-author-workflow` is one local Graphite branch on
`ac8b3dde4`. The director and Delivery verified both complete code
trees, their parents, file modes and gitlinks. The publication unit is
the whole workflow. Use the 38 [original branches](migration-resumption.md#integration-boundaries)
and their 46 commits for inspection, not as a landing sequence.

| Revision | Review | Independent comparison |
| --- | --- | --- |
| `5626ac2b1` | Studio, daemon, CLI, tools and services, including both sides of Current Save | Identical to `873716dd0`. |
| `1744f8b95` | Habitat CLI and SDK together | Identical to `3ff5e7a67`; the delta matches the reviewed 16-file platform change. |
| `1458fe03b` | Product, system and architecture guides, packet, decisions | Fourteen files from `57dfd3c27` and `1b7ed5dce`; no product changes. |

On the proposal checkout, compare each of the first two revisions with
its source using `git diff --exit-code <source> <revision>` and compare
the tree IDs with `git rev-parse '<revision>^{tree}'`. Check the last
commit separately. Preserve game resources at `9cca6c652` and the optional
Effect reference at `3f0ccc047`. A different base or code tree needs a
new comparison.

The fresh checkout used the pinned resources and a frozen Bun install.
All 383 pre-push tasks executed uncached. The browser verified the
4,536-byte grid, changed and restored the same two river layers, and
kept Run in Game unavailable. Studio and the CLI confirmed a single named
Save across restart in isolation. The [two-author trial](#habitat-0390-on-the-author-workflow)
was on the matching code tree, not a second live trial.

The independent policy caller ran all 390 local CI tasks uncached.
The hook and CI task sets, dependency order and policy coverage
matched the [previous build](#habitat-0390-on-the-author-workflow).
All 351 files across six outputs matched after the hook, browser test,
shared workflow and CI. The preview still served the 78 public files
from `3ff5e7a67` byte for byte. It does not host the Local API.

### Reinstall a saved map without editing

**At `1458fe03b`.** In Studio, use **Save & Deploy As** to create
River Trial A (29 plates), then B (30). With a fresh editor and a new
daemon with empty receipt storage, open A from the project by its map ID.
Opening did not write. **Save & Deploy** without an edit sent A's starting
digest and required the source to exist. There were three requests and
three matching receipts, not a fourth request when A reopened.

Both project files survived alongside the three shipped sources. The
installed catalog contained only those three plus the selected map.
Compare the menu rows, manifest imports and actual scripts, not just the
number of files. The nine-file installation changed for B and returned
byte for byte to A. Swapping scripts failed the independent comparison.
A's source was rewritten with identical bytes. B was untouched. All
writes were to a disposable project and Mods directory. No Tuner
connection or game load was involved.

### What Water stats measures

**Control at `1458fe03b`.** The offline worker published the same 14
floodplain positions during planning and as input to feature application
(Standard, generation seed 123). Studio reported 28. At seed 42 it
reported 84 for the same 42 positions. The partial preview could say "matches baseline"
without measurements. No comparison had been selected.

**At `967de8b72`.** Count distinct layer keys in the header, then show
the number of marked tiles per measured mask, even when it is zero. Keep both
floodplain jumps. A missing grid supplies no value. The river mismatch
is planned navigable terrain versus preview terrain, not river metadata.
All feature rejects include floodplain rejects. Mark positive warnings
individually; never sum these masks as different tiles.

The inspector and built UI replayed the three saved Tiny runs. Plan and
apply input separately showed 19, 29, then 19 on restoration. Changing
only apply input to zero preserved the plan. Four masks on one position
remained separate warnings. Two steps with one mismatch each kept two
distinct jump targets. These checks exercise preview measurements, not
native river placement or proof of a loaded map.

Testing Design compared the built editor with the original worker
outputs for seeds 123, 42, 123 and a new browser at 123. All 23 layer
keys, counts and recorded tile positions matched. All 24 buttons reached
their intended layers in the 260 px dock. Two buttons share a lake layer.
The worker supplied no positive rejection cases; the overlap and
repeated-step checks above supplied those controls.

Studio and UI passed 400 and 237 tests respectively. The ordinary
383-task check plan stayed intact. The independent local CI run executed
390 tasks uncached. The 29-task browser check exercised the editor and
Storybook. All 351 files across six outputs matched between those runs.
Only Studio and its UI changed relative to the proposal. All 78 public
files in the local preview matched the accepted build.

### Compare saved grids

**Before: `1458fe03b`.** A different grid of the same size passed the
typed reader. The CLI then compared valid river data with a projected
mask and reported 213 changes. Changing one byte without updating
the recorded digest also produced a plausible result.

**After: `23d42bb7c`.** Keep the original dump format. The writer's
exact filename declares a slot (layer key, binary role and field) and
a digest of the bytes. The shared diagnostics reader checks both for
a selected scalar grid after containment and length. Metadata listing
does not open payloads. Ordinary portable paths still work. A consistent
name does not authenticate a run.

| Linked CLI comparison | Result |
| --- | --- |
| Normal and dense river class | 89 changed cells |
| Projected mask in the river class slot | Exit 1, no result |
| Changed bytes under the old name | Exit 1, no result |
| Same change in an ordinary file or under its correct new name | 1 changed cell in each comparison |
| Normal and restored river class | 0 changed cells |

The four successful results matched the original command output after
accounting for different fixture directories. Only the diagnostics
implementation changed among the six CLI files checked.

For each of the three retained Tiny runs, compare the 124 unsigned byte,
8 signed 16-bit and 118 float grids directly with the original bytes.
The independent comparison found 38 of 250 grids changed with density
and none after restoration. The other 163 layers per run were unsupported,
not equal. A second grid with identical bytes but a different slot failed
on all three runs. An unreadable unselected grid did not prevent a
selected comparison.

All 48 package tests and all 390 uncached local CI tasks passed. The
383-task check plan and the CI plan matched the approved comparison.
The six outputs [checked for Studio](#what-water-stats-measures)
matched across all 351 files. No new public preview was needed.

### Delivering a diagnostic dump

At `23d42bb7c`, a regular file at `--output-root` prevented the CLI
from creating its directory. The command still exited 0 and printed a
423-byte receipt. At `cea1509ae`, the same invocation exited 1 with
no stdout. The file's identity, modification time and bytes were unchanged.

Use `mapgen diagnostics dump` with Earthlike Tiny, map seed 1337, game
seed 7331, players 0 and 1 and an isolated output root. With a writable
root, dump, list, trace and self-comparison succeeded. The 413 layers
and 125 events matched the previous run after excluding run IDs and
timing. The selected grid's 2,280 bytes were identical. These counts
describe this input only.

- Interrupt a middle trace write. The finish record still said success,
  but the sink rejected 124 collected events. Repair restored all 125.
- Fail a projection or its write, then successfully emit another layer.
  The run stayed incomplete. Both layers succeeded on a fresh run.
- Request 42 plates on a 28-cell mesh. The generation error remained
  primary with either output root. Neither failure printed a receipt.

The sink reports observed failures, not an audit of files changed after
delivery. The [selected grid reader](#compare-saved-grids) checks the
payload at read time. Local CI passed all 390 tasks uncached. The same
351 product files matched `23d42bb7c` across the six comparison roots.

### Reading one dump attempt

At [#2410](https://github.com/mateicanavra/civ7-modding-tools/pull/2410)
the packaged CLI kept all 17 reportable events in the selected example,
including a step with no visualization layer. Compare two dumps of the
same plan with different run IDs and timings. Swap the traces, then
restore them. Repeat with a foreign row outside the chosen prefix,
malformed UTF-8 in either file, a conflicting step or a missing boundary.
Each fault must exit 1 with empty stdout. Repair must recover the original
summaries, not just a successful exit.

The 55 cases included 39 refusals. An intact failed generation reported
`success: false`. A valid empty selection on a successful run returned
zero events. The separate salvage reader still returned three valid rows
from damaged input. Consistency with a manifest does not authenticate it
or prove that every interior event was recorded.

### Habitat 0.40.0 on the author workflow

[The local candidate](https://linear.app/mateic/issue/CIV-81#comment-edd8cb98)
at `fecc3fe8e` takes the published CLI and SDK together. Controller,
Play and Operations select service v9. No caller, implementation, route
or live permission changed from `cea1509ae`.

**Why the first hook failed.** At `8a5fe81b7`, Knip flagged the new
direct `@orpc/client` dependencies in Play and Operations. The SDK
requires them for managed exports. A consumer could pass a strict type
check even with eight unresolved declaration references in Operations.
Checking resolution per file caught them. With direct dependencies
restored, all 701 references resolved. Play has the same managed
contract, though its current declarations do not need that import yet.
The corrected tip scopes the Knip exception to these two workspaces.
On a cold tree the two findings cleared. Adding an unrelated unused
dependency in both services and the client in direct-only Controller
still produced three findings. Removing those additions restored zero.

**What actually ran.** Testing Design predicted the owners, required
targets, dependencies, selectors and locks independently of the new
output. The change affected 27 unlocked selectors. No requirement was
lost. The director compared the planned and executed tasks, dependency
order and policy identities on the corrected tree.

| Local check | Evidence |
| --- | --- |
| Project graph | 49 projects, 123 edges |
| Ordinary pre-push hook, empty cache | 383 tasks, 1,019 dependencies |
| CI with cache bypassed | 390 tasks, 1,025 dependencies |
| Required policy | 47 owners, 134 required targets, 160 applications including 80 locked |
| Storybook and Studio | Toggle restored; changing then restoring the seed changed 89 river-class and 37 mask cells, then restored the 4,536-byte grid. Run stayed disabled. |
| Shared operation | Real Studio Save survived restart with one write. The CLI queried the same daemon. Start and Stop used a fixture. |

**Product comparison.** All 351 selected files matched the preceding
0.39.0 workflow byte for byte. A wider comparison against the earlier
proposal at `1458fe03b` covered 1,375 files per build across 38 output
trees, excluding Storybook. Of those, 1,356 were identical. The other
19 per build were six prior editor changes, three prior diagnostics
changes, two Dacia XML files with six regenerated but consistently
referenced IDs, and eight Operations declarations. In those declarations
294 references to `FriendlyClientOptions` moved from `@orpc/contract`
to `@orpc/client`. TypeScript resolved the same symbol. No service
JavaScript or CLI command manifest changed.

This proves the toolchain change locally. It does not prove a narrower
managed caller, a hosted run or which map the game loaded.

### Studio import order

At `fecc3fe8e` a delayed file A replaced B even after B had opened.
An older read could also replace an edit or become the persisted map
after a later invalid choice. Two rejected reads escaped as unhandled
errors. The same store tests failed in 11 cases before the correction.

At `e57b43972`, run the built editor in an isolated browser. Select real
files with the same filename and map ID, different names and distinct
river settings. Delay only completion of the file reads. Check the
header and complete persisted config, not just a notification.

| Order | Observed after correction |
| --- | --- |
| Finish B, then A | B stays open. |
| Change seed while a file is pending | The newer draft and seed survive. |
| Reject the current file, retry, reject an older file | A readable error, a successful retry and no unhandled rejection. |
| Reject a later invalid config, finish the older read, reload | Retry remains open with seed 5030 and dense river settings. |

Three ordinary startup reads repeated on reload; Import itself sent
no RPC. All 412 Studio tests and uncached `mapgen-studio:check` and
`verify:browser` passed, including Storybook and exact restoration of
both preview grids. Of 80 built files, 77 were byte-identical, including
the worker. The other three were the main script, its source map and
the HTML pointing at it. Only the browser hook changed among 1,489
mapped sources. All 78 files served without source maps matched.

### Managed Play callers

At `e5973a84e`, `services/civ7-play/test/mechanics/client/managed.test.ts`
starts a Habitat app with working senders. The test checks the callable
paths and their types. With valid player evidence the reader cannot start
autoplay, and the Operations dependency cannot query a grid. Neither can
request a turn. With permission removed even a selected grid read is
refused. Distinct grid and visibility calls reach their intended handlers.

Five changes each broke the runtime test: returning a full client from
either factory, giving the reader Start, giving Operations a grid read
or swapping the two map calls. Habitat detects the swapped routes but
accepts a correctly constructed extra grant. The [caller list](habitat-migration-design.md#service-and-caller-contracts)
belongs in the service test. The daemon's composition test checks the
registered graph, not the credentials of an actual request.

The Play change retained the Studio build from `e57b43972` and the CLI
manifest from `fecc3fe8e`. CLI city and unit results still read an optional
number. A type-only consumer with `exactOptionalPropertyTypes` must omit
a missing `type` instead of constructing it with explicit `undefined`.
This does not change the wire format.

A nested clone's `.git/` directory failed the resource receipt check.
For that layout only, `git submodule absorbgitdirs -- .civ7/outputs/resources`
restored the normal submodule layout without changing `9cca6c652`. The
same check then confirmed 995 projected modules. The rebuilt browser
and Storybook passed. The shared fixture confirmed one named Save across
restart, one simulated Start and a CLI Stop. No live game was involved.

The hook ran 383 tasks and local CI ran 390, both uncached. All 47
owner reports covered the expected 160 policy applications. Of 1,375
built files compared with `fecc3fe8e`, 1,352 matched byte for byte.
The rest were the three Studio import outputs, 15 declaration outputs,
the Play client and its map, the CLI client selection and two Dacia
XML files. The XML differed only in generated IDs; the references
still resolved to their original rows.

The signed tree at `c1165a082` matched the reviewed `3f264a064`.
The CLI reader exposed eight paths. Operations received five autoplay paths.
Even with broader grants neither could request a turn. A direct client
with authorization advanced a simulated turn. Which operations a client
exposes and whether the service authorizes a request are separate checks.

### MapGen source checks

Compare [#2403](https://github.com/mateicanavra/civ7-modding-tools/pull/2403) with [#2404](https://github.com/mateicanavra/civ7-modding-tools/pull/2404) (`16d424269`). Only the RNG
candidate filter and its Swooper policy fingerprint changed. The filter
skips subtrees without any required spelling. The original matchers still
determine the ranges, including ancestor ranges.

- Check all 582 tracked subjects. Seed a violation, compare all 11 findings
  and repair it. The 18 fixtures kept 68 findings and the challenged large
  file kept seven. Compare paths and ranges, not just the exit status.
- Compare the ordinary check with its predecessor using native Nx caching.
  All 284 cacheable tasks with unchanged hashes hit. Of 47 policy owners,
  34 hit and one was not cacheable. The 12 changed hashes belonged to the
  owners with a workspace-wide `.habitat/**` input. Swooper alone named the
  pattern. The other 11 owners took 140.2 s in total. This is a shared
  [input precision question](https://linear.app/mateic/issue/HAB-264), not
  a reason to remove tracked inputs in Civ.
- Compare uncached runs separately. The Swooper owner took 144.6 s and
  104.9 s respectively. All policy tasks together took 350.9 s and
  343.9 s. These are observations under load, not the cost of the RNG
  matcher alone, a speed guarantee or a CI threshold. The earlier
  single-rule trial on the same subjects took 34.25 s before and 1.43 s
  after. The full CI run took 782.3 s before and 788.3 s after.

Both revisions passed 383 check tasks and 390 uncached local CI tasks.
All 160 application results matched. Independently compare the Grit paths to
Git: Controller 53, Operations 60 and Play 84. A green 0.40.0 report
alone cannot rule out a missing subject. The 1,258 compared product files
were identical. The built clients still recovered a lost Save As reply
without a second write.

At [#2409](https://github.com/mateicanavra/civ7-modding-tools/pull/2409),
the export documentation and engine import checks kept the original
subjects and findings. The two affected owners took 68.1 s before and
28.2 s after in uncached runs. The total across all 47 owners fell from
293.1 s to 262.1 s. These sums are not elapsed build time. At #2410 a
diagnostics test was itself a Swooper policy input. Both checked pushes
on the unchanged revision reused 46 owners. Separate a cold measurement
from reuse before changing coverage.

### Studio host capabilities

Serve the same editor twice, once as files and once through the
configured Vite proxy. Use a disposable profile, a known saved
configuration and an isolated project. Do not connect to the game.

| Case | Evidence at `9bf8be917` |
| --- | --- |
| Static | No browser RPCs on startup, local file import or reload. The newer draft and density survived reload. The earlier editor at `e57b43972` made eight failed requests while idle. |
| Healthy proxy | The saved configuration appeared on the first read. One event subscription, one current operation read and one read of each setup list. |
| Late daemon | Return 503 twice for each list and the event stream. Then allow the real daemon through. The same page recovered the saved configuration and catalog once each. No Tuner connections. At `21e5ee370` the stream recovered but the lists did not. |

The deliberate missing-route request from the test harness is not a
page request. A working subscription is not proof of a usable editor;
check that the expected saved configuration is selectable. Neither
result establishes that a game is connected.

At `9bf8be917`, the first uncached check hit the five-second limit
in the prior-install test (`deploymentSnapshot.test.ts`). It passed
three times in isolation with the original limit. With two Nx workers
instead of three, all 383 hook tasks and 390 local CI tasks ran
uncached on the same revision. The browser and shared tests passed,
including recovery of one named Save after daemon restart with the
page still open. This is not proof that a pending submission survives
a page reload. All 134 required tasks and 160 policy evaluations
remained in scope.

### Bundled Pipeline

At `d55bdf7d9` on `9bf8be917`, the diagram describes the Standard recipe
that shipped with Studio. It cannot silently follow a different checkout
on the daemon. Swooper's existing `gen:studio-recipes-types` target calls
Core's `buildRecipeDag` and emits `dist/recipes/standard-dag.js` and its
declaration. The public `@swooper/swooper-physics/standard/dag` entry
exports only `standardRecipeDag`. Studio's local lazy module keeps the
projection out of startup without treating the whole Swooper package
as a lazy dependency. There is no new platform rule or compatibility route.

| Question | Evidence |
| --- | --- |
| Is it the authored graph? | 22 stages, 53 steps, 200 edges and three existing diagnostics. Removing one parallel lake-plan dependency and restoring it produced 200, 199 and 200 edges. The step IDs stayed fixed; the restored data matched exactly. Compare the dependencies, not just the lines the UI groups together. |
| Does the static build work? | All 79 HTTP files matched the accepted local build. Cold start, reload, a delayed import, opening a bundled map and an offline worker preview made zero RPCs. Two Pipeline visits loaded one data chunk (7,332 bytes gzip) and kept the selection, edited seed, preview and zoom. |
| What about shared editing? | Both a healthy proxy and one recovering after setup failures restored the saved choices. Pipeline made no extra RPCs. No Tuner connections. The authenticated retired graph path returned HTTP 404. Project maps still use `authoring.mapConfigs`. |
| Did a required check disappear? | Removing Local API's direct Core dependency took the project graph from 123 to 122 edges across 49 projects. Check and CI lost four dependency edges each as predicted, not tasks. The same 134 protected targets remained. All 383 checks and 390 local CI tasks ran fresh, plus the browser (29) and shared (60) selections. |

MapGen supplied `c65cd67ee`, Studio `3b80cb2b2` on it and Map Operations
`a3e77cb2d` on the common base. The integrated tree matches their combined
changes. The 108-file private index `pipeline-6t.sha256` covers the
producer, consumers, graph changes and browser checks. This proves neither
the live game's behavior nor a hosted deployment.

### Reopening a draft after reload

At `df91c889d` the built Studio used an isolated browser and the existing
daemon with temporary source and Mods directories. In the previous build
an edit from 28 to 29 plates became its own starting copy after reload.
That rejected an unchanged source and could recreate a deleted one.

| After reopening the edited draft | Required result | Observed |
| --- | --- | --- |
| Original project file still has 28 plates | Compare against 28, not 29 | One Current request saved and installed 29. |
| Only metadata changed, or the file was deleted | Preserve draft and refuse replacement | One request, no installation or source write. |
| Earlier snapshot or damaged opening copy | Keep edits, export and Save As; deny Current | No writes across two reloads. Explicitly reopening a source restored Current. |
| Static host | Editing, Pipeline and preview stay local | No RPC or game connection. |

The browser stores one draft per origin, not a history or proof of the
original project. The starting copy compares content. During publication
the daemon also checks [the actual file it displaces](habitat-architecture.md#if-another-editor-saves-during-publication-or-recovery).
Neither identifies [a Save interrupted by reload](#interrupted-save-as-in-two-tabs).

### Interrupted Save As in two tabs

At `43fe37077`, run the built editor with a loopback proxy, a real local
daemon and a disposable copy of the catalog and Mods directory. Drop
the Save As reply at the proxy and hold the deployment catalog read
after the source write. Use two tabs at the same origin.

| Action | Browser result | Independent evidence |
| --- | --- | --- |
| Edit Swooper Earthlike from 28 to 29 plates. Save As River Trial. | The submitting tab retains the original request. | One authenticated start. The writer targets River Trial only. |
| In the other tab, open Desert Mountains and edit 24 to 30. Reload the first tab during installation. | Editing remains available. The first tab shows Desert Mountains and separately reports River Trial in progress. | The second tab has no pending request. Shared storage retains the 30-plate draft and 24-plate opening copy. |
| Release installation, then reload again. | Previous Save reports River Trial saved and deployed. No Saved indicator on Desert Mountains. | Every lookup includes the exact submission. All original sources are byte-identical. Only River Trial was added. Its installed script matches the 29-plate source and built program. |
| Restart on the same port with a different Mods directory. Reload and check status again. | Unknown, never Saved. | Both reads return 404. The other installation remains empty. |
| Restart on the original installation. Reload again. | The new daemon confirms the original receipt. | Changing the submitted payload returns `NOT_FOUND`. One source write and one deployment catalog read across the entire trial. |
| Keep the draft, reload and explicitly open Earthlike. | Save As only until Open. The other editor still shows 30. | No replay or new write. No Tuner connections. |

The browser trial supplements the hook and component tests and
`mapgen-studio:test:shared`, which checks recovery in a still-mounted
editor. A receipt is historical. It does not attest to the present
installation, a game launch or recovery after clearing tab storage.

### Hosted checkout and preview

**Historical hosting evidence, 2026-12-29.** Railway is inactive for this
project and is not a dependency of the migration. These observations
explain the hosted signals seen during review. They do not establish
a deployment or authorize changing the workflows.

- CI and Railway Preview were manually disabled. The active preview
  reconciler can delete stale or misdirected previews on same-repository
  PR events, including draft open and close, when authorized. It does
  not create a new preview. A draft is not a no-effects test.
- At `ac8b3dde4` and `1458fe03b`, CI would check out both submodules.
  Delivery replayed the Bun-only guard against the pinned file lists.
  Only the Effect reference contains `pnpm-lock.yaml` and
  `pnpm-workspace.yaml`. That checkout fails before installation.
  Checking just Civ sources and resources passes, but introducing
  an app lockfile still fails. This was a local check of the guard,
  not a GitHub run. Initialize the [game snapshot](../../process/resources-submodule.md)
  explicitly; [Effect source](../../process/effect-source-submodule.md)
  is for source research, not an application dependency.
- The tracked publisher targets SDK tags and manual dispatch, not a
  push to main. No tracked workflow publishes a map on merge. If hosting
  returns, qualify its service root, branch and asset config separately.
  The static editor does not provide a daemon or game access.

### CI resource checkout

[PR #2397](https://github.com/mateicanavra/civ7-modding-tools/pull/2397)
landed on `4e7b394d7` with the exact tree tested at `8d0124f33`.
It changed only `.github/workflows/ci.yml`. The
checkout uses the action's default, then the unchanged Bun guard runs
on Civ sources. Before installation, the existing
`scripts/civ7-resources/init-submodule.sh` fetches only the pinned game
resources. The action revisions, event filters, runtimes, installer,
secret scan setup and `bun run ci` step are unchanged.

Delivery ran the actual guard on a clean checkout. Adding each filename
under the SDK failed, and removing it restored success. The initializer
acquired `9cca6c652` from local Git objects with the canonical URL
preserved. The remote advertised that same main revision. Effect
remained uninitialized. The frozen install on macOS passed with Husky
disabled for that install. This checks the inputs, not runner access.

A fresh checkout initialized the pinned resources from the public remote
without Effect. The frozen install, 237 uncached local CI tasks and 190
pre-push tasks passed. This did not enable hosted CI. The independent
[preview reconciler](https://github.com/mateicanavra/civ7-modding-tools/actions/runs/52595680014)
stopped at startup with zero jobs. Do not count that as preview cleanup
or a check of the changed workflow.

### Game UI declarations on main

[PR #2398](https://github.com/mateicanavra/civ7-modding-tools/pull/2398)
landed at `e2974becf` on #2397. The ten paths include the generated
game UI resolution and its required place in the package. The game
consumer can resolve the context manager and its input dependency.
Map declarations stay separate. Shell imports and unknown native names
do not become available by accident.

Regeneration left the source unchanged. The two uncached owner checks
covered 67 tests, five public contracts and strict TypeScript consumers.
The local hook passed 190 tasks and local CI passed 237 (157 cached).
The actual Graphite submission repeated the hook after restacking.
The merged tree matches the tested tree. This is not a hosted CI result.
The generated game surface moved from `@civ7/api` to `@civ7/game-api`
in #2399. Neither name refers to the daemon's Local API.

### Replacement on the accepted base

Main at `e2974becf` includes #2397 and #2398. The initial comparison
covered 75 commits through `4f0f9dfd0` across 12 original review points.
The only base difference was the accepted CI checkout. The generated
game UI still resolves once after the package rename.

The pre-push check at `418443609` rejected one stale fingerprint in the
Swooper RNG rule. The independently reviewed correction at `5a97587a9`
changed that fingerprint only. No policy owner, application, required
dependency or lock was removed. On that tree, all 383 pre-push tasks
and 390 uncached local CI tasks passed. Both plans included 47 reviewed
owners, 160 evaluated policy applications and 134 requirements. Stagehand
exercised the built editor. Studio and the CLI saw one named Save across
a daemon restart. This is local evidence, not hosted CI.

The [review order](migration-resumption.md#integration-order) groups
50 commits into the first change at `a3f3fdc36`. It keeps potentially unsafe
intermediate states out of separate PRs. The reordering preserved the
author and message of every one of the 78 commits and matched each
independently predicted tree. The product at `1581f0768` and the guide above
it matched the previous product and guide trees exactly. Test the actual
review points again after changes. A check of the combined tree is not
a check of an earlier point.

**Pre-fix counterexample.** At `a3f3fdc36`, reload during Save As from
Swooper Earthlike to River Trial, then let installation finish. The
editor showed Saved against Earthlike without checking the submitted
request. An explicit Current overwrote Earthlike from 28 to 29 plates.
There was no automatic retry. The [two-tab trial](#interrupted-save-as-in-two-tabs)
checks the repair.

### Offline map authoring on main

For later changes, see [one dump attempt](#reading-one-dump-attempt),
[a saved installation](migration-resumption.md#6w-check-a-saved-installation)
and [competing edits](migration-resumption.md#6y-preserve-a-competing-edit).
The table below describes the original host replacement.

[PR #2399](https://github.com/mateicanavra/civ7-modding-tools/pull/2399)
landed on `e2974becf` as `2ed119e1e`. Its tree `5dded9a61` matches the
tested `4390a8425` exactly. Node 26.15.1, Bun 1.5.0, native Nx 24.2.1
and the Habitat 0.38.1 pair ran the following checks:

| Question | Evidence on that tree |
| --- | --- |
| Was the whole graph selected? | 383 fresh check tasks and 390 uncached local CI tasks. Both matched 47 reviewed owners, 134 requirements and 160 policy evaluations, 80 locked. The installed verifier rejected both disconnecting the Operations test and removing it, then accepted the restored plans. |
| Did the built callers agree? | The 29-task browser and 60-task shared checks passed. The 813 files across 22 output roots matched after rebuilding and after submission. The release catalog and temporary installation used the same map program. |
| Did a lost response cause another write? | The [two-tab trial](#interrupted-save-as-in-two-tabs) withheld the reply across two reloads. One Save As added River Trial. Earthlike and the newer Desert Mountains edits survived. The CLI agreed. The original request recovered after daemon restart; another installation and a changed request did not. No Tuner connection. |
| Was the installed map loaded? | Not tested. Disposable sources and mod directories qualify installation only. Run and setup sync remain unavailable. |

Both checked Graphite submissions ran all 383 tasks. The GitHub commit
signature and parent were verified. The CI workflow, hooks and game
resource pin were unchanged. Local execution is not hosted CI.

### Proving the graph can fail

On `632c6341b`, the cold pre-push hook executed all 374 tasks without
cache hits. Compare **which** tasks ran, not how many lines Nx printed.
The history includes tasks that group dependencies without logging a
command. Match the 146 roots, 976 direct edges, 130 requirements and
158 evaluated policy applications against the independently reviewed
selection. The hook reported 3,802 tests in 38 suites and two separate
daemon scenarios. Neither scenario is an in-game test.

Repeat each change in isolation on both the check and CI plans. The
published 0.38.0 verifier accepted the intact plans and their exact
restorations. These fault tests replay the plans, not the whole build.

| Change | Expected rejection |
| --- | --- |
| Remove only the edge from `civ7-operations:check` to `civ7-operations:check:test`. | The required direct edge is missing. Reachability through typecheck is insufficient. |
| Remove `civ7-adapter:check:contract` from the plan but keep its requirement. | The required task is missing. |
| Remove that task **and** its requirement. | Both reduced plans pass the local comparison. The protected caller rejects the changed policy against the independent approval before starting Nx. |

Keep the caller, registry pins and accepted `required-policy.json` outside
the candidate's control. Do not replace a failed comparison with a new
snapshot of that candidate. These are local exercises of the protected
caller, not evidence that hosted CI ran.

### Historical comparison inputs

The [published 0.37.1 pair](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52350364384)
has two different consumers. These are the last observations **before**
the pause, not two successful upgrades:

| Input | Verified | Still required |
| --- | --- | --- |
| Delivery patch on `e635f5436` | Frozen install, 190 fresh check tasks, 106 applications. Check and CI plans matched 190/389 and 237/475 tasks/direct edges. | Local CI interrupted (130). Finish first on the preserved patch, then qualify the combined tree including #2394 and #2395. |
| Replacement `b0cb2ec8b` (tree `9f56021ca`) | Only 15 manifests and the lock changed from `c4300a35e`. Frozen install, registry integrity, placement and five-topic CLI build/test passed (55 fresh tasks, 267 tests reported by CLI). No Effect 3 in this lock. | Pre-push interrupted (130). Repeat setup preview, hook, independent uncached local CI and caller checks. |

The saved replacement plans contain 374/976 and 381/982 tasks/direct
edges. Both include the 130 approved requirements, including the two
CLI build edges, and 27 Effect diagnostic tasks. The approval names 46
owners. Scheduling does not prove 158 applications ran. Neither plan
builds `mapgen-studio-ui:build-storybook`. Build it separately. Identify
the exact app, workbench, worker, CLI, daemon and Controller outputs before
sharing them. Compare the previous 187 files by path and content; account
for extra outputs explicitly rather than accepting a matching count.

**Fault controls at `9ec8e35e7`, not the new pair.** Removing the adapter
contract task and its requirement failed the independent comparison before
scheduling. Removing just the task failed only `habitat:check` and named
`civ7-adapter:check:contract`. A real worker containing `GameplayMap` failed
Studio verification. Repair restored the original worker bytes. The warmed
hook named a missing `SPIKE.md` link target from `MAPGEN.md` but stopped
before exit. The file was restored. Only the isolated repeat above
establishes a failed hook followed by repair.

### Node 26 shipping baseline

[The runtime upgrade](https://github.com/mateicanavra/civ7-modding-tools/pull/2391)
and [the resource build fix](https://github.com/mateicanavra/civ7-modding-tools/pull/2392)
landed with the same two Git trees that were tested. The
[published pair](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52276899671)
comes from verified commit `e3b449430`. Both registry archives matched
the lock. The root CLI supplies the SDK on this line. All 36 workspace
locations ran Bun 1.5.0 and launched the same Node 26.15.1. The Civ SDK
tarball loaded by import and require in isolated Node consumers. Both
preserved the binary asset and the game and shell manifest entries.

Compared with `969cce08d`, check retained 190 tasks and 389 direct
dependencies. Local CI retained 237 tasks and 475 dependencies, with
4,582 passing tests across 33 targets. All 106 policy applications across
16 owners matched by identity and evaluated in each run. The pre-push
check ran all 190 tasks. These checks do **not** establish placement:
`bun habitat resolve --placement --json` exited 1 with 100 reported and
1,375 omitted findings on the old structure. Preserve the separate
placement and required-policy gates on the replacement.

**Browser storage on Node 26.** The original reroll test passed even
though both reads from the browser's store were null. [PR 2393](https://github.com/mateicanavra/civ7-modding-tools/pull/2393)
binds jsdom storage before hydration and reads it independently of React
state. Dropping the reroll write left storage at 123 while memory reached
456. The new assertion failed. Restoring the write preserved game seed
789 and changed the stored map seed to 456 with one worker start.
At `6fcae8af6`, all 418 shipping Studio tests passed after a frozen
install. The pre-push task history matched all 190 expected IDs (22 cache
hits). Its 106 evaluated policy applications matched the baseline.
The merged commit `e635f5436` has the same tree as the tested branch.

**What the rebuild restored.** After a frozen install with network access,
an uncached build and verification of the shipping CLI and Studio ran 51
commands and three grouping targets. Four handler reads and cleanup
matched. The CLI restored 123 layers and 52 grids, including the old
failure to emit clean JSON: 17,793 bytes preceded the payload. In an
isolated browser, seeds 1337, 7331 and 1337 reproduced the original
requests and all three 4,536-cell river grids.

This is caller equivalence for those cases, not byte reproducibility.
Of 960 outputs, 936 matched by path and content. Eleven chunks changed
names and 13 files changed at the same path. The only Studio differences
were two source maps. Other differences included generated import order,
JSON key order and a declaration union. Forty file modes changed from
`0600` to `0644`. This did not test a live install or restore an interrupted
write.

| Fault | What distinguished failure from recovery |
| --- | --- |
| Disconnect the Tuner resource policy check. | Nx still passed. The independent comparison lost exactly two applications; the provider retained both of its own. Restore the edge and all four return. |
| Put an invalid Studio attribution example in TSX after a warm hit. | Only the attribution rule failed, on the new line. Removing the example restored the passing cache entry. |
| Change only the nested socket or capture provider. | The old keys returned stale JavaScript twice. With explicit workspace-root provider inputs, only the edited resource rebuilt. Its bytes matched a fresh compile. Restoring the source returned the original cached bytes. |

### Node 26 replacement

**Comparison at `cd7142e71`.** The seven-project Controller,
Play and CLI check passed 270 tasks (188 cached) and 2,604 tests. The
packaged CLI exercised the split-frame grid and shortcut parser. Across
the original 96 names, 47 were selected, 48 were gaps and `game:exec` was
retired. This is not evidence of live execution or complete parity.
Both full previews scheduled 47 of 48 known projects; `ds-sync-deps` is
the separate design converter. Check selected 374 tasks and 976 direct
dependencies; CI selected 381 and 982. Each selected 46 policy owners.
Compare the replacement on Node 26 against these identities, not against
the smaller shipping graph.

**Replacement graph at `d9347fa4e`.** The frozen install selected a
single physical copy of each Habitat package at 0.37.0 (two CLI and 14
SDK declarations), oclif Core 5.1.18, Effect 4.2.2 and TypeScript 6.0.3.
The temporary TypeScript override is gone. All 44 workspace locations
used Node 26.15.1 and Bun 1.5.0, including Node launched through Bun.
The task IDs, roots, owners and edges match both previews above. All
130 required targets were present with their owner edges, including the
CLI manifest and bin mode under build. The 34 selected blueprint files
were identical across the two SDKs. This compares the upgrade inputs;
it does not prove a successful build, CI run or product behavior.

**Repeat setup at `9ec8e35e7` ([CIV-81](https://linear.app/mateic/issue/CIV-81)).**
The checks-only generator preview proposed no actions. All 297 monitored
files matched, including the 187 release files. The retired Stop hook
stayed absent. In a separate manifest-only control, frozen installation
with scripts disabled accepted the original lock, rejected changing
only the CLI application's Habitat SDK declaration to 0.36.2, and
accepted the restored inputs. That control tests lock consistency,
not lifecycle scripts; it supplements the real frozen install.

**Integrated checks at `66a679b30` ([CIV-82](https://linear.app/mateic/issue/CIV-82)).**
The replacement passed placement and the ordinary pre-push hook (374 tasks,
278 cached). The protected local CI caller compared the candidate with an
independently retained policy before invoking Habitat with Nx caching off.
All 381 tasks are accounted for: 322 executed targets and 59 `nx:noop`
groups. Both graphs selected the same 46 owners and all 158 expected
policy applications evaluated and passed. The test runners reported
3,898 passes across 42 targets. Two further daemon targets exercised Controller
coordination and Save recovery against fixtures. Neither ran the game.

The first three controls ran on `cf18075aa`, before the CLI and Studio
test repairs. Only the last row describes the rerun at `66a679b30`.

| Control | Result |
| --- | --- |
| Restore the pre-correction Swooper selector approval. | The caller refused it before scheduling. The reviewed correction changes one owner, preserving the other 45. |
| Remove just the adapter check's edge to its test. | All 63 tests still passed. The filtered verifier reported 299, 300 and 299 omissions before, during and after the change. Only the missing test edge differed. The complete run above is the positive control. |
| Export a game-only import from the SDK. | The warmed affected check failed the SDK neutrality rule. Restoring the source recovered the passing cache entry. |
| Check Studio persistence before and after reroll. | The jsdom store held map seed 123, then 456. Game seed 789 was unchanged. All 365 Studio tests passed without the missing-storage warning. |

### Shared offline workflow at `9ec8e35e7`

The browser worker at `66a679b30` was free of test recording code, but
the emitted CLI still loaded it through the adapter root. At `c7aafa06b`
the simulation and the recorder became separate imports. The follow-up
checks each excluded export independently. A cold trace of the real Bun
CLI dump and a separate import of the root each found 19 recording call
sites before and zero after. Only `@civ7/adapter/testing` loaded all 19
and exercised recording and reset. These are reachable sites, not counts
of calls made during a preview.

Reintroducing all four test-only exports at the root in memory made
TypeScript report four unused expected errors. The unchanged public
declarations produced none before or after. This checks the public
type surface independently of the executable import trace.

With Node 26.15.1 and Bun 1.5.0, placement was clean. The hook and
protected local CI retained the 374- and 381-task graphs above, all 130
required targets and their edges, and the same 158 policy applications.
Uncached CI reported 3,900 passing tests across 42 targets, plus the
two daemon checks. The Studio browser and shared-operation checks ran
again against the same 187 release files. Nx replaced some outputs with
identical bytes. Neither the file set nor its content changed.

| Consumer check ([CIV-83](https://linear.app/mateic/issue/CIV-83)) | Observed result |
| --- | --- |
| Run shipping, replacement, then shipping again under the same toolchain. | The CLI restored all 123 layer entries and 52 ordered grid digests. Studio restored its served assets, inputs and preview grid. The replacement CLI emitted clean JSON and rejected an out-of-range signed seed. |
| Compare CLI output with the built worker for Tiny Earthlike, map seed 1780185340, game seed 1780185341. Change river density from normal to dense and back. | All six 60 by 38 byte grids matched between consumers. River class changed in 89 cells and the projected river mask in 37. Both returned to the original bytes. This shows offline agreement, not engine fidelity or navigability. |
| Hold the fixture installer during a named Studio Save. | The CLI observed the same operation across restart and could not start autoplay while Save held the installer. After release, the shared check completed one Start and Stop. No live profile was used. |
| Edit Earthlike's mantle plate count from 28 to 29 in an isolated browser. Save as River Trial with the ordinary daemon producer and a disposable Mods directory. | Studio and `game operations current --json` reported the same single completed create. All nine staged files matched the installed files. The XML named River Trial and the bundle contained the edited draft. All 187 release files and seven original catalog inputs matched after cleanup. No Tuner connection was made. |

**Read-only comparison.** Both shipping runs accepted the two playable
hashes, treated shell as not ready, and returned `CIV7_STATUS_UNAVAILABLE`
on malformed input. On the replacement, a guest was refused before
Tuner connected. The installed client saw two different document boots
at turn 41 on one socket. Two bad samples cleared the target, turn and
autoplay flags; the next valid sample restored the second boot. After
the last reader left, the running daemon made no more calls over
2,603 ms (one poll interval is 2,000 ms). It released the socket once.
No setter ran. These fixtures establish reader behavior, not game
identity, launch provenance or a right to act.

**Studio at `c4300a35e`.** An independent browser run on the built app
observed a document change at turn 41. The Game bar announced a different
view without inventing a seed. A failed read withdrew Start, and recovery
on the same document did not restore it. After disconnect, the count
stayed at 15 calls over 2,749 ms. The socket was released once. No setter
ran. Separate React tests reproduced two failures when loss and recovery
arrived in a single render: an existing offer survived and a late answer
could restore one. Both now require a new review. The 375 Studio tests
passed. These checks use a fixture, not the game.

The consumer switch restored the earlier applications under the new pins.
It did not roll back a live installation or authorize a release. For
the remaining command differences see the
[CLI comparison](habitat-migration-design.md#cli-comparison).

### Native runtime checkpoint

**Local integration evidence, not a live release.**
Compare with `6be443f0f`, the managed Tuner baseline. The epoch guard
(`5763f5c0b`), official game UI projection (`99a36d2c1`), headless maps
(`7d63454d3`) and shared installation ownership (`d506c2112`) precede
the coupled application replacement (`8e9b28e78`). Keep the old tree
for comparison, not as a second runtime. Read each result at its stated
revision. Older green graphs do not qualify their successors.

| Proof | Limit |
| --- | --- |
| A built Studio submitted Save through the Local API. The managed CLI saw the same operation and could not start autoplay while the installer was held. | Disposable catalog and records, fixture installer. No deployment or game connection. |
| The rebuilt daemon passed `test:runtime` and the emitted Controller passed `test:controller` through the socket provider. A replaced boot received no mutation; a lost reply did not cause replay after restart. | Loopback peer and simulated game globals, not installed-game or embedded-V8 evidence. |
| At `b73621679` the CLI lost a successful HTTP Start reply. After daemon restart, the receipt read made no game connection. Even after the turn ended, a fresh UUID and then a spent review could not start again. Only an explicit new decision succeeded. | The controller ran with synthetic globals. The test proves dispatch counts, not native game timing. |
| In the same run the observer lost its action panel and local player assignment. Stop returned control to the original player. Two subscribers shared one read per interval. One left without stopping the other. | A replaced document refused the stale Game bar target before any setter or review change. A boot does not identify a save. |
| Both Run payloads must independently match the five admitted identity fields. | Matching seeds, dimensions and script can describe an unrelated reload. Without launch attribution, refuse Run before writing. No ordinary end-turn or Explore fallback. |
| The frozen install resolves one Effect version (4.2.2). The separate workbench lock has no Effect dependency. | The discovery override was needed before the 0.37.0 compiler peer. Do not restore it on 0.37.0. |
| The pre-integration Swooper suite passed 1,404 tests. At `ff650cea6` changing only native elevation to simulated invalidated the exact planner claim. Unbinding the logging sink preserved the nonzero river mismatch metric. | This checks evidence classification, not native accuracy or the suitability of a river density. |

At `6abd7308b` the signed [0.36.1 pair](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52200463332)
replaced only the CLI and SDK pins and their lock entries. The check graph
had 373 tasks and 970 direct dependencies. CI had 380 and 976. Both reached
46 owners and all 129 then-required targets. These are graph observations,
not a successful run. Use `RAYON_NUM_THREADS=1` alongside `NX_PARALLEL=1`
when memory is constrained: Nx can evaluate runtime inputs concurrently
before scheduling a single task.

At `eea1e86b0` the Controller link, Play, daemon and CLI passed 141 tests
plus the managed Controller scenario. Independent callers retained reads
but no turn or autoplay sends. An inactive document and a truncated reply
cleared the target. Another document at the same turn on the same socket
could not spend the old decision. The emitted CLI refused priorities for
an unassigned player, without making a deeper gameplay call.

The 130th requirement covers the Controller link's test diagnostics.
A dropped Effect passed ordinary TypeScript and failed the Effect checker.
At this same revision all twelve CLI and topic source/test configurations
still accepted that fault: selecting a target did not activate the plugin.
Do not qualify this revision from the four-project run.

At `ed6369185` the six CLI configurations inherit the Effect plugin for
source and tests. In all twelve, an injected floating Effect failed with
TS377001 and the same command passed after removal. All 27 selected
diagnostic configurations load the plugin. Nx built and checked the host
and five topics, including all twelve diagnostic targets, with 182 tests
passing. That does not yet establish the full workspace or rollback.

At `f34ffd898` the five managed CLI topics select 46 of 96 previous command
names and add `game:operations:current`. `apps/cli/test/pre-migration.json`
records 49 gaps and one retirement (`game:exec`). Selection does not imply
parity. For example, `game:map:visibility` counts states for a bounded
rectangle for the local player. It cannot select another viewer, return a
grid, Explore or Reveal. Count the previous commands by `state` and check
each selected command's remaining scope against the packaged CLI.

The runtime comparison uses the versions in `.nvmrc` and `.bun-version`
for both the parent process and its children. At `b8e7731e8` these are
Node 24.24.0 and Bun 1.5.0. The published Habitat 0.36.1 CLI and SDK require
`^24.18.1`. A newer Node running a subset of tests does not qualify that pair.
Check the SDK publisher with no global Nx on PATH. Use the local launcher
with `--version`, never the publish target, for that check.

**Runtime baseline and migration candidate.** At `97dae614a`, main uses
Node 24.24.0 and Bun 1.5.0 for development, hooks and CI. Its local CI ran
237 tasks across 38 projects (164 cached). That qualifies the runtime
change on main, not the migrated product graph. The CLI and SDK in the
[0.36.2 release](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52227032114)
still require Node `^24.18.1`. Run the shell that launches Git and Graphite
with those project versions too. A Bun shim alone does not select Node.

**Shipping comparison at `969cce08d`.** The five merged trees
([#2386](https://github.com/mateicanavra/civ7-modding-tools/pull/2386)
through [#2390](https://github.com/mateicanavra/civ7-modding-tools/pull/2390))
match the tested stack at every step. The tip uses native Nx 24.2.1,
Bun 1.5.0 and Node 24.24.0. It removes private pins and cross-runner Nx
caches. The Studio attribution rule now covers TS and TSX; the stage rule
covers nested definitions without scanning their helpers. The pre-push
check ran 190 tasks. Local CI ran 237 tasks (155 cached) with 4,582 test
passes and 106 distinct policy applications across 16 owners. Use the
same owner, instance, rule, runner, lane and lock tuples for the Node 26
comparison; do not compare only the counts. This is the shipping
toolchain baseline, not a verdict on product placement or hosted CI.

Platform compared `bun run ci --graph=stdout` on `f37126053` and
`fa8935c08` (0.36.2). Both graphs contained the same 381 tasks and 982
direct dependencies, reaching all 46 owners and 130 required tasks.
The preview started 45 Bun processes to collect subject inputs before
the upgrade and none after it. One pair took 168.91 s and 23.44 s;
cache state may differ. Only `civ7-adapter:check:policy` ran uncached
in this comparison. A graph preview does not run CI.

**Integrated candidate at `f34ffd898`.** Node 24.24.0, Bun 1.5.0, Nx 24.2.1
and Habitat 0.36.2 ran the ordinary check (374 tasks, 279 cached). Local CI
then ran without Nx cache against an independently retained copy of the
approved policy. All 47 projects passed. Both runs produced 46 owner reports
and 158 distinct evaluated, passing policy applications. The test runners
reported 3,860 passes; two additional daemon checks verified Save recovery
and Controller coordination. The CI build reproduced the CLI and five
topics, editor and worker, daemon and Controller artifacts used by the
browser checks byte for byte.

In isolated Chrome, `mapgen-studio:verify:browser` changed and restored a
Storybook control and the offline seed. A denser setting changed 89 river
class cells and 37 projected-mask cells; restoration reproduced both grids.
This tests sensitivity, not agreement with the game. `mapgen-studio:test:shared`
used the real CLI and Studio to confirm one named Save across daemon restart
and one autoplay Start/Stop. It used temporary staged content and a simulated
game endpoint. It does not prove the release producer, an installed mod,
live execution or rollback to `6be443f0f`.

**Save producer at the same revision.** The browser test uses staged
fixture bytes. A separate isolated run exercised the real producer.
It created River Trial from Earthlike with 29 plates instead of 28. The
saved source digest matched the manifest. The XML, text and JS bundle
identified the edited map. All nine installed files matched the staged
tree byte for byte. A competing installer was refused, a retired file
disappeared and the claim was reacquired and released. Rolling back the
draft removed its source. This was a temporary Mods directory, not a live
install or a rollback of the released application.

**Fault controls.** Disconnecting `civ7-adapter:test` from its owner's
check added exactly one missing-edge finding while the test still ran.
Repair removed that finding. Both two-project runs omitted 299 other tasks
and failed the full workspace verifier by design. The positive comparison
is the complete CI run above. In a warm cache an invalid TSX import outside
the map script failed both the focused rule and the mod owner check at the
injected source. Repair restored both passes.

Removing both the adapter contract check and its policy requirement
failed against the independent approval before scheduling. In the
same filtered graph it added one missing task to the 299 omissions.
A mirrored worker bundle containing a game-only global failed the actual
bundle verifier; the original and restored copies passed. This tests the
verifier, not cache invalidation. Breaking a `SPIKE.md` anchor failed the
unchanged pre-push hook on `civ7-workspace:verify:mapgen-docs` alone.
Restoring the document passed all 374 tasks (293 cached) with the adapter
contract present again. No push was needed.

**Offline rollback ([CIV-83](https://linear.app/mateic/issue/CIV-83)).**
The comparison used the independently built baseline (`6be443f0f`),
candidate (`f34ffd898`) and preserved baseline again, holding Node
24.24.0 and Bun 1.5.0 constant. Use one new browser profile and one
origin, but refuse the other build's editor and worker, and deny RPC.
Each editor saw the previous seed. Generating at 1337, 7331 and 1337
produced 166, 271 and 166 nonzero river cells. Restoring the baseline
restored the inputs, assets and all 4,536 river classes exactly.

With the same Earthlike fixture, the three CLI dumps each reported 123
foundation layers and the same digest across 52 grids. Invalid seeds
exited 2 without producing a tree. The first and last builds and help
matched. Both baseline runs wrote the same 17,793 bytes of diagnostics
before the final JSON line. Only the candidate returned one JSON value
on stdout. Keep that stricter check on the replacement.

These are offline consumer checks on rebuilt sources. They do not prove
historical binary compatibility, live-game fidelity, persistent data
rollback, deployment, or a later toolchain. This is historical evidence,
not a requirement to rehearse release rollback.

**What to repeat.** Run the normal check and CI graphs at the same revision,
compare required owners and edges, disconnect and repair a required dependency,
and rerun both browser checks. Use the package's Storybook and its real app
consumer. The repository design converter is separate from the installed
guide ([HAB-245](https://linear.app/mateic/issue/HAB-245)). A focused test
or a green historical snapshot cannot substitute for those checks.

**0.36.0 from `e5ef9d8c2`.** The registry archives for both packages
matched the SHA-256 and SHA-512 values and provenance for
[publication 52166696871](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52166696871)
at `cb422057f`. `NX_USE_LOCAL=true bunx nx migrate @habitat-ai/cli@0.36.0`
changed the root pin without a migration script. The stale lock failed
frozen install. Rebuild the lock and install frozen. Restoring the parent
pin and lock restored 0.35.0. Repeating produced the identical candidate
bytes. The only dependency changes are the CLI and its transitive SDK.

At `cb93c27fa`, check retained 310 tasks and 745 direct edges. CI retained
325 and 761. Both passed across 41 projects with 32 owner reports and all
112 expected policy applications evaluated and passing. The offline catalog
(26), Studio browser check, river replay and existing command inventory
(96 commands, 122 identities) matched the parent. See [managed CLI
qualification](#managed-cli-qualification) for the separate 0.36 host trial.
The native check still failed all 19 known placements: 11 projects and
eight public exports. No initialization, discovery change or CI cutover.

**0.35.0 from `3010352c4`.** The published CLI and transitive SDK
archives matched their registry integrity and the provenance subjects
at tag commit `0e5a4dd70`. Running
`NX_USE_LOCAL=true bunx nx migrate @habitat-ai/cli@0.35.0` updated
only the CLI pin. No migration script followed. Bun changed the pin
and the two package records in the lock. A mismatched manifest failed
frozen install. Regenerating the parent lock and reinstalling restored
the 0.34.0 parser failures. Repeating with the new pin restored the
candidate lock byte for byte and cleared those failures.

At `1b10d75ae`, check covered 302 tasks and 729 edges. Local CI covered
318 and 746. Neither graph changed. All 29 owner reports covered 109
expected policy applications. The CLI, offline catalog, browser check
and river replay matched the parent. The separate placement check
still rejected the same 37 entries. See [managed CLI qualification](#managed-cli-qualification).

**0.34.0 from `c547a6e9a`.** Habitat confirmed matching registry archives
and provenance for both packages. The [Linux install](https://github.com/rawr-ai/rawr-hq-template/actions/runs/52129817075/job/161202387048)
passed at `2d36b5861`. On Node 24.19.0, Bun 1.5.0 and Nx 24.2.1,
`NX_USE_LOCAL=true bunx nx migrate @habitat-ai/cli@0.34.0` changed
only the root CLI pin. No migration file followed. Regenerate the lock
with `bun install --lockfile-only --ignore-scripts`, review the CLI and
transitive SDK resolutions, then run `bun install --frozen-lockfile`.
To roll back, restore the pin, lock and authority links from `c547a6e9a`
and reinstall frozen. No application dependency changed. Both policy
reviews reported current selections.

**Clean checkout and rollback.** In a detached clone of `24e995e6f`,
the installed pair resolved inside the checkout. Use a normal resource
submodule: a nested clone with a `.git/` directory contaminated the
snapshot. After `git submodule absorbgitdirs`, all 965 resource modules
matched. Applying `init --checks-only` changed only the root check
command. A second preview was empty. The resulting pre-push hook
invocation refused placement; restoring the original command passed
all 300 tasks without pushing. The initializer change was not adopted.
A mismatched CLI pin failed frozen install. Checking out `c547a6e9a`
and reinstalling frozen resolved both packages at 0.33.0. Repeating
at `24e995e6f` restored 0.34.0. Each reported the same 38 findings.

**Private sources.** On 0.33.0 all three modules of a disposable
nested app were unowned. On 0.34.0 placement reported exactly one
`privateSources` row for the Nx application, including a literal
`$id` route, an imported helper and a declaration. It excluded the CSS.
An unlisted module, a missing declaration and a package export each
failed placement separately. Restoring the inputs recovered the exact
row. A scoped structure check alone missed both membership errors.
No Civ project switched ownership.

**Enforcement.** Ordinary check (300 tasks, 726 edges) and local CI
(316 tasks, 743 edges) passed. Both retained every task and dependency,
and all 28 reports covered the same 107 evaluated policy applications.
Removing the direct edge to `civ7-mod-install:check:test` left the test
running transitively. `bun run check:habitat` demanded the missing edge.
After repair only `habitat:check` failed, on the same 38 findings by
path, code and message. Its [executor](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.34.0/apps/habitat/src/executors/verify-checks.ts)
skips workspace verification when Nx runs without the Habitat caller.
Finding the task in the graph is not proof that it enforced placement.

**Callers.** The CLI kept 122 identities, four sampled help outputs and
26 offline capabilities. Storybook restored the grid toggle. Studio
restored the seed and generated a 4,536-byte grid offline. The CLI and
Chrome worker reproduced the same river changes and recovery as the
parent. No game or deployment ran.

**0.33.0 from `ab705131d`.** On Node 24.19.0, Bun 1.5.0 and Nx 24.2.1,
`NX_USE_LOCAL=true bunx nx migrate @habitat-ai/cli@0.33.0` changed the
root CLI pin with no follow-up plan. Only the CLI and SDK resolutions
changed. Frozen install and policy review passed. To roll back, restore
the pin, lock and authority links from the parent and reinstall frozen.
That also removes the following protection.

In a disposable probe, an unused vendor file produced no finding.
Pointing a root export and a production re-export at vendor left the
0.32.0 inventory unchanged. On 0.33.0 the same links added two findings:
`authority-package-entry` and `authority-source-reference`. Both the
placement report and native verifier identified the callers and targets.
Removing just the references restored the same 48 findings by path,
code and message. This does not replace Civ's public entry checks.

Check (287 tasks, 690 edges) and local CI (314 tasks, 724 edges) passed
with unchanged graphs. Each evaluated all 106 expected policy applications
for 26 owners. Removing the direct `civ7-mod-format:check:test` dependency
failed native verification even though the task ran transitively.
After repair, only `habitat:check` failed, on the 48 known findings.

The offline CLI exposed 26 capabilities. Its 96 commands, nine aliases,
16 hidden aliases and oclif help account for 122 identities. Both launchers
agreed on help. Storybook restored the grid toggle and Studio restored
the seed and returned a 4,536-byte offline grid. CLI and Chrome worker
river layers matched across change and recovery. All 78 Core files,
eight release files, three four-file Studio requests and three offline
callback plans matched the stable baseline. No game or installation ran.

**0.32.0 from `67e0f66af`.** The [native Nx migration](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.32.0/apps/habitat/README.md#upgrade-the-cli-and-sdk)
changed the root CLI pin and scheduled no follow-up migration. Bun 1.5.0
resolved the CLI and its SDK to 0.32.0 on Node 24.19.0 and Nx 24.2.1.
The frozen install and policy review passed. Civ uses the pair for
workspace checks. No product host imports the SDK or constructs its web
request context. Do not infer product runtime compatibility from this result.

Both local graphs passed, unchanged: 265 tasks and 649 edges for check,
296 and 688 for CI. Each produced 22 reports with all 102 expected
applications. Removing the direct `studio-run-workspace:check:tools` edge
failed the native verifier even though typecheck still ran the task.
Restoring it left exactly the previous 49 placement findings. Do not
switch the CI entry point yet.

The offline catalog had 26 distinct entries. CLI and Chrome worker river
layers matched the baseline through a density change and recovery. All
three map callbacks ran 53 steps in the offline harness. Stagehand toggled
and restored a story control, edited and restored the app seed and received
a 4,536-byte preview grid. The Earthlike request, identity and non-script
outputs were identical. Six unchanged function declarations moved as
three Core sections in the bundled script. Restoring their order in memory
reproduced the old bytes. The [SDK entry fix](#reproducible-sdk-and-release-builds) below resolves this drift.

To roll back this isolated upgrade, restore the manifest, lockfile and
release links together from `67e0f66af`, install frozen and repeat the
checks above. Keep later unrelated changes. No listener or installed mod
was changed.

**0.31.0 from `4803d47ea`.** The [published pair](https://github.com/rawr-ai/rawr-hq-template/blob/06cf6432a2783ace1bd59da1872134a5e1f88220/apps/habitat/README.md#upgrade-the-cli-and-sdk)
resolved through the root CLI pin. Nx proposed no additional migration.
The frozen install passed. Node 24.19.0, Bun 1.5.0 and Nx 24.2.1 stayed fixed.
The checks-only generator made Habitat lint uncached. Biome 2.6.12
processed the same files as 2.5.15. Forty formatting-only edits preserved
their TypeScript syntax trees. We kept the React rule enabled, replaced nested
test components and gave four scalar readers descriptive names.

No tasks or dependency edges changed. Across 39 projects, `bun run check`
passed with 258 tasks and 633 edges, `bun run ci` with 294 and 680. Each
reused 195 cached results and reported all 99 expected policy applications
evaluated and passing across 20 owners.

Removing the direct `plugin-mods:test` dependency made the native verifier
report the missing task even though all 99 policy applications passed.
The first run also caught formatter drift. Restoring the original project
file and formatting those sources left only `habitat:check` failing, with
the same 1,418 placement findings as 0.30.0. The [package@2 contract](habitat-architecture.md#what-habitat-must-support)
opens a path for Standard; upgrading the CLI does not select it.

**0.30.0 on `733c70581`.** The [native Nx upgrade](https://github.com/rawr-ai/rawr-hq-template/blob/a661eecd6b501ee973cbca0f906ceac13c01ab40/apps/habitat/README.md#upgrade-the-cli-and-sdk)
produced no pending migration plan. A frozen install resolved the exact
pair. Bun 1.5.0 and Nx 24.2.1 stayed fixed. Policy review reported current
selections. Compared to 0.29.1, no task or dependency changed identity:
`check` passed with 252 tasks and 604 edges, `ci` with 293 and 673.
Each covered 39 projects, reused 190 cached results and evaluated all
112 expected policy applications for 20 owners.

Removing only `diagnostics:effect:test` from Studio's direct `check`
dependencies made `bun run check:habitat` report the missing scheduled
task even though every owner policy passed. Restoring the original
`project.json` byte for byte removed that error. The only failing task
was then `habitat:check`, for the [existing placement findings](#source-placement).

At `a7b280997`, `bun run check --parallel=6` passed for 37 projects
and 163 dependencies with zero cache hits. The log included all ten
Effect tasks. This is the ordinary workspace check, not a full CI rerun.

Compare task identities and their dependencies, not just totals. Capture
`bun run check --graph=check.json` and `bun run ci --graph=ci.json` into
ignored scratch space for each revision. The baseline had 190 tasks / 389
dependencies for check and 237 / 475 for CI. The candidate through Effect
has 200 / 439 and 247 / 525 respectively, with no prior task or edge removed.

Seven owners opt into `diagnostics:effect`: Tuner, window capture, both of
their providers, Control, Studio Server and Studio. The last three have
`diagnostics:effect:test` because their main configs omit tests. Protect
all ten dependencies independently when adopting the released Habitat
verifier. Prove the checks fail if the target and edge both disappear.

All ten ran uncached. A discarded Effect produced TS377001 at line 4,
column 3 through both the live LSP protocol and Tuner's ordinary Nx check.
Returning it cleared both. Use Effect 4 for future probes. The diagnostic
target follows the project, not a matrix of runtime versions.
Zed's TypeScript Language Server extension uses
`typescript-ls` as its server key, not its extension ID `tsgo`. Verified
the workspace Effect binary as the running Zed child; each new worktree
needs its own editor selection. Select the server by its registered name;
keep the Effect binary override workspace-local, not global.

**CLI (HAB-212).** Uncached Nx build, check and test for the host and
all five topics passed (220 tests). Across a fresh manifest build, all
96 canonical commands retained their owning topic, aliases and hidden
aliases. Fresh processes discovered the same 122 identities and returned
the same 26 entries from `bun apps/cli/bin/run.js game catalog --static --json`.
Run that command only after the game topic finishes rebuilding: a retained
manifest alone cannot prove that the referenced module loads.

## Product gate: climate controls verified locally

At `02ffdfc00` the uncached CI run failed only at `mapgen-studio:test`
(411 passed, one failed). The generated defaults were valid, but six
source-limited moisture inputs lacked inclusive authoring limits.

The [Hydrology authoring specification](../../../openspec/changes/hydrology-authoring-surface-alignment/specs/mapgen-normalization-workstreams/spec.md)
requires both limits for public numeric inputs. The uncapped precipitation
in the [quantity definition](../../system/libs/mapgen/reference/domains/HYDROLOGY.md)
is an output. It is not an exception for an input.

At `6bd5123c8`, the [selected model](../native-map-controls/climate-moisture-closure-design.md)
and shipped values are unchanged. The public schema admits wetness up to 2
before normalization. Wet, mix and dry compile to 2.3, 2 and 1.7 respectively;
2.01 is invalid even on dry. Studio checks both endpoints and values beyond
them for all six controls. A manufactured Huge grid checks the wet extreme
and zero supply and transport against an independent budget.

`bun run ci --parallel=6 --skip-nx-cache --outputStyle=static` passed build,
check, test and verify for 38 projects with 140 prerequisite tasks, including
all ten Effect diagnostics, 418 Studio tests and 1,406 Swooper tests. This
qualifies the local CLI 0.5.5 baseline, not hosted CI or live gameplay.

## Habitat 0.29.0

The toolchain stack upgrades the **workspace CLI and SDK**, not the
application runtimes. Node 24.19.0, Bun 1.5.0 and Nx 24.2.1 run the new
checks. From `6bd5123c8`, `nx migrate @habitat-ai/cli@0.29.0` changed the
root CLI pin. It resolves SDK 0.29.0 transitively. The generated migration
for exact 0.28.2 pins made no changes. Frozen install succeeded.
A separate rollback checkout at the baseline resolved the old catalog
under Node 22 with frozen install and lifecycle scripts disabled. This
tested toolchain recovery, not reversal of a game deployment.

```mermaid
flowchart TD
    Dep["Frozen install"] --> N["Ordinary Nx graph"]
    N --> Local["Product builds, tests and checks"]
    N --> Policy["Required owners and tasks"]
    Dep --> P["Production source placement"]
    Policy --> H["Full Habitat verification"]
    P --> H
    H --> Switch["CI switch"]
    Local --> Switch
    classDef blocked fill:#862f39,color:#fff,stroke:#fa808a
    classDef pending fill:#784b0c,color:#fff,stroke:#efbd51
    class P,H blocked
    class Switch pending
```

Compare task IDs and directed dependency pairs in the JSON graphs from
`bun run check --graph=<file>` and `bun run ci --graph=<file>`.

| Command | Tasks before / after | Edges before / after | Lost tasks / edges |
| --- | ---: | ---: | ---: |
| check | 200 / 247 | 439 / 578 | 0 / 0 |
| ci | 247 / 289 | 525 / 647 | 0 / 0 |

On the upgraded stack, `bun run ci --parallel=4 --skip-nx-cache --outputStyle=static`
passed for 39 projects, including 418 Studio, 1,407 Swooper and 371 map
release tests. CI contained all 247 ordinary check task definitions
unchanged and all 578 dependency edges. All ten Effect tasks ran. This
is the ordinary graph inside CI, not a separate verifier pass.

Compared each owner, instance, rule ID and lane with the resolved catalog:
16 owner reports, all 106 applications evaluated and passing, none missing
or extra. Nx flagged 13 tasks as flaky after the earlier failed run with
the disposable manifests present. The rerun used no cache.

The `.habitat/blueprints` tree is identical at `a1418d209` and `22d54ea60`
(tree `9245204cf`). It contributed 57 of the 96 local rules from 18 families,
including the definition, realization source and realization proof checks.
Passing the legacy checks does not admit a new family or a new root.

- The two removed resource registrations owned no overlay rules. Their
  providers still own their rules. Compare identity and subject: eight
  instances, ten shared applications and 96 local rules remain. New
  runner and provenance metadata do not indicate a new product owner.
- `scripts/habitat/required-policy.json` records 16 owners and 25 Civ
  requirements, including ten Effect checks. Removing both Studio's
  `diagnostics:effect:test` target and its dependency made the native
  verifier demand that exact task. Restoring both cleared that finding,
  not the separate placement failure.
- Test the boundary rule with a forbidden import, then change only its
  constraints against a warm cache. Both must fail. Restore both and
  require a pass. Also remove a required docs target and a UI distribution
  file separately: neither failure can be excused by a successful build.
- The Standard climate stage now compiles the dryness preset once, before
  step normalization. Keep the authored ceiling and resulting wetness
  distinct. Recheck both the stage output and the compiled recipe.

## Source placement

**Blocked: 19 findings at `cb93c27fa`.** Run `bun habitat resolve --json` for discovery, then
`bun habitat resolve --placement --json` for placement. All 19 fit in the unmodified CLI report.
At `0c5066ccb`, the first 100 were displayed and 1,318 more were counted in
`placementTruncation.omittedCount` ([HAB-214](https://linear.app/mateic/issue/HAB-214)).
Before the package move, compare full inventories by path, code and message.
An isolated diagnostic capture of the same evaluator's input to that
limit found 1,474 distinct issues at `22d54ea60`. Through `bd82aa94c`,
52 were removed and none added. All 100 issues displayed by the unmodified
CLI were present in that capture. These are findings, not project counts.
No installed package or enforcement rule was changed to accept them.

| Change | Remaining | Evidence |
| --- | ---: | --- |
| `98c9101e9` MapGen diagnostics, metrics and visualization | 1,469 | Three package owners, two entries; uncached checks, builds and 95 tests. Removing and restoring the visualization type proof failed and repaired its owner. |
| `f922fd754` Workspace tests and crust relief analysis | 1,461 | Two exact test inputs, six analysis tools. An unlisted sibling failed. The former no-op test now runs three resource tests. |
| `eac9cb05c` Historical references | 1,422 | Retired 33 superseded JavaScript files to Git history. The six compiler design examples remain in place as documentation; their code matches `a1418d209` byte for byte. |
| `bd82aa94c` Direct test dependencies | 1,422 | Native verification required three direct edges despite successful transitive execution. Adding the edges cleared all three errors. |
| `280d8edad` Catalog isolation on 0.29.1 | 1,421 | Two source adapters retired, one static registry added. The registry is authored Swooper code and remains in the inventory. |
| `81a57e609` Portable map files | 1,421 | A selected package owns the file envelope, not a recipe or an API. |
| `fcf5e6681` Run formats and `9695f4611` SDK | 1,424 | Three new portable exports on the existing unselected run workspace. The representative path changed; the number of unowned projects did not. |
| `a453ca42a` Live parity | 1,420 | The release app owns the game adapter and three tests; portable Swooper no longer imports live control. |
| `0c5066ccb` Mounted contract | 1,418 | Retired one standalone project and its barrel. No new placement findings. |
| `d48b01e8c` Swooper calculation | 97 | The new proof brought the old-root count to 1,419. Selecting Swooper cleared all 1,362 of its unowned sources and exposed 40 map policy references. |
| `fc5192739` Map policy | 55 | Removed 40 Swooper references, one package entry and one project finding. None added. |
| `283637d12` Core SDK | 54 | One project finding removed. No changes to public entry points. |
| `67e0f66af` Run evidence | 49 | One project and four public entry findings resolved. No new findings. |
| `430507bb4` Resource profile | 48 | Configuration is a selected calculation. The data topic still needs a plugin owner. |
| `73c40a9d0` XML graph | 48 | One more selected package. Other nested helpers still share the same reported path. |
| `dafd49c2e` Mod installation | 48 | Staging verification is selected. The shared host adapter still owns replacement. |
| `c9e11e5e6` Mod format | 48 | The release app chooses registrations. The selected renderer checks supplied paths and emits XML. |
| `ab705131d` Stable MapGen builds | 48 | Named SDK entries preserve map bytes across clean builds. |
| `0b69db399` Map release | 46 | One selected app replaces the nested root without changing the recipe. |
| `b634a4e52` CLI shell | 44 | A selected app owns both launchers. The five topics remain independent. |
| `768751d79` SDK playground | 43 | The example app verifies required inputs and the actual mod output. |
| `bdfd4db26` Direct Control | 38 | Removed five unused Play entry points, not the actions. |
| `27a29c287` Documentation authoring | 37 | The application owns the commands. The site keeps its existing root. |
| `3010352c4` Shared file mechanics | 37 | Verified [both public entries](#shared-file-mechanics). Git now represents the remaining nested helpers. |
| `24792759f` Shared Git operations | 37 | [Git owns the subtree mechanics](#shared-git-operations). Mod installation is the last nested owner. |
| `90b6bc6c9` Local mod installation | 36 | [Native hosts select the destination](#local-installation-paths). No nested package workspaces remain. |
| `fbabf0061` Dacia release | 19 | [Private selection and assembly](#dacia-release). No unowned sources remain. |

**Map package check at `9695f4611`.** That review names 20 owners and 30 required
targets. Discovery reports 12 instances, 14 shared applications and 98
local rules. All 112 applications matched and passed. The ordinary graph
has 257 tasks and 628 edges; CI contains all of them. CI passed across
40 projects (299 tasks, 703 edges, 66 cache hits). No tasks disappeared.
The eight removed check dependencies and ninth CI dependency all went
from the run workspace or release to Studio's old contract. Those consumers
no longer need the API. Three fixed seeds at zero and two relaxation steps
produced six identical mesh fingerprints before and after Swooper took
ownership of its Foundation seed label.

A browser-only TypeScript consumer of the map-file and launch/evidence
declarations passed without Node types. A browser build without tree shaking
accepted each of the three narrow entries and rejected the old package
root for crypto, filesystem and path imports. Move file effects out before
qualifying the package. Do not hide its exports to reduce the count.

**Earlier baseline.** At `bd82aa94c`, policy listed 19 owners and 29 required
targets. Discovery reported 11 instances, 13 shared applications and 98 local rules. Against
the upgrade baseline, check grew to 251 tasks / 585 edges and CI to
292 / 654. Neither lost a task or dependency. Every check task and edge
is in CI. The ordinary check launched at `eac9cb05c` passed for 39 projects
(165 of 251 tasks cached). All 111 applications matched by owner, instance,
rule and lane; all reported evaluated passes. After the direct-edge change
the three affected package checks and their 40 prerequisites passed.
The native verifier still exits 1: all 100 displayed diagnostics
match the placement inventory. It did not issue a success receipt.

**Public SDK check.** Use the operation case in
`packages/mapgen-core/test/semantics/recipe-execution.test.ts`. It uses only the public `@swooper/mapgen-core` and `/authoring` entry
points, TypeBox and the mock adapter. Keep the same schema and inputs.
Changing the strategy's normalization and then restoring it gave
`false → true → false` in both the compiled plan and synchronous run.
This exercised the built SDK without the release app, not the embedded
engine or the distribution of a changed recipe across hosts.

### Swooper calculation

At `886cfc77c`, behavior tests replaced a source-shape proxy for belt inputs
and Nx gained direct coverage for the map config package. `58ce34bfb`
separated the declaration compiler from the portable authoring export.
At `d48b01e8c`, frozen install, `bun run check` (260 tasks, 636 edges) and
`bun run ci` (294 tasks, 682 edges) passed across 39 projects. The move
lost no task or edge. Both runs reported 98 evaluated and passing checks
across 20 policy owners. Only `habitat:check` failed under
`bun run check:habitat`, matching all 97 placement findings.

[Standard is an authored calculation](habitat-architecture.md#map-authoring-contract).
`packages/swooper-physics/habitat.toml` selects `package@2` with the public
authoring and Standard proofs. The release app still owns the game entry.
The old root check bundled several responsibilities. Habitat now checks the
package shell and selected tests. Civ rules still check how domains, recipes
and maps are authored. Compare each rule's acquired files, not just the
number of passing rules.

- Project the former paths into the new root, including `src/authoring`,
  `src/tools` and `test/semantics/authoring.test.ts`. Across 57 retained
  applications, 54 sets matched exactly. Three gained the new Standard
  test. No existing subject disappeared from any retained rule.
- A missing selected semantics test failed resolution. A forbidden artifact
  declaration, a private cross-domain step import and a private sibling
  domain import from a test each failed the relevant check. Remove each
  violation and require the check to pass again.
- Browser-bundling the public authoring entry reached 1,735 modules without
  pulling in the Node-only declaration compiler. The CLI writes default
  diagnostics under `.civ7/outputs/mapgen/visualization`, outside the definition.

**Replay.** Use Earthlike with `MAPSIZE_TINY` (60 by 38), map seed
`1780185340`, game seed `1780185341`, players `0,1` and the original latitude
bounds. Change only `hydrology-hydrography.knobs.riverDensity` from
`normal` to `dense`, then restore it. Use the built assets. A test that
recompiles only the author's source cannot detect a stale host bundle.

| Consumer | Observed change and restoration |
| --- | --- |
| CLI diagnostic dump and built Studio worker in Chrome | Of 2,280 cells, 89 changed river class and 37 changed projected river mask. Both layers matched across hosts on all three runs. In zero-based order, class at 210 and mask at 331 each went 0, 1, 0. |
| Generated Earthlike release callback | Rebuild the embedded map for the changed input. Minor and major percentiles went from 0.74 and 0.95 to 0.67 and 0.91, then back. The basin model stayed fixed. |
| Three stock release maps | The generated callbacks retained all 53 steps, the plan fingerprint and the configuration revision of each pre-move build. |

Read `hydrology.hydrography.riverClass` and `map.rivers.projectedRiverMask`
from the CLI manifest and the worker's emitted layers. Compare plan
fingerprints **within** each host before and after the move. The CLI records
`configuration-api-unavailable` where the worker records `value-unavailable`.
Changing only that reason reproduces the other host's fingerprints. Do not
discard this difference to manufacture equality.

Ten generated definition outputs were byte-identical. Five of eight release
files were byte-identical. The three bundled scripts changed source paths
and chunk order. Each retained the same 52 normalized chunks and callback
results. Compare behavior as well as bundle contents.

The offline VM supplies simulated engine imports and stops at the release
execution boundary. It does not establish actual game execution, delivery,
or the synthetic river tie-break case.

### Official map facts

The [map policy library and its private generator](habitat-architecture.md#official-map-facts)
are separate `package@2` projects. The generator moved, not the reviewed
source or generated tables. The library still has no production workspace
dependencies. The lockfile changed paths, not versions. A frozen install
and uncached checks, builds and tests passed (78 policy, five generator).
All 13 library outputs matched the baseline byte for byte.

- With both policy and file-helper builds absent, the public Nx alias
  `civ7-map-policy:generated:check` succeeded. Changing reviewed river
  metadata without regenerating made the build reject stale
  `civ7-tables.gen.ts`. Restoring the source repaired the cold check.
- The exported-value rule acquired the same 634 files after path
  translation. A new undocumented export in the generator and an adapter
  import in the pure library each failed their own rule. Both passed
  after removal.
- Dropping the generator's direct test dependency failed native verification
  even though the library still ran that test. Restoring it cleared the
  diagnostic. The ordinary check (263 tasks, 643 edges) and local CI
  (295 tasks, 686 edges) lost no tasks or dependencies. Both evaluated
  all 100 policy applications across 21 owners. The separate native
  check reported exactly the 55 remaining placement findings.

### Core SDK distribution

At `283637d12`, `mapgen-core:check` ran uncached without a pre-existing
Core build. Nx built the SDK before the public recipe suite and its
typecheck. All 370 test identities and 15 compile-time cases remained.
They ran without preloading game globals. All 17 public JS and declaration
pairs resolved; Swooper saw the same 201 named exports across them.
The cold build matched 76 of 78 files byte for byte, and the local CI
build matched 74. The only differences were the order of import statements
in JS entry points. Their import sets, other statements, chunks and public
declarations matched.

A deliberately wrong but resolvable declaration for `./authoring` left
all four runtime cases green. The public typecheck rejected missing
`createRecipe` and `createStep` exports and passed after repair. The
runtime-neutrality rule separately rejected a concrete game adapter import
from a new source file. The CLI and built Studio worker replayed both
river grids and recovered the baseline. All three release callbacks
matched the [offline replay](#swooper-calculation).

The frozen install, ordinary check (264 tasks, 646 edges) and local CI
(295 tasks, 685 edges) passed. Removing the preload retired five direct
Core-to-policy edges in check and six in CI. Every previous dependency
remained reachable through the graph; the adapter still needs policy.
All 101 applications passed across 21 owners in both runs. Native
verification reported exactly the 54 remaining placement findings.

### Run evidence

At `67e0f66af`, `@civ7/studio-run-workspace` owns the portable file format,
not a directory. All four public entries bundled for the browser without
Node or externals. Strict consumer compilation passed without Node types.
See the [host and generator handoff](habitat-architecture.md#run-in-game-delivery).

The Studio host wrote an Earthlike request to scratch storage. The real
`swooper-physics-mod:gen:run-manifest` target read that path and generated
the mod offline. The request identity, digest, manifest and three non-script
outputs matched the prior build. The remaining file, `maps/studio-run.js`,
differed only in the order of one Core bundle section. With the same Core
build as the baseline, all five files matched byte for byte. This verifies
generation, not installation or activation in the game.

Host tests cover cancellation, exclusive creation, mutation of a pending
input and drift before and after generation. The generator rejects a linked
manifest and validates the request and Standard inputs independently.
No changed request may reach installation.

The frozen install and both ordinary graphs passed. Check reached 265 tasks
and 649 edges; CI reached 296 and 688. Neither lost a task or edge. All 22
owners produced reports and all 102 expected evaluations passed. Removing
the direct `check:tools` dependency still ran that task transitively, but
Habitat correctly rejected the missing edge. After repair only the 49
placement findings remained.

### Resource profiles and archive provenance

At `430507bb4`, the data topic (`docs/system/cli/configuration.md`) reads one
configuration per command. `@civ7/config` validates supplied JSONC and
resolves a profile without reading the filesystem, process or environment.
The CLI resolves paths; the archive helper receives only the chosen inputs.
Previously, replacing profile A with B after the first read produced
B's archive with A's files. The same change now produces A's archive and
contents from a single read.

Default extraction writes to `.civ7/outputs/extracted`. Graph queries
still read the official snapshot unless directed to a custom dataset.
Only the [materializer](../../process/resources-submodule.md) may refresh
the snapshot. The built CLI exercised ZIP filters, custom paths with spaces,
extraction, crawl and render on synthetic data. Invalid input wrote nothing.
The snapshot receipt survived attempts to write over or inside a configured
submodule before and after initialization.

The four affected projects passed 64 tests. Ordinary check (269 tasks,
655 edges) and local CI (297 tasks, 689 edges) retained all prior tasks.
The removed edges followed the two imports dropped by the archive and
documentation helpers. Both runs evaluated 103 of 103 expected policy
applications across 23 owners. Removing the direct `civ7-config:check:test`
dependency failed verification even with the test reachable transitively.
Restoring it left only the 48 placement findings in this inventory.

### Local Git links

At `dae0e3a2e`, both Git link families and the `link` aliases manage only
Civ's repository-local URL, branch and remote name. A saved link can
exist before import, and the same Git configuration serves more than
one worktree. It cannot establish ownership of a directory. The former
`--deleteLocal` flag could remove an unrelated tree even for an unknown
slug. Both commands now reject that flag before reading or editing links.
See `docs/system/cli/OPERATIONS.md` on that branch.

A built CLI running from a subdirectory rejected nine deletion requests
and preserved all twelve root and nested marker files. Git traced only
config operations. Tests also cover partial and duplicate keys, dotted
case-sensitive slugs, URLs containing `=`, unrelated settings, conflicting
selectors, ambiguous URLs and a held lock. An update error is visible;
removal of several keys is not atomic.

The shared list command now supplies the native JSON option when
parsing. Verbose JSON contains one array and no command logs. Repeating
the [managed CLI comparison](#managed-cli-qualification) now matched all
384 parser cases and 142 help views. The two public command families
and all aliases still resolve. Check, local CI, the browser, offline catalog
and river replay passed. All 109 policy applications ran. The same 37
placement findings remain. No GitHub or remote Git operations ran.

At `879cbd6ba`, both command families also start with a real saved link.
From a nested directory, removal and clearing reject `--deleteLocal` and
leave the link intact. The ordinary commands remove the link but preserve
a tracked file at the root and ignored work under the launch path. Altering
either file in the fixture failed that test. The restored suite passed
all 33 Git and mod command tests with transports disabled.

### Shared Git operations

The Git topic decides which branch to publish and whether to request a
trunk update. `packages/plugin-git` owns local link records, remote
inspection and Git subtree operations. Its public entry does not expose
a shell command runner, a generic config writer or GitHub automation.
Neither a stored flag nor a trunk name requests a second write.

Before `815d4c3a9`, the helper checked a remote ref and then pushed the
name of a **local** branch. It could publish the wrong commit or silently
skip a rejected update. A failed promotion could also launch GitHub
automation. The replacement computes the subtree split once and passes
its full commit ID to each non-forced push. The CLI reports partial
success if trunk cannot be updated. A successful first push is not
rolled back. Check the resulting remote refs before retrying.

At `24792759f`, setup writes each single-valued link key with
`--replace-all`, saving the URL last. Read the link once per operation.
Check the admitted URL against Git's current fetch and push destinations
before fetching and before each write. These checks detect a redirect;
they are not a lock on the repository configuration. Do not concurrently
reconfigure the same remote while publishing.

The installed CLI topic resolved both package formats and their 15 named
exports without starting a process. TypeScript rejected attempts to
remove source or opt into a promotion through the package. Git's real
split in an isolated checkout differed from the same-named local branch.
Intercepted transports recorded only the requested ref updates, with
the same split ID. Redirects before fetch, after split and after the
first update stopped the next write. A duplicate branch key and a held
config lock exercised both replacement and failure. No real fetch,
push, PR or merge ran.

All 14 package tests and 30 topic tests passed. Disconnecting the
contract check removed it from Nx's plan. Habitat then named that
missing task. Restoring it left only the 37 known placement findings.
Ordinary check (304 tasks, 732 edges) and local CI (320, 749) added the
policy and contract tasks without losing any dependency. Both evaluated
all 110 applications for 30 owners. The CLI and aliases, 384 parser
cases, 142 help views, catalog, Studio browser and river replay passed.

### Shared file mechanics

At `71c876323`, extraction and preview staging preserve the original
directory until they verify the input still resolves and publish the
replacement. A ZIP outside the destination can depend on a link inside
it. In that case the built CLI previously returned an error **after**
replacing the working files. With three such paths it now reports the
conflict and preserves both the prior files and access to the ZIP.
An independent input still extracts. The same check protects preview
directory staging. A competing writer during recovery keeps its files;
the error identifies the backup. These are local replacement guarantees,
not crash recovery or an authorization mechanism.

At `3010352c4`, `packages/plugin-files` selects Habitat `package@2`.
The Civ `kind:plugin` boundary still excludes this Node helper from
the engine. All eight consumers resolved the new root after a frozen
install. Both entry points retained identical ESM, CommonJS and type
outputs. All eight exercised both entries with ESM, CommonJS and Bun source.
In all 24 runs the file plan detected missing output, accepted matching
files and caught content drift. The public contract check rejected a valid
but incorrect declaration for `./generated-file-plan` and passed after
repair.

All 42 file tests passed. Removing `plugin-files:check:contract` from
`check` failed native verification. Restoring the edge put the declaration
build and contract back in order. Ordinary check covered 302 tasks and
729 dependencies; local CI covered 318 and 746. All 29 owners reported
all 109 policy applications. No previous dependency disappeared.
The CLI, browser, offline catalog and river replay matched the parent.

**37 findings remain.** The native verifier reports one project for
`packages/plugins`. Its example changed from `plugin-files` to
`plugin-git`. The other 36 entries did not change.

### Ordered XML and graph output

At `73c40a9d0`, `@civ7/xml-graph` selects `package@2` while keeping the
`plugin-graph` Nx identity. The CLI supplies ordered XML and file links.
The package does not search directories, use the working directory or
write output. Empty and scalar layout rows are not data records. A failed
read aborts before writing a partial graph. See `docs/system/cli/xml-graph.md`
in the implementation worktree.

In the built CLI, remove, restore and remove a trait in separate layers.
The three runs returned 1, 2 and 1 nodes and 0, 1 and 0 edges. After
normalizing only the scratch root, the JSON, DOT, SVG, HTML and source
manifests matched the earlier CLI. Slice preserved the contributing XML
bytes, including a single-file root that previously copied nothing.
An isolated browser ran the public ESM calculation without a network
request and agreed with Node's CommonJS result. All six layout engines
produced identical SVG for the comparison graph with the dedicated
Graphviz dependency.

Uncached package and CLI checks covered eight graph and sixteen data
tests. Ordinary check (271 tasks, 658 edges) and local CI (298 tasks,
692 edges) lost no tasks or edges. Both evaluated 104 of 104 policy
applications across 24 owners. Disconnecting `plugin-graph:check:test`
still ran the task via typecheck, but `bun run check:habitat` rejected
the missing direct edge. After restoration only placement failed.
The 48 findings did not change: the nested helpers share one reported path.

### Verify the whole mod before replacement

At `dafd49c2e`, the new `@civ7/mod-install` owner selects `package@2`.
It compares a supplied set of relative paths and SHA-256 digests. Its
public type describes verified staging, not an installed location.
The transitional installer takes the caller's evidence or reads the
source before copying. It checks the final staging tree, then checks
that the old target directory still has the same identity before moving it.
See `docs/system/cli/OPERATIONS.md#mod-replacement` in the implementation.

**Regression.** Run the real copy and keep its success summary. Change a
file, add one, remove one or link it to the source after copying. Repeat
with and without a supplied snapshot. Before this change all eight faults
replaced the last good mod. Afterward all eight fail before promotion;
both unmodified controls install. The expanded suite also covers hard
links, linked directories, destination changes, nested destinations,
restoration failure and a competing install. It does not prove crash
atomicity, writer exclusion or game activation.

**Consumers.** The built CLI copied binary bytes through paths with
spaces under a synthetic home and refused a linked input. The stable
Swooper adapter passed both replacement tests. All ten Studio snapshot
cases passed, including a change after promotion.

**Gates.** Ordinary check (279 tasks, 673 edges) and local CI (306 tasks,
707 edges) added eight tasks and 15 edges each, losing none. Both
evaluated 105 of 105 applications across 25 selected owners.
The test typecheck still ran via `typecheck` with its direct dependency
removed. Habitat required `civ7-mod-install:check:test` to be restored.
After repair the native verifier reported only the same 48 placement
findings. Knip also recognizes the independently compiled contract.

**Where to install (`8b02e378f`).** A missing profile used to select a
relative path. In a temporary working directory, listing found a decoy
and deployment replaced its previous contents. With the new local mod
adapter, the same release call refused an absent and a seeded destination.
The first stayed absent, the second untouched. Explicit destinations
worked without a profile. Eight built CLI invocations covered the
rejected relative profile, relative and absolute overrides and a valid
macOS default. Windows and Linux paths were simulated. Studio refused
Run in Game before installation. These checks do not exclude earlier
reads of the staged files or scripting log.

The CLI, Studio and release checks passed. Check and local CI retained
the tasks, edges and 107 evaluations of `24e995e6f`; the native gate
reported only its 38 placement findings. The offline catalog, command
identities and sampled help matched. Storybook, Studio and the river
replay passed. No real profile or game was used.

### Local installation paths

CLI commands, the map release adapter and Studio's temporary run select
a destination before calling the shared installer. An explicit directory
does not require a user profile. The package can compute a default from
supplied platform and profile values; it cannot select a destination on
an omitted argument. Stable Studio Save still delegates to the release
adapter. It does not repeat profile discovery in the browser or parent.

A staging receipt proves the bytes, not where the installer published
them. Verify the visible destination still points at the same directory
and that moving the previous install has not hidden the input before
promoting the staged files. These checks do not serialize competing writers,
ensure a live activation or authorize a later rollback.

At `1eb4671dc`, listing and deployment agree on the physical
destination. Previously, a link followed by `..` let the two commands use
different directories. Either command now rejects that ambiguous path.
The CLI keeps the original input spelling until filesystem lookup. Six
installer failures and a CLI failure reproduced before the fix. No test
used an installed profile.

The move to `packages/plugin-mods` closed the last nested workspace. The
only lockfile changes were the two workspace paths. Both source rules
cover the new root. The direct-control rule checks nested package scripts
as well as direct children. The delivered packages now restore from a
frozen install with no old bundles or dependency links.

All three consumers resolved the same installed package. Both module
formats install in a disposable directory, reject omitted destinations
and leave the profile untouched. Nine CLI runs exercised defaults, a
missing profile, a relative override containing a space, a linked input,
an ambiguous destination and preservation of a neighboring mod.


At `90b6bc6c9`, all 50 installer tests, 31 CLI topic tests, 472 Studio
tests and 390 release tests passed. Removing the direct contract check
made Habitat identify the missing task. After repair, only the 36
placement findings remained. No existing task or edge disappeared. Check
(306 tasks, 735 edges) and local CI (322, 752) each passed all 111
policy applications across 31 owners. The browser checks, river replay,
26 catalog entries, 122 command identities and 384 parser cases matched.
These tests used synthetic profiles, not the game or a live installation.

### Mod manifest and localization

At `c9e11e5e6`, `@civ7/mod-format` selects `package@2`. The app chooses
loader actions and their order. The renderer checks exact supplied paths,
including binary assets, before writing XML to a string. The installer
shares that path check. The package does not read a directory, select
dependencies or interpret a successful copy as a successful installation.

**Product check.** A second XML reader compares the ordered registrations
with the expected scope, action and item for each catalog script, hazard
and text file. Omitting both the hazard file and its registration still
produced valid XML, but failed this check. Moving the game registrations to
the shell also failed. Restoring each change passed. A synthetic non-map
case exercises an age criterion, an imported image and localization used
by both scopes. This does not select or repair Dacia's unlocks.

**Byte check.** With the same compiled dependencies, run the previous and
current release planners with the real map compiler. Compare each relative
path and SHA-256 digest with the built eight-file release. For each of the
three built-in maps, write a request manifest in a disposable directory,
invoke the run generator and compare its four files with the previous plan.
All 20 files matched. Earlier cached bundles had three Core sections in a
different order on all maps. Reordering those sections alone reproduced
the new bytes. The following build change addresses this independently of the renderer.

**Gates.** The 26 plan, request and installation tests and ten Studio
snapshot tests passed. The CLI preserved binary input, and the installer
rejected all eight damaged copies. Each ordinary graph added eight tasks
and 17 edges without losing any. Check has 287 tasks and 690 edges; local
CI has 314 and 724. Both evaluated 106 applications across 26 owners.
Native verification returned only the same 48 placement findings.

**Dependency identity and order.** At `97fd66c09` the Run manifest
names exactly the stable manifest's Mod ID and Properties/Name. The
renderer refuses blank IDs, blank titles and self-dependencies. Reversing
the payload inventory preserved the authored order of two dependencies
and two database items. This is not an assertion about load order across
independent action groups. The Playground now checks both icon actions
in the shell and game, including Antiquity activation for the unit.

Dropping a shell icon registration, sorting items and substituting a wrong
dependency title each failed its intended check. Restoration passed all
seven format, three Playground and 393 release app tests. Check and local
CI kept the same tasks and dependencies as `f03acfe8e` and evaluated all
111 applications across 31 owners. Studio browser, river replay, CLI and
offline catalog comparisons passed. Native verification reported the
same 36 placement findings.

### Reproducible SDK and release builds

The public MapGen Core build now declares the 18 entry names and paths
in order. With an array, tsup 8.5.1 expanded even literal paths through
a glob. Seven fresh JavaScript builds produced five distinct output trees.
With named entries the same experiment produced one.

**Repeat the comparison.** From the workspace root, run
`bunx --no-install nx run swooper-physics-mod:build --skip-nx-cache` twice.
After each clean build, compare paths and SHA-256 digests under Core's
`dist` and the release app's `dist/mod`. Generate a separate Studio run
for each built-in map from the same request inputs. Compare like with
like: a temporary run has a different loader identity than a release.

At `ab705131d` all 78 SDK files (including 34 declarations), eight release
files and three four-file run trees matched across the two builds. The 17
public export pairs were unchanged. Four private chunk names changed once
from the old build. The previous planner at `dafd49c2e` produced the same
release and run bytes with these dependencies.

**Offline behavior.** The three game entrypoints produced the same
initialization data and 53-node plans as before at the recipe boundary.
For Earthlike, use `MAPSIZE_TINY`, seeds 1780185340 and 1780185341 and
players 0 and 1. Set `hydrology-hydrography.knobs.riverDensity` to
`normal`, `dense`, then `normal`. CLI and built Chrome worker matched on all
2,280 cells in each layer at each step. Density changed 89 river classes
and 37 projected mask values. Both layers and each host's own plan
fingerprint returned to baseline. This does not test the game loader.

The 370 Core, 34 catalog, 389 release and 1,401 Swooper tests passed.
The ordinary workspace check evaluated 106 of 106 applications under 26
owners. Both task graphs were unchanged. Native verification reported
only the same 48 placement findings.

### Map release placement

**Historical placement proof.** This section records the earlier move
to a flat Swooper app. For current owners and targets see [map releases](habitat-migration-design.md#map-releases).
The daemon handles interactive Save and Play independently.

**Boundary at the time.** The existing app moved from `apps/mods/map/swooper-physics` to
`apps/swooper-physics-map-mod`. The build operator must get the same maps
from the same inputs. Keep the package and Nx identities, the
`swooper-maps` loader ID, the `mod-swooper-maps` installation directory and
the separate Studio run identity.

[Product authority](PRODUCT-AUTHORITY.md#generic-mod-authoring-and-realization)
and the [map chains](SYSTEM-MODEL.md#mapgen-realization-chains) assign
the portable definition and the release to different owners. Apply the
[app boundary](TOPOLOGY.md) and distinguish the
[operator's questions](ACTOR-ROLE-OUTCOME-MODEL.md#mod-realizer) using the
[mod outcome](OUTCOME-MODEL.md#mod-realization). The older nested layout
was a candidate, not an additional Habitat kind.

| Owner | Responsibility | What changes |
| --- | --- | --- |
| Swooper definition | Supplies the catalog and Standard recipe through published entry points. | Nothing about the authoring API or content. |
| Release app | Selects the catalog, binds the engine and realizes the stable mod. | Flat app root, build paths and app-relative proof paths. |
| Studio host | Still invokes `deploy:studio` and `gen:run-manifest` by target ID. | Build and watch references only. Keep the temporary adapter move separate. |
| Habitat and Civ | Habitat 0.33.0 selects `app@1` at `apps/*`. Civ checks the map source, renderer, game imports and proof layout. | Retarget the family and review both project and workspace selection. |

**Acceptance.** Break and repair both a real map and a second map fixture.
Confirm the same non-map path does not get a map's engine privileges.
Compare both task graphs, build twice without cache and verify all release
and synthetic run files. Only predictable changes to esbuild path labels
and the URI module key may differ from the deeper checkout. Exercise a
selected Studio build and compare callback plans and CLI versus worker
output. Stop on lost coverage, stale paths, changed IDs, an unexpected
byte difference or different map results. No source shim, new runtime,
deployment or activation claim. Installed and live evidence remain separate.

**Evidence at `0b69db399`.** The existing `swooper-physics-mod` project
keeps its targets and package name. Only two placement diagnostics, both
for `apps/mods`, disappeared. The native verifier reported exactly the
46 remaining findings. The graph comparison, frozen install, policy
review, local check and local CI passed. Each graph evaluated all 106
policy applications for 26 owners. No required target changed.

A second map and an unrelated app distinguished family rules from
path coincidences. Both maps rejected misplaced source, misplaced tests,
a file-plan writer import and an undocumented value. All six tested
forms of game import were confined to map runtimes. A nested lookalike
and a sibling called `map-script-extra` failed even after warming the Nx
cache. An uncached repair passed. Keep ordinary coverage globs:
[HAB-234](https://linear.app/mateic/issue/HAB-234) tracks a selector
that passed Habitat directly but failed in Nx.

The pre-move comparison predicted the two-level change in esbuild source comments
and its URI module key. Two uncached builds matched those predictions
for eight stable files and three independent four-file run trees.
All 78 Core files and three 53-step callback plans stayed identical.
Selecting Earthlike through the Studio build target left the stable
bytes unchanged. The CLI and browser worker agreed on the river replay.
All 122 CLI identities remained; only the deploy example changed among
the help outputs tested. Stagehand exercised both Storybook and Studio.
These are offline results. The daemon still needs its own temporary
materializer; the game has not been used to prove activation.

### CLI shell placement

**Goal.** Give the existing `civ7` executable a checked application
owner without changing which command runs. Preserve the development
entry, installed-style launcher, actual plugin discovery, failure exits
and inspection archive. Verify both cold startup and startup from outside
the package. Do not link globally or connect to a game.

The [command corpus](CORPUS.md#cli-shell-topics-and-app-binding) separates
the shell from five command topics. The [operator contract](../../system/cli/OPERATIONS.md)
requires Bun and a workspace with built dependencies. The package is
private. A manifest and an executable in its archive do not establish
standalone distribution.

| Proof owner | Contract |
| --- | --- |
| Habitat `app@1` | Own the package, executable and closed root under `apps/cli`. Reject unexpected root source. |
| Civ CLI | Keep startup thin. `bin/run.js` is the production launcher. `src/cli.ts` selects development mode. The shell registers each topic once and owns no topic commands. |
| Nx and required policy | Make a shell build, test typecheck and actual shell test part of ordinary check. Disconnect one direct edge while the task still runs transitively. |
| Topic owners | Keep the five manifests and each command, alias and hidden alias assigned to its existing plugin. Check offline behavior, not just display names. |

Do not create stub process or provider selections. Adopting the native
Habitat host, `app@2` and managed topics is a separate [composition change](habitat-migration-design.md).
If the real built shell cannot meet the selected blueprint, report that
difference instead of hiding a launcher or generated manifest.

**Verified at `b634a4e52`.** Habitat's `app_v1_structure` replaced
`require_cli_shell_project_topology`. It accepted the built app and
rejected the old root launcher when it was temporarily restored. The
shell test failed when `@civ7/cli-game` was removed from the registry
but remained a dependency. Both checks passed after repair.

Nx now collects manifest generation and executable permissions under
`build`. Required policy checks both commands, `test` and `check:test`.
Removing the direct test typecheck edge left it running through
`typecheck`. Habitat still required its restoration. With the edge back,
only the 44 known placement findings remained. No command or root
finding remained for the shell.

Local check (292 tasks, 708 edges) and CI (315 tasks, 730 edges) lost no
tasks or dependencies. Both evaluated all 106 expected policies across
27 owners. The production, development and temporary linked launchers
matched their respective pre-move outputs and statuses outside the app
for no arguments, help, game status help and an unknown command (exit 2).
The archive retained its binary, package metadata and manifest. All 122
command identities, four help samples and 26 offline catalog entries
matched the map release baseline. Studio and Storybook passed in Chrome;
the worker and CLI agreed on both river layers after change and repair.

### Playground mod assembly

**Goal.** Make the documented `nx run civ7-playground:build` example
produce all the files it declares. This is an application of the existing
SDK, not a new authoring framework or a release of the SDK.

- The example selects its assets relative to source. A caller's working
  directory chooses the output, never the source. Missing required input
  must stop the build before `Mod.build` clears its destination.
- Verify the installed-style filenames, source bytes, icon references
  and action groups in actual output. An empty import list can agree
  with an incomplete tree. Check both against the authored example.
- Require the application build, tests and test typecheck in ordinary Nx
  check. Verify source placement and policy using the built application.
  Keep Dacia's built-in references, unlock selection and live installation
  outside this proof.

**Verified at `768751d79`.** Ran all eight executable examples from
unrelated working directories. Six builds previously returned success
without their imports. They now ship eight files with sixteen action
registrations across those builds. The main example went from 24 to 26
files. The other XML payloads matched after normalizing generated IDs.
The SQL example registered its own bytes for the shell and Antiquity.

The suite caught both a missing contribution (no manifest entry or
file) and a missing file under an intact manifest. Restoring the payload
passed all three tests with the builds cached. Withholding the source
unit icon left the previous output intact. Reconnecting `check:test`
fixed a separate policy failure even though typecheck already ran it.

Local check (295 tasks, 715 edges) and CI (316 tasks, 735 edges)
passed without losing any task or edge. All 28 owners reported all
107 expected policy evaluations. The CLI inventory and help matched
the previous layer; offline catalog, browser and river replay passed.
Native verification reported only the 43 remaining placement findings.

### Local mod Git status

**Goal.** Let `mod git status` read the current checkout without contacting
remotes or involving the mod installer. Use the existing Git operations.
Keep the CLI commands and aliases intact, with the text and JSON behavior
verified separately for missing, stale and repaired links. Check a real
Git trace with transports disabled. No push or fetch belongs in status.

Keep one verified installation path for the CLI, Studio and release host.
Remove unused wrappers only after checking consumers. Review task and
dependency changes against the preceding layer before accepting the move.

**Verified at `5a1847d2b`.** Previously a two-remote fixture recorded six
`ls-remote` and two `fetch` attempts per linked status. All twelve
executable cases now issue zero network commands. Git transports were
disabled. JSON still resolves the saved URL, text uses the saved name,
and verbose JSON parses. A non-repository returns exit 1. The mod slug
is required; generic subtree status still accepts no slug.

The CLI Git topic still depends on both Git and mods. Only five task
edges disappeared, all from the installer to Git. The installer keeps
its staging checks; a retry after a corrupt copy replaced the entire
prior tree without modifying its neighbor. A disconnected Git topic
test typecheck still ran transitively but failed the required policy.
After repair, check (297 tasks, 716 edges) and local CI (316 tasks,
734 edges) passed. Both evaluated all 107 policies for 28 owners.
Command identities, sampled help and offline catalog matched the
previous layer. Studio and river replay passed. The same 43 placement
findings remain: reducing the installer does not yet qualify its host.

### Private Play entry points

**Decision.** Retire the standalone `@civ7/direct-control/play/` imports
for `city/town-focus`, `government/choice`, `narrative/choice` and
`diplomacy/{first-meet-response,response}`. Do not retire a player action.

**Owner and consumer gate.** For a player or agent making one decision,
the CLI projects the request, Play owns the decision and Controller
executes a native action. This check changes none of those contracts or
their refusal, uncertainty or no-repeat rules. See [Scene 5](ACTOR-ROLE-OUTCOME-MODEL.md#scene-5-play-one-decision),
[Control and Play](SYSTEM-MODEL.md#control-and-play-boundaries), [Play outcomes](OUTCOME-MODEL.md#civ7-play),
[product laws](PRODUCT-AUTHORITY.md#product-laws), [target service roles](TOPOLOGY.md#service-cards)
and the [deletion ledger](SOURCE-RECONCILIATION.md#direct-control-deletion-ledger).

- The package is private. The game topic, Studio, release, Control and
  Studio Server do not import those paths. The former intelligence bridge
  used the diplomacy pair for types at `f8b537123`. Its removal in
  `16241ff37` deleted both callers. No remaining script or documentation
  requires a redirect. An untracked external script is not ruled out.
- Change only `packages/civ7-direct-control/{package.json,tsup.config.ts}`.
  Remove the redundant public names and standalone JS bundles, not private
  declarations referenced by the root. Keep the four consumed entries,
  all control operations, tests and projections. No aliases or new rules.
- Stop on any real caller, distinct symbol, lost operation or changed CLI
  response. Check emitted types and module resolution from consumers, the
  corresponding procedure, atom and command suites, and the native
  placement delta. This cannot establish game dispatch or qualify a
  replacement for Direct Control.

**Verified at `bdfd4db26`.** From the game topic, the five names no longer
resolve under Node ESM, CommonJS, Bun source conditions or TypeScript
NodeNext. The ten JS wrappers disappeared. All 83 declaration files
are byte-identical; all 94 re-exported symbols already resolve through
the package root. The four remaining entries retain the same exported
names and runtime types, including all 71 live bindings.

The matching five sets of atom, procedure and CLI tests passed (82, 105
and 21 cases respectively), as did the full suites (541, 432 and 190).
Check and local CI passed with the same tasks, edges and 107 policy
applications as `5a1847d2b`. All 122 command identities, sampled help
and 26 offline capabilities matched. Studio and river replay passed.
The native gate still fails on 38 placements. Only those five entries
left the inventory. No live game was used.

### Local documentation preview

**Goal.** A contributor who selects a site should preview that site's
files, not an unrelated checkout. Keep Mintlify at `apps/docs` and the
Docsify project reader at `docs`. The old `apps/docs/site` was removed in
`3cbd80104`. Use the installed Mintlify CLI. Bind the static Docsify reader
to the requested interface; the Docsify CLI ignored that argument.

The docs topic owns flags, validation and launching installed tools. The
file helper stages caller-selected resources. The site owns navigation and
assets. The [authoring app](#documentation-authoring) owns the editing
commands. Nx runs the local tests and prepares the
site; never restore the tracked guides from a resource sync cache.
Prove custom and default paths, refusal before writes, a damaged archive,
missing content and recovery. No real game resources, hosted Mintlify
build or deployment changes. A working preview does not prove placement.

**Verified at `ebe972571`.** Both launchers prepared the selected
directory. A child-process probe stopped the installed Mintlify command
before network activity. It saw the requested working directory, port
and `--no-open`; both callers returned its exit code 7. A real Docsify
listener served the custom site and its resources. The project reader
served its own page but returned 404 for those resources. Missing sites
and occupied ports failed. Neither server started in CI.

The directory and archive paths share one writer. A corrupt ZIP left
the last good files intact. Repair restored both the download and the
files. Directory fallback removed the stale download. Hidden metadata
stayed private; an empty Perforce placeholder in the ZIP was harmless.
The offline site check rejected a missing page and passed on restoration.
The installed Mintlify asset writer and local static mount preserved the
`public/` path: 30 image URLs resolved to the expected bytes, and the
unprefixed versions returned 404. The 13 edited guides changed only
49 image references and whitespace. No hosted preview was used.

The 45 focused tests passed. Removing the direct `cli-docs:check:test`
dependency left the task reachable through typecheck. Habitat rejected
the missing edge and cleared that error after repair. Check covered
299 tasks and 722 edges; local CI covered 316 and 739. No previous task
or edge disappeared. All 28 owners reported all 107 applications.
The 122 CLI identities, sampled help, 26 offline capabilities, Studio
browser check and river replay matched the baseline.

Native verification still reports 38 placement findings. One of the
same 13 unplaced projects, the docs topic, is now represented by
`src/adapters/docsify-preview.ts` instead of `src/commands/docs/serve.ts`.
The other 37 records matched exactly. A direct source helper passed the
target path convention but failed the current Civ topic rule. Keep the
adapter in the existing owner until [managed composition](habitat-migration-design.md)
replaces it. Neither blueprint changed.

### Documentation authoring

**Verified at `27a29c287`.** `civ7-docs` now selects Habitat `app@1` in
`apps/docs-authoring`. Mintlify still reads `apps/docs`; Docsify still
reads `docs`. The authoring app locates its sibling site independently
of the caller. From an unrelated directory, all four editing commands
produced the same bytes as before on fixtures. The preview test checked
the child directory, arguments and exit codes 0 and 7 using an offline
stand-in. Watchers closed in both cases. Resource sync skipped by
default, rejected missing inputs when enabled and staged only the local
fixture into the site. The caller's files stayed unchanged.

The Dacia guide now contains both leader card groups inline. The
candidate reusable snippet did not interpolate the leader titles. A local
MDX and React comparison with inert Mintlify components matched both
original groups, including labels, icons and text. This did not test
a hosted render.

**Cache and coverage.** The named site input selects `test`, `check`
and `build` when a guide changes. With the cache warm, removing a page
listed in navigation failed the site test. Removing `public/llms.txt` failed
both the test and the site policy. Restoring each file passed. Removing
the direct dependency on `civ7-docs:check:test` failed native verification
even though typecheck still reached it. Repair cleared that error.

All 44 focused tests passed. Check kept 300 tasks and 726 edges; local
CI kept 316 and 743. All 28 owners reported all 108 policy applications.
CLI identities and sampled help, the offline catalog, Studio browser
check and river replay matched the parent. The only placement change
was the removal of the old `apps/docs` project finding.

### Managed CLI qualification

**Keep the nested commands.** The published 0.36.0 verifier accepts all
96 tracked paths under `plugin-cli-topic@3` (data 6, docs 1, game 64,
git-mod 20 and mapgen 5). Run the five selectors on the original trees
**outside** the workspace. Even ignored descriptors change discovery.
Compare the reported subjects with Git, not just the finding count.
Lifting one command to the root did not improve the result. Invalid root
and group names added two findings. Breaking all 96 filenames added 96.
Both repairs restored the original reports.

The five projects still have 14 structure findings: five missing build
configs, five missing `src/services.ts` files and four disallowed
`src/adapters` directories. The five empty entry points also lack real
topic declarations. These are distinct from the workspace placement count.
Keep the launcher until the actual bodies and their dependencies work.

**Host replay.** The same isolated comparisons on 0.35.0 and 0.36.0
preserved 122 identities, 142 help views and 384 parser cases. All 96
classes dispatched with inert effects. Removing the docs topic or moving
its command to another owner failed admission. Repair restored dispatch.
The missing `mod git status --json` diagnostic shrank from 625,413 to
164 bytes (exit 2, empty stderr). This is a host result, not proof of
the underlying commands. Repeated runs in one process on both versions
also accumulated stdout drain listeners in oclif's flush implementation.
Habitat tracks repeated launches in [HAB-246](https://linear.app/mateic/issue/HAB-246).

For one real offline operation, invoke the public MapGen diagnostics
inventory from the topic against the same small dump as the existing
`diagnostics:list` command. Both returned 413 layers unfiltered, 123
with the selected prefix, one with the exact key and none for conflicting
filters. A corrupt dump failed. Missing and invalid arguments exercised
the parser, not the inventory. No launcher change or live mutation.

**Goal.** Decide whether one managed source bundle can take over
registration without changing what a Civ command accepts, runs or prints.
The working shell remains the control. Test the public 0.33.0 SDK and
CLI with five selected topics, the existing parser definitions and
inert effects in a disposable package. No production switch or access to
a game, saved user configuration, deployment directory or remote Git.

Compare selected owners, all discovered identities, alias targets,
topic descriptions and help. Count process starts, invocations and
releases for accepted and refused requests. Compare terminal output
with in-process results. Disconnect one topic, distinguish missing
selection from a discovery mismatch, and restore it. Treat a parser that
newly admits a mutation as a product change, even if the command names
and successful text match. Keep the [composition plan](habitat-migration-design.md)
separate from the evidence below.

**Decision at `1b10d75ae`: the platform now preserves parser intent.**
Keep the product launcher while moving each body to its actual owner.
The [inert comparison](habitat-migration-discovery-replay.md#compare-managed-cli-discovery)
on 0.35.0 passed [HAB-237](https://linear.app/mateic/issue/HAB-237).
[HAB-236](https://linear.app/mateic/issue/HAB-236) was a separate
structure question, retested above. This earlier comparison did not
change the source layout or admit a real mutation.

| JSON mode | Commands | 0.34.0 control | 0.35.0 managed host |
| --- | ---: | --- | --- |
| Absent | 28 | Added a flag. Deploy reached an inert body. | Exit 2 for an undeclared flag, before startup. |
| Native | 4 | Lost native JSON handling. | One JSON value from the return value; oclif suppresses human logs. |
| Explicit | 64 | Reordered help. | The presenter still owns output. |

On 0.34.0, 121 of 142 help views differed. On 0.35.0, all matched,
including the root, topics and aliases. All parser metadata matched.
Across four input sets per command, **382 of 384** parser calls matched
the original bodies' parser options. At `1b10d75ae`, the Git and mod list commands
passed only flags to `parse`, dropping their own declaration of native JSON.
Both wrongly rejected `--json`. The [Civ repair](#local-git-links) closed
both differences. Do not emulate a parser bug when changing hosts.

A missing slug for `mod git status --json` still produced exit 2 and one
JSON error with the same message. The fixture serialized both copies of
the root command inventory into the parser context, growing stdout from
about 14 KB to 628 KB. Habitat owns the diagnostic size. Check the
public error, not a snapshot of oclif internals. No Civ wrapper.

The five selected owners matched all 96 commands. Every alias (9 public,
16 hidden) loaded the right class. With help there were 122 identities.
The five packages can supply `oclif.topics` without command discovery:
all 21 descriptions matched, versus two when inferred from commands.
Commandless startup and root help were byte-identical. Help and invalid
inputs started no application. Deriving a host without Docs and keeping
discovery unchanged failed before startup. Dropping it from both left
95 apparently consistent commands. The independent inventory caught it.
Recreating classes for unchanged IDs failed the host identity check.

An inert call in each topic selected its intended body. An in-process
call returned the value without presenting it. On failure or interruption
the scoped Effect released once and no success was printed. A normal
retry presented once. Repeated stop requests share the
[native shutdown](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.33.0/openspec/specs/app-runtime-realization/spec.md#L905-L920).
This proves neither game access nor lifetime behavior of real providers.

Bun 1.5.0 exercised the full set on oclif 5.1.18. An isolated three-mode
control on both Bun and Node 24.19.0 reproduced the 0.33.0 parsing issue. Loading
all present-day topic classes under plain Node instead reached an unresolved
Swooper TypeScript import. Node is not a second product launcher.

### Published mod SDK

The community-derived `@mateicanavra/civ7-sdk` is a Node/Bun authoring
tool. It is not the official game API, MapGen Core, Habitat's SDK or the
Civ-owned `@civ7/mod-format` renderer. Its `Mod.build` writes to a directory
the author supplies; do not classify it as a deterministic calculation.

**Distribution at `c547a6e9a`.** Run `bunx --no-install nx run civ7-sdk:test`.
Nx builds first. The test packs the actual package, extracts it outside
the workspace and supplies only its declared production dependencies.
Strict NodeNext compilation failed on both public imports of `jstoxml`
until its declarations moved from development to production dependencies.
Five complete examples now compile from the shipped README. They cover
a unit, low-level files, a civilization, an asset and a progression tree.

Two controlled consumers use Node import and require. Each must write a
fresh manifest with the intended ID, an import in both shell and game,
and the original asset bytes. The full parsed manifests agree except for
generated action-group IDs. A broken require entry failed independently
of import. Repair restored both. The release target requires build, test,
check and workspace hygiene. The workflow selects the local Nx binary.
No tag, publication, installation into a user profile or game run occurred.

**Consumers.** All ten SDK, five mod-format and three playground tests
passed uncached. The 28 Dacia outputs matched after normalizing generated
IDs. This preserves current selection, including the [unresolved unlocks](habitat-architecture.md#what-the-game-loads).
Six ability paths repeated the XML filename at this baseline. The builder
supplied it in both the directory and the name. See [ability assembly](#ability-assembly).

**Verification.** Removing the direct `civ7-sdk:check:test` dependency
left the task reachable through typecheck. Native verification required
the edge. After restoration, only the same 38 placement findings remained.
Check (300 tasks, 726 edges) and local CI (316 tasks, 743 edges) passed
without losing a task or dependency. Both evaluated all 107 applications
under 28 owners. The 122 CLI identities, sampled help, 26 offline capabilities,
Storybook and Studio checks and the river replay matched `ebe972571`.

**Placement.** A disposable copy under `package@2` rejected the changelog,
testing guide, previews, build config, tools config and README. Moving
guides and previews to SDK documentation and build files to `src/tools`
left just the README. Removing it passed the shell but violates the
distribution contract. Keep one source manifest and one authored README.
Recheck [HAB-238](https://linear.app/mateic/issue/HAB-238) against the
installed blueprint and the real archive. Preserve the Civ rule keeping
the game runtime out of this authoring entry.

#### SDK guide and build ownership

Start with
`docs/system/sdk/overview.md` and `testing.md` on the product branch.
At `53545fc91` the guide follows the actual builders, manifest and file
writes. Historical previews and the changelog are in the documentation
archive. The README remains in the package.

At `b7e44df36` the private build and its typecheck live under `src/tools`.
The seven runnable suites live in `test/semantics`. The packed README,
ESM, CommonJS and declarations matched `97fd66c09` byte for byte. Only
the build, watch and tools script paths changed in the packed manifest.
The uncached run passed all 13 SDK and three Playground tests, including
the packed consumers and strict NodeNext types. A warm build restored
the same files to an empty output directory. With the same UUID sequence,
all 28 Dacia and 26 Playground paths and bytes matched.

Removing the direct `check:tools` dependency kept it reachable through
typecheck but failed native verification. A game adapter import in the
private tool failed the runtime-neutrality rule. Both probes were reversed.
Check (306 tasks, 736 edges) and local CI (322 tasks, 753 edges) gained
one direct edge each and lost none. All 31 owners evaluated all 111
applications. The browser check, river replay, 122 CLI identities and
26 offline capabilities passed. Native verification still reports exactly
the same 36 placements. That restriction applied to `package@2`.
At `8e9b28e78`, `packages/sdk/habitat.toml` uses `package@3` with its
README. Keep checking the packed archive; placement alone does not prove it.

### Ability assembly

At `8b02e378f`, two different abilities bound to one unit produced
ten registrations but only nine files. Both bindings pointed to the
second row. The SDK's `test/semantics/ability-builder.test.ts` builds a real mod.
It checks the expected files, game scope, age, actions and XML rows,
not just agreement between the manifest and the output directory.

Keep the directory separate from the filename. Bindings live under
`units/<unit>/abilities/<ability>.xml` beside the unit's other files.
This is a file layout correction, not a new game capability.
The offline Dacia build still produces 28 files. Six payloads moved
without changing bytes. The other 21 payloads stayed in place. Only
those six references and generated action group IDs changed in the
manifest. The three modifier IDs, one-turn recharge, text references,
Murus Engineer binding, imported icon bytes and both icon scopes matched.
A separate comparison rejected an omitted file and registration together,
a duplicate and a wrong scope. No unlock was enabled or removed.

At `8a6be60e0`, the built CommonJS entry emitted ten distinct
files for the ten registrations. All 11 SDK and three playground tests
passed uncached. Check and local CI kept every task and edge. All 28
owners evaluated 107 policies. Native verification reported only the 38
existing placements. Studio, river replay, the offline catalog and CLI
identities and sampled help matched the parent.

**Distinct unit identities.** Two unit IDs, `UNIT_A_B` and `UNIT_A__B`,
both registered `units/a-b/current.xml` and the same ability file.
At `9c6a91348` the two builders share the unit directory rule. The test
reads two different unit definitions and three binding rows from their
registered files. Repeating a binding does not create a fourth row.

For a release comparison, build the parent and candidate SDKs separately.
Run each against the same Playground and Dacia sources. Supply the same
deterministic UUID sequence to each process before importing the SDK.
Do not strip IDs from the XML: the references between adjacency definitions
and their owners are part of the result. The two executables differed;
the declarations and all 26 Playground and 28 Dacia paths and bytes matched.
This proves preservation of the baseline, not completeness of Dacia.

### Dacia release

The private `app@1` in `apps/dacia-civ-mod` keeps the package name
`civ-mod-dacia`, project `mod-dacia`, manifest ID `macnsqueeze-dacia`
and install folder `mod-swooper-civ-dacia`. Run `bunx nx run mod-dacia:check`
to build and inspect `dist/mod` without installing it. Read
`docs/system/mods/dacia.md` on the product branch for the release contract.

**Preservation.** With the same UUID sequence as `9f29ee72d`, all 28
paths and bytes matched. For two independent builds compare action IDs
and Mountain Sanctuary adjacency IDs by first occurrence, including each
reference. An empty output directory restored from the Nx cache matched
the warm build byte for byte without normalization. Two offline copies
through the CLI with an explicit temporary Mods directory preserved all
28 files and a neighboring file. No game or user profile was involved.

**What can fail.** Compare the 38 registrations with the intended scope,
criterion, action and path. Removing one scope, duplicating an action,
changing its age or substituting the old icon failed. Missing source art
failed before clearing prior output. A local file named for a built-in
`blp:` identifier did not become an import. Changing Limestone's requirement
to Gold or deleting its trait binding failed even though all modifier IDs
still appeared in the ability file.

**No gameplay activation.** The [three shell choices](habitat-architecture.md#what-the-game-loads)
are present. An isolated build selecting Catherine adds one database rule
and one text file with two registrations. Dropping the selected builder
failed the check. Restoring it passed. Mongolia and Prussia each added one
database registration in independent trials. None of these trials proves
the intended ages, translation keys or in-game behavior.

**Independent checks at `fbabf0061`.** The six release tests cover the
16 selected modifier IDs in both trait rows and game effects. Removing
the same modifier from both or replacing it in both with the unselected
Mountain Sanctuary candidate failed. Restoring the original pair passed.
Removing the direct `mod-dacia:check:test` dependency failed native
verification even though typecheck still reached it. After repair, check
(310 tasks, 745 edges) and local CI (325 tasks, 761 edges) passed. Both
preserved every previous task and edge and evaluated 112 applications
across 32 owners. The separate native gate still rejects the 19 entries below.

**Loader limit.** The shipped URI is
`fs://game/macnsqueeze-dacia/civ_sym_dacia`, while the tree contains
`imports/civ_sym_dacia`. Matching the prior tree does not prove that the
game resolves the URI. Mod Authoring must verify resolution before release,
separately from any decision to change gameplay.

### Remaining ownership work

| Owner | Findings | Acceptance condition |
| --- | ---: | --- |
| Five CLI topics | 5 project | Keep [nested paths](#managed-cli-qualification). Migrate topic declarations and qualify real command bodies before switching discovery. |
| Studio | 1 project | Separate app assembly from the web plugin, worker bundle and daemon-owned effects. Verify each entry. |
| Direct Control | 1 project, 4 entries | Preserve root and live bindings for CLI and Studio, and error and loading-state imports for Control. |
| Studio Server | 1 project, 2 entries | Replace the daemon handler and the browser's contract type with their API owners. Do not bundle the host in the browser. |
| Published mod SDK | 1 project | Preserve [the packed authoring API](#published-mod-sdk) and README. |
| Studio UI | 1 project | Preserve the library, Storybook workbench, design imports and both themes. |
| Control service | 1 project, 2 entries | Preserve actual operation boundaries and callers, not the old transport layout. |

Totals: 0 unowned sources, 11 project findings and 8 public entries. Re-run inventory after each move; a representative path
can mask another project at the same depth.

### Catalog isolation

At `280d8edad`, uncached `bun run ci` passed across 39 projects.
All 19 owner reports matched the resolved policy: 111 of 111 applications
evaluated and passed. This is separate from workspace placement.

Before the change, loading code from checkout A and launching the daemon
against B prepared a write under A. Intercepting the first source access
in two existing checkouts proved the mismatch without writing to either.
After the change the first access points to B. [Ownership and outputs](habitat-architecture.md#source-and-build-outputs)
do not require a worktree management API.

- Studio's `test/mapConfigSave/source.test.ts` drives the Save handler
  with a temporary config directory and substitutes only the deployment
  process. The process reads the actual saved bytes. Failure restores an
  existing file's bytes and permissions or removes a new file. A later
  edit survives. Success retains the write.
- The release app tests reread two versions of a saved ID and verify
  that the two materialized trees stay independent. A separate exercise
  built two new IDs and a revision of the second through Nx, installed
  them into a scratch Mods directory and compared the full file hashes.
  Each deployment had nine files; the ordinary release still had eight.
  No live installation, game launch or crash-recovery claim.
- Placing Effect 4 directly beside the old Studio Server graph introduced
  duplicate-runtime diagnostics (TS377051). Keep the config store behind
  the existing port, with a private Node adapter, until the daemon moves
  to Effect 4. Do not add an Effect 3 adapter, a second runtime or a
  diagnostic exception. Verify the service and provider together at cutover.

### Save As identity

Saving a Desert Mountains copy as "Swooper Earthlike!" used to replace
`swooper-earthlike` and start deployment. At `9f29ee72d` the same request
through the Studio RPC handler returned `config-exists`, with neither a
write nor a deployment. The original bytes survived. Status, recent
operations and replay reported the same result.

The request requires `create` or `current`, separate from the map data.
Keep create-only publication in the bound store. In a disposable catalog
two prepared creators competed for one ID. Only one published. Neither
the loser's rollback nor the winner's rollback over a later file with
identical bytes removed the other writer's file. This is not a general
transaction across external editors or the installation.

Studio passed 482 tests and the operation host passed 231. A separate
isolated Chrome replay used simulated collision and success responses.
It retained the name and description, showed the error and submitted the
edited name with a new ID. Check and local CI kept every task and edge,
with 111 applications under 31 owners. The native failures remained the
36 known placements.

### Exact catalog installation

Before `2695c3c01`, a second build for the same ID could replace the first.
The installer accepted the second tree for the first Save. It also accepted
the ordinary tree when the Studio flag was lost. Both trees had eight files.
Counting files or matching only the map ID missed both failures.

The [build and installer](habitat-architecture.md#source-and-build-outputs)
now check different facts. The build compares what it read with the Save.
The installer compares the build's mode and revision with the launch request
and verifies every staged path and digest against the producer's file plan.
Neither inventory ships in the mod.

| Exercise | Observed result |
| --- | --- |
| `swooper-physics-mod:deploy` | Nx restored the missing sibling inventory from its local cache. All eight installed files matched the release before and after the Studio builds. |
| `swooper-physics-mod:deploy:studio` | Two revisions of one extra map each installed nine files. Manifest and catalog XML matched, including the map script reference and one row at sort index 719. Script bytes and display text differed as intended. |
| Request A after writing B | The build refused the changed bytes. The installed A remained intact. A fresh request for B succeeded. |
| Request A with B's completed tree and inventory | The installer refused the other revision even though both builds had the same ID and file count. |
| Invalid inputs and changed outputs | Nine negative cases overall preserved the prior install. These included a missing or conflicting mode, missing or incomplete selection, wrong ID, stale source or build, changed script and extra manifest. A forwarded Studio flag on the Nx release build also failed without changing Studio's inventory. |

Tests used synthetic profiles and compared whole trees. They did not
exercise a real profile or game, serialize concurrent writers, authenticate
the producer or prove activation. Run in Game kept its own installation.
The Desktop release action now calls the same Nx target. The separate
Standard diagnostic action built the CLI, generated a dump and listed
all 413 layers from its returned directory with the same run ID.

At `f03acfe8e`, the release app passed 393 tests and Studio passed 472.
Check (306 tasks, 735 edges) and local CI (322 tasks, 752 edges) kept
their graphs. Each evaluated all 111 policy applications for 31 owners.
Studio browser verification and river replay passed. The 26 offline
capabilities and 122 CLI identities matched the parent. Native verification
still reported exactly the same 36 placement findings.

### Studio browser and hosting

At `b55edc0c0`, placement remained at 1,424, with no additions or removals.
The worker check added one task and 15 dependency edges to both the ordinary
and CI graphs. No prior task or edge was removed.

| Check | Evidence |
| --- | --- |
| Isolated worker | `mapgen-studio:check:worker` compiles all worker sources against WebWorker. Introducing `document` or `process` failed. Vite refused Node imports in both builds. |
| Browser | `mapgen-studio:verify:browser` toggled a real story, ran the built app without a daemon, received a 4,536-byte grid and returned to Ready. Client tests cover late delivery after cancellation, replacement, completion and failure. |
| Static Caddy distribution | A local Caddy 2.11.9 process served the actual build on direct navigation and refresh at `/studio/world/43`. Chrome loaded JS and CSS and finished an offline preview. JSON, POST, missing assets and unmounted RPC paths did not receive the shell. |
| Optional daemon and development | The Bun fetch handler served all 79 built assets byte-for-byte. Its injected handler retained RPC errors. The Vite proxy forwarded `/rpc`, queries and subpaths but not `/rpcx`. |

These are local proofs, not a deployed environment or game test. Keep
[HAB-207](https://linear.app/mateic/issue/HAB-207) for generic Vite distribution
and [HAB-188](https://linear.app/mateic/issue/HAB-188) for host routing.
A wildcard HTML module in the released Habitat harness alone can turn
missing chunks and JSON requests into successful HTML responses.

**Contract retirement at `733c70581`.** The CI graph passed for 39 projects
(205 of 293 tasks cached). All 112 policy applications from 20 owners
matched the catalog and passed. Studio reported 454 tests and the server
190. The offline browser, Caddy, Bun and proxy checks above passed again.
Strict consumer checks with no ambient type packages loaded 427 files
for the portable formats and 690 for the client. Neither graph loaded
Node or Bun types or the server and run workspace root declarations.
The additional native check still exited 1. All 100 displayed diagnostics
matched the unchanged 1,418 placement findings. The same 112 policy
applications passed in that graph.

The browser imports only the type of the mounted
contract. The server now owns its schemas, public errors, compatibility
checks between composed routes, and wire tests. Its test, tools, type and
boundary checks cover those sources. The old project had six tasks in the
ordinary graph and seven in CI. All disappeared with the project. No other
task was removed. Two other dependencies disappeared: the definition's
check and Standard build no longer depend on direct control. The release
app needs the server and diagnostics to run the moved proofs. Graphs:
252 tasks and 604 dependencies for check; 293 and 673 for CI.

At the real RPC boundary, a cancellation carrying a
private lease field returned 400 without canceling the run. In a separate test, a
valid cancellation cleaned up once even when repeated. Distinct host
causes produced the same safe public 503 response. Tests for a lost Save reply reconcile the original request
and daemon without overwriting subsequent edits or resubmitting the write.
See [failure ownership](habitat-architecture.md#failure-ownership).

The release app owns the deterministic surface checks and the opt-in
live game proof. Removing the required parity test failed its Habitat
structure rule with `missing-required-child`. Restoring it cleared the
finding. This checks proof ownership, not an actual live game session.

The mounted handler and client cover 22 operation failures. The tests
check the actual response status, the declared oRPC code and the information
visible to the caller. An unavailable Tuner before dispatch is distinct
from a command that may have run. An unexpected defect does not become
a declared failure. No browser translation table or test-only error converter
is required. The server suite passed 217 tests and Studio passed 451 at
`b75ea1161`. The two browser type checks included 427 and 690 files with
no Node declarations. These checks used controlled dependencies, not a
live game.

### Which checks own the Studio boundary?

Use the [rule design guide](../../../.habitat/AUTHORITY-TOOL-SEPARATION.md)
before adding a matcher. Compare the next valid instance, not the current
implementation. A local import alias, a different file name or a rearranged
function body must not matter.

| Question | Proof |
| --- | --- |
| Can a map file planner or renderer perform I/O instead of describing a file? | Check direct runtime imports in the two owner scopes. Permit type-only use. Verify the actual file plan and generated tree separately. |
| Can a new workflow or observer acquire its own game connection? | Check its dependency on the supplied interface. Native access belongs in the adapter. This rule checks direct imports, not execution. |
| Are operation IDs private to a session and requests correlated correctly? | Exercise the mounted router, notifications, receipts and browser storage. A draft may persist, a pending operation may not. |
| Can the editor execute a recipe? | Inspect emitted editor and worker chunks. Check the resolved diagram dependencies and compare authored stage and step order. |

The editor imported executable Standard through the catalog even when its
direct imports passed. Removing that path reduced the minified editor entry
from 3,113,907 to 1,982,592 bytes at `1149f17d5`. The worker output was
unchanged. Loading the implementation through a lazy editor import or the
old catalog re-export failed the build. Removing the worker recipe also failed.
These sizes describe the observed builds, not a budget.

At `4803d47ea` (including installer `a9ab32007`), `bun run ci` passed
for 39 projects (196 of 294 tasks cached). All 99 policy applications
from 20 owners matched the resolved selection and were evaluated. The
checks included 463 Studio tests, 230 server tests, 1,398 Swooper tests
and 388 map release tests. This does not clear source placement.

Relative to `b75ea1161`, 16 implementation-specific checks gave way to two
source relations with three policy applications. Only the Studio, Swooper
and map release overlays changed. Check the installed selection with
`bunx --no-install nx generate @habitat-ai/cli:review-policy --dry-run --interactive=false`.
Compare task **and dependency** sets, not just exit codes.

| Nx selection | Tasks | Dependency edges | Missing from baseline |
| --- | ---: | ---: | ---: |
| `check` | 252 to 258 | 604 to 633 | 0 |
| `build,check,test,verify` | 293 to 294 | 673 to 680 | 0 |

Both the ordinary check graph and the independent required target list
now include `mapgen-studio:test`, `control-studio-server:test`,
`studio-run-workspace:test`, `swooper-physics:test:catalog`,
`swooper-physics-mod:test` and `plugin-mods:test`. Only the catalog target
was new to the wider selection. The full release suite replaces a narrow
selection on the check path. The focused command is still available.

A second map realization passed the shared source rule, then failed it
when its script entrypoint was removed. An additional runtime test passed
the shared proof rule but failed the retired list of 20 filenames. The
release suite exercises behavior, including the [manifest and installer
checks](habitat-architecture.md#run-in-game-delivery). A real offline
Earthlike build refused changed XML without disturbing a prior fixture.
Restoring the XML produced four matching installed files in isolated
storage. That test never launches the game.

### Placement limits

**Earlier placement probe, not the final paths.** A disposable copy of the real Swooper build app
passed the `app@1` structure check at `apps/swooper-physics-mod` with
its anchor updated. A `package@1` experiment passed only after adding
contract evidence and relocating authoring, scripts and tests. That
proves neither executable product ownership nor import, build or game
compatibility. Do not move the definition on that basis. Run such probes
outside the workspace: even an ignored nested `habitat.toml` can affect
discovery. Remove the copy and repeat verification on the actual tree.

**Exit criterion.** Use `bun run check:habitat`, not a direct invocation of
`habitat:check`. Require a successful exit and the CLI's graph verification
receipt for all reviewed owners. Repeat the disconnect/repair exercise and
the uncached product suite. Only then switch the ordinary check and CI to
the native verifier with Civ's additional requirements. Hosted CI remains
a separate activation decision. Do not add empty descriptors, invent
repository roles, or shrink the source set to obtain a pass.

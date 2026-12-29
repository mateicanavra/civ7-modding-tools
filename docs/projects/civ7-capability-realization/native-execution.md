# Native execution: what must cross the game boundary?

**Direction from the product owner.** Prefer a direct native operation to
UI automation. Keep immediate engine work synchronous. Let the in-game
Effect/oRPC service own genuinely asynchronous native work. Do not port
the display-queue workaround, automatic dismissal, blanket waiting or an
observation loop merely because an old caller used it.

**Engineering finding.** A synchronous engine function, a completed
client call, a Tuner response and a visible game outcome are different
things. Test them separately. The [three views](habitat-architecture.md)
show the intended ownership, not proof that all four boundaries work.

## Which launch produced this map?

The daemon must not dispatch Run until it can connect the accepted start,
the generated map and the **current load**. A matching seed proves none of
those links. A Controller boot identifies a document and a Tuner epoch
identifies a connection. Neither is a launch receipt.

At resource revision `9f6b93e12`, under `Base/modules/`:

- `core/ui/shell/create-panels/create-game-model.js:125-129` calls
  `startGame()` without consuming a result. The campaign GUID in
  `core/ui/shell/main-menu/main-menu.js:1619-1624` exists even if the
  player abandons setup.
- `base-standard/ui/automation/automation-test-support.js:664-677`
  distinguishes starting from loading, not which request succeeded.
  The same directory's `automation-test-load-game.js:24` handles
  `GameStarted` on load as well.
- The Swooper map entrypoint records admitted settings around generation.
  Another launch can reuse them and a save can retain them.

**Counterexample for the adapter.** Keep A's setup and fresh log. Supply
the first runtime snapshot from an unrelated B with the same seed and
dimensions. The Operations evidence check can match those inputs even
when B's snapshot ID and hash differ: nothing ties either to A. No use
of `Game.getHash()` as a launch identifier is established. Keep the
daemon's Run observation adapter absent (`observation: null` in
`apps/civ7-daemon/src/runtime/composition.ts`) until the test below can
reject that substitution. Offline Save does not need this adapter.

**What a fresh scripting log proves.** The daemon's
[Run reader](../../../apps/civ7-daemon/src/runtime/adapters/maps/fresh-log-files.ts)
checks one observation window. The log may initially be absent in an
existing directory if the file's creation time shows it appeared after
the baseline. Once seen, the file must keep its identity and every
sampled byte. The reader includes appends visible at the post-read size check.
Both lifecycle markers must use bounded JSON, even for one part. A gap,
a failure marker or extra generation fragments invalidate the evidence.
A single ordered pair supports generation
through the last sample only. It cannot exclude a later Restart or
identify the currently loaded game.

**Qualification, not live evidence.** In an authorized disposable game,
look for a native identifier or single-use handoff spanning all three
events. Stop if absent. With the same settings and installed script,
start A, start B, then reload A's save as C. Skip the first readback
in a second trial to test a missed transition.

```mermaid
flowchart LR
  req["Accepted start A"] --> gen["Generation A complete"]
  gen --> a["Current load A: confirm only with native link"]
  gen --> b["Start B, same seed: reject A as proof"]
  gen --> c["Reload C from A: reject A as proof"]
```

Rediscover the game after the shell changes and keep the target stable
during readback. If an accepted dispatch loses its response, report an
uncertain outcome and do not resend it. A newer log line alone cannot
resolve that uncertainty.

## Explore: remove the workaround from the plan

Which outcome does the author need? Inspect the rendered map without
changing player knowledge, reveal hidden terrain to a player, and keep
live sight over every tile are distinct. The [official UI](../../../.civ7/outputs/resources/Base/modules/base-standard/ui/district/district-health-manager.js)
distinguishes hidden, revealed under fog and visible. A filled minimap
does not prove persistent sight or unchanged gameplay.

| Lead | Evidence and disposition |
| --- | --- |
| Native Map panel: Explore All | Best lead for inspection. Installed Mac 1.5.1.38 contains distinct Explore All, Reveal All and Enable FOW labels. The [earlier investigation](../cli-command-taxonomy/workstream-record.md) D9-D11 described a render override and found no script binding on that build. A string proves neither a callable command nor its absence today. |
| `Visibility.revealAllPlots(playerId)` | [Existing CLI](../../../plugins/cli/topics/game/src/commands/game/map/visibility.ts) uses it for `--reveal`, not `--explore`. [Historical live evidence](../cli-command-taxonomy/HANDOFF-2026-06-11-live-validation.md) includes discovery effects. Disposable player mutation only; not an automatic substitute. |
| `WorldBuilder.MapPlots.setAllRevealed(playerId, revealed)` | [App UI inventory](../../system/direct-control/SIEVE-ENGINE-REFERENCE.md#worldbuilder-and-map-mutation-endpoints) records this editor endpoint. Its name is not evidence of render-only behavior or safe reversal. |
| `EFFECT_EXPLORE_ENTIRE_MAP` and `setFoWVisibility` | The [SDK constant](../../../packages/sdk/src/constants/EFFECT.ts) identifies a game effect. The installed executable groups the latter with WorldUI overlays. Neither proves a whole-world scripting command. |
| Tracked grants, visibility counters, queue suspension and purge | Reject for Explore, including fallback use. [September's 6,996 visible plots](../native-map-controls/earthlike-climate.md) used suspension. [October's report](../native-map-controls/relief-coherence.md) still had a wonder cinematic. Neither identifies a simpler replacement. |

The [June decision](../cli-command-taxonomy/workstream-record.md) D11
changed the default from fogged terrain to sustained visibility. Test the
author's actual view, not just a count. On the Pro, `dcd75d502a` extracted
the reveal wrapper **before** the June tracked-grant change `2e12d02b29`.
The September Huge 1018 receipt still used grants and queue suspension.
That rules out this wrapper as a later replacement, not all native paths.

At `f44ba7ca4`, review of available Mini sessions, local Git refs, the
pinned resource tree and installed game strings did not identify a later
callable Explore All. A second search on the Pro checked refs and reflogs
after July 31 for visibility, reveal, explore and fog operations across
TS, JS, MJS, Lua and Markdown, plus the stash inventory and archived viewer
scripts. No later binding surfaced. This cannot exclude a differently
named primitive, an unrecorded console session or a newer build.

The October 9 script receipt (`fog-off-receipt.json`, `--explore
--disposable --settle-ms 1200`) also used the tracked grant: visibility
rose from 7 to 2,280 with three cinematics and two popups suppressed.
That result does not qualify a native Explore command.

The old [proof corpus](PROOF-CORPUS.md) preserves questions about outcomes,
not a requirement to preserve grant calls.

**Two adjacent defects.** The [reveal wrapper](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/civ7-direct-control/src/play/map/visibility.ts)
can label 5 of 100 unchanged as already revealed and 5 to 6 as revealed.
Missing evidence is not a zero count. [Screenshot capture](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/services/civ7-control/src/service/modules/view/router/appshot-capture.ts)
also suspends and clears unrelated displays, then resumes the queue.
Do not do that for capture. Report an obscured frame if a non-destructive
native capture cannot provide a clean one. Explicit screen dismissal is a
different action, never a side effect of inspection.

**Qualification, not a runtime wait loop.** First compare the current
App UI and Tuner member inventories with the prior [owner probes](../civ7-direct-control/workstream/capability-inventory/owner-runtime-probes.md).
On an authorized disposable save, compare the native panel action and each
supported candidate on separate identical starts. Keep build, realm, boot,
player, map and camera fixed. Include hidden and fogged plots, an unrelated
prompt and a pre-suspended queue. Record the native return, revealed and
visible counts against the full plot count, render and discoveries at
invocation and at a later independent sample. Assert no queue or grant
writes, no lost prompts and no automatic repeat. For a render-only claim,
player knowledge must not change. For lasting visibility, require full
sight later. If only reveal passes, expose only reveal under its own name.

## Engine commands: from official files to typed calls

**Share the evidence. Keep execution in each realm.** Neither MapGen nor
Controller calls the other. When a map script and the game UI use the same
native method name, qualify each use independently. This applies to reads
as well as commands.

```mermaid
flowchart TD
    A["Pinned game files"] --> B["Materializer reads source maps and JS"]
    A --> C["Command IDs and metadata"]
    B --> D["Observed calls and evidence of realm membership"]
    C --> D
    D --> E{"Verified for this build and realm?"}
    E -->|"No"| U["Research inventory only"]
    E -->|"Yes"| F["Generated type in the matching game-api entry"]
    F -->|"Map script"| G["Swooper native adapter"]
    F -->|"Game UI"| H["Controller game operations"]
    classDef source fill:#244e83,color:#fff,stroke:#82bafa
    classDef admitted fill:#216044,color:#fff,stroke:#62cb95
    classDef held fill:#784b0c,color:#fff,stroke:#efbd51
    class A,B,C,D source
    class E,U held
    class F,G,H admitted
```

### What the generator knows

At `1fed20fce`, the [materializer](../../../apps/civ7-api-materializer/src/projection.ts)
records the build, snapshot digest, declaration sources, diagnostics and
unresolved dependencies in `@civ7/game-api`. Keep two kinds of evidence
distinct.

- [Realm membership](../../../apps/civ7-api-materializer/src/realms.ts)
  starts at official map configuration or UI registrations and follows
  retained **declaration** edges. Function bodies can use additional modules.
- [Module resolution](../../../apps/civ7-api-materializer/src/module-resolution.ts)
  maps selected absolute imports to declarations. The map app selects
  support modules explicitly. Controller selects ContextManager and its
  dependencies within the game UI set. Neither path discovers native globals.

### Terrain read across two realms

**Both callers pass two coordinates. A common numeric signature and
identical semantics remain unverified.** The Base snapshot for 1.5.1.38
(build 26660673, resources `9cca6c652`) gives these examples under
`Base/modules/base-standard/`.

| Shipped source | Evidence for `GameplayMap.getTerrainType(x, y)` | Limit |
| --- | --- | --- |
| `maps/archipelago.js:225–228` | The map loop compares the result with ocean and coast IDs. | No guarantee about freshness after a terrain write. |
| `ui/unit-flags/unit-flag-manager.js:397–405` | A game UI helper passes the result to `GameInfo.Terrains.lookup`. | Its loop allows `x == width`. This cannot establish valid bounds or wrapping. |
| `ui-next/tooltips/plot-tooltip/helpers.js:13–23` | The tooltip also checks `isLake` before labelling a coast as a lake. | Display logic cannot redefine the raw terrain key. This module is outside the game declaration set. |

To reproduce the comparison, match the SHA-256 of `.civ7-source-receipt.json`
to `provenance.receipt.sourceSnapshot.sourceReceiptSha256`. Parse Base JS
and embedded TS/TSX with TypeScript 6.0.3. Count direct call expressions
with the literal receiver and member above. Join each virtual module ID
to `catalog.realms.{map,game,shell}.moduleIds`.

The 16 JS files each match the call count in their embedded sources.
Counting each pair once gives **37 calls**, all with two arguments.
Eight fall in the map set, two in game UI, none in shell and 27 outside
all three. Nine of those 27 occur in `maps/map-utilities.js`, which
`map-resolution.json` explicitly resolves. Missing membership leaves
the realm unresolved. These counts exclude aliases and dynamic selectors.

**Why keep the arguments?** In an in-memory copy of embedded
`maps/archipelago.ts:285`, swapping `iX` and `iY` changed the source digest
and argument order. The count and TypeScript's `transpileDeclaration`
output stayed identical with the materializer's compiler options.
The snapshot detects changed bytes. Recording the ordered expressions
identifies the changed call even when the declaration stays the same.

**MapGen Core** uses `EngineAdapter`. Studio's worker and the CLI run the
Swooper recipe headlessly without the daemon or game. The release app runs
the same recipe with `src/runtime/map-script/adapter.ts` bound to the native
receiver. Its numeric result is a local expectation. MapGen owns when to
sample after maintenance and checks river metadata separately from terrain.

**Controller** binds the actual receiver in the current document.
Keep boot, viewer, observer and bounds checks. Recheck sight before
reading details and validate each numeric ID and row key. Hidden and
revealed cells carry no terrain. Discard the sample if the viewer or
individual visibility changes, even with identical totals. Copying the
map snapshot's integer coercion here could turn a missing value into zero.
See **Generating native signatures** in the [migration design](habitat-migration-design.md).

### Extending the evidence

Collect observations from [embedded sources](../../../apps/civ7-api-materializer/src/source-maps.ts)
before [declaration emit](../../../apps/civ7-api-materializer/src/declaration-emit.ts)
discards bodies. Keep these observations separate from callable types.

| Source in official Base | What it proves | What it cannot prove |
| --- | --- | --- |
| `modules/core/ui/cohtml.js`, `engine.call` | Named C++ handlers use a promise-returning bridge. | Which handlers are bound or what each resolves to. The shell's `create-game-model` wrapper drops the promise from `startGame`. |
| `modules/base-standard/data/unit-commands.xml` and gameplay schema | Command identifiers and metadata in a particular content set. | Payloads, eligibility or availability in another realm or DLC set. |
| Embedded `ui/interface-modes/interface-mode-add-to-army.ts` | A check uses an empty object; the request supplies X and Y. | That check and send share an input type. Both argument objects are typed as `any`. |

On Base 1.5.0.43 the stewards found 52 direct `engine.call` sites with
10 literal names in 960 embedded TS/TSX sources. The installed 1.5.1.38
sample had 53 sites with the same 10 names in 990 sources. Neither count
includes all JS or indirect selectors. Separately, 152 three-argument
`Game.*Commands.sendRequest` or `Game.*Operations.sendRequest` sites in
the pin included 107 nonliteral selectors. These counts are **uses**, not
the number of commands or supported signatures.

1. Traverse the TS AST and unmatched shipped JS. Keep revision, content
   set, source location, receiver, selector expression, argument tuple
   and result use. Deduplicate mapped JS against its source. Retain
   dynamic and unresolved expressions as such.
2. Join IDs, enums and declarations. Keep check and request distinct.
   Test the promise-discarding wrapper and mismatched payloads as negative
   controls. A module import or name match alone cannot establish a realm.
3. Emit callable types only with an authoritative signature or independent
   binding evidence for that build and realm. Reject unsupported variants.
   Test regeneration and drift before either consumer adopts a signature.
   Do not infer a typed native Explore command from its UI label.

## Controller: discriminate three boundaries

1. **Local invocation.** The mod creates the client inside the realm.
   Keep one versioned global entry over the public contract. It calls
   that client, not a second router. Execute an immediate native read or
   send once. Await a native completion only when the operation needs it.
2. **Host composition.** What supplies Play a Controller operation that
   reaches the game? In Habitat 0.28.2, [serviceDep and useService](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/runtime/definition/src/service.ts)
   refer to a service export. [Runtime construction](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/runtime/process-runtime/src/create-process-runtime.ts#L146-L182)
   constructs the sibling in that process. The lower level accepts semantic
   adapters, but [public startApp](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/sdk/src/app/start-app.ts)
   does not pass that override. A local factory with supplied dependencies
   is a control case, not proof of managed remote injection.
3. **Engine completion.** [Tuner](../../../resources/civ7-tuner/providers/local-socket/session.ts)
   returns response parts. It does not tell us whether Civ waits for a
   Promise, continues after returning, or stops the continuation. Neither
   Effect nor a successful socket reply settles that question.

For example, a native turn request can return immediately. If the caller
asked for dispatch, report that result. If the caller asked whether the turn
advanced, that is a separate claim. Prefer a native notification for it.
Do not require UI quiescence for either. A request interrupted after dispatch
has an unknown outcome, not automatic permission to send again.

### Local experiment

Reproduced with Habitat templates and SDK 0.28.2, oRPC 2.0.0-beta.54,
Effect 4.2.2, TypeBox 1.4.9, esbuild 0.28.1 and Node 24.24.0. Browser
IIFEs in Node VM, no external imports. Both needed `TextEncoder`.
**Not a live Civ or Tuner test.**

| Stimulus | Result |
| --- | --- |
| Plain synchronous handler or generator with Effect.sync | Client returned a Promise before the callback ran. Immediate JSON serialization yielded `{}`, not the eventual token. |
| Held Effect.promise | Callback started; settlement waited for explicit release. |
| Bad input / thrown error / bad output | BAD_REQUEST before callback / rejection after invocation / INTERNAL_SERVER_ERROR after callback. An error does not prove nothing happened. |
| Change simulated boot immediately after obtaining the Promise | Unguarded callback ran on the replacement. Checking expected boot next to the native action refused with zero sends. This demonstrates ordering, not actual engine interleaving. |

Replay the [VM fixture](habitat-migration-discovery-replay.md) with an
output object containing a string token. Inject a logging identity callback
via `deps`. Compare plain handler, generator yielding `Effect.sync` and
generator yielding `Effect.promise` over a manually resolved Promise.
Record call return, callback entry, fulfillment and rejection. Serialize
immediately, pass one `setImmediate`, then release. Change simulated boot
between call return and callback; compare against the original request.
Repeat on the admitted release before selecting the integration.

### What to prove next

| Owner | Smallest discriminating check | Decision |
| --- | --- | --- |
| Platform and Live Control | Packaged CLI and daemon each invoke a managed Play read without a host Controller implementation. Record one typed request to a test peer. Compare with ready inputs. | Require a supported public composition path. If only ready inputs work, report the minimal missing case upstream. No private override, new public binder or resource for an already owned socket. |
| Game Knowledge and Live Control | On the real build, compare direct value, resolved Promise, deferred value and rejection with distinct tokens. Read a single completion marker separately. Repeat through the bundled client in shell and game. | Prefer direct return if the token arrives. If only the marker arrives, investigate an existing native completion signal. If neither arrives, stop. No speculative mailbox or polling framework. |
| Play and Testing Design | Compare an immediate native action, a native rejection and an acknowledged but unfinished action. Change target between client invocation and callback. | At the last synchronous point, check the target tied to this request. Return immediate evidence. Do not make completion depend on a UI transition or silently repeat an uncertain send. |

Today a static search for Effect sleep/iterate/retry/repeat, timers and
poll calls finds 18 files under `services/civ7-control/src/service/modules`.
Review by kind: remove display choreography; prefer direct results or
native events for player actions; retain separate observation only for a
caller promise the native return cannot establish. A load across realms
or a user-requested watch is not evidence that a normal action must poll.
Timeouts bounding resource use are not gameplay completion algorithms.
The [bounded grid read](../native-map-controls/tuner-runtime-boundary.md)
already uses synchronous native getters. Keep its chunk limits. A host
timeout does not cancel native work, and synchronous does not mean cheap.

# Before the Habitat migration: reconcile the open stacks

**Goal:** Restore a single development baseline without restoring rejected
experiments, overwriting active work or losing a useful fix inside a stale PR.
**Owner:** Civ VII director. **Intake:** 2026-12-26, main `f56f6f5dc`.

## Decision matrix

The six groups below follow the actual GitHub base and head refs of all 15
open PRs at intake. "Covered" means the behavior is present elsewhere, not
that GitHub merged the draft. "Held" means closed without approving the
change. Resume from the pinned head only for the stated reason.

| Stack | PR and head | Decision | What survives |
| --- | --- | --- | --- |
| Studio | #1696 `5468a67ef` | Covered | #1745 serializes late subscription and replays after hello. See [handler tests](https://github.com/mateicanavra/civ7-modding-tools/blob/f56f6f5dcdeebda08c1bbc8f7b7250291a7a4a7a/packages/studio-server/test/handler.test.ts). |
| Studio | #1697 `a13a7ef81` | Superseded | #1701 and subsequent scoped Nx ignores. Do not ignore every possible workspace file. |
| Studio | #1698 `c80a5b0a7` | Superseded | #2067 uses [admitted configuration](https://github.com/mateicanavra/civ7-modding-tools/blob/f56f6f5dcdeebda08c1bbc8f7b7250291a7a4a7a/apps/mapgen-studio/src/app/hooks/useRunInGame.ts) and request-specific realization, not a selected file path. |
| Studio | #1699 `201719bed` | Split decision | Keep daemon state across UI edits per #2067. Carry only the readiness question below. |
| Habitat | #1808 `de256e20e` | Superseded | #1925 and [shared authority](../../../.habitat/AUTHORITY.md) replace the local platform buildout. |
| Habitat | #1809 `25d6f4331` | Superseded | The [command matrix](../habitat-harness/public-surface-compatibility-matrix.md) is historical, not an upgrade checklist. |
| Earth review | #2312 `6ea7dfc42` | Merged | Trace physical forcing through to the consumer before requiring more evidence. |
| Notebook | #2348 `837f9f395` | Merged | Read-only evidence, explanation and editing roles, separate from publication and scientific approval. |
| Notebook | #2349 `d58de6447` | Held | Retain the historical source revision. Promote individual reproducible findings, not the entire ten-question corpus. |
| Thermal | #2364 `ae8fc94d7` | Rejected candidate | [Experiment result](../native-map-controls/land-thermal-variance.md): 0.21034 C vs 1 C required. #2368 and #2369 took another route. |
| Thermal | #2365 `ff7b40a7b` | Recovered in #2378 | Only bounded diagnostic filenames and their tests. The package matched the parent exactly before replay. |
| Thermal | #2366 `984268a43` | Superseded | #2371 uses coldest-month evidence, not the older annual wetness-adjusted threshold. |
| Thermal | #2367 `ac9984216` | Recovered in #2379 | Only [the corrected basin record](../native-map-controls/basin-geometry.md#local-exit-repair-boundary). Do not restore the old classifier. |
| Ecology | #2374 `e5dbd8365` | Held | Desert water-stress candidate. Offline tests do not show what a fresh game loaded. |
| Ecology | #2375 `e53024ca4` | Held above #2374 | [Sagebrush comparison](https://github.com/mateicanavra/civ7-modding-tools/pull/2375#issuecomment-6134386526) changed resources and a start. Require native readback and explicit acceptance before release. |

## Recovered source review

**Workspace upgrade admitted; no recovery branch to merge.** Compared the
Pro source base `e73bbbd5f2` with main `a1418d209` and the migration design.
All 13 standing peers reviewed their domain. Some used public source and
sanitized comparisons only. Custody compared the recovered objects; the
director reconciled those results with present behavior and tests.

The ten named heads account for 84 commits; the other roots add 3,746.
Of 497 distinct nonempty patches, 128 match main history and 18 more have
a tree match on a variant. The remaining 351 are not 351 missing features:
review by affected owner, blob, deletion and successor below. The 18 records
without patch IDs include 17 empty changes and the Studio merge. Its second
parent brought design sync and tokens, not a new run authority (#2049, #2052).
This is coverage of workspace risk, not a claim of behavioral equivalence
for every experimental revision.

| Recovered work | Disposition and verification owner |
| --- | --- |
| Run in Game, UI and deployment | Covered or superseded by #2054, #2064, #2067 and #2074. Studio and Map Operations keep the deployment snapshot, no restart on missing setup rows, and refusal of false cancellation after mutation. Delivery must prove disputed-writer refusal before service substitution. |
| Stage identity, mod definition and typed arrays | #2093 owns identity; #2109 separates definition from realization. Do not restore the combined mod project. #2101 centralizes typed arrays; a distinct rule allowing an entire artifact to be a bare array has no current producer. Keep object admission; revisit with a producer and a negative fixture, not as a toolchain change. |
| CLI, Play and game knowledge | #2158 protects long JSON output and write failures. #2238 preserves quoted first-meet arguments. #2171 and #2191 supersede the older API corpus. CLI, Play and Game Knowledge keep command, generated-source and realm tests. |
| Tuner and service policy | #2164 owns provider lifetime. Do not restore retired service membership rules or a second Controller resource. Live Control must prove zero writes after pre-dispatch interruption, sibling success and one release before substitution. |
| Annual runoff, diagnostic paths, shoreline and studies | #2372 matches the runoff patch. Preserve #2378 slot-based filenames and #2379's local exit evidence. Map Studies retains #2373: one positive map in the eight-seed cohort passes; zero fails. |
| Regional thermal response and drylands | Hold #2374–75 together. The recovered thermal variant differs from #2364 on six of fourteen paths; do not transfer its verdict. Keep #2368–69 and #2371. MapGen must compare integration phases, controls and native outcomes before any new adoption. |
| Notebook, viewer and inquiry | #2348 supplies stewards, not a reader. Keep #2349 and the viewer designs as research inputs only. No runnable replacement is owed by Studio. The parked inquiry producer and consumer have no current equivalent; see [workstream](WORKSTREAM.md). Do not restore retired tooling or import ledgers. |

**Retention is a separate gate.** Custody reported an independent restoration
of all 269 refs and 138,408 objects from the Pro baseline and preserved
bundles. After retiring the temporary mirror, custody rebuilt both retained
research trees and the thermal commit and archive again. Map Studies owns
reader continuity and thermal provenance. The inquiry producer and consumer
remain in private custody for Platform. No recovered source is an input
to install, build or CI.

## Studio readiness

The [status reader](https://github.com/mateicanavra/civ7-modding-tools/blob/f56f6f5dcdeebda08c1bbc8f7b7250291a7a4a7a/packages/studio-server/src/liveGame/statusRead.ts)
can return a successful observation while the game is in shell or loading.
That is not authorization to explore, read terrain or start Autoplay.
Before migrating those operations, have the Controller and Play owners
evaluate each operation across shell, loading, App UI game and Tuner-ready
states. Treat #1699's proposed thresholds as a comparison, not policy.
Require zero dispatch on unsupported states, preserve the busy refusal and
keep status/setup visible. Verify server behavior separately from UI gating.
A confirmed product defect can ship independently of the migration.

## Local work and handoff

- #2377 landed the existing Stop-hook retirement and two missing Nx policy
  dependencies. The local verification hook remains in place.
- Three-way comparison matters after squash: compare each local head with
  the PR head and the mainline result on the files changed since the
  Graphite parent revision. At intake, all 21 local branches associated
  with merged PRs had matching non-documentation content at their merge
  results. Thirteen local heads differed from GitHub. Remaining differences
  were historical documentation or qualification updates.
- The planning brief and discovery are research, not authorization to build.
  [Read the native review](habitat-native-review.md) before selecting a
  design. Do not derive migration branches from this cleanup stack.
- Remote ref counts are not open PR counts. Do not prune archival branches
  from PR state alone. Check other checkouts for local-only material before
  deleting their refs or worktrees. Historical inputs and live deployment
  evidence have separate custody.

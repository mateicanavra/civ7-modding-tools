# Civ7 Service Capability Map

## Choose the owner by the question

Use the [application boundaries](../../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#application-boundaries)
for placement and the [selected callers](../../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#service-and-caller-contracts)
for grants. Historical Direct Control names describe intentions. Check the
selected client and its caller before promising behavior.

| Question | Owner and evidence |
| --- | --- |
| Which document answered? | The in-game Controller checks the realm and boot. The host link correlates the request and connection epoch. Tuner availability alone cannot establish player identity or a game outcome. |
| Did a native action run? | Controller uses a named operation with validated operands. Preserve any refusal, partial dispatch and immediate readback. It cannot replay an uncertain mutation. |
| Can the player act? | Play checks the invocation and interprets current Controller facts. A turn check cannot advance a turn. A path preview cannot establish arrival. |
| May another caller start, stop or cancel shared work? | Civ 7 Operations in the daemon reconciles the original request and owns exclusion through cleanup. For contested autoplay it delegates the player decision to Play. |
| Who edits a draft or reads saved setups? | Studio owns local editing and preview. The daemon supplies saved setup and catalog reads. Definition owners validate portable configuration. Host adapters perform installation. |

## Trace a manual seed read

For [CIV-127](../../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#manual-map-summary),
follow one Studio click through authenticated `control.reportedSeeds` to
`makePlayReader` → `map.summary` → Controller `game.mapSummary`. The daemon
checks the selected instance and game target, verifies the local player
and supplies read permission. The CLI uses the same Play read in process.

Preserve both signed values, including zero, or withhold both. Discard a
reply after replacement or disconnect. The current configuration cannot
establish which draft generated the map. Keep this read separate from the
watcher, setup editing and shared writes.

## Operation boundary

Name the intent, admitted input, evidence and possible failure. Identify who
can reconcile uncertainty and what would distinguish a successful outcome
from a dispatch. Check the [outcome model](../../../../docs/projects/civ7-capability-realization/OUTCOME-MODEL.md#civ7-play)
before translating evidence for a caller.

## Safety Rules

- Distinguish accepted intent, dispatch, observed acceptance and final outcome.
- Preserve stale, partial, unavailable, refused, and uncertain states.
- An uncertain play mutation keeps a stable no-repeat identity and requires
  reconciliation against the original game before any further decision.
- Relationship labels require official relationship, team, war, suzerain, or
  equivalent validator evidence. Owner inequality, contact, proximity, and
  attack legality are insufficient.
- Read-only live evidence should precede mutation evidence. Live mutation must
  be explicitly authorized and scoped to the current player and game state.

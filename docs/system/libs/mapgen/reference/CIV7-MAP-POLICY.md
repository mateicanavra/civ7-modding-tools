<toc>
  <item id="player-counts" title="Player counts"/>
  <item id="resource-facts" title="Resource facts"/>
  <item id="verification" title="Verification"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# Civ7 Map Policy

Pure official map facts and deterministic compliance helpers. This package does
not own resource selection, density, spacing, habitat targets, or engine calls.

## Player counts

Each `CIV7_STANDARD_MAP_SIZE_PRESETS` entry exposes `minPlayers` and
`maxPlayers` from the pinned `StandardMapSizes` setup rows. Generation checks
that `defaultPlayers` falls within those bounds and matches `GameInfo.Maps`.
For example, Huge defaults to ten players and allows up to twelve.

Use the bounds for draft validation. Keep the gameplay row intact.
`PlayersLandmass1` and `PlayersLandmass2` describe how the game distributes
starts. At launch, recheck the active age's size domain and the actual
participating slots in the shell.

## Resource Facts

`CIV7_POLICY_TABLES_V1.resourceRows` and `requireResourceRuntimeId` expose
`weight`, `minimumPerLandmass`, and `landmassUnique`. Omitted XML values resolve
from `Base/Assets/schema/gameplay/01_GameplaySchema.sql`: respectively `1`, `1`,
and `false`. Positive fractional weights are preserved, including gold `0.5`,
hides `0.25`, and tin `0.4`.

`resourceValidPlacementRows` in V1 carries biome, terrain, feature, and the
independent placement-row weight (schema default `1.0`). V0 retains its
three-index legality tuples. Keeping these official weights is factual evidence,
not a promise that a consumer implements Firaxis resource density.

The official common placement script applies minima to active resources with
legal candidates in each existing positive native landmass region, regardless
of staple or required-for-age status. Region zero has no regional floor.
`landmassUnique` denotes native two-group regional eligibility, not one resource
per connected island. Currently only cocoa, spices, sugar, and tea have that flag;
none is Antiquity-valid. Initial-age consumers must explicitly reject unique
admission until they implement the native group assignment.

The removed `MapResourceMinimumAmountModifier` has no replacement table or
zero-returning compatibility resolver. Curated corpus placeability dispositions
remain separate from official normalized facts and runtime-ID proof.

## Verification

`packages/civ7-map-policy` exposes runtime facts. Its private sibling
`packages/civ7-map-policy-tools` parses XML and SQL and checks tracked outputs.
It reads the hand-reviewed river metadata through the public `bun-source`
condition. Generation must also work before a policy build. Do not make the
generator depend on that build; the build already verifies its outputs.

`nx run civ7-map-policy:generate` owns tracked generated outputs. Build and check
verify their freshness. Resource tests compare every corpus entry and placement
tuple to the pinned XML, verify SQL defaults and malformed-value refusal, and
prove agreement between symbolic resource IDs, row slots, and generated facts.

## Ground truth anchors

- [Runtime facts: `packages/civ7-map-policy/src/index.ts`](../../../../../packages/civ7-map-policy/src/index.ts)
- [Generator tasks: `packages/civ7-map-policy-tools/project.json`](../../../../../packages/civ7-map-policy-tools/project.json)

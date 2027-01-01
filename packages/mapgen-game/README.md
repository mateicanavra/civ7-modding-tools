# MapGen game integration

Use `map` from `@civ7/mapgen-game` to declare a product with a Core recipe binding.
For a tile projection, use `recipe(id, stages, { effect: mapEffect(project) })`.
Core runs the projection as its last declared step. A staged recipe such as
Standard already owns its ordered terrain and placement effects.
The package root loads in a browser or build process without game modules.
A product owns its settings, defaults, release constraints and placement choices.

- Call `select()` for the default product or `select(envelope)` for a saved preset.
  Both check the recipe identity, latitude bounds, admitted settings and release constraints.
  Use `preset()` for a complete default envelope. For a new preset,
  `preset(metadata, edits)` resolves typed edits against recipe defaults.
  Pass the entire imported file to `select(file)`. An incomplete file fails validation.
- Compile the selection with explicit setup facts. Inspect the resulting program
  with `program.inspect()` and execute it once with `program.run(adapter)` or
  `program.runAsync(adapter)`. The headless factory `createMapHeadlessAdapter(facts)`
  uses the same size, roster and seed. A study can project the result with
  `selected.inspection?.(program.plan.setup, result)`.
- In the embedded script, pass the selected product to `register` from
  `@civ7/mapgen-game/loader`. Each roll uses the initialized grid and the current native seed or the signed Run seed. A failed initialization invalidates the previous setup.
- Build the native entry with `buildMapProgram` from `@civ7/mapgen-game/compiler`.
  Pass the selected product and program to `buildMapModFilePlan` from
  `@civ7/mapgen-game/registration`. It derives the shell row and game import
  from the same script path. The installer owns filesystem access.

The loader validates all projected cells before writing terrain. A projection can
supply only `cell`. For navigable rivers, project the underlying land and set
`riverClass: "NAVIGABLE"` on the river edge. Civ can read `NavRiver` from a
map but writes it as flat land, so the loader rejects it as base terrain.
Omitted rivers, vegetation, deposits and starts use native
generation. Wonder placement runs only when the product supplies a wonder policy.
Placement callbacks close at the end of their synchronous phase.

## Previewing a configured draft

Use `studioDraftSetup` and `supportsStudioDraftSetup` from `@civ7/mapgen-game/setup` for size
and total major-player choices. Defaults are suggestions. Huge defaults to ten and allows twelve.
These bounds describe the map. The native host still checks age, slots and options before Play.

Pass the same complete `MapHostSetup` to the selected product and the headless adapter. The grid
must match the named size. Supply signed map and game seeds separately and one player option row
per active ID in roster order. Only the map seed drives the physical model. A recipe with a setup
projector receives both seeds. Physical-only offline studies can still use `MapSetupInput` for
a custom grid without claiming a Civ size.

## Reading a generation log

`[MapGen] generation complete` appears after advanced start assignment. The JSON
records the selected map, signed seed, dimensions and count of validated starts.
It also counts land/water differences at generation end (navigable rivers count
as land) and vegetation writes whose immediate readback differed. Skipped proposals
do not count as writes. These observations cannot establish the state on turn one.

With authored rivers, `River intent/readback` reports nine counts after river
finalization and terrain repair. Read rows as intended class and columns as
observed class, both ordered none, minor, navigable. The adapter uses river
metadata as well as predicates. Later placement can still alter the map.

Wonder placement uses the active game definition, not the set of wonders known
to the preview. The adapter writes the native hash and checks the feature name
at the anchor and on every connected tile. The count must match the definition.
A known placement class with a fixed direction must also occupy the modeled
cells. For an unfamiliar class or a direction chosen by Civ, the connected
count does not establish rotation. A partial stamp stops generation.

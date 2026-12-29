<toc>
  <item id="purpose" title="Purpose"/>
  <item id="stages" title="Stages (standard recipe)"/>
  <item id="contract" title="Contract (requires/provides)"/>
  <item id="artifacts" title="Key artifacts"/>
  <item id="ops" title="Ops surface"/>
  <item id="config" title="Config + knobs posture"/>
  <item id="river-network-benchmark-contract" title="River network benchmark contract"/>
  <item id="projection" title="Engine projection notes (map-hydrology / map-rivers)"/>
  <item id="anchors" title="Ground truth anchors"/>
  <item id="open-questions" title="Open questions"/>
</toc>

# Hydrology domain

Learning companion: [Water and Relief Glossary](water-and-relief-glossary.md)
connects physical terms, current computations and practical interpretation.

## Purpose

Hydrology produces climate and water-cycle products for downstream consumption:

- baseline and final atmospheric precipitation, surface wetness and native rainfall codec,
- baseline potential demand for physical water accounting,
- atmospheric wind and moisture-transport state,
- ground-preserving basin routing over final Morphology topography,
- discharge and hydrography evidence,
- refined terrestrial indices (effective moisture, aridity, and freeze) and optional cryosphere products,
  and related diagnostics.

Hydrology also feeds engine-facing projection steps, which are explicitly
**projection-only**: `map-hydrology` materializes final atmospheric rainfall and
accepted lake water before engine elevation, and `map-rivers` materializes
the complete admitted dry-source network after elevation. All shipped maps
use this single physical/native chain. Unsupported cases are refused, not
automatically rerouted into another solver.

## Stages (standard recipe)

Physics stages:

- `hydrology-climate-baseline`
- `hydrology-hydrography`
- `hydrology-climate-refine`

Projection stage:

- `map-hydrology`
- `map-rivers`

See: [`docs/system/libs/mapgen/reference/STANDARD-RECIPE.md`](/system/libs/mapgen/reference/STANDARD-RECIPE.md).

## Contract (requires/provides)

Hydrology requires:

- Morphology topography evidence.

Hydrology provides:

- `artifact:hydrology.baselineClimateField` (annual-mean precipitation, surface wetness,
  native rainfall codec, potential demand, and its admitted parameters used by
  hydrography/refinement)
- `artifact:hydrology._internal.thermalField` (baseline annual mean ground/SST
  temperature and minimum circular one-twelfth-cycle mean, published as
  `surfaceTemperatureC` and `coldestMonthMeanSurfaceTemperatureC` in one named
  map-grid product consumed by refinement)
- `artifact:hydrology.climateField` (copied baseline atmospheric precipitation,
  surface wetness and codec; physical/ecological consumers use the float fields,
  while rainfall projection uses the codec)
- `artifact:hydrology.hydrography` (model-tagged drainage, discharge, and river
  classes; certified discharge is dry-cell evidence, with whole-body mixing in
  lake ledgers rather than signed wet-cell accumulation)
- `artifact:hydrology.riverNetwork` (upstream area, hierarchy, mouth, slope,
  and permanence fields consumed by river projection; certified mouths identify
  the first downstream lake separately from ocean termination)
- `artifact:hydrology.lakePlan` (model-tagged lake intent; certified strict wet
  footprints, water surfaces, bodies, budgets, and conservation evidence)
- `artifact:map.rivers.projectedRivers` (stable runtime id for the immutable
  complete authored dry-source writes;
  `map.rivers` identifies the product lane, not stage catalog ownership, and
  mutable engine readback is not retained)
- `artifact:hydrology.climateIndices` (final post-feedback annual temperature,
  moisture, demand, aridity and freezing descriptors, plus the explicitly
  baseline/pre-albedo coldest-month-like mean, for Ecology, placement and analysis)
- `artifact:hydrology.cryosphere` (cryosphere products; neutralized when knob disables it)

Hydrology projection also provides a payload-free external-state completion:

- `completion:map.rivers-plotted` gates consumers of final native river state.
  `artifact:map.rivers.projectedRivers` remains pre-materialization intent and
  therefore cannot substitute for this completion.

Rainfall projection has no completion: authored rivers consume physical
Hydrography artifacts, not native rainfall. Recipe order alone does not justify
an external-state dependency.

Accepted lake projection has no parallel completion:
`artifact:hydrology.projectedLakes` carries the immutable accepted physical
footprint required by elevation and terminal parity consumers. Certified
admission requires the complete planned footprint as water with COAST terrain;
the artifact is not a snapshot of native `isLake` classifications.

## Key artifacts

Hydrology's semantic products are cataloged by their owning module:

- `modules/climate/artifacts`: baseline/final climate, independent baseline/final
  surface temperature, indices, pressure and winds,
- `modules/cryosphere/artifacts`: snow, sea-ice, albedo, and frozen-ground state,
- `modules/hydrography/artifacts`: drainage, river-network, projection-ready lake
  intent, and immutable Civ7-projectable river intent.

The `modules/ocean` branch currently supplies invocation-local geometry, current,
and thermal state to climate composition; it does not publish a durable ocean artifact.

Surface-current U is eastward/increasing columns; V follows increasing rows,
not necessarily geographic north. The `wind-gyre-projection` owner derives row
orientation from the signed first-to-last latitude difference, with the same
descending/north-up fallback as atmospheric circulation for a flat ramp.
Ekman drift is geographically right of wind in the northern hemisphere and
left in the southern hemisphere. Basin gyres are clockwise in the north and
counterclockwise in the south; geometry-produced advisory coast tangents use
that same handedness. Zero latitude retains the existing northern-hemisphere
choice. This coordinate law does not change strengths, quantization, water
topology, smoothing or divergence projection, and does not establish an ocean
speed calibration or a boundary-current latitude-regime model.

Ocean thermal transport uses the existing `latitude-current-advection` strategy.
Its advection stencil interpolates the two adjacent hex rays bracketing the
upcurrent direction before applying water masks or bounded Y edges. A blocked
ray retains its original share at the destination cell; surviving water donors
are not renormalized. Zero current selects the destination itself. Geometry is
odd-R with row parity and periodic X, despite the grid helpers' legacy `OddQ`
names; aliased directions on narrow grids retain their separate weights.
The operation blends that geometric donor with the destination temperature by
`alpha = min(1, hypot(U, V) / I8_VECTOR_MAX_ABS)` before diffusion. Exact zero
retains self and full strength selects the donor directly. The producer clamps
components independently; radial saturation at the encoding scale of 127 is
an explicit thermal-consumer policy, not a producer norm bound. The operation
preserves its latitude initialization, fixed passes, water-only diffusion,
shelf mixing and SST-derived ice threshold. This relative-strength blend does
not specify metres per second, a travel distance or timestep, or globally
heat-conserving transport.

Source-limited moisture forcing uses the Core angular bracket with conservative
downwind stock transfers, marine supply and local extraction. Air crosses both
land and water; missing Y-edge transfers retain their stock. Supplied
phase/weather-member wind direction and normalized magnitude set transport
rates, without a latitude-band fallback. Calm wind disables transport, not
local source/extraction. Adaptive integration passes depend on grid spacing and
the authored reference speed; the prescribed interval and empirical rates do
not establish metres per second or millimetres per year.

The Standard authoring envelope allows zero through twice the shipped marine
supply (0–1800), background extraction (0–2.4), ascent extraction (0–8) and
wetness multiplier (0–2). The wet preset can raise the effective multiplier
to 2.3 after admission. The gradient reference is a divisor: 150–600 allows
half to double the shipped sensitivity without a singularity. Transport speed
is 0–80 so the fastest setting retains the shipped integration budget
(185 passes at width 84, 234 at width 106 per member). These are supported
input ranges, not physical calibration or caps on rainfall.

Only initially admitted external marine water supplies atmospheric moisture,
with prescribed SST, ice and wind dependence. Land and finite inland water are
not sources. Terrain extraction uses signed incoming ascent toward land, with
the admitted sea surface rather than marine bed elevation as the coastal datum.
Transported stock is invocation-local; published precipitation `P` is finite,
nonnegative Float32 without an upper rainfall-codec cap. Each weather member
publishes normalized surface wetness `W = clamp01(P / 200)` separately.

Baseline composition uses `computeMoistureAggregate` to average member P and W
independently, then `computePotentialDemand` with the resulting phase wetness and
ground temperature. The aggregate reduces phase P, W and demand with the full
seasonal weights. Annual W is not
recomputed from mean P: the member clamp does not commute with averaging.
The annual native `rainfallCodec` rounds the published annual P and caps it at
200; physical consumers never substitute that byte representation for P.

Aggregate river benchmark evidence is calculated and emitted by the Standard
recipe's Network metrics projector rather than retained as pipeline state.
Advisory terrain/wind climate diagnostics are derived by the climate module's
pure observation operation and remain invocation-local input to visualization.
Seasonal precipitation and surface-wetness amplitudes likewise remain invocation-local
evidence projected by the baseline step; no downstream pipeline consumer owns
or reads a retained precipitation/wetness seasonality product. The used
cold-season thermal scalar is separately owned by `thermalField` and forwarded
through `climateIndices`, not reconstructed from these diagnostics.

Baseline climate also publishes potential evaporative demand and its admitted
five-parameter calibration. The baseline step evaluates the shared
`computePotentialDemand` operation within its existing final seasonal samples
and averages demand, rather than applying a nonlinear temperature law to an
annual temperature mean. Refinement reuses the same parameters with its later
temperature/surface-wetness forcing. `computeLandWaterBudget` consumes that demand
and owns effective moisture and aridity; it does not own another PET law.
`computeLocalRunoff` consumes baseline annual P and this same-vintage mean seasonal
demand to approximate dry-ground annual yield; it never substitutes refined demand.
Invocation-local demand retains double precision until aridity is computed,
while published climate arrays remain Float32. Demand uses empirical rainfall
index units, not calibrated open-water evaporation or a depth-storage rate.

There is one ground-temperature computation owner: baseline climate. Refine
consumes `thermalField` and applies declared albedo feedback;
it does not recompute sunlight or elevation cooling with a second calibration.
Pressure consumes the same thermal operation's sea-level response separately
because that datum deliberately excludes ground lapse. It is not another
temperature algorithm. Baseline thermal and final climate indices are
successive immutable vintages, not competing algorithms. Refined demand uses
annual refined temperature and is therefore not generally equal to mean
seasonal demand under a nonlinear law; that approximation remains explicit.
Elevation lapse is per normalized model relief unit, not per physical meter.

Final climate publication copies baseline P, W and rainfall codec exactly on all
cells, including original marine water and resolved lake footprints. Refinement
does not manufacture additional precipitation or surface wetness from river
classes, nearby channels, or enclosed topographic basins. The unchanged albedo,
cryosphere, demand, budget and diagnostic operations receive that baseline forcing.
The final climate arrays do not alias the baseline arrays.

The terrestrial budget alone composes effective moisture as
`P + 0.35 * 255 * W` on resolved exposed land. It receives no river-class
input and adds no separate minor/major-river bonus. Resolved water has exactly
zero effective moisture, terrestrial PET and aridity. These remain empirical
indices, not soil-water storage or an actual evapotranspiration ledger; physical
basin/network accounting continues to consume the unchanged baseline P
and seasonal demand.

Local surface-water opportunity remains a separate source-led product from
resolved runoff, discharge and finite-body supply. It can support plant-effective
moisture and plant-water stress without changing atmospheric aridity, creating
precipitation, or withdrawing a second conserved supply from the physical ledger.

All shipped profiles use Climate's sole `periodic-cycle` sampling,
`daily-solar-fourier` forcing and `periodic-response` temperature strategies.
Circulation, surface currents and moisture forcing likewise have one strategy
each: `geostrophic-proxy`, `wind-gyre-projection` and `source-limited`.
Moisture aggregation uses `phase-reduction`. The baseline always derives ocean
geometry and performs the authored fixed coupling iterations, initializing prescribed SST
before the first atmosphere pass. Surface-current inputs still permit genuinely
optional basin/coast evidence within that one algorithm; the selected ocean
thermal `latitude-current-advection` law remains unchanged.
Pressure consumes the weighted mean and phase sea-level temperature from that
same family; ground temperature applies model-relief lapse once and prescribed
SST on water. Atmospheric and moisture reductions use the full weighted cycle,
while visualization selects two/four observations without changing annual
fields. Seasonal saturation metrics require the complete cycle and its explicit
phase/weight metadata. Superseded snapshot/instantaneous strategies and legacy
capture fallbacks are not production alternatives. The former atmosphere/current
`latitude` selectors and the retired evaporation, moisture-transport and
precipitation operation envelopes are refused at existing operation, step and
saved-config admission boundaries, not translated into guessed physics.
Circulation takes no seed input; deterministic
pressure and sampling still consume their original step-owned seed. Historical
receipts are retained separately. Algorithm retirement is not full Earth/profile quality
acceptance, which the existing metric study bank continues to measure.

## Ops surface

Hydrology composes four capability modules. Step contracts bind only the
operations they execute:

- `ocean`: ocean geometry, surface currents, and thermal state,
- `climate`: radiative and thermal forcing, atmospheric circulation, moisture transport,
  precipitation, and the terrestrial water budget,
- `cryosphere`: cryosphere state and albedo feedback,
- `hydrography`: drainage, discharge, causal river-network classification, and lake intent.

The Standard recipe uses operation contracts such as:

- `computeRadiativeForcing`
- `computeThermalState`
- `computeAtmosphericCirculation`
- `computeOceanSurfaceCurrents`
- `computeMoistureForcing`
- `computeMoistureAggregate`
- `projectRiverNetwork`
- `computeLocalRunoff`
- `computeDrainageBasins`
- `computeBasinNetwork`
- `classifyBasinRiverNetwork`
- `computeLandWaterBudget`
- `computePotentialDemand`
- `computeCryosphereState`, `applyAlbedoFeedback`

The single Standard `network` step orchestrates the bound operations;
operations do not call one another. It uses annual Number-precision dry-ground water yield, exact basin
geometry, baseline float P/seasonal demand, and whole-body conservation before publishing
consistent hydrography, lake, and river-network products. An unsupported result
publishes no partial authoritative network.

The sole `annual-water-yield` runoff strategy uses the fixed Turc-Pike partition:
approximate actual ET is `E=P*D/hypot(P,D)` and dry yield is `Q=P-E`, with zero
yield at zero precipitation and `Q=P` at zero demand. The implementation evaluates
an algebraically rationalized Q to retain tiny positive water-limited yield.
E is bounded by both water and energy availability; no extra infiltration or
surface-wetness loss is stacked onto it. The basin replaces dry Q with wet P-D
on its resolved wet footprint, rather than debiting demand a second time.
This is a long-term empirical partition in rainfall-index-equivalent units, not
storm runoff, seasonal soil storage, groundwater travel or calibrated Earth ET.

River projection is not a second physical model. Authored projection preserves every
classified dry source and receiver, rejecting blocked or invalid intent instead
of clipping sources or rerouting them. Mutation and readback remain local to
projection and observation steps.

## Config + knobs posture

The Standard recipe exposes bound operation envelopes directly and adds a
small set of stage knobs for product-level posture:

- `hydrology-climate-baseline` knobs: `dryness`, `temperature`, `seasonality`, `oceanCoupling`
- `hydrology-hydrography` knobs: `riverDensity` (river channel-class selection density)
- `hydrology-climate-refine` knobs: `cryosphere`

`hydrology-hydrography.water` is a closed `certified-sill-spill` contract with
four physical operation envelopes. `map-rivers` is configurationless and uses
Core's closed empty surface, not a redundant projection identity. All shipped profiles
use these contracts; lake count, area and singleton quotas are not physical
inputs. Retired solver/projection identities and their controls are rejected
by the owning schemas, not migrated into new physical coefficients.
The runoff envelope has an empty closed config. Its old `precipitation-attributed`
strategy and runoff-local `infiltrationFraction`/`humidityDampening` controls are
refused, not translated or silently ignored. The climate demand calibration's
separate `humidityDampening` remains active at its original owner.

Earthlike authors minor/major discharge percentiles of `0.74/0.95`; its
`normal` river-density posture preserves those values. The major selector
promotes connected upstream paths for navigable representation after physical
water and terrain evolution have resolved. Raising it retains more ordinary
land and minor rivers at the cost of fewer navigable corridors; it does not
change discharge, physical routing, lake storage, climate or certified water
accounting. Native passage remains a separate qualification.

Step schemas and their bound operation contracts remain the advanced
configuration surface. Knobs transform those admitted configs; they do not
replace or reconstruct their shape.
The baseline step's `potentialDemand` object owns PET coefficients; refinement
receives their admitted values through baseline climate instead of duplicating
authoring authority in its water-budget strategy.
The former `refinePrecipitation` envelope and refinement-stage `dryness` knob
are refused by current schema admission, not translated into replacement water
coefficients. Baseline `dryness` remains the existing atmospheric authoring knob.

## River network benchmark contract

The generic measurement, target, study, and proof contract is owned by
[`docs/system/libs/mapgen/benchmarks/BENCHMARKS.md`](/system/libs/mapgen/benchmarks/BENCHMARKS.md).
The Standard recipe's current river measurements, scale constraints, regime
interpretation, and Earth anchors live with the executable product in its
[Hydrology metric-family sheet](../../../../../../packages/swooper-physics/src/recipes/standard/metrics/studies/families/hydrology.md).

This domain reference owns Hydrology model and projection semantics only; it does
not duplicate recipe benchmark policy.

## Engine projection notes (map-hydrology / map-rivers)

The `map-hydrology` stage:

- is projection-only,
- writes every sample from final `artifact:hydrology.climateField` to the adapter exactly once,
- then projects static `artifact:hydrology.lakePlan` intent before engine elevation,
- and does not compute a second rainfall or lake model.

Physical water is
computed after erosion/islands but before exposed mountain/volcano selection;
that later selection reserves complete wet bodies and classified dry channels.
Projection admits whole certified footprints or fails, never removes lake cells
to rescue a landform conflict. Thermal forcing retains original marine geography,
while terrestrial ecology consumes original land minus physical wet cells.

The `map-rivers` stage consumes Hydrology hydrography after `map-elevation` has
built engine elevation, publishes immutable model-tagged river intent,
then keeps mutable Civ7 mutation/readback as local trace, metrics, and
visualization evidence. This matches Civ7's terrain lifecycle: static water
before elevation, rivers after elevation.

Hydrology routing is the canonical water-movement graph. It preserves original dry-ground
receivers except explicit exact-sill outlet connectors, mixes wet-body supply
and demand in body ledgers, and requires nonnegative outflows, acyclicity, and
marine termination. Its interior wet connectivity is not a per-cell signed
discharge budget. Initial Morphology hillslope shaping has no routing lane.
Dry sill connectors follow immutable raw receivers from selected frontier and
attained internal-saddle endpoints, only while finite ground equals the head.
Equal contour reachability alone neither admits contributing catchment nor
merges independently spilling pools. Declared attained saddles, actual admitted
connector intersections and supported delivery cycles establish contractions;
obsolete above-head junctions retire only after their replacement deliveries
settle. This distinguishes a known spill corridor from a newly invented
standing-water connection across otherwise independently drained land.
The NetworkStep privately composes certified solves with pure channel incision,
then asks Morphology to seal final integer ground and solves again on that
exact publication. Downstream rough-land planning consumes the final certified
upstream-area count, not a preliminary terrain-routing proxy.

Physical ground, certified spill-level water surface, and native numeric height
are distinct. Elevation projection converts ground into authored native intent;
it does not submit the certified spill field as a native lake-level command.
Native inland-water leveling can occur with or without `isLake`. Qualified
numeric adjustments require complete finite readback and stable local water,
COAST terrain, and native category; a physical wet mask alone is insufficient.
Ordinary dry land and original ocean retain exact numeric admission, apart from
the separately qualified stable native-lake exception on original water.
Neither native leveling nor lake classification feeds back into physical truth.

Hydrology river classes have distinct projection meanings:

- `riverClass` is the Hydrology-owned intent class. `0` means no channel,
  `1` means minor/headwater channel intent, and values `>=2` mean
  major/projectable channel intent. Values above `2` are reserved for future
  stream-order hierarchy and remain eligible for major-river projection.
- `riverClass=1` is minor-river intent and must not be promoted into
  `TERRAIN_NAVIGABLE_RIVER`. Certified projection writes native MINOR for every
  such dry source.
- `riverClass>=2` is major-river intent and is the only hydrology class eligible
  for MapGen-owned navigable terrain projection. Major truth is routed trunk
  truth, not a set of isolated discharge-threshold outlet tiles. Certified
  projection writes native NAVIGABLE for every such dry source, including lake
  inlets; it does not select a smaller visible trunk subset.

Civ7 river proof has two distinct surfaces:

- `TERRAIN_NAVIGABLE_RIVER` is a terrain row and can exist without Civ river
  metadata.
- `GameplayMap.getRiverType`, `GameplayMap.isRiver`, and
  `GameplayMap.isNavigableRiver` are river metadata/readback surfaces.

Live runtime evidence on 2026-06-09 reported `RiverTypes.NO_RIVER=-1`,
`RIVER_MINOR=0`, and `RIVER_NAVIGABLE=1`; those metadata values are cataloged in
the generated `@civ7/map-policy` table as `CIV7_BROWSER_TABLES_V0.riverTypes`,
re-exported by `CIV7_RIVER_TYPES_V0`. A same-run Studio/Civ proof
(`studio-run-in-game-mq6c38rf-n2p`) matched projected navigable terrain to live
`TERRAIN_NAVIGABLE_RIVER` exactly (`6/6`, zero terrain mismatches), while
`GameplayMap` still reported `NO_RIVER` metadata for those tiles. That proof is
historical evidence that terrain rows and river metadata are separate surfaces;
it is not the current product closure path.

The authored projection lowers every dry source/receiver to `setRiverInfo`, invokes
`finalizeRivers` once, and maintains native water data without procedural river
generation. It emits no river writes inside wet bodies. Final placement rereads
river classes against immutable `projectedRivers` intent. On the certified path,
the native map host emits a bounded `FINAL_RIVER_PARITY_V1` receipt. Headless
hosts can collect `map.rivers.finalParity` without emitting log lines.
Unavailable readback is explicit. Missing, extra, wrong-class, and
NAVIGABLE-terrain mismatches are separate evidence. This receipt is observational, not a runtime repair or abort.

Native class readback is not proof of directed edges, river-object continuity,
through-lake movement, or freshwater bonuses. Start planning's physical-lake
adjacency score is modeled opportunity, not a native freshwater observation.
The complete production-native qualification remains pending independently of
headless integration proof; bounded fixtures and current qualification limits
are recorded in the [integration packet](../../../../../projects/native-map-controls/basin-integration.md)
and [native river evidence](../../../../../projects/native-map-controls/rivers.md).

Historical writer evidence remains useful but does not describe the selected
authored branch: a 2026-06-10 same-seed run found that unbounded procedural
generation produced extra fragments while terrain-only authored materialization
produced no river metadata. Official resources were
refreshed through `bun run refresh:data`
against the installed Steam app on 2026-06-09 and stayed clean at snapshot
`fbc38ef`; spot checks of the installed app matched that snapshot for
`continents.js`, `archipelago.js`, tooltip helpers, `terrain.xml`, and
`unit-movement.xml`. Both the installed app and refreshed resources show map
scripts calling `modelRivers(...)`, `defineNamedRivers()`, and
`storeWaterData()`, with no public `setRiverValidationValues` callsite. The native
`TerrainBuilder.setRiverValidationValues` hook was probed in the disposable
`studio-run-in-game-mq6c38rf-n2p` session; it returned `undefined` and left all
river metadata counts unchanged (`river=0`, `navigableRiver=0`, `minorRiver=0`).
That historical probe did not qualify the hook for minor-river authoring; the
current authored branch uses the separately qualified writer described above.

## Ground truth anchors

- Stage definitions (knobs + step list):
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/baseline/index.ts`
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/hydrography/index.ts`
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/refine/index.ts`
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/projection/index.ts`
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/rivers/index.ts`
- Step contracts (truth stages):
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/baseline/steps/climate-baseline/config.ts`
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/hydrography/steps/network/config.ts`
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/refine/steps/climate-refine/config.ts`
- Step contracts (projection stage):
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/projection/steps/lakes/config.ts`
  - `packages/swooper-physics/src/recipes/standard/stages/hydrology/rivers/steps/plot-rivers/config.ts`
- Completion catalog: `packages/swooper-physics/src/recipes/standard/completions.ts`
- Policy: truth vs projection: `docs/system/libs/mapgen/policies/TRUTH-VS-PROJECTION.md`

## Open questions

- `artifact:hydrology._internal.windField` publishes atmospheric wind only. Ocean currents remain
  invocation-local baseline evidence for thermal coupling and visualization; promote them only if
  a downstream causal consumer emerges.

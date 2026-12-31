import { collectNaturalWonderPlotIndices, WATER_CLASS_COAST } from "@civ7/map-policy";
import placement from "../../../../../../domain/placement/index.js";
import { artifacts as placementStartArtifacts } from "../../../../../../domain/placement/modules/starts/artifacts/index.js";
import type { MapContext } from "@civ7/mapgen-core";
import {
  type ArtifactValueOf,
  createStep,
  type DeepReadonly,
  type Static,
} from "@civ7/mapgen-core/authoring";
import { config } from "./config.js";
import { projectStartAssignmentViz } from "./viz.js";
import { deriveResolvedCoastProjection } from "../../../../water-surface-parity.js";

type PlanStartsOutput = Static<(typeof placement.starts.ops.planStarts)["output"]>;
type StartAssignmentArtifact = ArtifactValueOf<typeof placementStartArtifacts.startAssignment>;
type StartSeatRecord = PlanStartsOutput["seats"][number];

/**
 * Loud degradation surfacing: every non-regional seat and every below-floor
 * spacing is reported in live logs and verbose traces. Selection authority
 * remains entirely with the plan-starts operation.
 */
function warnStartDegradations(
  context: MapContext,
  seats: DeepReadonly<PlanStartsOutput["seats"]>,
  emitRuntimeWarning: (message: string) => void
): void {
  const byRung = new Map<string, number[]>();
  for (const seat of seats) {
    if (seat.rung === "regional" && seat.plotIndex >= 0) continue;
    const key = seat.plotIndex < 0 ? "unseated" : seat.rung;
    const list = byRung.get(key) ?? [];
    list.push(seat.seatIndex);
    byRung.set(key, list);
  }
  for (const [path, seatIndices] of byRung) {
    emitRuntimeWarning(
      `[Placement] Start assignment degraded to ${path} for ${seatIndices.length} seat(s) ` +
        `(seat indices: ${seatIndices.join(", ")}); regional viability guarantees were relaxed for those seats.`
    );
    context.trace.event(() => ({
      type: "placement.starts.fallback",
      level: "warn",
      path,
      seats: seatIndices.length,
      seatIndices,
    }));
  }
  for (const seat of seats) {
    if (seat.plotIndex < 0 || !seat.imputedFlags.includes("spacing-below-floor")) continue;
    emitRuntimeWarning(
      `[Placement] Seat ${seat.seatIndex} seated below the hard spacing floor ` +
        `(achievedSpacing=${seat.achievedSpacing}); the alternative was an unseated player.`
    );
    context.trace.event(() => ({
      type: "placement.starts.spacingBelowFloor",
      level: "warn",
      seatIndex: seat.seatIndex,
      achievedSpacing: seat.achievedSpacing,
    }));
  }
  const reassigned = seats.filter((seat) => seat.imputedFlags.includes("region-reassigned"));
  if (reassigned.length) {
    const seatIndices = reassigned.map((seat) => seat.seatIndex);
    emitRuntimeWarning(
      `[Placement] ${reassigned.length} seat(s) region-reassigned (seat indices: ${seatIndices.join(", ")}). ` +
        "The requested landmass region had no regular start candidates in the selected resource support band."
    );
    context.trace.event(() => ({
      type: "placement.starts.regionReassigned",
      level: "warn",
      seats: reassigned.length,
      seatIndices,
    }));
  }
}

function cloneSeat(seat: DeepReadonly<StartSeatRecord>): StartSeatRecord {
  return {
    seatIndex: seat.seatIndex,
    playerId: seat.playerId,
    regionSlot: seat.regionSlot,
    realizedRegionSlot: seat.realizedRegionSlot,
    plotIndex: seat.plotIndex,
    rung: seat.rung,
    status: seat.status,
    tier: seat.tier,
    score: seat.score,
    components: { ...seat.components },
    achievedSpacing: seat.achievedSpacing,
    imputedFlags: [...seat.imputedFlags],
  };
}

/**
 * Stamps the operation's typed seat intents and builds the immutable assignment
 * product. Unfillable maps remain degraded data so the provider can publish
 * exact failure evidence before refusing to publish the placement result.
 */
function materializeStartAssignment(args: {
  context: MapContext;
  plan: DeepReadonly<PlanStartsOutput>;
  emitRuntimeWarning: (message: string) => void;
  setStartPosition: (plotIndex: number, playerId: number) => void;
}): StartAssignmentArtifact {
  const { context, emitRuntimeWarning, plan, setStartPosition } = args;
  const { width, height } = context.setup.dimensions;
  if (plan.width !== width || plan.height !== height) {
    throw new Error(
      `[Placement] Start plan dimensions ${plan.width}x${plan.height} do not match map ${width}x${height}.`
    );
  }
  const seats = plan.seats;
  let assigned = 0;
  const rungCounts = { regional: 0, openPool: 0, qualityRelaxed: 0, spacingRelaxed: 0 };
  const tierAssignments = { primary: 0, islandCluster: 0, marginal: 0, none: 0 };
  for (const seat of seats) {
    if (seat.plotIndex < 0) continue;
    setStartPosition(seat.plotIndex, seat.playerId);
    assigned++;
    if (seat.rung === "regional") rungCounts.regional++;
    else if (seat.rung === "open-pool") rungCounts.openPool++;
    else if (seat.rung === "quality-relaxed") rungCounts.qualityRelaxed++;
    else rungCounts.spacingRelaxed++;
    tierAssignments[seat.tier] += 1;
  }
  warnStartDegradations(context, seats, emitRuntimeWarning);

  return {
    width,
    height,
    positions: seats.map((seat) => seat.plotIndex),
    seats: seats.map(cloneSeat),
    fairnessReport: {
      tolerance: plan.fairnessReport.tolerance,
      parity: [...plan.fairnessReport.parity],
      worstPairGap: plan.fairnessReport.worstPairGap,
      balanced: plan.fairnessReport.balanced,
      swaps: plan.fairnessReport.swaps.map((swap) => ({ ...swap })),
      relaxations: plan.fairnessReport.relaxations.map((entry) => ({ ...entry })),
    },
    status: plan.status,
    assigned,
    unseatedCount: seats.length - assigned,
    rungCounts,
    primaryAssigned: tierAssignments.primary,
    islandClusterAssigned: tierAssignments.islandCluster,
    marginalAssigned: tierAssignments.marginal,
    noneAssigned: tierAssignments.none,
    candidateCount: plan.candidateCount,
    rejectionCounts: plan.rejectionCounts.map((entry) => ({
      reason: entry.reason,
      count: entry.count,
    })),
    tierCounts: { ...plan.tierCounts },
    inputCoverage: plan.inputCoverage.map((row) => ({ ...row })),
  };
}

function requireCompleteStartAssignment(assignment: DeepReadonly<StartAssignmentArtifact>): void {
  const seatCount = assignment.seats.length;
  if (seatCount > 0 && assignment.assigned === seatCount && assignment.unseatedCount === 0) {
    return;
  }
  throw new Error(
    `[Placement] Start assignment incomplete: assigned ${assignment.assigned} of ${seatCount} ` +
      `seat(s), with ${assignment.unseatedCount} unseated.` +
      (assignment.seats.some((seat) => seat.imputedFlags.includes("resource-support-unresolved"))
        ? " No complete start set meets the admitted resource support floor and equity band."
        : "")
  );
}

/**
 * Assigns player seats against the resource plan and final physical truth,
 * before the support pass adjusts resources and stamping makes them immutable.
 */
export const AssignStartsStep = createStep(config, {
  run: (context, stepConfig, ops, deps) => {
    const resourcePlan = deps.artifacts.resourcePlan.read();
    const landmassRegionSlotByTile = deps.artifacts.landmassRegionSlotByTile.read();
    const topography = deps.artifacts.topography.read();
    const landmasses = deps.artifacts.landmasses.read();
    const mountains = deps.artifacts.mountains.read();
    const volcanoes = deps.artifacts.volcanoes.read();
    const shelf = deps.artifacts.shelf.read();
    const coastline = deps.artifacts.resolvedCoastline.read();
    const hydrography = deps.artifacts.hydrography.read();
    const projectedLakes = deps.artifacts.projectedLakes.read();
    const projectedRivers = deps.artifacts.projectedRivers.read();
    const climateIndices = deps.artifacts.climateIndices.read();
    const pedology = deps.artifacts.pedology.read();
    const currentFeatureTypes = deps.engine.readCurrentMapFeatureTypes(context);
    const slotByTile = landmassRegionSlotByTile.slotByTile as Uint8Array;
    const { width, height } = context.setup.dimensions;
    const coastProjection = deriveResolvedCoastProjection({
      width,
      height,
      exposedLandMask: hydrography.exposedLandMask,
      externalWaterMask: topography.externalWaterMask,
      lakeMask: projectedLakes.lakeMask,
      shelfMask: shelf.shelfMask,
      coastalWater: coastline.coastalWater,
    });
    const plan = ops.starts(
      {
        playerIds: context.initialSetup.aliveMajorPlayerIds,
        gameSeed: context.initialSetup.gameSeed,
        width,
        height,
        landMask: hydrography.exposedLandMask as Uint8Array,
        navigableRiverMask: projectedRivers.riverMask,
        // NAV source intent is physical dry ground; accepted lakes and marine
        // coast are shallow transit even when native isLake reports otherwise.
        firstAgeTransitMask: Uint8Array.from(coastProjection.waterClass, (waterClass, cell) =>
          hydrography.exposedLandMask[cell] === 1 || waterClass === WATER_CLASS_COAST ? 1 : 0
        ),
        slotByTile,
        landmassIdByTile: landmasses.landmassIdByTile as Int32Array,
        landmassTileCounts: landmasses.landmasses.map((landmass) => landmass.tileCount),
        coastalLand: coastline.coastalLand as Uint8Array,
        distanceToCoast: coastline.distanceToCoast as Uint16Array,
        elevation: topography.elevation as Int16Array,
        fertility: pedology.fertility as Float32Array,
        effectiveMoisture: climateIndices.effectiveMoisture as Float32Array,
        surfaceTemperature: climateIndices.surfaceTemperatureC as Float32Array,
        aridityIndex: climateIndices.aridityIndex as Float32Array,
        riverClass: hydrography.riverClass as Uint8Array,
        lakeMask: projectedLakes.lakeMask as Uint8Array,
        mountainMask: mountains.mountainMask as Uint8Array,
        volcanoMask: volcanoes.volcanoMask as Uint8Array,
        naturalWonderPlotIndices: collectNaturalWonderPlotIndices(currentFeatureTypes),
        // Starts consume planned sites because resource stamping follows the
        // support-adjustment pass.
        plannedResourcePlotIndices: resourcePlan.intents.map((intent) => intent.plotIndex),
        resourceSupportRequirements: stepConfig.supportRequirements,
      },
      stepConfig.starts
    );
    const assignment = materializeStartAssignment({
      context,
      plan,
      emitRuntimeWarning: (message) => deps.engine.emitRuntimeWarning(context, message),
      setStartPosition: (plotIndex, playerId) =>
        deps.engine.setStartPosition(context, plotIndex, playerId),
    });
    deps.artifacts.startAssignment.publish(assignment);
    requireCompleteStartAssignment(assignment);
    return { plan, assignment };
  },
  viz: ({ observation, dimensions }) => projectStartAssignmentViz({ ...observation, dimensions }),
});

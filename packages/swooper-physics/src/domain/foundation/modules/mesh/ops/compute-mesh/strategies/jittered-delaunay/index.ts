import { createStrategy } from "@swooper/mapgen-core/authoring";
import { buildDelaunayMesh } from "@swooper/mapgen-core/lib/mesh";

import ComputeMeshContract from "../../contract.js";
import JitteredDelaunayDefinition from "./config.js";

const PLATE_COUNT_CLAMP_MIN = 2;
const CELL_COUNT_CLAMP_MIN = 1;

/**
 * Builds the deterministic jittered Delaunay mesh used as Foundation's common spatial substrate.
 * The mesh density follows authored plate scale rather than the later tile projection.
 */
const jitteredDelaunay = createStrategy(ComputeMeshContract, JitteredDelaunayDefinition, {
  normalize: (config) => {
    const scaledPlateCount = Math.max(PLATE_COUNT_CLAMP_MIN, config.plateCount | 0);
    return {
      ...config,
      plateCount: scaledPlateCount,
    };
  },
  run: (input, config) => {
    const width = input.width;
    const height = input.height;
    const rngSeed = input.rngSeed | 0;

    const cellCount = Math.max(
      CELL_COUNT_CLAMP_MIN,
      (config.plateCount | 0) * (config.cellsPerPlate | 0)
    );
    const relaxationSteps = config.relaxationSteps;

    return {
      mesh: buildDelaunayMesh({
        width,
        height,
        cellCount,
        relaxationSteps,
        rngSeed,
        label: "FoundationMesh",
      }),
    } as const;
  },
});

export default jitteredDelaunay;

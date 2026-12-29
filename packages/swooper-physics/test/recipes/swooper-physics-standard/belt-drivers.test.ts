import { expect, it } from "bun:test";
import { buildRecipeDag } from "@swooper/mapgen-core/authoring";
import { artifacts as projection } from "../../../src/domain/foundation/modules/projection/artifacts/index.js";
import { artifacts as terrain } from "../../../src/domain/morphology/modules/terrain/artifacts/index.js";
import { standardStageContractManifest } from "../../../src/recipes/standard/contract-manifest.js";

it("routes Foundation evidence through the coastal belt calculation before planning mountains", () => {
  const { edges } = buildRecipeDag({
    recipeId: "standard",
    namespace: "mod-swooper-maps",
    stages: standardStageContractManifest,
  });
  const projectedInputs = (stepId: string) =>
    edges
      .filter(({ from, to }) => from.stageId === "foundation-projection" && to.stepId === stepId)
      .map(({ artifact }) => artifact.id)
      .sort();

  expect(projectedInputs("landmass-plates")).toEqual(
    [
      projection.crustTiles.id,
      projection.tectonicHistoryTiles.id,
      projection.tectonicProvenanceTiles.id,
    ].sort()
  );
  expect(
    edges
      .filter(
        ({ to, artifact }) => to.stepId === "mountains" && artifact.id === terrain.beltDrivers.id
      )
      .map(({ from }) => from.stepId)
  ).toEqual(["landmass-plates"]);
  // Volcanoes, in the same stage, legitimately read the plate field.
  expect(projectedInputs("mountains")).toEqual([]);
  expect(projectedInputs("volcanoes")).toContain(projection.plates.id);
});

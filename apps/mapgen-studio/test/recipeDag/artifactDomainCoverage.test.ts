import { buildRecipeDag } from "@swooper/mapgen-core/authoring/recipe-dag";
import { parseArtifactPresentation } from "@swooper/mapgen-studio-ui";
import { swooperStudioRecipeDagSources } from "@swooper/swooper-physics/standard/dag";
import { describe, expect, it } from "vitest";
import { getRecipeDagId, STUDIO_RECIPE_ARTIFACTS } from "@/recipes/catalog";

function recipeDag(recipeKey: string) {
  const source = swooperStudioRecipeDagSources.find((source) => source.id === recipeKey);
  if (!source) throw new Error("Missing authored recipe DAG: " + recipeKey);
  return buildRecipeDag({
    namespace: source.namespace,
    recipeId: source.recipeId,
    recipeKey,
    title: source.title,
    stages: source.stages,
  });
}

describe("recipe DAG artifact domain coverage", () => {
  it.each(STUDIO_RECIPE_ARTIFACTS)(
    "preserves the authored stage and step order for $id",
    async ({ id, uiMeta }) => {
      const dag = recipeDag(getRecipeDagId(id));
      expect(uiMeta.stages.length).toBeGreaterThan(0);
      const order = (stage: { stageId: string; steps: readonly { fullStepId: string }[] }) => ({
        stage: stage.stageId,
        steps: stage.steps.map((step) => step.fullStepId),
      });
      expect(dag.stages.map(order)).toEqual(uiMeta.stages.map(order));
    }
  );

  it("classifies every bundled standard recipe artifact into a semantic icon domain", async () => {
    const recipeDagId = getRecipeDagId("standard");
    expect(recipeDagId).toBe("mod-swooper-maps/standard");
    const dag = recipeDag(recipeDagId);
    const artifactIds = new Set<string>();
    for (const stage of dag.stages) {
      for (const artifact of stage.artifactRequires) artifactIds.add(artifact.id);
      for (const artifact of stage.artifactProvides) artifactIds.add(artifact.id);
    }

    expect(artifactIds.size).toBeGreaterThan(0);
    const generic = Array.from(artifactIds)
      .map((id) => parseArtifactPresentation(id))
      .filter((artifact) => !artifact.domainId || artifact.domainId === "artifact");

    expect(generic).toEqual([]);
  }, 15_000);
});

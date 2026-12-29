import { parseArtifactPresentation } from "@civ7/mapgen-studio-ui";
import { describe, expect, it } from "vitest";
import { getRecipeDagId, loadRecipeDag, STUDIO_RECIPE_ARTIFACTS } from "@/recipes/catalog";

describe("recipe DAG artifact domain coverage", () => {
  it.each(STUDIO_RECIPE_ARTIFACTS)(
    "preserves the authored stage and step order for $id",
    async ({ id, uiMeta }) => {
      const dag = await loadRecipeDag(id);
      expect(dag.recipeKey).toBe(getRecipeDagId(id));
      expect(uiMeta.stages.length).toBeGreaterThan(0);
      const order = (stage: { stageId: string; steps: readonly { fullStepId: string }[] }) => ({
        stage: stage.stageId,
        steps: stage.steps.map((step) => step.fullStepId),
      });
      expect(dag.stages.map(order)).toEqual(uiMeta.stages.map(order));
    }
  );

  it("classifies every bundled standard recipe artifact into a semantic icon domain", async () => {
    const dag = await loadRecipeDag("standard");
    expect(dag.recipeKey).toBe("mod-swooper-maps/standard");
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

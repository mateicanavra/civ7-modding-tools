import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { studioRecipeUiMeta } from "@swooper/swooper-physics/standard/artifacts";
import { expect, test } from "vitest";
import { createHostReads } from "../../src/runtime/adapters/host-reads.js";
import { RecipeDagNotFound } from "../../src/runtime/adapters/recipe-dag.js";

const reads = createHostReads({ repoRoot: import.meta.dirname });

test("projects the Standard contract in the same authored order as the UI artifact", async () => {
  const recipeId = "mod-swooper-maps/standard";
  const dag = await reads.recipeDag({ recipeId });
  expect(dag.recipeKey).toBe(recipeId);
  expect(dag.edges.length).toBeGreaterThan(0);
  expect(dag.stages.length).toBeGreaterThan(0);
  const order = (stage: { stageId: string; steps: readonly { fullStepId: string }[] }) => ({
    stage: stage.stageId,
    steps: stage.steps.map((step) => step.fullStepId),
  });
  expect(dag.stages.map(order)).toEqual(studioRecipeUiMeta.stages.map(order));
  expect(JSON.parse(JSON.stringify(dag))).toEqual(dag);
});

test.each(["standard", "mod-swooper-maps/missing", "../../recipe.ts"])(
  "rejects an unregistered diagram identity: %s",
  async (recipeId) => {
    await expect(reads.recipeDag({ recipeId })).rejects.toBeInstanceOf(RecipeDagNotFound);
  }
);

test("the daemon diagram bundle loads authored contracts but no executable Swooper steps", async () => {
  const directory = await mkdtemp(join(tmpdir(), "civ7-diagram-"));
  try {
    const entry = fileURLToPath(
      new URL("../../src/runtime/adapters/recipe-dag.ts", import.meta.url)
    );
    const metafile = join(directory, "graph.json");
    execFileSync("bun", [
      "build",
      entry,
      "--target=bun",
      "--conditions=bun-source",
      "--outfile",
      join(directory, "reader.js"),
      `--metafile=${metafile}`,
      "--abs-paths=metafile",
    ]);
    const graph = JSON.parse(await readFile(metafile, "utf8"));
    const inputs = Object.keys(graph.inputs)
      .map((id) => id.replaceAll("\\", "/"))
      .filter((id) => id.includes("packages/swooper-physics/"));
    expect(inputs.some((id) => id.endsWith("/contract-manifest.ts"))).toBe(true);
    expect(
      inputs.filter((id) =>
        /\/(?:dist\/|(?:recipe|step|router)\.ts$|strategies\/[^/]+\/index\.ts$)/.test(id)
      )
    ).toEqual([]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}, 15_000);

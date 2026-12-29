import type { RecipeDagView } from "../components/panels/recipe-dag/layout.js";

/**
 * A display-only graph for the PipelineStage story. It has no dependency on a server response.
 *
 * INVARIANT (mirrored by the story): every id in the story's `expandedStageIds`
 * must equal one of the `stages[].stageId` defined here. The story expands
 * "relief", which exists below.
 */
type ArtifactRef = RecipeDagView["stages"][number]["artifactRequires"][number];
type Step = RecipeDagView["stages"][number]["steps"][number];
type Edge = RecipeDagView["edges"][number];

const ref = (id: string): ArtifactRef => ({ id });

const step = (
  stageId: string,
  stepId: string,
  orderInStage: number,
  requires: string[],
  provides: string[]
): Step => ({
  stepId,
  fullStepId: `${stageId}.${stepId}`,
  orderInStage,
  artifactRequires: requires.map(ref),
  artifactProvides: provides.map(ref),
});

const edge = (artifact: string, from: string, to: string): Edge => ({
  artifact: ref(artifact),
  from: { stageId: from },
  to: { stageId: to },
  internal: false,
});

/**
 * Deterministic five-stage recipe graph shared by DAG stories and layout tests.
 * Stage ids, artifact counts, and edge endpoints intentionally agree so the fixture exercises
 * expansion, cross-domain routing, and one missing-consumer diagnostic without a server response.
 */
export const recipeDagFixture: RecipeDagView = {
  title: "Standard",
  stages: [
    {
      stageId: "plates",
      order: 0,
      steps: [
        step("plates", "seedPlates", 0, [], ["crust"]),
        step("plates", "driftPlates", 1, ["crust"], ["plates"]),
      ],
      artifactRequires: [],
      artifactProvides: [ref("crust"), ref("plates")],
      inboundArtifactEdgeCount: 0,
      outboundArtifactEdgeCount: 2,
      internalArtifactEdgeCount: 1,
    },
    {
      stageId: "relief",
      order: 1,
      steps: [
        step("relief", "upliftRanges", 0, ["crust"], ["elevation"]),
        step("relief", "carveBasins", 1, ["elevation"], ["landmask"]),
      ],
      artifactRequires: [ref("crust")],
      artifactProvides: [ref("elevation"), ref("landmask")],
      inboundArtifactEdgeCount: 1,
      outboundArtifactEdgeCount: 3,
      internalArtifactEdgeCount: 1,
    },
    {
      stageId: "coastlines",
      order: 2,
      steps: [step("coastlines", "traceCoast", 0, ["landmask"], ["coast"])],
      artifactRequires: [ref("landmask")],
      artifactProvides: [ref("coast")],
      inboundArtifactEdgeCount: 1,
      outboundArtifactEdgeCount: 1,
      internalArtifactEdgeCount: 0,
    },
    {
      stageId: "rivers",
      order: 3,
      steps: [
        step("rivers", "accumulateFlow", 0, ["elevation"], ["flow"]),
        step("rivers", "routeRivers", 1, ["flow", "coast"], ["rivers"]),
        step("rivers", "carveValleys", 2, ["rivers"], ["valleys"]),
      ],
      artifactRequires: [ref("elevation"), ref("coast")],
      artifactProvides: [ref("rivers"), ref("flow"), ref("valleys")],
      inboundArtifactEdgeCount: 2,
      outboundArtifactEdgeCount: 1,
      internalArtifactEdgeCount: 2,
    },
    {
      stageId: "biomes",
      order: 4,
      steps: [
        step("biomes", "classifyBiomes", 0, ["rivers", "elevation"], ["biomes"]),
        step("biomes", "scatterVegetation", 1, ["biomes"], ["vegetation"]),
      ],
      artifactRequires: [ref("rivers"), ref("elevation")],
      artifactProvides: [ref("biomes"), ref("vegetation")],
      inboundArtifactEdgeCount: 2,
      outboundArtifactEdgeCount: 0,
      internalArtifactEdgeCount: 1,
    },
  ],
  edges: [
    edge("crust", "plates", "relief"),
    edge("landmask", "relief", "coastlines"),
    edge("elevation", "relief", "rivers"),
    edge("coast", "coastlines", "rivers"),
    edge("elevation", "relief", "biomes"),
    edge("rivers", "rivers", "biomes"),
  ],
  diagnostics: [
    {
      kind: "artifact-consumer-missing",
      artifact: ref("valleys"),
    },
  ],
};

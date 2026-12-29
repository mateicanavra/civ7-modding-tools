import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { RecipeDagView } from "../src/components/panels/recipe-dag/layout.js";
import {
  PIPELINE_EDGE_INK,
  PipelineStage,
} from "../src/components/panels/recipe-dag/PipelineStage.js";

// Behavioral pins PORTED from the merged feature's RecipeDagView.test.tsx
// (handoff §1/§4: the chrome was re-expressed in the redesign's language, so
// the semantic assertions move here — selection vs expansion, label
// selectability, focus accents, z-order — while palette literals become the
// token-driven equivalents).

describe("PipelineStage", () => {
  it("renders derived domain bands, stage nodes, artifact labels, and sequential steps", () => {
    const html = renderToStaticMarkup(
      <PipelineStage
        recipeId="mod-swooper-maps/standard"
        dag={recipeDag()}
        status="ready"
        error={null}
        expandedStageIds={new Set(["shape"])}
        selectedStageId="shape"
        onToggleStage={vi.fn()}
        onSelectStage={vi.fn()}
        topInset={96}
        bottomInset={88}
      />
    );

    expect(html).toContain("Swooper Maps / Standard");
    expect(html).toContain("shape");
    expect(html).toContain("climate");
    expect(html).toContain("Sources");
    expect(html).toContain(">hydrography<");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-expanded="true"');
    // Ids are useId-derived (instance-scoped); assert the LINKAGE, not a
    // literal: the expanded toggle controls a steps panel that exists.
    const controlsMatch = html.match(/aria-controls="([^"]*-steps)"/);
    expect(controlsMatch).not.toBeNull();
    expect(html).toContain(`id="${(controlsMatch as RegExpMatchArray)[1]}"`);
    expect(html).toContain('data-stage-expanded="true"');
    expect(html).toContain("z-index:95");
    // Same for the SVG markers: the active edge's marker-end must reference
    // the marker id the defs actually declare.
    const activeMarker = html.match(/<marker id="([^"]*-arrow-active)"/);
    expect(activeMarker).not.toBeNull();
    expect(html).toContain(`marker-end="url(#${(activeMarker as RegExpMatchArray)[1]})"`);
    expect(html).toContain('stroke="#f59e0b"');
    expect(html).toContain('aria-label="Select dependency hydrography"');
    expect(html).toContain('data-edge-label-selected="false"');
    expect(html).toContain("Step 1: seed");
    expect(html).toContain("Creates");
  });

  it("keeps connector paths and labels neutral before selection", () => {
    const html = renderToStaticMarkup(
      <PipelineStage
        recipeId="mod-swooper-maps/standard"
        dag={recipeDag()}
        status="ready"
        error={null}
        expandedStageIds={new Set()}
        selectedStageId={null}
        onToggleStage={vi.fn()}
        onSelectStage={vi.fn()}
        topInset={96}
        bottomInset={88}
      />
    );

    // Idle graph: connectors carry the neutral token ink, labels ride the
    // neutral popover pill, no domain accent leaks into inline styles.
    expect(html).toContain(`stroke="${PIPELINE_EDGE_INK}"`);
    expect(html).toContain("border-border bg-popover text-muted-foreground");
    expect(html).toContain(" L ");
    const idleMarker = html.match(/<marker id="([^"]*-arrow)"/);
    expect(idleMarker).not.toBeNull();
    expect(html).toContain(`marker-end="url(#${(idleMarker as RegExpMatchArray)[1]})"`);
    expect(html).not.toContain("border-color:#f59e0b");
  });

  it("surfaces projection diagnostics in the warning panel", () => {
    const dag = recipeDag();
    const withDiagnostics: RecipeDagView = {
      ...dag,
      diagnostics: [
        {
          kind: "artifact-consumer-missing",
          artifact: { id: "artifact:hydrology.hydrography" },
        },
      ],
    };
    const html = renderToStaticMarkup(
      <PipelineStage
        recipeId="mod-swooper-maps/standard"
        dag={withDiagnostics}
        status="ready"
        error={null}
        expandedStageIds={new Set()}
        selectedStageId={null}
        onToggleStage={vi.fn()}
        onSelectStage={vi.fn()}
        topInset={96}
        bottomInset={88}
      />
    );

    expect(html).toContain("Artifact diagnostics");
    expect(html).toContain("artifact-consumer-missing");
  });
});

function recipeDag(): RecipeDagView {
  return {
    title: "Swooper Maps / Standard",
    stages: [
      {
        stageId: "shape",
        order: 0,
        steps: [
          {
            stepId: "seed",
            fullStepId: "mod-swooper-maps.standard.shape.seed",
            orderInStage: 0,
            artifactRequires: [],
            artifactProvides: [{ id: "artifact:hydrology.hydrography" }],
          },
        ],
        artifactRequires: [],
        artifactProvides: [{ id: "artifact:hydrology.hydrography" }],
        inboundArtifactEdgeCount: 0,
        outboundArtifactEdgeCount: 1,
        internalArtifactEdgeCount: 0,
      },
      {
        stageId: "climate",
        order: 1,
        steps: [
          {
            stepId: "temperature",
            fullStepId: "mod-swooper-maps.standard.climate.temperature",
            orderInStage: 0,
            artifactRequires: [{ id: "artifact:hydrology.hydrography" }],
            artifactProvides: [],
          },
        ],
        artifactRequires: [{ id: "artifact:hydrology.hydrography" }],
        artifactProvides: [],
        inboundArtifactEdgeCount: 1,
        outboundArtifactEdgeCount: 0,
        internalArtifactEdgeCount: 0,
      },
      {
        stageId: "isolated",
        order: 2,
        steps: [
          {
            stepId: "note",
            fullStepId: "mod-swooper-maps.standard.isolated.note",
            orderInStage: 0,
            artifactRequires: [],
            artifactProvides: [],
          },
        ],
        artifactRequires: [],
        artifactProvides: [],
        inboundArtifactEdgeCount: 0,
        outboundArtifactEdgeCount: 0,
        internalArtifactEdgeCount: 0,
      },
    ],
    edges: [
      {
        artifact: { id: "artifact:hydrology.hydrography" },
        from: { stageId: "shape" },
        to: { stageId: "climate" },
        internal: false,
      },
    ],
    diagnostics: [],
  };
}

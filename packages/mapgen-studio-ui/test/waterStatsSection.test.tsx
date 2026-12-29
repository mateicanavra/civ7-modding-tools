import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  type WaterStatsLayerRef,
  type WaterStatsRow,
  WaterStatsSection,
  type WaterStatsSectionProps,
  type WaterStatsSummary,
} from "../src/components/composites/WaterStatsSection.js";
import { TooltipProvider } from "../src/components/ui/tooltip.js";

// Water stats pins: the ExplorePanel surface is a STATS section — semantic
// counts (plan vs preview, warning emphasis) plus layer-jump chips. Proof
// vocabulary (claim words, lane eyebrows, acceptance rows) must NOT render:
// claim bookkeeping lives in the semantic module and project docs, not in
// product chrome. Fixtures are typed against the package-owned NARROW
// structural types (the app's wide viz types conform structurally); the wide
// proof-vocabulary fields (lane, claimStatus, evidence, …) are no longer part
// of the contract — the render-absence pins below still hold.

function makeRef(overrides: Partial<WaterStatsLayerRef> = {}): WaterStatsLayerRef {
  return {
    dataTypeKey: "map.rivers.projectedRiverMask",
    layerKey: "step-a::map.rivers.projectedRiverMask::tile.hexOddQ::grid",
    label: "Projected river mask",
    presentation: {
      categoryLabel: "Projection plan",
      palette: {
        activeColor: "#0f766e",
      },
    },
    ...overrides,
  };
}

function makeRow(overrides: Partial<WaterStatsRow> = {}): WaterStatsRow {
  return {
    rowKey: "projection-plan",
    label: "Navigable river plan",
    counts: { layers: 1, projected: 12 },
    layerRefs: [makeRef()],
    ...overrides,
  };
}

function makeSummary(rows: readonly WaterStatsRow[]): WaterStatsSummary {
  return { rows };
}

function renderSection(overrides: Partial<WaterStatsSectionProps> = {}) {
  return renderToStaticMarkup(
    <TooltipProvider>
      <WaterStatsSection
        summary={makeSummary([makeRow()])}
        onLayerSelect={vi.fn()}
        expanded
        onExpandedChange={vi.fn()}
        {...overrides}
      />
    </TooltipProvider>
  );
}

describe("WaterStatsSection (water stats)", () => {
  it("renders one stats line per data family with its semantic counts", () => {
    const html = renderSection({
      summary: makeSummary([
        makeRow(),
        makeRow({
          rowKey: "hydrology-truth",
          label: "Drainage truth",
          counts: { layers: 3, rivers: 562 },
          layerRefs: [],
        }),
      ]),
    });

    expect(html).toContain("Navigable river plan");
    expect(html).toContain("projected 12");
    expect(html).toContain("Drainage truth");
    expect(html).toContain("rivers 562");
  });

  it("drops manifest-inventory counts (layers/shown/debug) from the chips", () => {
    const html = renderSection();
    expect(html).not.toContain("layers 1");
  });

  it("renders no proof vocabulary — claim words, lane eyebrows, status dots are gone", () => {
    const html = renderSection({
      summary: makeSummary([makeRow(), makeRow({ rowKey: "x", counts: { terrain: 9 } })]),
    });

    expect(html).not.toContain("inspect");
    expect(html).not.toContain(">open<");
    expect(html).not.toContain(">ready<");
    expect(html).not.toContain("bg-success");
    expect(html).not.toContain("bg-destructive");
  });

  it("hides bookkeeping rows that carry no counts and no layers", () => {
    const html = renderSection({
      summary: makeSummary([
        makeRow(),
        makeRow({ rowKey: "acceptance", label: "Product closure", counts: {}, layerRefs: [] }),
      ]),
    });

    expect(html).not.toContain("Product closure");
  });

  it("counts distinct layer keys even when rows share a layer or a type has two steps", () => {
    const summary = makeSummary([
      makeRow(),
      makeRow({ rowKey: "other", layerRefs: [makeRef(), makeRef({ layerKey: "step-b" })] }),
    ]);
    expect(renderSection({ summary, expanded: false })).toContain("2 layers");
  });

  it("makes no comparison for a layer with absent or zero measurements", () => {
    const cases: WaterStatsRow["counts"][] = [{ layers: 1 }, { layers: 1, mismatch: 0 }];
    for (const counts of cases) {
      const summary = makeSummary([makeRow({ counts })]);
      const header = renderSection({ summary, expanded: false });
      expect(header).toContain("1 layer<");
      expect(header).not.toMatch(/baseline|mismatched|text-warning|Water warnings/);
      const details = renderSection({ summary });
      expect(details.includes("mismatch 0")).toBe("mismatch" in counts);
      expect(details).not.toContain("text-warning");
    }
  });

  it("flags overlapping masks without adding their counts", () => {
    const summary = makeSummary([
      makeRow({ counts: { mismatch: 1 } }),
      makeRow({
        rowKey: "apply",
        counts: { "fp rejected": 1, "all feature rejects": 2 },
        layerRefs: [makeRef({ layerKey: "fp" }), makeRef({ layerKey: "all" })],
      }),
    ]);
    const header = renderSection({ summary, expanded: false });
    expect(header).toContain("3 layers");
    expect(header).toContain('aria-label="Water warnings"');
    expect(header).toContain("text-warning");
    expect(header).not.toMatch(/mismatched|4 (warnings|tiles|plots)/);
    const details = renderSection({ summary });
    expect(details).toContain("Preview tiles");
    expect(details.match(/text-warning/g)).toHaveLength(3);
    expect(details).toContain("mismatch 1");
    expect(details).toContain("fp rejected 1");
    expect(details).toContain("all feature rejects 2");
  });

  it("distinguishes plan and apply input jumps even for equal counts", () => {
    const html = renderSection({
      summary: makeSummary([
        makeRow({
          label: "Floodplain intent",
          counts: { plan: 14, "apply input": 14 },
          layerRefs: [
            makeRef({
              layerKey: "plan",
              dataTypeKey: "ecology.features.floodplainIntentMask",
              label: "Plan Floodplains",
            }),
            makeRef({
              layerKey: "apply",
              dataTypeKey: "map.ecology.features.floodplainIntentMask",
              label: "Features Apply input",
            }),
          ],
        }),
      ]),
    });
    expect(html).toContain("plan 14");
    expect(html).toContain("apply input 14");
    expect(html).toContain(">plan<");
    expect(html).toContain(">apply input<");
    expect(html).toContain('aria-label="Plan Floodplains ·');
    expect(html).toContain('aria-label="Features Apply input ·');
  });

  it("keeps each repeated mask jump paired with its own warning badge", () => {
    const layerRefs = [1, 2, 3, 4, 5].map((layerNumber) =>
      makeRef({
        layerNumber,
        layerKey: `step-${layerNumber}`,
        dataTypeKey: "map.rivers.riverMismatchMask",
        label: "River mismatch mask",
      })
    );
    const counts = Object.fromEntries(layerRefs.map((ref) => [`#${ref.layerNumber} mismatch`, 1]));
    const summary = makeSummary([makeRow({ counts, layerRefs })]);
    const details = renderSection({ summary });
    expect(details.match(/text-warning/g)).toHaveLength(5);
    expect(details).toContain("#5 mismatch 1");
    expect(details).toContain(">#5 mismatch<");
    expect(details).toContain('aria-label="#5 River mismatch mask ·');
  });

  it("renders nothing when the summary is null or has no informative rows", () => {
    expect(renderSection({ summary: null })).toBe("");
    expect(renderSection({ summary: makeSummary([]) })).toBe("");
    expect(renderSection({ summary: makeSummary([makeRow({ counts: {}, layerRefs: [] })]) })).toBe(
      ""
    );
  });

  it("hides the stats list when collapsed", () => {
    const html = renderSection({ expanded: false });

    expect(html).toContain("Water stats");
    expect(html).not.toContain('id="explore-water-stats-list"');
    expect(html).not.toContain("Navigable river plan");
  });

  it("gives layer chips an accessible name carrying the category label", () => {
    const html = renderSection();
    expect(html).toContain('aria-label="Projected river mask · Projection plan"');
    expect(html).toContain("border-border-subtle");
    expect(html).toContain("hover:bg-accent");
  });
});

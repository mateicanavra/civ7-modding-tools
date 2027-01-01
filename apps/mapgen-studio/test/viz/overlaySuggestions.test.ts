import { describe, expect, it } from "vitest";
import { preferredInspectionLayer } from "@/features/viz/inspectorSelection";
import { declaredWaterInspection } from "@/features/viz/riverLakeInspector";
import { getOverlaySuggestions } from "@/recipes/overlaySuggestions";

describe("declared layer inspection", () => {
  it("uses only the pairings on this entry", () => {
    const pair = {
      id: "compare",
      primaryDataTypeKey: "ridge",
      overlayDataTypeKey: "rain",
      label: "Rain",
    };
    expect(getOverlaySuggestions({ overlays: [pair] })).toEqual([pair]);
    expect(getOverlaySuggestions(undefined)).toEqual([]);
  });

  it("separates an unsupported study from missing evidence for a declared study", () => {
    const manifest = { layers: [] };
    expect(declaredWaterInspection(manifest, undefined)).toBeNull();
    expect(declaredWaterInspection(manifest, ["other"])).toBeNull();
    const report = declaredWaterInspection(manifest, ["river-lake-floodplain"]);
    expect(report?.rows.length).toBeGreaterThan(0);
    expect(report?.rows.some((row) => row.claimStatus === "unresolved")).toBe(true);
  });

  it("selects an exact available key independent of emission order and skips hidden layers", () => {
    const ridge = { dataTypeKey: "ridge", layerKey: "uplift::ridge", stepIndex: 0 };
    const rain = { dataTypeKey: "rain", layerKey: "shadow::rain::phase:0.25", stepIndex: 1 };
    const late = { ...rain, layerKey: "shadow::rain::phase:0.75" };
    const hidden = { ...ridge, meta: { visibility: "hidden" as const } };
    for (const layers of [
      [ridge, late, rain],
      [rain, late, ridge],
    ]) {
      expect(preferredInspectionLayer(layers, "rain")).toBe(rain);
      expect(preferredInspectionLayer(layers)).toBe(ridge);
    }
    expect(preferredInspectionLayer([hidden, rain], "ridge")).toBe(rain);
    expect(preferredInspectionLayer([hidden])).toBeUndefined();
    expect(preferredInspectionLayer([])).toBeUndefined();
  });
});

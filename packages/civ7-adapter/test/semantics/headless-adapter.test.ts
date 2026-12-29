import { describe, expect, it } from "bun:test";
import * as adapter from "../../src/index.js";

function makeMap() {
  return adapter.createHeadlessAdapter({
    dimensions: { width: 7, height: 4 },
    mapSizeId: "local",
    mapInfo: { GridWidth: 7, GridHeight: 4 },
    aliveMajorPlayerIds: [7, 2],
    rng: (bound, label) => label.length % bound,
  });
}

describe("headless map execution", () => {
  it("keeps recording controls off the product entry", () => {
    expect(adapter).not.toHaveProperty("createMockAdapter");
    expect(adapter).not.toHaveProperty("MockAdapter");
  });

  it("keeps player order and detached local readback without test controls", () => {
    const map = makeMap();
    expect("calls" in map).toBe(false);
    expect("reset" in map).toBe(false);
    expect("setWater" in map).toBe(false);
    expect("resourcesPlaced" in map).toBe(false);
    map.getAliveMajorIds().reverse();
    expect(map.getAliveMajorIds()).toEqual([7, 2]);
    expect(map.lookupMapInfo("other")).toBeNull();
    expect(map.getRandomNumber(100, "sample")).toBe(6);
    const input = Array(28).fill(4.5);
    map.setElevation(input);
    input[0] = 99;
    const snapshot = map.readCurrentMapElevationSnapshot();
    expect(snapshot.source).toBe("headless");
    if (snapshot.status !== "available") throw new Error("Missing simulated elevation");
    expect(snapshot.values[0]).toBe(4.5);
    snapshot.values[0] = 0;
    expect(map.getElevation(0, 0)).toBe(4.5);
    expect(map.getRiverCapabilities().source).toBe("headless");
    expect(map.readExecutionEvidence()).toEqual({ source: "headless", unavailable: [] });
  });

  it("reports demanded native effects only once per adapter without inventing counts", () => {
    const map = makeMap();
    map.setStartPosition(3, 7);
    map.setStartPosition(20, 2);
    const previous = map.readExecutionEvidence();
    expect(map.generateOfficialDiscoveries([3, 20], 1)).toEqual({
      source: "headless",
      status: "unavailable",
    });
    map.recalculateFertility();
    map.assignAdvancedStartRegions();
    expect(previous.unavailable).toEqual(["setStartPosition"]);
    expect(Object.isFrozen(previous.unavailable)).toBe(true);
    expect(map.readExecutionEvidence()).toEqual({
      source: "headless",
      unavailable: [
        "setStartPosition",
        "generateOfficialDiscoveries",
        "recalculateFertility",
        "assignAdvancedStartRegions",
      ],
    });
    expect(makeMap().readExecutionEvidence().unavailable).toEqual([]);
  });

  it("fails closed for required native reads with no local model", () => {
    const map = makeMap();
    const bounds = { west: 0, east: 6, south: 0, north: 3 };
    expect(() => map.assignStartPositions(1, 1, bounds, bounds, 1, 2, [])).toThrow(
      "assignStartPositions"
    );
    expect(() => map.getVoronoiUtils()).toThrow("getVoronoiUtils");
    expect(() => map.getFractalHeight(0, 0, 0)).toThrow("getFractalHeight");
    expect(() => map.generateOfficialResources(7, 4)).toThrow("generateOfficialResources");
    expect(map.isResourceRequiredForAge(0, "AGE_ANTIQUITY")).toBeNull();
    expect(map.readExecutionEvidence().unavailable).toContain("isResourceRequiredForAge");
  });

  it("separates islands, joins wrapped odd-row neighbors and invalidates topology after edits", () => {
    const map = makeMap();
    const ocean = map.getTerrainTypeIndex("TERRAIN_OCEAN");
    const land = map.getTerrainTypeIndex("TERRAIN_FLAT");
    for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) map.setTerrainType(x, y, ocean);
    map.setTerrainType(6, 1, land);
    map.setTerrainType(0, 2, land);
    map.setTerrainType(3, 1, land);
    expect(map.getAreaId(6, 1)).toBe(map.getAreaId(0, 2));
    expect(map.getAreaId(3, 1)).not.toBe(map.getAreaId(0, 2));
    map.setTerrainType(3, 1, ocean);
    expect(map.getAreaId(3, 1)).toBe(map.getAreaId(0, 0));
  });

  it("keeps disconnected lake areas distinct without wrapping the poles", () => {
    const map = makeMap();
    const land = map.getTerrainTypeIndex("TERRAIN_FLAT");
    for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) map.setTerrainType(x, y, land);
    const mask = new Uint8Array(28);
    mask[3] = mask[24] = 1;
    const stamped = map.stampLakes(7, 4, mask);
    expect(stamped.engineAreaId[3]).not.toBe(stamped.engineAreaId[24]);
    expect(stamped.engineAreaId).toEqual(map.readCurrentMapAreaIds());
  });
});

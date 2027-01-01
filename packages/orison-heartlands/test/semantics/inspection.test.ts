import { expect, test } from "bun:test";
import { createHeadlessAdapter } from "@civ7/adapter";
import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import { lensOptions, readLens } from "@civ7/mapgen-cartography";
import { admitMapSetup, createLabelRng } from "@civ7/mapgen-core";
import { heartlands, latitudeBounds } from "@civ7/orison-heartlands/recipe";
import { inspectHeartlands } from "../../src/inspection.js";

test("completed Heartlands lenses retain the sampled plot and distinguish estimates", async () => {
  const large = getCiv7StandardMapSizePreset("MAPSIZE_LARGE");
  const setup = admitMapSetup({
    mapSeed: -315697329,
    dimensions: large.dimensions,
    latitudeBounds,
  });
  const adapter = createHeadlessAdapter({
    dimensions: large.dimensions,
    mapInfo: large.mapInfo,
    mapSizeId: large.id,
    aliveMajorPlayerIds: Array.from({ length: large.defaultPlayers }, (_, i) => i),
    rng: createLabelRng(setup.mapSeed),
  });
  const world = await heartlands.compile(setup, heartlands.defaults).runAsync(adapter);
  const view = structuredClone(inspectHeartlands(setup, world));
  expect(view.selection).toEqual({ label: "Continental candidate", index: world.crust.candidate });
  expect(view.lenses).toHaveLength(9);
  expect(view.defaultLensId).toBe("terrain");
  const forecast = view.lenses.find((l) => l.id === "forecast")!;
  expect(forecast.markerLabel).toBe("Possible starting site");
  expect(readLens(forecast, 1070)).toBe("Estimated resource · Flax");
  expect(view.grid.founders?.[0]?.index).toBe(2598);
  expect(view.lenses.filter((l) => l.options.markers || l.options.resources)).toEqual([forecast]);
  const rivers = view.lenses.find((l) => l.id === "silt")!;
  const i = 1070;
  const raw = world.catchments.sediment[i];
  const intensity = Math.round(255 * Math.min(1, Math.log1p(raw) / 4));
  expect(readLens(rivers, i)).toBe(
    `Sediment ${intensity}/255 · ${world.rivers.contributing[i]} contributing tiles`
  );
  expect(lensOptions(rivers).fill?.(view.grid.cells[i], i, view.grid)).toBeDefined();
  expect(readLens(view.lenses.find((l) => l.id === "rainModel")!, i)).toBe("Rain index 99/255");
  expect(view.grid.cells[i]).toMatchObject({ river: 1, to: 974 });
}, 30000);

import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { createHeadlessAdapter } from "@civ7/adapter";
import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import { admitMapSetup, createLabelRng } from "@civ7/mapgen-core";
import {
  heartlands,
  latitudeBounds,
  pin,
  presets,
  surface,
  type World,
} from "@civ7/orison-heartlands/recipe";

const large = getCiv7StandardMapSizePreset("MAPSIZE_LARGE");

function trial(mapSeed: number) {
  const { dimensions, mapInfo, id, defaultPlayers } = large;
  const setup = admitMapSetup({ mapSeed, dimensions, latitudeBounds });
  function run(settings = heartlands.defaults) {
    const adapter = createHeadlessAdapter({
      dimensions,
      mapInfo,
      mapSizeId: id,
      aliveMajorPlayerIds: Array.from({ length: defaultPlayers }, (_, i) => i),
      rng: createLabelRng(mapSeed),
    });
    const world = heartlands.compile(setup, settings).run(adapter);
    expect(adapter.readExecutionEvidence().unavailable).toEqual([]);
    return world;
  }
  return { setup, run };
}

// Independent baseline: Orison Fieldbook 80afb92, Heartlands generate() with
// default controls. Hash the eight published artifact groups separately from
// their flattened surface. A new plan fingerprint or forecast is immaterial.
function fingerprint(groups: Record<string, object>) {
  const hash = createHash("sha256");
  for (const group of Object.keys(groups).sort()) {
    for (const [name, grid] of Object.entries(groups[group]).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0
    )) {
      if (!ArrayBuffer.isView(grid)) throw Error(`Expected grid ${group}.${name}`);
      hash.update(JSON.stringify([group, name, grid.constructor.name, grid.byteLength]));
      hash.update(new Uint8Array(grid.buffer, grid.byteOffset, grid.byteLength));
    }
  }
  return hash.digest("hex");
}

test("Large retains the original Heartlands fields, including the river across the seam", () => {
  const { setup, run } = trial(-1486618096);
  expect(setup.dimensions).toEqual({ width: 96, height: 60 });
  expect(setup.latitudeBounds).toEqual({ topLatitude: 74, bottomLatitude: -74 });
  const world = run();
  const map = surface(world);
  // Independent of projection: a minor channel flows west from (0,25) to (95,25).
  const west = 96 * 25;
  expect([map.channel[west], map.receiver[west]]).toEqual([1, west + 95]);
  // The same coordinate can be checked in the Studio lenses. Woodland
  // potential is a modeled value, not a claim of a placed feature.
  const opening = 96 * 32 + 53;
  expect([map.channel[opening], map.woodland[opening]]).toEqual([1, 222]);
  expect(map.channel.filter((value) => value === 1)).toHaveLength(176);
  expect(map.channel.filter((value) => value === 2)).toHaveLength(78);
  const { candidate, ...crust } = world.crust;
  expect(candidate).toBe(pin(setup, heartlands.defaults).candidate);
  const fields = { ...world, crust };
  expect(Object.values(fields).flatMap((group) => Object.keys(group))).toHaveLength(53);
  expect(fingerprint(fields)).toBe(
    "938e13db7a9401889e86c7c2504700ec6177d3ccbd9343b086c8697386332f74"
  );
  expect(fingerprint({ surface: map })).toBe(
    "8bd882b3c278cc800026cd115ab6baf0ef5d75352c27726b0e7048993ed47520"
  );
}, 30000);

function landChanges(before: World, after: World) {
  for (const world of [before, after]) {
    const mismatch = world.chart.terrain.findIndex(
      (terrain, i) => Number(terrain >= 2) !== world.catchments.land[i]
    );
    expect(mismatch).toBe(-1);
  }
  return before.catchments.land.filter((value, i) => value !== after.catchments.land[i]).length;
}

test("raising sea datum can select another continent or flood the original one", () => {
  const { setup, run } = trial(-315697329);
  const before = run();
  const anchor = pin(setup, heartlands.defaults);
  expect(anchor.candidate).toBe(2);
  expect(presets.inlandSeas.sea).toBe(0.6);
  expect(pin(setup, presets.inlandSeas).candidate).toBe(0);
  const ranked = run(presets.inlandSeas);
  const saved = heartlands.admit(JSON.parse(JSON.stringify({ ...presets.inlandSeas, anchor })));
  expect(pin(setup, saved)).toEqual(anchor);
  const held = run(saved);
  expect([before.crust.candidate, ranked.crust.candidate, held.crust.candidate]).toEqual([2, 0, 2]);
  expect(landChanges(before, ranked)).toBe(2059);
  expect(landChanges(before, held)).toBe(204);
  expect(ranked.crust.shield).not.toEqual(before.crust.shield);
  for (const field of ["shield", "rift", "compression", "arc"] as const) {
    expect(held.crust[field]).toEqual(before.crust[field]);
  }
  // The same complete study settings must fail on a different physical world.
  expect(() => trial(-1486618096).run(saved)).toThrow(/different world: seed/);
  const shifted = { ...setup, latitudeBounds: { ...latitudeBounds, topLatitude: 63 } };
  expect(() => pin(shifted, saved)).toThrow(/different world: top/);
}, 30000);

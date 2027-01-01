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

function trial(mapSeed: number, size = large) {
  const { dimensions, mapInfo, id, defaultPlayers } = size;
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

// Orison Fieldbook 80afb92, Heartlands generate() at ±74 with default controls
// except the second sea level. Preserve each grid's identity, type and exact bytes.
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

function expectFieldbook(world: World, expected: { fields: string; surface: string }) {
  // The selected candidate is metadata added after Fieldbook's eight grid groups.
  const { candidate: _candidate, ...crust } = world.crust;
  const fields = { ...world, crust };
  const map = surface(world);
  expect(Object.values(fields).flatMap((group) => Object.keys(group))).toHaveLength(53);
  expect(Object.keys(map)).toHaveLength(34);
  expect(fingerprint(fields)).toBe(expected.fields);
  expect(fingerprint({ surface: map })).toBe(expected.surface);
  return map;
}

test("Large retains the original Heartlands fields, including the river across the seam", () => {
  const { setup, run } = trial(-1486618096);
  expect(setup.dimensions).toEqual({ width: 96, height: 60 });
  expect(setup.latitudeBounds).toEqual({ topLatitude: 74, bottomLatitude: -74 });
  const world = run();
  expect(world.crust.candidate).toBe(pin(setup, heartlands.defaults).candidate);
  const map = expectFieldbook(world, {
    fields: "938e13db7a9401889e86c7c2504700ec6177d3ccbd9343b086c8697386332f74",
    surface: "8bd882b3c278cc800026cd115ab6baf0ef5d75352c27726b0e7048993ed47520",
  });
  // Independent of projection: a minor channel flows west from (0,25) to (95,25).
  const west = 96 * 25;
  expect([map.channel[west], map.receiver[west]]).toEqual([1, west + 95]);
  // The same coordinate can be checked in the Studio lenses. Woodland
  // potential is a modeled value, not a claim of a placed feature.
  const opening = 96 * 32 + 53;
  expect([map.channel[opening], map.woodland[opening]]).toEqual([1, 222]);
  expect(map.channel.filter((value) => value === 1)).toHaveLength(176);
  expect(map.channel.filter((value) => value === 2)).toHaveLength(78);
}, 30000);

for (const { seed, size, ...expected } of [
  {
    seed: 0,
    size: "MAPSIZE_TINY",
    fields: "de3debb0cdca6f8a89147891f9d14bc94e7a557081ef1c1ff8aad629964496c3",
    surface: "341d1199e511c4cc5cda2ff058fa97b1fdcbd207953cb1468b975c395299eeaf",
  },
  {
    seed: -2147483648,
    size: "MAPSIZE_LARGE",
    fields: "ff29c4a683cc91f11c65e888e23b71dc6f8f514d15c9d4c922a0f19f2c7268e5",
    surface: "076c4c0d26b4f58b9a663ba0dd5b35ea9b93a0dc77944e47943e4fc247978aae",
  },
  {
    seed: 2147483647,
    size: "MAPSIZE_STANDARD",
    fields: "e9b7f3474523446a049c525e95aa58a4f1bada968cc4cf2979eb0d55a9bbb3b2",
    surface: "86a5b22e51b4fe2484ed427575e9ac40e449a6b054b9a2572a786ab3055e25ee",
  },
] as const) {
  test(`Heartlands matches Fieldbook on ${size} with seed ${seed}`, () => {
    const { run } = trial(seed, getCiv7StandardMapSizePreset(size));
    expectFieldbook(run(), expected);
  }, 30000);
}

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
  expectFieldbook(before, {
    fields: "46231f612f443534cd0a9207a9ed3aca8b8b99c9d6dd5944e212561a419ddc43",
    surface: "95ef8087220c91c4fc0e4e49052cffd809c2f695a03de4a5564d7a210ae0f4a9",
  });
  expectFieldbook(ranked, {
    fields: "3b7fb363c72cb48fed6710c72b266458aff0ec135da6dd80767f19409e8c0c88",
    surface: "f2580f344e5a811ba6e91244ff79ae41ef48600bd428de292a9fb4a2698519fc",
  });
  const saved = heartlands.admit(JSON.parse(JSON.stringify({ ...presets.inlandSeas, anchor })));
  expect(pin(setup, saved)).toEqual(anchor);
  const held = run(saved);
  const portable = heartlands.resolve({
    sea: 0.6,
    anchor: { referenceSea: heartlands.defaults.sea },
  });
  expect(pin(setup, portable)).toEqual(anchor);
  expect(run(portable)).toEqual(held);
  const reroll = trial(-1486618096);
  expect(pin(reroll.setup, portable)).toEqual(pin(reroll.setup, heartlands.defaults));
  expect(reroll.run(portable).crust.candidate).toBe(7);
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

import { test } from "bun:test";
import assert from "node:assert/strict";
import { placementPhase, resourceWriter, seatPlayers, wonderWriter } from "../../src/outcomes.js";
import { riverPlan } from "../../src/rivers.js";

test("a candidate cannot grant itself permission or retain a write after its phase", () => {
  const first = {
    type: "rock",
    key: 42,
    first: true,
    requested: false,
    chance: 100,
    chanceRoll: 1,
    roll: 1,
    direction: -1,
    size: 1,
  };
  const second = { ...first, key: 44 };
  const point = { x: 5, y: 3 };
  let writes = 0;
  const stamp = wonderWriter(6, 5, [first, second], 1, () => {
    writes++;
    return true;
  });
  assert.throws(() => stamp(point, { ...first }), /selection/);
  assert.throws(() => stamp({ x: 6, y: 3 }, first), /tile/);
  let retained: () => boolean = () => false;
  placementPhase((check) => {
    retained = () => {
      check();
      return stamp(point, first);
    };
    assert.ok(retained());
    assert.throws(() => stamp(point, second), /selection/);
  });
  assert.throws(retained, /closed/);
  assert.throws(() => placementPhase(() => Promise.resolve()), /synchronously/);
  assert.equal(writes, 1);
});

test("a symbolic deposit can read back as a hash; disallowed proposals never write", () => {
  let observed = -1,
    writes = 0;
  const write = resourceWriter(
    {
      width: 6,
      height: 5,
      NO_RESOURCE: -1,
      getResourceType: () => observed,
      setResourceType() {
        observed = 802;
        writes++;
      },
    },
    [{ id: 3, name: "RESOURCE_GOLD", count: 1, eligible: [1, 3], minimum: 0 }],
    { canPlace: (x) => x === 3, nameOf: (x) => (x === 802 ? "RESOURCE_GOLD" : undefined) }
  );
  assert.throws(() => write(2, 3), /eligibility/);
  assert.equal(write(1, 3), false);
  assert.equal(writes, 0);
  assert.equal(write(3, 3), true);
  assert.throws(() => write(3, 3), /budget/);
  assert.equal(writes, 1);
});

test("a changed or absent resource readback fails instead of retrying", () => {
  for (const wrong of [-1, Number.NaN, 801]) {
    let observed = -1,
      writes = 0;
    const write = resourceWriter(
      {
        width: 6,
        height: 5,
        NO_RESOURCE: -1,
        getResourceType: () => observed,
        setResourceType() {
          observed = wrong;
          writes++;
        },
      },
      [{ id: 3, name: "RESOURCE_GOLD", count: 1, eligible: [1], minimum: 0 }],
      { canPlace: () => true, nameOf: () => "RESOURCE_OTHER" }
    );
    assert.throws(() => write(1, 3), wrong === 801 ? /Mismatched/ : /not confirmed/);
    assert.equal(writes, 1);
  }
});

test("native seating fallback is pre-write only, including non-contiguous players", () => {
  let fallback = 0;
  const writes: number[] = [];
  const ops = {
    distance: (i: number, j: number) => Math.abs(i - j),
    place: (_tile: number, id: number) => {
      writes.push(id);
      if (id === 3) throw Error("Interrupted");
    },
    fallback() {
      fallback++;
      return [2, 0, 0, 10];
    },
  };
  assert.deepEqual(seatPlayers([0, 3], [3, 4], 32, 6, ops), [2, 10]);
  assert.deepEqual(writes, []);
  assert.throws(() => seatPlayers([0, 3], [2, 10], 32, 6, ops), /Interrupted/);
  assert.deepEqual(writes, [0, 3]);
  assert.equal(fallback, 1);
  assert.throws(
    () => seatPlayers([0, 3], null, 32, 6, { ...ops, fallback: () => [1, 1] }),
    /Invalid native/
  );
});

test("river intent follows odd-row parity across the seam; invalid edges stop before emission", () => {
  const edge = (plot: number, receiver: number) => ({
    plot,
    receiver,
    riverClass: "MINOR" as const,
  });
  const ctx = {
    width: 5,
    height: 6,
    isWater: (x: number, y: number) => (x === 4 && y === 1) || (x === 0 && y === 4),
    getTerrainType: () => 1,
    getTerrainTypeIndex: () => 8,
  };
  assert.deepEqual(
    riverPlan(ctx, [edge(10, 9), edge(15, 20)]).map((w) => w.direction),
    ["SOUTHWEST", "NORTHWEST"]
  );
  assert.throws(() => riverPlan(ctx, [edge(10, 9), edge(10, 9)]), /Multiple/);
  assert.throws(() => riverPlan(ctx, [edge(10, 20)]), /cannot reach/);
});

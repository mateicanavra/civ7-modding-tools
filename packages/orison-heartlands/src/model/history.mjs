import { migrate } from "./alluvium.mjs";
import { circulate } from "./currents.mjs";
import { drainage } from "./drainage.mjs";
import { clamp, grid, regions } from "./geology.mjs";
import { grade } from "./plates.mjs";
import { weather } from "./weather.mjs";

// A trunk glacier carries ice gathered upstream, so a narrow valley can
// cut below its mouth. Route on the pre-incision ice surface, not the
// overdeepened bed left by the last retreat.
function iceStreams(g, bed, land, wet, ocean, cold, ice, scour, drift) {
  const surface = bed.map((z, i) => z + 0.63 * ice[i]);
  const { level, parent } = drainage(g, land, surface, wet);
  const discharge = new Float32Array(g.n);
  const order = g.tiles.filter((t) => land[t.i]).sort((a, b) => level[b.i] - level[a.i]);
  for (const { i, lat } of order) {
    const excess = Math.abs(lat) + 0.05 * bed[i] - 1.6 * ocean[i] + cold - 62;
    discharge[i] += clamp(excess / 12) * clamp(wet[i] / 71, 0.3, 1.45);
    const j = parent[i];
    if (j < 0) continue;
    const thaw = clamp(1 + excess * 0.053, 0.26, 0.98);
    discharge[j] += thaw * discharge[i];
    if (discharge[i] <= 1.5) continue;
    const trough = clamp((discharge[i] - 1.5) / 4.8);
    const depth = Math.min(
      Math.max(0, bed[i] + 42),
      trough * (27 + clamp((level[i] - level[j]) / 80) * 20)
    );
    bed[i] -= depth;
    scour[i] += depth;
    if (!land[j]) {
      for (const k of g.tiles[j].neighbors)
        if (!land[k]) {
          const moraine = 0.12 * depth;
          bed[k] += moraine;
          drift[k] += moraine;
        }
    }
  }
}

// Ice accumulates above a moving snow line. Ice surface slope, not bed
// slope, drives the flow. Subglacial incision can extend below sea level.
function glacier(g, bed, land, wet, ocean, cold, ice, scour, drift) {
  const { tiles, n } = g;
  const out = new Float32Array(n);
  if (cold >= 15) iceStreams(g, bed, land, wet, ocean, cold, ice, scour, drift);
  for (let tick = 0; tick < 6; tick++) {
    out.fill(0);
    for (const { i, lat, neighbors } of tiles) {
      if (!land[i]) continue;
      const excess = Math.abs(lat) + 0.058 * bed[i] - ocean[i] * 1.6 + cold - 62;
      const balance =
        excess > 0 ? Math.min(11, excess * 0.79) * clamp(wet[i] / 62, 0.36, 1.5) : excess * 1.32;
      ice[i] = clamp(ice[i] + balance, 0, 170);
      if (ice[i] < 1) continue;
      let target = i,
        best = bed[i] + ice[i];
      for (const j of neighbors) {
        const head = bed[j] + ice[j];
        if (head < best) {
          best = head;
          target = j;
        }
      }
      if (target === i) continue;
      const amount = Math.min(ice[i] * 0.56, (bed[i] + ice[i] - best) * 0.32);
      out[i] -= amount;
      if (land[target]) out[target] += amount;
      const wear = Math.min(7, amount * 0.138 * clamp(ice[i] / 28));
      const carried = 0.71 * wear;
      const deposit = land[target] ? carried * clamp(1 - amount / 19) : 0;
      bed[i] -= wear;
      scour[i] += wear;
      drift[target] += deposit;
      bed[target] += deposit;
    }
    for (let i = 0; i < n; i++) ice[i] += out[i];
  }
}

function incise(g, bed, land, wet, crust, sediment, uplift) {
  const { flow, parent, level } = drainage(g, land, bed, wet);
  const changes = new Float32Array(g.n),
    load = new Float32Array(g.n);
  const ordered = g.tiles.filter((t) => land[t.i]).sort((a, b) => level[b.i] - level[a.i]);
  for (const { i, neighbors } of ordered) {
    const j = parent[i];
    if (j < 0 || level[i] <= level[j]) throw Error("No downstream outlet at " + i);
    const slope = level[i] - level[j];
    const stream = Math.log1p(flow[i]) * Math.sqrt(slope);
    const strength = 0.66 + 0.54 * crust.shield[i];
    const carry = 0.77 * stream;
    const fallen = Math.max(0, load[i] - carry) * 0.78;
    const removed = Math.min(
      Math.max(0, bed[i] - 4) * 0.26,
      (Math.max(0, carry - load[i]) * 0.69) / strength
    );
    const heave =
      (bed[i] < 0 ? 0.14 : 1) *
      uplift *
      (Math.pow(crust.compression[i], 1.55) * 25 + 2.3 * crust.arc[i]);
    changes[i] += heave + fallen - removed;
    sediment[i] += fallen;
    const cargo = load[i] + removed - fallen;
    if (land[j]) load[j] += cargo;
    else {
      sediment[j] += 0.63 * cargo;
      changes[j] += 0.63 * cargo;
    }
    for (const k of neighbors) {
      const slide = Math.max(0, bed[i] - bed[k] - 134) * 0.035;
      changes[i] -= slide;
      changes[k] += slide;
      sediment[k] += slide;
    }
  }
  for (let i = 0; i < bed.length; i++) bed[i] += changes[i];
}

// In the cold phases lowered seas uncover the shelf. Runoff can incise
// it, ice overdeepens seaward valleys, and the final transgression floods
// them. Keep enough deep water for crossings on Civ's coarse grid.
function shore(g, bed, base, crust, tide) {
  const result = Uint8Array.from(bed, (z, i) => Number(z > tide));
  for (const { i, y } of g.tiles) {
    if (y < 3 || y >= g.h - 3 || (!base[i] && crust.rock[i] < -1.4)) result[i] = 0;
  }
  return result;
}

export function evolveLandscape(
  setup,
  crust,
  uplands,
  { compression, tropicalVapor: vapor, currents = 1, epochs = 5, glacial = 1 }
) {
  const g = grid(setup),
    { n, tiles } = g;
  const ice = new Float32Array(n),
    scour = new Float32Array(n),
    sediment = new Float32Array(n);
  const base = uplands.land;
  const bed = Float32Array.from(uplands.z, (z, i) =>
    base[i] ? z : Math.max(-140, crust.rock[i] * 39 - 6)
  );
  let land = base;
  const history = [0, 10, 23, 15, -3];
  for (let epoch = 0; epoch < epochs; epoch++) {
    const cold = history[epoch] * glacial;
    const tide = -1.9 * Math.max(0, cold);
    land = shore(g, bed, base, crust, tide);
    const sea = circulate(g, land, currents);
    const { wet } = weather(g, land, bed, sea.anomaly, vapor);
    incise(g, bed, land, wet, crust, sediment, compression * (epoch < 3 ? 1 : 0.69));
    if (glacial) glacier(g, bed, land, wet, sea.anomaly, cold, ice, scour, sediment);
  }
  const highWater = glacial ? 12 : 0;
  const flooded = shore(g, bed, base, crust, highWater);
  // Do not allow a single new shoal to join all player areas. Retain
  // the incised coastline, letting fine deposits stay submerged instead.
  land = flooded;
  if (grade(land, tiles) > grade(base, tiles) + 3) {
    land = flooded.map((v, i) => v && base[i]);
    if (grade(land, tiles) > grade(base, tiles) + 3) land = base.slice();
  }
  for (const part of regions(
    land.map((v) => 1 - v),
    tiles
  ).slice(1))
    if (part.length < 3 && !(part.length === 2 && part.some((i) => scour[i] > 14)))
      for (const i of part) land[i] = 1;
  const z = bed.map((v, i) => (land[i] ? Math.max(4, v - highWater) : 0));
  const { anomaly } = circulate(g, land, currents);
  const { wet, warmth, driest } = weather(g, land, z, anomaly, vapor);
  const { parent, flow, level, bars, channelBelt } = migrate(g, land, z, wet, sediment, crust);
  for (let i = 0; i < n; i++)
    if (land[i]) {
      if (parent[i] < 0 || level[i] <= level[parent[i]]) throw Error("Unresolved drainage at " + i);
      z[i] = level[i];
    }
  return {
    z,
    land,
    parent,
    flow,
    wet,
    warmth,
    anomaly,
    sediment,
    scour,
    driest,
    bars,
    channelBelt,
  };
}

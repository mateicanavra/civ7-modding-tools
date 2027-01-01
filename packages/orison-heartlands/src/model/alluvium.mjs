import { drainage } from "./drainage.mjs";
import { clamp, wrap } from "./geology.mjs";

// The spill surface bounds each valley. Let the river cut into that fill,
// rather than treating the priority flood's uniform ramp as a river bed.
export function migrate(g, land, rock, wet, sediment, crust) {
  const { tiles, n, noise } = g;
  const initial = drainage(g, land, rock, wet);
  // Keep the original passes and mouths. Bar growth can divert a channel
  // across its own alluvial plain, not across an adjacent drainage divide.
  const basin = new Int32Array(n).fill(-1);
  for (const { i } of tiles
    .filter((t) => land[t.i])
    .sort((a, b) => initial.level[a.i] - initial.level[b.i])) {
    const j = initial.parent[i];
    basin[i] = land[j] ? basin[j] : i;
  }
  const valley = {
    n,
    tiles: tiles.map(({ i, neighbors }) => ({
      i,
      neighbors: neighbors.filter((j) =>
        land[i] ? basin[i] === basin[j] : initial.parent[j] === i
      ),
    })),
  };
  const surface = initial.level.slice(),
    channelBelt = new Float32Array(n);
  const bars = new Float32Array(n);
  const delta = (p, q) => [(wrap(q.u - p.u) * g.w) / 96, (((q.v - p.v) * g.h) / 60) * 0.8660254];
  let course = initial;
  for (let age = 0; age < 3; age++) {
    const { flow, parent, level } = course;
    const feeder = new Int32Array(n).fill(-1);
    const rivers = [];
    for (const { i } of tiles)
      if (land[i] && flow[i] >= 3.4) {
        const j = parent[i];
        if (feeder[j] === -1 || flow[i] > flow[feeder[j]]) feeder[j] = i;
        rivers.push(i);
      }
    const cuts = new Float32Array(n),
      deposits = new Float32Array(n);
    for (const end of rivers) {
      if (land[parent[end]] && feeder[parent[end]] === end) continue;
      const chain = [];
      for (let j = end; j >= 0; j = feeder[j]) chain.push(j);
      if (chain.length < 3) continue;
      chain.reverse();
      const origin = tiles[chain[0]];
      let bend = 0,
        phase = Math.PI * noise(origin.u, origin.v, 3, 861);
      for (let k = 1; k < chain.length; k++) {
        const i = chain[k],
          j = parent[i],
          t = tiles[i],
          prev = tiles[chain[k - 1]];
        const [ax, ay] = delta(prev, t),
          [bx, by] = delta(t, tiles[j]);
        // Bank attack lags the bend. Alternate bars begin on the less
        // resistant bank and travel downstream more slowly in wide reaches.
        const turn = ax * by - ay * bx;
        const lag = bend;
        bend = 0.36 * bend + 0.64 * turn;
        const size = clamp(Math.log(flow[i] / 3.4) / 2.4);
        phase += (2 * Math.PI) / (4.8 + size * 2.8 + 0.65 * noise(t.u, t.v, 3, 867));
        if (!land[j] || !land[parent[j]] || k + 1 === chain.length) continue;
        const grade = Math.max(0, level[chain[k - 1]] - level[j]) * 0.5;
        const freedom = clamp(1 - grade / 28) * (1 - 0.62 * clamp(crust.compression[i]));
        const load = clamp(Math.log1p(sediment[i] + flow[i] * 0.34) / 3.4);
        const reach = freedom * (0.37 + 0.63 * load) * (0.46 + 0.54 * size);
        if (reach < 0.1) continue;
        const ahead = tiles[parent[j]],
          back = tiles[chain[Math.max(k - 2, 0)]];
        let [dx, dy] = delta(back, ahead);
        const d = Math.hypot(dx, dy);
        if (d < 1.6) continue;
        dx /= d;
        dy /= d;
        const push = clamp(1.48 * Math.sin(phase - 0.48 * age) - 0.76 * lag - 0.19 * turn, -1, 1);
        for (const b of t.neighbors) {
          if (basin[b] !== basin[i] || b === j || b === prev.i) continue;
          const [x, y] = delta(t, tiles[b]),
            normal = dx * y - dy * x;
          const side = normal * push;
          const excess = initial.level[b] - initial.level[i] + 1.6 * (x * dx + y * dy);
          const erodible = clamp(1 - Math.max(0, excess) / 14) * (1 - 0.28 * crust.shield[b]);
          if (side > 0.12) {
            const force = reach * erodible * side;
            cuts[b] = Math.max(cuts[b], force * 8.4);
            channelBelt[b] = Math.max(channelBelt[b], force);
          } else if (side < -0.23) deposits[b] = Math.max(deposits[b], reach * -side * 1.6);
        }
        // Bar growth shoals the bed where a lateral chute is opening.
        if (age === 0) deposits[i] = Math.max(deposits[i], reach * Math.abs(push) * 1.65);
      }
    }
    for (const { i } of tiles)
      if (land[i]) {
        const amount = Math.max(0, deposits[i] - 0.55 * cuts[i]);
        bars[i] += amount;
        surface[i] = clamp(
          surface[i] + amount - cuts[i],
          Math.max(1, initial.level[i] - 10),
          initial.level[i] + 3
        );
      }
    // Smaller minimum fall inside mature alluvium. Scale in powers of
    // two so both steps of the conversion preserve float precision.
    course = drainage(
      valley,
      land,
      surface.map((v) => v * 8),
      wet
    );
    for (let i = 0; i < n; i++) course.level[i] /= 8;
  }
  for (const { i } of tiles)
    if (land[i]) {
      sediment[i] += bars[i];
      if (initial.parent[i] !== course.parent[i] && initial.flow[i] > 4)
        channelBelt[i] = Math.max(channelBelt[i], 0.5);
    }
  return { ...course, bars, channelBelt };
}

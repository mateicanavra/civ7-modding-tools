import { clamp, grid } from "./geology.mjs";

// A physical catchment includes every slope. A playable channel can only
// start below the summits. Do not paint streams whose downstream path is blocked.
export function channels(setup, c, h) {
  const { tiles, n } = grid(setup);
  const { flow, z, parent, land, driest } = h;
  const contributing = new Uint32Array(n),
    dryFlow = new Float32Array(n);
  const channel = new Uint8Array(n),
    downstream = new Uint8Array(n);
  const trunk = new Int32Array(n).fill(-1);
  const ordered = tiles.filter((t) => land[t.i]).sort((a, b) => z[b.i] - z[a.i] || a.i - b.i);
  for (const { i, neighbors } of ordered) {
    const j = parent[i];
    if (!neighbors.includes(j) || z[j] >= z[i]) throw Error("Invalid flow edge " + i);
    contributing[i]++;
    contributing[j] += contributing[i];
    // Dry season baseflow includes return from deeper sediments.
    dryFlow[i] += 0.055 + Math.min(1.55, driest[i] * 12) + 0.19 * clamp(h.sediment[i] / 12);
    dryFlow[j] += 0.944 * dryFlow[i];
    if (c.terrain[i] >= 4) continue;
    if (trunk[j] === -1 || flow[i] > flow[trunk[j]]) trunk[j] = i;
  }
  for (let k = ordered.length - 1; k >= 0; k--) {
    const i = ordered[k].i,
      j = parent[i];
    if (c.terrain[i] < 4 && (!land[j] || downstream[j])) downstream[i] = 1;
  }
  const mouths = [];
  for (const { i } of ordered) {
    if (!downstream[i] || channel[i] || contributing[i] < 3 || flow[i] < 2.18) continue;
    const reach = [];
    let p = i;
    while (land[p] && !channel[p]) {
      reach.push(p);
      p = parent[p];
    }
    if (reach.length < (channel[p] ? 2 : 3)) continue;
    for (const q of reach) channel[q] = 1;
    if (!land[p]) mouths.push(reach.at(-1));
  }
  // Width is continuous upstream along the dominant tributary, not a
  // collection of isolated navigable tiles. A gorge terminates navigation.
  for (const mouth of mouths) {
    const chain = [];
    for (let i = mouth; i >= 0 && channel[i]; i = trunk[i]) {
      const j = parent[i];
      const grade = land[j] ? z[i] - z[j] : 0;
      if (flow[i] < 7.2 || contributing[i] < 7 || dryFlow[i] < 1.84 || grade > 85) break;
      chain.push(i);
    }
    if (chain.length < 2) continue;
    for (const i of chain) channel[i] = 2;
  }
  return { channel, receiver: parent.slice(), discharge: flow.slice(), contributing, dryFlow };
}

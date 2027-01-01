// Priority flood from the ocean. Every land tile points to an earlier settled
// tile; accumulations are computed in reverse order, never across a loop.
export function drainage({ tiles, n }, land, z, wet) {
  const heap = [],
    level = z.slice(),
    parent = new Int32Array(n).fill(-1),
    flow = new Float32Array(n);
  function push(i) {
    let k = heap.length;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (level[heap[p]] <= level[i]) break;
      heap[k] = heap[p];
      k = p;
    }
    heap[k] = i;
  }
  function pop() {
    const a = heap[0],
      b = heap.pop();
    if (heap.length) {
      let k = 0;
      while (2 * k + 1 < heap.length) {
        let c = 2 * k + 1;
        if (c + 1 < heap.length && level[heap[c + 1]] < level[heap[c]]) c++;
        if (level[heap[c]] >= level[b]) break;
        heap[k] = heap[c];
        k = c;
      }
      heap[k] = b;
    }
    return a;
  }
  for (const { i, neighbors } of tiles) {
    if (!land[i] && neighbors.some((j) => land[j])) push(i);
    if (land[i]) flow[i] = 0.09 + Math.pow(wet[i] / 110, 1.36);
  }
  const order = [];
  while (heap.length) {
    const i = pop();
    if (land[i]) order.push(i);
    for (const j of tiles[i].neighbors) {
      if (!land[j] || parent[j] >= 0) continue;
      parent[j] = i;
      level[j] = Math.max(z[j], level[i] + 1.6);
      push(j);
    }
  }
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k],
      j = parent[i];
    flow[j] += 0.968 * flow[i];
  }
  return { flow, parent, level };
}

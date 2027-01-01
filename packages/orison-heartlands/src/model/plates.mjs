import { clamp, grid, regions, sq, stream, wrap } from "./geology.mjs";

// Reduced kinematics: buoyant terranes move in a background of denser
// ocean crust. Only one 96 x 60 cylindrical reference frame is used, even
// when the output resolution changes. Velocities are in chart units/epoch.
function terranes(r, w) {
  const count = r() < (w < 72 ? 0.3 : 0.12) ? 2 : r() < 0.41 && w >= 72 ? 4 : 3;
  const origins = [],
    bodies = [];
  for (let k = 0; k < count; k++) {
    let best = -Infinity,
      site;
    for (let j = 0; j < 30; j++) {
      const x = r(0, 96),
        y = r(9, 51);
      let distance = 38;
      for (const o of origins) distance = Math.min(distance, Math.hypot(wrap(x - o.x), y - o.y));
      const rank = distance + r(-5, 5) - 0.058 * Math.abs(y - 30);
      if (rank > best) {
        best = rank;
        site = { x, y };
      }
    }
    origins.push(site);
  }
  for (const [group, o] of origins.entries()) {
    const scale = Math.sqrt(3 / count) * r(0.76, 1.21);
    const angle = r(0, Math.PI * 2),
      c = Math.cos(angle),
      s = Math.sin(angle);
    const drift = r(-0.58, 0.58),
      north = r(-0.4, 0.4),
      omega = r(-0.024, 0.024);
    const bend = r(-0.032, 0.032),
      stretch = r(0.95, 1.46);
    const side = r() < 0.5 ? -1 : 1,
      fission = r(-7, 8);
    function piece(p, q, rx, ry, spin, age) {
      const u = p * stretch * scale,
        v = (q + bend * p * p) * scale;
      const dx = c * u - s * v,
        dy = s * u + c * v;
      const a = angle + spin;
      const vx = drift - omega * dy + r(-0.34, 0.34) - dx * 0.029;
      const vy = north + omega * dx + r(-0.34, 0.34) - dy * 0.029;
      const split = p > fission ? 1 : -1;
      bodies.push({
        group,
        x: o.x + dx - 6 * vx,
        y: o.y + dy - 6 * vy,
        a,
        rx: rx * scale,
        ry: ry * scale,
        radius: Math.sqrt(rx * ry) * scale,
        vx,
        vy,
        spin: omega + r(-0.045, 0.045),
        age,
        split,
        sx: c * split,
        sy: s * split,
        joins: [],
        rift: 0,
      });
    }
    for (let i = -1; i <= 1; i++)
      piece(10 * i, r(-2, 2), r(7.4, 11.4), r(5.1, 8.7), r(-0.7, 0.7), r(0.6, 1));
    // Mobile continental fragments and outboard arcs. A trailing margin
    // usually has thinner material than an old continental nucleus.
    for (let j = 0; j < 5; j++) {
      const k = j % 2 === 0 ? side : -side;
      piece(
        -11 + 5.5 * j + r(-3, 3),
        k * r(7, 14.5),
        r(5.2, 10),
        r(2.35, 5.0),
        r(-1.3, 1.3),
        r(0.25, 0.8)
      );
    }
    const start = r(-12, 1),
      gap = r(15.5, 21);
    for (let j = 0; j < 4; j++) {
      piece(
        start + j * 4.2,
        side * (gap + Math.sin(j) * 2.8),
        r(2.3, 4.7),
        r(1.25, 2.45),
        r(-0.65, 0.65),
        r(0.04, 0.38)
      );
    }
    piece(r(-14, 14), -side * r(14.5, 21), r(3.3, 6), r(1.8, 3.6), r(-1, 1), r(0.15, 0.7));
  }
  return bodies;
}

// The contact coordinates are material coordinates on the surviving
// fragment. Old mountain belts therefore travel with the crust.
function evolve(bodies, roll, motion) {
  const ocean = roll(-0.45, 0.45),
    across = roll(-0.55, 0.55);
  const speed = roll(0.17, 0.53);
  const radius = (b, theta) =>
    1 / Math.sqrt(sq(Math.cos(theta - b.a) / b.rx) + sq(Math.sin(theta - b.a) / b.ry));
  for (let step = 0; step < 12; step++) {
    for (const b of bodies) {
      if (step === 6) {
        b.vx += speed * b.sx;
        b.vy += speed * b.sy;
      }
      b.x += b.vx * motion;
      b.y += b.vy * motion;
      b.a += b.spin * motion;
    }
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = 0; j < i; j++) {
        const b = bodies[j],
          dx = wrap(b.x - a.x),
          dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.01 || dist > a.rx + b.rx + 2) continue;
        const t = Math.atan2(dy, dx);
        const ra = radius(a, t),
          rb = radius(b, t),
          gap = dist - ra - rb;
        if (gap > 1.6) continue;
        const nx = dx / dist,
          ny = dy / dist;
        const closing = ((a.vx - b.vx) * nx + (a.vy - b.vy) * ny) * motion;
        const shear = Math.abs((a.vx - b.vx) * ny - (a.vy - b.vy) * nx) * motion;
        if (closing < 0) {
          if (a.split !== b.split && a.group === b.group) {
            a.rift += -closing * 0.075;
            b.rift += -closing * 0.075;
          }
          continue;
        }
        if (gap < 0.5 && closing > 0.025) {
          const [h, l, theta, rad] = a.age > b.age ? [a, b, t, ra] : [b, a, t + Math.PI, rb];
          const subduct = l.age < 0.4;
          const length = Math.min(a.radius, b.radius) * 0.95;
          const strength = closing * (0.66 + step * 0.047) + 0.09 * shear;
          const last = h.joins.find((p) => p.l === l);
          if (last) {
            last.strength += strength;
            last.angle = theta - h.a;
          } else
            h.joins.push({
              l,
              angle: theta - h.a,
              rad: Math.max(0.7, rad + Math.max(gap * 0.44, -rad * 0.62)),
              length,
              strength,
              subduct,
            });
          // Accrete a little of the trailing crust; damp their relative
          // normal velocity but leave tangential motion free.
          const impulse = 0.137 * closing;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
          h.ry += 0.06 * closing;
          l.ry = Math.max(0.6, l.ry - 0.04 * closing);
        }
      }
    }
  }
  const faults = [];
  for (const b of bodies) {
    b.c = Math.cos(b.a);
    b.s = Math.sin(b.a);
    for (const q of b.joins) {
      const ang = q.angle + b.a,
        nx = Math.cos(ang),
        ny = Math.sin(ang);
      const force = 1.42 * (1 - Math.exp(-q.strength * 1.72));
      if (force > 0.24)
        faults.push({
          x: b.x + nx * q.rad,
          y: b.y + ny * q.rad,
          nx,
          ny,
          len: q.length,
          force,
          arc: q.subduct,
        });
    }
    // Subduction along the leading edge against an oceanic background.
    // Three segments approximate the curved edge of the overriding block.
    const dx = (b.vx - ocean) * motion,
      dy = (b.vy - across) * motion;
    const angle = Math.atan2(dy, dx),
      force = clamp(Math.hypot(dx, dy) * 1.12, 0, 1.29);
    if (force < 0.28) continue;
    for (let j = -1; j <= 1; j++) {
      const t = angle + j * 0.57,
        nx = Math.cos(t),
        ny = Math.sin(t),
        d = radius(b, t) * 0.84;
      const x = b.x + nx * d,
        y = b.y + ny * d;
      if (bodies.some((o) => o !== b && sq(wrap(o.x - x)) + sq(o.y - y) < sq(o.radius * 0.82)))
        continue;
      faults.push({
        x,
        y,
        nx,
        ny,
        len: b.radius * 0.41,
        force: force * (1 - 0.1 * Math.abs(j)),
        arc: true,
      });
    }
  }
  return faults;
}

function pigment(g) {
  return g.tiles.map(({ u, v, y }) => {
    const bend = (k) =>
      4.5 * g.noise(u, v, 12, k) +
      2.1 * g.noise(u, v, 5, k + 1) +
      0.97 * g.noise(u, v, 2.6, k + 2) +
      0.5 * g.noise(u, v, 1.25, k + 3);
    return {
      x: u + bend(7),
      y: v + bend(21),
      small:
        0.74 * g.noise(u, v, 2.4, 32) +
        0.34 * g.noise(u, v, 1.3, 33) +
        0.19 * g.noise(u, v, 0.7, 34),
      polar: 11 * sq(clamp(1 - Math.min(v, 60 - v) / 10)) * (1 + 0.41 * g.noise(u, v, 5, 65)),
      cap: (Math.min(y, g.h - 1 - y) - 2.6) * 2,
    };
  });
}

function crust(g, m, bodies, datum, coverage) {
  const { n, tiles, w } = g;
  const rock = new Float32Array(n),
    shield = new Float32Array(n),
    rift = new Float32Array(n),
    owner = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    const { x, y, polar, small, cap } = m[i];
    let best = -99,
      second = -99,
      group = -1,
      age = 0,
      opening = 0;
    for (const b of bodies) {
      const dx = wrap(x - b.x),
        dy = y - b.y;
      if (Math.abs(dx) > b.rx + 6 || Math.abs(dy) > b.rx + 6) continue;
      const p = (dx * b.c + dy * b.s) / b.rx,
        q = (-dx * b.s + dy * b.c) / b.ry;
      const d = b.ry * (1 - Math.sqrt(p * p + q * q));
      const depth = d + 0.72 * (b.age - 0.5);
      if (depth > best) {
        if (group !== b.group) second = best;
        group = b.group;
        best = depth;
        age = b.age;
        opening = clamp(b.rift);
      } else if (group !== b.group && depth > second) second = depth;
    }
    owner[i] = group;
    shield[i] = age;
    rift[i] = opening;
    rock[i] = Math.min(
      best + small - polar - 0.48 * opening - 1.65 * opening * clamp(1 - age * 1.07),
      0.77 * (best - second) - (2.25 * 96) / w + 0.7 * small,
      cap
    );
  }
  const zero =
    clamp(rock.slice().sort()[Math.floor(n * (1 - coverage))], -1.65, 2.4) + datum - 0.38;
  for (let i = 0; i < n; i++) rock[i] = Math.min(rock[i] - zero, m[i].cap);
  // Preserve deep passages between unrelated terranes where their shallow
  // shelves almost meet, without forcing any particular continent outline.
  const coast = Int32Array.from(rock, (z, i) => (z > 0 ? i : -1));
  for (const { i, neighbors } of tiles)
    if (rock[i] <= 0)
      for (const j of neighbors)
        if (rock[j] > 0 && (coast[i] < 0 || rock[j] > rock[coast[i]])) coast[i] = j;
  for (const { i, neighbors } of tiles) {
    const a = coast[i];
    if (a < 0) continue;
    for (const j of neighbors) {
      const b = coast[j];
      if (b < 0 || owner[b] === owner[a]) continue;
      if (rock[a] > 0 && rock[b] > 0) rock[rock[a] < rock[b] ? a : b] = -0.24;
    }
  }
  return { rock, shield, rift };
}

export function grade(land, tiles) {
  const groups = regions(
    land.map((x, i) => x || tiles[i].neighbors.some((j) => land[j])),
    tiles
  )
    .map((a) => a.filter((i) => land[i]))
    .sort((a, b) => b.length - a.length);
  const total = land.reduce((a, b) => a + b, 0);
  if (!total) return 1e5;
  const dry = regions(land, tiles);
  const major = groups.filter((x) => x.length >= total * 0.14);
  const mild = major.map((x) => x.filter((i) => Math.abs(tiles[i].lat) < 46).length / x.length);
  const islands = dry.reduce((a, c) => a + (c.length < total * 0.067 ? c.length : 0), 0) / total;
  const bad = (x) => Math.max(0, x);
  const coverage = total / land.length;
  const cold =
    tiles.reduce((t, { i, lat }) => t + Number(land[i] && Math.abs(lat) > 50), 0) / total;
  const coast =
    tiles.reduce(
      (t, { i, neighbors }) => t + Number(land[i] && neighbors.some((j) => !land[j])),
      0
    ) / total;
  return (
    bad(0.081 - cold) * 12 +
    bad(0.303 - coast) * 7 +
    bad(2 - major.length) * 150 +
    bad(0.31 - coverage) * 100 +
    bad(coverage - 0.393) * 100 +
    bad(groups[0].length / total - 0.637) * 38 +
    bad(0.47 - Math.min(...mild)) * 17 +
    bad(0.79 - major.reduce((a, b) => a + b.length, 0) / total) * 31 +
    bad(0.068 - islands) * 16 +
    bad(islands - 0.205) * 16 +
    bad(0.16 - (dry[1]?.length || 0) / total) * 18 +
    bad(dry[0].length / total - 0.52) * 7
  );
}

// Each candidate has a separate random stream. Selecting one for an edit
// avoids both re-ranking and consuming the streams of the other candidates.
function select(setup, sea, fixed, motion = 1) {
  const g = grid(setup),
    m = pigment(g);
  let selected;
  for (let k = fixed ?? 0; k < 8; k++) {
    const r = stream(setup.mapSeed ^ Math.imul(k + 1, 0x7186b123));
    const b = terranes(r, g.w),
      faults = evolve(b, r, motion);
    const coverage = r(0.33, 0.38);
    const layer = crust(g, m, b, sea, coverage);
    const score = grade(
      layer.rock.map((t) => Number(t > 0)),
      g.tiles
    );
    if (!selected || score < selected.score)
      selected = { layer, faults, score, index: k, bodies: b, coverage };
    if (fixed !== undefined || score === 0) break;
  }
  if (!selected) throw Error("No continental candidate");
  return { ...selected, g, m };
}
export const winner = (setup, sea) => select(setup, sea).index;

export function buildCrust(setup, sea, selection) {
  const { fixed, referenceSea = sea } = selection;
  const {
    faults,
    layer: ranked,
    g,
    m,
    index,
    bodies,
    coverage,
  } = select(setup, referenceSea, fixed);
  // Reproject only the winning bodies. Neither redraw coverage nor advance the random stream.
  const layer = referenceSea === sea ? ranked : crust(g, m, bodies, sea, coverage);
  const compression = new Float32Array(g.n),
    arc = new Float32Array(g.n);
  for (const { i, u, v } of g.tiles) {
    const x = 0.36 * u + 0.64 * m[i].x,
      y = 0.36 * v + 0.64 * m[i].y;
    let high = 0,
      hot = 0;
    for (const f of faults) {
      const dx = wrap(x - f.x),
        dy = y - f.y;
      if (Math.abs(dx) > f.len + 6 || Math.abs(dy) > f.len + 6) continue;
      const across = dx * f.nx + dy * f.ny,
        along = dx * f.ny - dy * f.nx;
      const d = sq(across + 0.055 * sq(along)) + sq(Math.max(0, Math.abs(along) - f.len));
      const mag = f.force * (0.55 * Math.exp(-d / 1.54) + 0.45 * Math.exp(-d / 9.8));
      high = Math.max(high, mag);
      if (f.arc) hot = Math.max(hot, mag);
    }
    const texture = clamp(
      0.91 + 0.35 * g.noise(u, v, 4.8, 51) + 0.26 * g.noise(u, v, 1.65, 52),
      0.31,
      1.46
    );
    compression[i] = high * texture;
    arc[i] = hot * texture;
  }
  return { ...layer, compression, arc, candidate: index };
}

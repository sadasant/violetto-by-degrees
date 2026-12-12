// The bank gives a stone its volume, the route masks give it neighbours. Never
// lay the ground out again when a question, an answer or the inventory changes.
const { sin, cos, hypot } = Math;
export const places = ['Cleft', 'Vault', 'Ridge'];
const clamp = (t) => Math.max(0, Math.min(1, t));
export const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));

export function terrain(bank, routes) {
  const parts = new Map(
    bank.groups.flatMap((g, bundle) => g.members.map(([id, size]) => [id, { id, size, bundle }])),
  );
  // The 593 vocabulary pages fill five columns. They share the same row addresses.
  const pages = [...parts.values()].filter((p) => p.id[0] === 't');
  const column = pages.reduce((n, p) => n + p.size, 0) / 5;
  const packs = bank.order.map((id, index) => {
    const [layer, group] = id.match(/\d+/g)?.map(Number) ?? [];
    const network = /^[afd]/.test(id);
    const ways = network ? routes.filter((r) => r.on[index]) : routes;
    return {
      ...(parts.get(id) ?? { id, size: column, bundle: -1 }),
      index,
      ways,
      layer,
      cell: id[0] === 'f' ? layer * 26 + group : -1,
      family: id
        .replace(/-\d+$/, '')
        .replace(/^([eva])\d+$/, '$1')
        .replace(/^d/, 'f'),
    };
  });
  const byId = new Map(packs.map((p) => [p.id, p]));
  let seed = 7752;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const path = [],
    trails = [];
  function box(x, y, z, w, h, d, angle, tone, ink, kind = 0) {
    return { x, y, z, w, h, d, c: cos(angle), s: sin(angle), tone, ink, kind };
  }
  function place(p, x, y, z, w, d, angle, ink = 0.39) {
    const h = p.size / (14000 * w * d);
    Object.assign(p, box(x, y, z, w, h, d, angle, 0.03 + 0.016 * random(), ink, p.bundle < 0 ? 2 : 0));
  }
  // Treads are a ruler for the crossing. They don't represent additional model bytes.
  function stairs(n, at, width, crossing = 0) {
    const points = Array.from({ length: n + 1 }, (_, i) => at(i / n));
    trails.push(points);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = points[i],
        [u, , v] = points[i + 1];
      const tread = box(
        (x + u) / 2,
        y - 0.25,
        (z + v) / 2,
        width,
        0.25,
        hypot(x - u, z - v) + 0.008,
        Math.atan2(x - u, v - z),
        0.045 + 0.036 * random(),
        0.5 + 0.19 * random(),
        1,
      );
      path.push({ ...tread, crossing, fraction: (i + 1) / n });
    }
  }
  // The five faces of the vocabulary guard the entrance. The first corner
  // divides the two stairs, leaving a passage around either side.
  const a = 0.735;
  place(
    byId.get('e0'),
    0.39 + 2.4 * cos(a) - 2.95 * sin(a),
    -0.19,
    9.85 + 2.95 * cos(a) + 2.4 * sin(a),
    4.8,
    5.9,
    a,
    0.66,
  );
  for (const side of [-1, 1]) {
    place(byId.get(side < 0 ? 'e1' : 'e2'), side * 6.1, -0.45, 3.3, 5, 6.5, -side * 0.09);
    place(byId.get(side < 0 ? 'e3' : 'e4'), side * 9, -0.45, 11.1, 5.1, 7.7, -side * 0.14);
  }
  place(byId.get('core'), 0, 19, 8.2, 11, 2.4, 0, 0.46);
  // Value pages form the outer colonnades, in token order.
  for (const p of packs.filter((p) => p.id[0] === 'v')) {
    const i = p.layer,
      row = Math.floor(i / 2),
      side = i % 2 ? 1 : -1;
    place(p, side * (19 + Math.floor(row / 56) * 1.1), 0, (row % 56) * 0.94, 0.61, 0.78, 0.04, 0.24);
  }
  // Vault: the most widely shared attention packs form pairs. A common
  // keystone hangs clear of the stairs. a36 is the landmark on the Ridge.
  const rank = (p, q) => q.ways.length - p.ways.length || p.index - q.index;
  const attention = packs.filter((p) => p.id[0] === 'a' && p.id !== 'a36').sort(rank);
  place(attention.shift(), -6.76, 6.65, 40, 2.47, 2.47, Math.PI / 4, 0.7);
  const channels = packs.filter((p) => /^[fd]/.test(p.id)).sort(rank);
  for (let i = 0; i < 7; i++) {
    const z = 21.6 + i * 4.55;
    for (const side of [-1, 1]) {
      const x = -6.76 + side * 5.22;
      place(attention.shift(), x, 3.05, z, 3.8, 3.72, 0, 0.49);
      for (let k = 0; k < 3; k++)
        place(channels.shift(), x - side * 2.1, 3.45, z - 1.39 + k * 1.38, 0.28, 1.15, 0, 0.22);
      for (const y of [3.2, 4.45, 12.4])
        path.push(box(x, y, z, 4.16, y === 4.45 ? 0.13 : 0.72, 4, 0, 0.033, 0.31));
    }
    if (i % 2) place(attention.shift(), -6.76, 18.3, z, 5.7, 3.1, 0);
  }
  // The flanks are ordered by decreasing route overlap. The unclaimed groups
  // form the last ridge, still present even though no named route visits them.
  place(byId.get('a36'), -1.03, 5.28, 60.93, 2.33, 3.55, 0.21, 0.61);
  attention.forEach((p, i) => {
    const side = i % 2 ? -1 : 1,
      row = Math.floor(i / 2);
    const x = side < 0 ? -17.4 - row * 2.6 : 5 + row * 2.9;
    place(
      p,
      side < 0 ? x : x + 0.6,
      side < 0 ? -7 : 1,
      58.8 + row * 5,
      2.6 + random() * 0.7,
      3.42,
      0.33 + random() * 0.42,
    );
  });
  let cell = 0;
  channels.forEach((p, i) => {
    const side = i % 2 ? -1 : 1;
    if (i < 100) {
      const row = Math.floor(i / 2);
      const x = side < 0 ? -14.8 : 0.94;
      place(p, x + side * Math.floor(row / 17) * 1.45, 1, 22 + (row % 17) * 1.85, 0.84, 1.27, -0.24 * side);
    } else if (i < 120) {
      const j = Math.floor((i - 100) / 2);
      place(p, side < 0 ? -13.75 - j * 1.28 : 2.82 + j * 1.2, 1, 57.5 + j * 4.1, 0.86, 1.38, 0.36);
    } else {
      // Leave two gaps in the grid for the diagonal attention colonnades.
      let band, x, z;
      do {
        band = Math.floor(cell / 44);
        x = -5 + ((cell % 44) - 21.5) * 2.5 + 0.33 * random();
        z = 98 + band * 2.85 + 0.4 * random();
        cell++;
      } while (attention.some((a) => hypot(a.x - x, a.z - z) < 4));
      const height = 9 + (band + 2) * (1.52 + sin(x * 0.055 + band * 0.36)) + 5 * random();
      // Broad, thin faces break up the horizon. Keep their volume even when
      // the same ridge holds both a tiny shared pack and a large channel group.
      const w = 1.92 + 0.32 * random();
      place(p, x, 0, z, w, p.size / (14000 * height * w), 0.21 + 0.4 * random(), 0.31);
    }
  });
  for (const [x, y, z, w, d] of [
    [0, 0, 9, 20, 24],
    [-6.76, 3.45, 34.6, 10, 26],
    [-6.1, 6.2, 52.8, 7.8, 9.6],
  ])
    path.push(box(x, y - 1, z, w, 1, d, 0, 0.02, 0.17, 1));
  stairs(
    51,
    (t) => {
      const z = 3.82 + t * 17.68;
      return [...rail(z), z];
    },
    1.52,
    1,
  );
  stairs(26, (t) => [0.91 + 7.14 * t, 0.036 + t * 0.33, 4.3 + 18 * t], 1.48);
  for (const s of [-1, 1])
    stairs(
      52,
      (t) => {
        const z = 31.4 + t * 16.7,
          [x, y] = rail(z);
        return [-6.76 + s * (x + 6.76), y, z];
      },
      1.32,
      s === 1 ? 2 : 0,
    );
  stairs(71, (t) => [-3.28 + t * 1.98 + t * t * 7.4, 6.265 + 10.75 * t, 57.5 + 21 * t], 1.41);
  stairs(42, (t) => [-5.05 - 16 * t * t - 3.3 * t, 6.23 + t * 15.3, 57.5 + t * 6.03 + 9.27 * t], 1.21);
  stairs(97, (t) => [-24.35 + 3 * t + 14 * t * t, 21.53 + 16.41 * t, 72.8 + t * 45], 1.17);
  return { packs, byId, pages, path, trails };
}

function rail(z) {
  if (z < 26) {
    const t = clamp((z - 3.82) / 17.68);
    return [-1.36 * clamp(z / 3.82) - 5.4 * (t + 0.095 * sin(Math.PI * t)), 0.025 + 3.45 * t];
  }
  const u = z - 26;
  return [-6.76 + 1.81 * clamp(u / 5.4) + 0.59 * ease((u - 5.4) / 8.6), 3.471 + 2.75 * clamp((u - 8.5) / 13.6)];
}

export function camera(j, w, h, look, lift, focus) {
  const z = j < 1 ? j * 26 : 26 + (j - 1) * 26.5;
  const [x, y] = rail(z),
    wide = clamp((w / h - 0.6) / 0.9);
  const mix = ease((z - 11) / 13),
    sky = ease((z - 41) / 11);
  const close = ease((j % 1) * 4) * ease((1 - (j % 1)) * 4);
  const yaw = Math.atan((rail(z + 4.5)[0] - x) / 4.5) * close;
  const cam = {
    at: [x - 0.42 * look, y + 1.55 + 0.052 * sin(2.6 * z) * close, z],
    turn: yaw + 0.109 * look + 0.13 * lift,
    h: 0.694 + 0.009 * (1 - mix) - 0.061 * sky - 0.061 * close + 0.048 * lift,
    pitch: (0.59 - 0.146 * mix - 0.049 * sky - 0.145 * close) * (1 - 0.24 * wide),
    f: (0.472 + 0.047 * mix + 0.018 * sky) * (1 + 0.37 * wide) * Math.min(1, w / h / 0.53),
    realm: mix + sky,
  };
  if (focus) {
    // A local cutaway for a test away from the aisle. Leave the pack in place.
    const distance = Math.max(focus.w, focus.d) * 2.7;
    cam.at = [focus.x - distance * (0.38 + 0.17 * look), focus.y + distance * 0.17, focus.z - distance];
    cam.turn = 0.11 + 0.26 * look;
    cam.h = 0.62;
    cam.cut = distance;
  }
  return cam;
}

export function project([x, y, z], cam, w, h) {
  const {
    at: [X, Y, Z],
    pitch,
    f,
    turn,
  } = cam;
  const u = (x - X) * cos(turn) - (z - Z) * sin(turn),
    v = (x - X) * sin(turn) + (z - Z) * cos(turn),
    q = (f * h) / (v * cos(pitch) + (y - Y) * sin(pitch));
  return [w / 2 + u * q, h * cam.h - (q * (y - Y)) / cos(pitch)];
}

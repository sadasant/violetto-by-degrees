import { network } from './signs.js';
import { ease, mix, delta } from './world.js';
import { survey, points, distance } from './survey.js';

export const X = 352,
  Z = 228;
const C = 'Cleft',
  V = 'Vault',
  R = 'Ridge',
  W = 'Low water',
  S = 'Strata',
  L = 'Lode';
function terrain(probe) {
  const [a, b] = probe.groups;
  const subject = a.title.toLowerCase();
  const note = `Largest shift: ${subject}, ${points(a.shift)}`;
  if (probe.mean >= 0.5)
    return {
      name: R,
      clue: 'Broad shifts',
      note: `Average probability shift: ${points(probe.mean)}`,
      reason: `The cliff marks a broad change. Removing layer ${probe.layer} shifted scores by ${points(probe.mean)} on average across all six groups.`,
    };
  if (b.shift >= 0.8 * a.shift)
    return {
      name: S,
      clue: 'Overlap',
      note: `Similar shifts for ${subject} and ${b.title.toLowerCase()}`,
      reason: `The two banks rise together when the second largest shift reaches 80% of the first. Removing this layer changed the probability of a correct answer by ${points(a.shift)} for ${subject} and ${points(b.shift)} for ${b.title.toLowerCase()}, on average.`,
    };
  if (a.shift >= 0.4)
    return {
      name: R,
      clue: a.title,
      note,
      reason: `A ridge rises when a group moves by at least 40 points. Here the biggest change came on ${subject}: ${points(a.shift)} on average.`,
    };
  if (a.shift >= 0.1 && a.shift > 4 * b.shift)
    return {
      name: C,
      clue: a.title,
      note,
      reason: `The narrow cut marks a sharp contrast. Removing this layer moved ${subject} by ${points(a.shift)}, over four times the change for any other group.`,
    };
  if (probe.mean < 0.04 && (a.key === 'SEQ' || a.shift < 0.075))
    return {
      name: W,
      clue: 'Small shifts',
      note: `Average probability shift: ${points(probe.mean)}`,
      reason: `Low water marks an average shift under four points. Removing this layer moved answer probabilities by ${points(probe.mean)} on average, but ${subject} moved by ${points(a.shift)}.`,
    };
  if (a.key === 'SEQ')
    return {
      name: V,
      clue: a.title,
      note,
      reason: `Each arch marks one sequence. Its crown rises further where the score changed more. The four shifts averaged ${points(a.shift)}, more than for any other group.`,
    };
  return {
    name: L,
    clue: a.title,
    note,
    reason: `Four veins follow the four questions about ${subject}. This group moved most here, by ${points(a.shift)} on average when we removed the layer.`,
  };
}

// A shape describes the first survey. A subject has to stand out twice to earn a name.
function landmark(shape, first, repeat) {
  if (first.mean >= 0.5 && repeat.mean >= 0.5) return 'Great Ridge';
  const leader = first.groups[0].key;
  const clear = ({ groups: [a, b] }) => a.key === leader && a.shift >= 0.1 && b.shift < 0.8 * a.shift;
  if (!clear(first) || !clear(repeat) || shape === W) return shape;
  const names = { ADD: 'Sum', MUL2: 'Product', ZERO: 'Zero', SLf: 'Comparison', SEQ: 'Sequence', HD2: 'Halves & doubles' };
  return `${names[leader]} ${shape}`;
}

export function quarry(bank, routes, data) {
  const sizes = new Map(bank.groups.flatMap((g) => g.members));
  const common = [...sizes.keys()].filter((id) => !network(id));
  for (const [i, r] of routes.entries()) {
    r.slot = i;
    const bits = atob(r.bits);
    r.set = new Set([...common, ...bank.order.filter((_, i) => bits.charCodeAt(i >> 3) & (1 << i % 8))]);
    r.title = r.kind[0].toUpperCase() + r.kind.slice(1);
  }
  const blocks = [],
    all = [],
    byId = new Map(),
    edges = [];
  const { sin, cos, PI, hypot } = Math;
  function box(x, y, z, w, h, d, a = 0, ink = 0.29, kind = 3, tone = 0.052) {
    const p = { x, y, z, w, h, d, c: cos(a), s: sin(a), ink, kind, tone, rise: 0 };
    blocks.push(p);
    return p;
  }
  // Fold the 48 layers along a diagonal. A right stair advances one layer;
  // the opposite diagonal is a shortcut. Both wrap, including 47 to 0.
  const rooms = Array.from({ length: 48 }, (_, i) => {
    const ids = [`a${i}`, ...Array.from({ length: 26 }, (_, g) => `f${i}-${g}`), `d${i}`];
    const packs = ids.map((id, j) => {
      const ways = routes.filter((r) => r.set.has(id));
      const veins = ways.reduce((bits, r) => bits | (1 << r.slot), 0);
      const p = { id, ways, veins, layer: i, cell: j > 0 && j < 27 ? 26 * i + j - 1 : -1 };
      byId.set(id, p);
      all.push(p);
      return p;
    });
    const probe = survey(data, data.layer[i]),
      repeat = survey(data.repeat, data.repeat.layer[i]),
      { shifts } = probe;
    probe.layer = i;
    packs[0].probe = survey(data, data.attention[i]);
    packs[27].probe = survey(data, data.output[i]);
    const { name, clue, reason, note } = terrain(probe);
    const form = name === V || name === L ? 1 : name === R || name === S ? 2 : 0;
    // Pull each landing toward the centre of its own contour field.
    const moment = (f) =>
      shifts.reduce((n, v, j) => n + v * f((PI * 2 * j) / shifts.length), 0) /
      (probe.mean * shifts.length + 0.05);
    const x = ((i * 22) % X) + 4.4 * moment(cos),
      z = ((i * 38) % Z) + 3.6 * moment(sin);
    // A shallow shore below four points, then a logarithmic climb on one scale.
    const y = 0.1 + 9 * Math.min(probe.mean, 0.04) + 5 * Math.log1p(75 * Math.max(0, probe.mean - 0.04));
    const room = {
      i,
      name,
      title: landmark(name, probe, repeat),
      clue,
      reason,
      note,
      probe,
      repeat,
      drift: distance(probe, repeat),
      shifts,
      form,
      cliff: probe.mean >= 0.5,
      ids,
      packs,
      x,
      z,
      y,
      edges: [],
    };
    for (const p of packs) p.room = room;
    return room;
  });
  for (const a of rooms)
    for (const side of [-1, 1]) {
      const b = rooms[(a.i + (side === 1 ? 1 : 31)) % 48];
      const dx = delta(b.x - a.x, X),
        dz = delta(b.z - a.z, Z),
        wet = a.name === W || b.name === W;
      const contrast = Math.sqrt(distance(a.probe, b.probe));
      const bend = side * 4 * contrast;
      const width = (r) =>
        r.name === W ? 1.42 : r.name === R ? 1.55 : r.name === S ? 2.8 : r.name === V ? 2.35 : 1.94;
      function at(t) {
        const grade = ease((t - (a.name === W ? 0.34 : 0.08)) / (wet ? 0.58 : 0.84));
        // Curve away from the central stone on both approaches to a landing.
        return [
          a.x + side * 0.75 + (dx - side * 1.5) * t + bend * sin(t * PI) * sin(2 * t * PI),
          mix(a.y, b.y, grade),
          a.z + dz * t,
        ];
      }
      const edge = { a, b, at, side, dz, id: edges.length };
      edges.push(edge);
      a.edges.push({ to: b, side, dir: 1, edge });
      b.edges.push({ to: a, side, dir: -1, edge });
      for (let j = 0; j < 100; j++) {
        const [x, y, z] = at(j / 100),
          [u, v, w] = at((j + 1) / 100);
        const angle = Math.atan2(x - u, w - z),
          len = hypot(x - u, w - z);
        const span = mix(width(a), width(b), ease(j / 100));
        const step = box(
          (x + u) / 2,
          -5,
          (z + w) / 2,
          span,
          5 + (y + v) / 2,
          len + 0.15,
          angle,
          0.52,
          1,
          0.082,
        );
        step.edge = edge;
        if (!(j % 5)) {
          const [bx, by, bz] = at((j + 2.5) / 100);
          const exposed = (a.cliff && j < 45) || (b.cliff && j >= 55);
          for (let k = 0; k < (exposed ? 1 : 3); k++)
            box(bx, -15, bz, span + 1.9 + k * 4.7, by + 14.1 - k * 1.86, len * 5 + 1.2, angle, 0.24);
        }
      }
    }
  for (const room of rooms) {
    const { x, y, z, packs, name, cliff } = room;
    const [first, second] = room.probe.groups;
    const relief = (test) => Math.sqrt(test.shift);
    const wet = name === W,
      ridge = name === R,
      strata = name === S,
      vault = name === V,
      lode = name === L;
    const hand = room.probe.example.drop ? 1 : -1;
    box(x, -16, z, 48, 3, 39, 0, 0.1);
    box(x, -15, z, 10, wet ? 12 : cliff ? 19 : y + 14.72, 8);
    box(x, -5, z, 5.6, 4.99 + y, 4, 0, 0.41, 1);
    if (wet) box(x, -0.1, z, 43, 0.02, 38, 0, 0, 7);
    function put(p, u, v, w, h, d, angle) {
      // At the two broadest cuts the stairs look down over the channel groups.
      const floor = cliff && p.cell >= 0 ? y - 12 - 10 * room.probe.mean : y;
      Object.assign(p, box(x + u, floor - 1.72, z + v, w, h + 1.72, d, angle, 0.55, 0, 0.048));
      blocks[blocks.length - 1] = p;
      box(x + u, -15, z + v, w + 0.46, floor + 15.1, d + 0.44, angle, 0.31);
    }
    // A single attention monolith, 13 pairs of channel groups and one output pack.
    const main = packs[0];
    const offset = hand * (ridge ? 2.6 : strata ? -2.1 : lode ? 1.6 : wet ? -0.8 : 0);
    const height = (pack) => 11 + 23 * Math.sqrt(pack.probe.mean);
    put(
      main,
      offset,
      wet ? 14.8 : offset ? 13.6 : 11.8,
      strata ? 4.9 : ridge ? 2.6 : 3.75,
      height(main),
      3.6,
      0.55 + 0.46 * Math.sqrt(main.probe.mean),
    );
    put(packs[27], -offset, -13, 3.4, height(packs[27]), 3.4, -0.7);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 13; j++) {
        const dir = j < 7 ? 1 : -1;
        const edge = room.edges.find((e) => e.dir === dir && e.side === side * dir).edge;
        const dz = 2.6 + (j % 7) * 2.44;
        const dx = delta(edge.at(dir > 0 ? dz / edge.dz : 1 - dz / edge.dz)[0] - x, X);
        const p = packs[1 + 2 * j + (side === 1 ? 1 : 0)];
        const w = (ridge ? 1.1 : 1.95) + 0.08 * p.ways.length;
        const h = 5 + p.ways.length * 1.12;
        const gap = ridge
          ? 2.6 + 3 * (1 - p.ways.length / routes.length)
          : strata
            ? 2 + 3 * (1 - p.ways.length / routes.length)
            : wet
              ? 3.2 + 1.6 * (1 - p.ways.length / routes.length)
              : vault
                ? 3.5
                : lode ? 2.12 : 2 + 2 * second.shift / first.shift;
        put(p, dx + side * (gap + w * 0.5), dir * dz, w, h, 2.27, -side * dir * (0.2 + 0.3 * p.ways.length / routes.length));
      }
      for (const dir of [1, -1]) {
        const edge = room.edges.find((e) => e.dir === dir && e.side === side * dir).edge;
        const bank = (dz, gap, top, w, d, a, ink = 0.29, kind = 3) => {
          const [u, v] = edge.at(dir > 0 ? dz / edge.dz : 1 - dz / edge.dz);
          return box(u + side * (gap + w / 2), -17, z + dir * dz, w, 17 + v + top, d, a, 0.01 + ink, kind);
        };
        // Survey benches, drowned columns, exposed needles, or a vaulted cut.
        const a = -dir * side;
        if (strata) {
          const change = room.probe.groups[side < 0 ? 0 : 1].shift;
          const height = 4 + 14 * change;
          for (let j = 0; j < 5; j++)
            for (let k = 0; k < 7; k++) {
              const shelf = relief((side < 0 ? first : second).tests[j % 4]);
              bank(
                1.8 + 3.8 * j,
                3.7 + k * 0.98 + shelf,
                (height * k) / 6 + 0.25 * shelf,
                4.5,
                5.4,
                a * 0.4,
                0.65,
                8,
              );
            }
          for (let k = 0; k < 9; k++) {
            const r = 6.8 - k * 0.24;
            box(
              x + side * (r * 0.5 - 0.35),
              -16,
              z + dir * (16 + k * 0.68),
              r + 0.7,
              y + 16 + (height * (k + 1)) / 9,
              3.7,
              a * 0.22,
              0.71,
              8,
            );
          }
          for (let k = 0; k < 4; k++) {
            const r = 2.2 + k * 0.41;
            box(
              x + side * (r * 0.5 - 0.25),
              -16,
              z + dir * (7.5 + k * 1.44),
              r + 0.5,
              y + 16 + 0.67 * k,
              3.8,
              a * 0.25,
              0.58,
              8,
            );
          }
        } else if (wet) {
          for (let j = 0; j < 4; j++) {
            const dz = 3.2 + j * 4.8;
            const level = relief((side < 0 ? first : second).tests[j]);
            bank(dz, 7 + level * 4, 3 + level * 23, 2.8, 2.9, a * 0.32, 0.39);
            bank(dz, 4.6, -0.38 + level, 3.6, 4.8, a * 0.42, 0.45);
          }
        } else if (ridge) {
          for (const [j, group] of room.probe.groups.entries()) {
            const high = side === hand * dir,
              dist = 3 + j * 2.9;
            const height = (high ? 24 : 3) * Math.sqrt(group.shift);
            bank(dist, 7 + group.shift * 2, height - (cliff ? 23 : 0), 1.45, 2.3, a * 0.25, 0.31);
          }
        } else {
          for (let j = 0; j < 10; j++) {
            const dz = 1 + j * 1.91;
            const shift = relief((side < 0 ? first : second).tests[Math.floor(j * 0.4)]);
            const gap = lode ? 4 + 2 * shift : vault ? 7.6 : 5.6 + 1.8 * second.shift / first.shift;
            const h = (lode ? 39 : vault ? 27 : 31) * (0.62 + 0.84 * shift) * ease((20 - dz) / 9);
            bank(dz, gap, h, 4.9, 3.6, a * 0.31, 0.29, lode ? 6 : 3);
            if (!lode) bank(dz, gap + 3, h * 0.85, 4.5, 3.2, a * 0.25, 0.22);
          }
        }
        if (vault)
          for (const [j, test] of first.tests.entries()) {
            const dz = 5.1 + 4.3 * j;
            const span = 6 + dz * 0.55,
              spring = 4.2 + relief(test) * 5 + (dz > 16 ? 3.5 : 0);
            box(x + side * (span + 1), -14, z + dir * dz, 3.2, y + spring + 21, 2.6, 0, 0.37);
            for (let k = 0; k < 15; k++) {
              const u = (span * (k + 0.5)) / 15;
              const base = spring + Math.sqrt(span * span - u * u) * 0.6;
              box(x + side * u, y + base, z + dir * dz, span / 15 + 0.025, 2.8, 2.45, 0, 0.53, 5);
              box(x + side * u, y + base - 0.28, z + dir * dz, span / 15 + 0.025, 0.32, 2.85, 0, 0.61, 5);
            }
          }
        if (lode)
          for (const [k, test] of first.tests.entries()) {
            const w = 7 + 4 * relief(test);
            box(
              x + side * (w * 0.5 + 1.55 + relief(test)),
              y + 6.2 + 5 * relief(test),
              z + dir * (2.3 + k * 4.3),
              w,
              16,
              4.2,
              a * 0.08,
              0.47,
              6,
            );
          }
      }
    }
  }
  return { blocks, rooms, edges, all, sizes, byId, common };
}

export const family = (p) =>
  p.id[0] === 'a' ? 'Attention' : p.cell >= 0 ? `Channel group ${p.cell % 26}` : 'Shared output';
export function reading(p, sample) {
  if (!sample || p.id[0] === 'd') return '';
  return p.cell >= 0
    ? `${(100 * (sample.ff[p.cell] / 255) ** 2).toFixed(2)}% of layer energy`
    : `${sample.attention[p.layer].toFixed(1)} RMS`;
}

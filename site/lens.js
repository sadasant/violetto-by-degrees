import { $ } from './signs.js';
import { workshop } from './strata.js';
import { clamp, ease, mix, delta, exits, memory } from './world.js';
import { X, Z } from './geology.js';
import { relief } from './relief.js';

const { cos, sin, PI, abs, max, min, hypot } = Math;
function size(canvas, w, h, d) {
  if (canvas.width !== Math.round(w * d)) canvas.width = Math.round(w * d);
  if (canvas.height !== Math.round(h * d)) canvas.height = Math.round(h * d);
}
const now = () => performance.now() / 1000;
export function stage(world, state) {
  const { blocks, all, edges, rooms } = world;
  const soil = memory(world, state),
    landings = new Map();
  const field = $('field'),
    map = $('map'),
    atlas = $('atlas');
  const marks = new Float32Array((blocks.length + 1) * 8);
  let frame = 0,
    cam,
    flight,
    look = 0,
    aim = 0,
    hover,
    previous = 0,
    last = -10,
    echo = -10;
  let gpu = workshop(field, blocks),
    visible = [];
  function clear() {
    look = aim = hover = 0;
    last = echo = -10;
    for (const p of all) p.lift = p.rise = p.signal = p.echo = 0;
  }
  function reveal() {
    $('fallback').hidden = !!gpu;
    soil.refresh();
    request();
  }
  field.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    gpu = null;
    $('fallback').hidden = false;
  });
  field.addEventListener('webglcontextrestored', () => {
    gpu = workshop(field, blocks);
    reveal();
  });
  new ResizeObserver(request).observe(field);
  document.addEventListener('visibilitychange', request);
  function request() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function go(passage, speed = 1) {
    aim = hover = 0;
    return new Promise((resolve) => {
      flight = { passage, speed, start: now(), resolve };
      request();
    });
  }
  const included = (p) => state.route?.set.has(p.id) && state.lift !== p;
  function pulse(sample) {
    echo = last;
    last = now();
    const peak = max(...sample.attention);
    for (const p of all) {
      p.echo = p.signal || 0;
      p.signal = !included(p)
        ? 0
        : p.cell >= 0
          ? sample.ff[p.cell] / 255
          : p.id[0] === 'a' && peak
            ? Math.sqrt(sample.attention[p.layer] / peak)
            : 0;
    }
    request();
  }
  function camera(t, w, h) {
    const { room, dir } = state,
      passage = flight?.passage;
    const u = flight ? ease(((t - flight.start) * flight.speed) / (passage ? 3.2 : 1.48)) : 0;
    const blend = sin(u * PI),
      next = passage?.to || room,
      progress = ease((u - 0.28) / 0.45);
    const realm = mix(room.form, next.form, progress);
    const weight = (name) => mix(+(room.name === name), +(next.name === name), progress);
    const water = weight('Low water'),
      vault = weight('Vault'),
      cliff = mix(+room.cliff, +next.cliff, progress),
      lode = weight('Lode'),
      ridge = weight('Ridge');
    const wide = clamp((w / h - 0.58) / 0.98);
    let { x, y, z } = room,
      turn = dir === 1 ? 0 : PI,
      climb = 0;
    if (passage) {
      const at = (v) => passage.edge.at(dir === 1 ? v : 1 - v);
      [x, y, z] = at(u);
      x -= dir * passage.side * 0.75 * cos(PI * u) * (1 - ease(min(u, 1 - u) / 0.12));
      const [ax, ay, az] = at(max(0, u - 0.034)),
        [bx, by, bz] = at(min(1, u + 0.085));
      const follow = ease(min(u, 1 - u) / 0.18);
      turn += Math.atan((bx - ax) / (bz - az)) * follow;
      climb = Math.atan2(by - ay, hypot(bx - ax, bz - az)) * follow;
      y += 0.048 * blend * sin(PI * 32 * u);
    } else if (flight) turn += PI * u;
    const pitch =
      (0.422 - realm * 0.07 - 0.42 * water - 0.13 * ridge + 0.12 * lode) * (1 - 0.26 * wide) -
      0.1 * blend +
      0.59 * max(0, climb);
    const f = min(0.5 + 0.11 * wide, (0.706 * w) / h) * (1 - 0.09 * blend);
    const horizon =
      0.549 - 0.017 * realm - 0.14 * water - 0.066 * ridge - 0.046 * blend + min(0, climb * 0.34)
      + 0.083 * vault - 0.22 * cliff;
    return {
      at: [x, y + 1.68, z],
      x,
      y,
      z,
      turn: turn + look * 0.44,
      realm,
      f,
      h: horizon,
      pitch,
      u,
      water,
      vault,
      // Signed changes that fail to repeat collect as mist, deepest in enclosed basins.
      mist: (0.3 + 0.7 * (water + vault)) * Math.sqrt(clamp(mix(room.drift, next.drift, progress) / 0.12)),
      reflect: false,
    };
  }
  function project([x, y, z], w, h) {
    const {
      f,
      turn,
      pitch,
      at: [a, b, c],
    } = cam;
    const u = delta(x - a, X),
      v = delta(z - c, Z);
    const along = u * sin(turn) + v * cos(turn),
      depth = along * cos(pitch) + (y - b) * sin(pitch);
    if (depth < 0.1) return [-1, -1];
    return [
      w / 2 + ((u * cos(turn) - v * sin(turn)) * f * h) / depth,
      h * cam.h - ((y - b) * f * h) / (cos(pitch) * depth),
    ];
  }
  function pin(el, [u, v], x, y) {
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    const len = v - y;
    const lead = len < 0 ? `M${(Math.sign(u - x) * el.offsetWidth) / 2} -12` : `M0 0 L0 ${len * 0.35}`;
    el.querySelector('path').setAttribute('d', `${lead} L${u - x} ${len}`);
    const end = el.querySelector('circle');
    end.setAttribute('cx', u - x);
    end.setAttribute('cy', len);
  }
  function pins() {
    if (!cam) return;
    const w = field.clientWidth, h = field.clientHeight;
    if (state.walk) {
      for (const [i, opt] of exits(state.room, state.dir).entries()) {
        const point = project(opt.edge.at(opt.dir === 1 ? 0.215 : 0.785), w, h);
        const x = max(72, min(w - 72, w / 2 + opt.side * min(w * 0.245, h * 0.4)));
        point[0] = max(8, min(w - 8, point[0]));
        pin(i ? $('right') : $('left'), point, x, max(h * 0.31, min(h * 0.48, point[1] - 45)));
      }
    } else {
      const p = state.focus,
        el = $('nameplate');
      const q = project([p.x - 0.67 * state.dir, p.y + min(6, p.h * 0.7) + 0.53 * p.rise, p.z], w, h);
      const anchor = q[0] < 0.33 * w ? 0.68 : 0.24;
      pin(el, q, max(72, min(w - 72, w * anchor)), max(w < 550 ? 184 : 135, min(h * 0.342, q[1] - 28)));
    }
  }
  function landingAt(x, y) {
    let closest,
      distance = Infinity;
    for (const [r, [a, b]] of landings) {
      const d = hypot(a - x, b - y);
      if (d < distance) {
        closest = r;
        distance = d;
      }
    }
    return closest;
  }
  // Keep the stairs ahead when walking. Zoom out to the whole model for
  // a question, so the pulse is still visible in layers across the quarry.
  const terrain = relief(rooms);
  function chart(canvas, large, t) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const d = min(2, devicePixelRatio);
    size(canvas, w, h, d);
    const c = canvas.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    const local = !large && (flight || state.walk || !state.route);
    const changes = large && state.changes;
    const kx = local ? w / 105 : w / (X + 12),
      ky = local ? h / 71 : h / (Z + 6);
    const angle = local ? cam.turn : 0,
      ox = local ? cam.x : 77,
      oz = local ? cam.z : 209;
    const mid = local ? h * 0.77 : h / 2;
    const xy = (p) => {
      const u = delta(p.x - ox, X),
        v = delta(p.z - oz, Z);
      return [w / 2 + (u * cos(angle) - v * sin(angle)) * kx, mid - (u * sin(angle) + v * cos(angle)) * ky];
    };
    c.save();
    c.translate(w / 2, mid);
    c.globalAlpha = changes ? 0.25 : local ? 1 : state.route ? 0.43 : 0.84;
    terrain(c, ox, oz, kx, ky, angle, local);
    c.restore();
    if (large) landings.clear();
    const ahead = exits(state.room, state.dir);
    for (const edge of edges) {
      const marked = state.path?.some((e) => e?.edge === edge) || hover?.edge === edge;
      const exit = local && ahead.some((e) => e.edge === edge);
      if (!marked && !exit && !state.walked.has(edge.id)) continue;
      c.strokeStyle = marked ? 'white' : exit ? '#bbb' : '#787878';
      c.lineWidth = marked ? 1.8 : 1;
      c.beginPath();
      let last;
      for (let j = 0; j <= 32; j++) {
        const [x, , z] = edge.at(j / 32),
          [u, v] = xy({ x, z });
        if (!last || abs(last[0] - u) > w / 2 || abs(last[1] - v) > h / 2) c.moveTo(u, v);
        else c.lineTo(u, v);
        last = [u, v];
      }
      c.stroke();
    }
    for (const r of rooms) {
      const [x, y] = xy(r);
      if (large) landings.set(r, [x, y]);
      if (local && (x < -50 || x > w + 50 || y < -50 || y > h + 50)) continue;
      for (const p of r.packs) {
        if (!p.here && !included(p) && !local && p !== state.lift) continue;
        const [a, b] = xy(p);
        if (changes) {
          const v = changes.get(p);
          if (v) {
            c.beginPath();
            c.arc(a, b, 1 + 4 * Math.sqrt(Math.abs(v)), 0, 2 * PI);
            c.lineWidth = 0.9;
            c.strokeStyle = c.fillStyle = 'white';
            if (v > 0) c.fill();
            else c.stroke();
          }
          continue;
        }
        const power = p.signal && t < 1.16 ? p.signal * sin(PI * clamp(t / 1.16)) : 0;
        const z = large ? 1.7 : local ? 1.85 : 0.94;
        const m = z * (p.id[0] === 'a' ? 2 : 1) * (1 + power * 1.8);
        c.fillStyle =
          p === state.lift ? 'black' : power ? '#fff' : included(p) ? (p.here ? '#eee' : '#aaa') : '#888';
        if (local && !p.here && !included(p)) {
          c.strokeStyle = '#777';
          c.lineWidth = 0.55;
          c.strokeRect(a - m / 2, b - m / 2, m, m);
        } else c.fillRect(a - m / 2, b - m / 2, m, m);
        if (power || state.selected === p || state.lift === p || (!p.here && included(p) && large)) {
          c.strokeStyle = power || state.selected === p || state.lift === p ? 'white' : '#aaa';
          c.lineWidth = power ? 1 : 0.65;
          const l = m / 2 + (power ? power * 3 : state.lift === p || state.selected === p ? 3 : 0.7);
          c.strokeRect(a - l, b - l, 2 * l, 2 * l);
        }
      }
      if (large || (local && ahead.some((e) => e.to === r) && !flight)) {
        c.font = `${w < 410 ? 10 : 12}px monospace`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = 4;
        c.strokeStyle = 'black';
        c.strokeText(r.i, x, y);
        c.fillStyle = local || r === state.room || r === state.mapRoom ? 'white' : '#ccc';
        c.fillText(r.i, x, y);
      }
      if (r === state.mapRoom && large && r !== state.room) {
        c.beginPath();
        c.arc(x, y, 11, 0, 7);
        c.strokeStyle = 'white';
        c.lineWidth = 1;
        c.stroke();
      }
    }
    const [x, y] = xy(cam);
    c.save();
    c.translate(x, y);
    c.rotate(cam.turn - angle);
    const rad = large ? 11 : 4.6;
    c.beginPath();
    c.arc(0, 0, rad, 0, 7);
    c.strokeStyle = '#fff';
    c.lineWidth = 1.2;
    c.stroke();
    c.beginPath();
    c.moveTo(0, -rad - 5);
    c.lineTo(-3, -rad);
    c.lineTo(3, -rad);
    c.closePath();
    c.fillStyle = 'white';
    c.fill();
    c.restore();
  }
  function answerLine(t, w, h) {
    const el = $('ripple');
    el.style.opacity = '0';
    if (t > 1.22 || !$('title').textContent || flight) return;
    let best = 0,
      x,
      y;
    for (const u of [0.5, 0.32, 0.68, 0.09, 0.91])
      for (const v of [0.31, 0.44]) {
        const p = pick(w * u, h * v, true);
        if (p?.signal > best) {
          best = p.signal;
          x = w * u;
          y = h * v;
        }
      }
    if (!best) return;
    const line = el.firstElementChild,
      dot = el.lastElementChild;
    const head = ease((t - 0.15) / 0.67),
      end = $('title').getBoundingClientRect().top - 4;
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const u = (i / 40) * head;
      const wave = sin((u - head) * 51) * Math.exp(-75 * (u - head) ** 2) * sin(u * PI) * 8;
      points.push([mix(x, w * 0.5, ease(u ** 3)) + wave, mix(y, end, ease(u * 1.12)) + wave * 0.38]);
    }
    line.setAttribute('points', points.join(' '));
    dot.setAttribute('cx', points.at(-1)[0]);
    dot.setAttribute('cy', points.at(-1)[1]);
    el.style.opacity = ease(t / 0.24) * ease((1.22 - t) / 0.29);
  }
  // Saved stones cast a little light. The same token readings that move the
  // contours brighten their immediate surroundings, even across a stair.
  function lightSources(t) {
    const sources = [],
      fade = sin(PI * clamp(t / 1.16)) ** 2;
    for (const p of visible) {
      if (!p.id || !p.value || p === state.lift) continue;
      const x = delta(p.x - cam.x, X),
        z = delta(p.z - cam.z, Z),
        dist = hypot(x, z);
      if (dist > 30) continue;
      const spill = p.value * (0.078 + 0.72 * fade * (p.signal || 0)) * ease((30 - dist) / 12);
      const rank = (spill * (1 + (0.65 * (x * sin(cam.turn) + z * cos(cam.turn))) / dist)) / (dist + 5);
      sources.push({ rank, point: [cam.x + x, p.y + min(p.h * 0.58, 5.5), cam.z + z, spill] });
    }
    const values = new Float32Array(24);
    sources
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 6)
      .forEach(({ point }, i) => values.set(point, i * 4));
    return values;
  }
  function draw(ms) {
    frame = 0;
    const s = ms / 1000,
      dt = min(0.15, s - previous);
    previous = s;
    const w = field.clientWidth,
      h = field.clientHeight;
    const near = (v, end, speed) => v + max(-dt * speed, min(dt * speed, end - v));
    look = near(look, aim, 5);
    let moving = soil.animate(dt) || !!flight || look !== aim || s - last < 1.3;
    cam = camera(s, w, h);
    const t = max(0, s - last),
      times = [t, max(0, s - echo)];
    visible = [];
    for (let i = 0; i < blocks.length; i++) {
      const p = blocks[i],
        k = i * 8;
      if (p.id) {
        const target = p === state.lift ? 1 : 0;
        p.lift = near(p.lift || 0, target, 0.85);
        p.rise = ease(p.lift) * 8.2;
        if (p.lift !== target) moving = true;
      }
      const dx = delta(p.x - cam.x, X),
        dz = delta(p.z - cam.z, Z);
      if (dx * dx + dz * dz > 86 * 86) {
        marks[k + 2] = -1;
        continue;
      }
      if (p.kind === 7) {
        if (dx * dx + dz * dz > 39 * 39) {
          marks[k + 2] = -1;
          continue;
        }
        cam.reflect = true;
      }
      if (dx * dx + dz * dz < 60 * 60) visible.push(p);
      marks[k] = !p.id || p.here ? 1 : 0;
      marks[k + 1] = p.rise;
      marks[k + 2] = p.id ? 0.69 + 0.5 * p.value : 1;
      marks[k + 3] = p.edge
        ? p.edge === state.path?.[0]?.edge
          ? 1.02
          : p.edge === hover?.edge
            ? 0.38
            : state.walked.has(p.edge.id)
              ? 0.13
              : 0
        : p === state.selected
          ? 1.27
          : p.id && included(p)
            ? 0.64
            : p === state.focus && !p.here
              ? 0.29
              : 0;
      marks[k + 4] = t < 1.3 ? p.signal || 0 : 0;
      marks[k + 5] = times[1] < 1.3 ? p.echo || 0 : 0;
      marks[k + 6] = p.id && included(p) ? state.route.slot : -1;
      marks[k + 7] = p.id ? p.value : -1;
    }
    if (gpu) {
      size(field, w, h, min(2, devicePixelRatio, Math.sqrt((moving ? 7.4e5 : 1.7e6) / (w * h))));
      cam.lights = lightSources(t);
      gpu.draw(cam, soil.fraction, marks, s, times);
    }
    chart(map, false, t);
    if ($('dialog').open) chart(atlas, true, t);
    answerLine(t, w, h);
    if (!flight) pins();
    if (flight && cam.u === 1) {
      const f = flight;
      flight = null;
      f.resolve();
    }
    if (moving) request();
  }
  function pick(x, y, solid = false) {
    if (!cam || !gpu) return;
    const {
        turn,
        f,
        pitch,
        at: [xx0, yy, zz0],
      } = cam,
      h = field.clientHeight;
    const u = (x - field.clientWidth / 2) / (f * h),
      v = (cam.h - y / h) / f;
    const dy = v * cos(pitch),
      depth = (1 - dy * sin(pitch)) / cos(pitch);
    const dx = u * cos(turn) + depth * sin(turn),
      dz = depth * cos(turn) - u * sin(turn);
    let nearest = 55,
      picked;
    for (const p of visible) {
      if (solid && p.id && !p.here) continue;
      const xx = delta(xx0 - p.x, X),
        zz = delta(zz0 - p.z, Z);
      const a = xx * p.c + zz * p.s,
        b = zz * p.c - xx * p.s;
      const du = dx * p.c + dz * p.s,
        dv = dz * p.c - dx * p.s;
      const x0 = (-p.w / 2 - a) / du,
        x1 = (p.w / 2 - a) / du,
        z0 = (-p.d / 2 - b) / dv,
        z1 = (p.d / 2 - b) / dv;
      const y0 = (p.y + p.rise - yy) / dy,
        y1 = (p.y + p.rise + p.h - yy) / dy;
      const enter = max(0.048, min(x0, x1), min(y0, y1), min(z0, z1));
      if (enter < nearest && enter <= min(max(x0, x1), max(y0, y1), max(z0, z1))) {
        nearest = enter;
        picked = p;
      }
    }
    return picked;
  }
  reveal();
  return {
    request,
    go,
    reveal,
    clear,
    pulse,
    pick,
    pins,
    landingAt,
    look(d) {
      aim = max(-1, min(1, aim + d));
      request();
    },
    hover(e) {
      hover = e;
      request();
    },
  };
}

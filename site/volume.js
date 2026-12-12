import { terrain, camera, project, places, ease } from './terrain.js';
import { workshop } from './etch.js';

const $ = (id) => document.getElementById(id);
const { sin, cos, min, max, hypot } = Math;
const vocabulary = 151680;
const seconds = () => performance.now() / 1000;

function resize(canvas, w, h, d) {
  const x = Math.round(w * d),
    y = Math.round(h * d);
  if (canvas.width !== x || canvas.height !== y) {
    canvas.width = x;
    canvas.height = y;
  }
}

// Transform the viewing ray into each stone's own axes before intersecting it.
// Treads and lintels occlude stones but are not inspectable packs.
function hit(blocks, cam, u, v) {
  const {
    at: [X, Y, Z],
    turn,
    pitch,
  } = cam;
  const dy = v * cos(pitch),
    depth = (1 - dy * sin(pitch)) / cos(pitch);
  const dx = u * cos(turn) + depth * sin(turn),
    dz = depth * cos(turn) - u * sin(turn);
  let nearest = Infinity,
    picked;
  for (const p of blocks) {
    if (p.hidden) continue;
    const { x, y, z, c, s, w, d, h, rise } = p;
    const a = (X - x) * c + (Z - z) * s,
      b = (Z - z) * c - (X - x) * s;
    const du = dx * c + dz * s,
      dv = dz * c - dx * s;
    const x0 = (-w / 2 - a) / du,
      x1 = (w / 2 - a) / du,
      z0 = (-d / 2 - b) / dv,
      z1 = (d / 2 - b) / dv;
    const y0 = (y + rise - Y) / dy,
      y1 = (y + rise + h - Y) / dy;
    const enter = max(0.048, min(x0, x1), min(y0, y1), min(z0, z1));
    if (enter < nearest && enter <= min(max(x0, x1), max(y0, y1), max(z0, z1))) {
      nearest = enter;
      picked = p;
    }
  }
  return picked;
}

// Both plans use the same footprints, eye and two pulse envelopes as the walls.
function plan(canvas, packs, trails, cam, times, pinned, full) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = min(2, devicePixelRatio);
  if (!w || !h) return;
  resize(canvas, w, h, d);
  const c = canvas.getContext('2d'),
    [X, Y, Z] = cam.at;
  const s = full ? min(w / 188, h / 128) : w / (cam.cut ? min(48, cam.cut * 5) : 48 + 88 * ease((Z - 32) / 20));
  const left = full ? 88 - w / (2 * s) : Z - (w * 0.092) / s,
    north = full ? -4 - h / (2 * s) : X - h / (2 * s);
  c.setTransform(d * s, 0, 0, d * s, -left * d * s, -north * d * s);
  c.clearRect(left, north, w / s, h / s);
  for (const p of packs) {
    const { x, z, instance, shape } = p;
    if (z < left - 8 || z > left + w / s + 8 || x < north - 8 || x > north + h / s + 8) continue;
    const delay =
      0.045 * sin((instance + 1) * 3.8) +
      0.105 * (1 - ease((z - Z - 9) / 30)) +
      0.22 * (1 - ease((min(4.5, p.y + p.h - Y) + 3) / 15));
    const tide = (t) => ease((t - delay) / 0.3) * (1 - ease((t - delay - 0.33) / 0.48));
    const signal = Math.sqrt(tide(times[0]) * p.pulse + tide(times[1]) * p.echo);
    const k = Math.round(min(255, p.toneMap + 212 * signal));
    c.fillStyle = `rgb(${k} ${k} ${k})`;
    if (min(p.w, p.d) * s < 1.2) {
      const r = (0.69 + signal) / s;
      c.fillRect(z - r, x - r, 2 * r, 2 * r);
      continue;
    }
    c.fill(shape);
    c.lineWidth = min(0.39, 0.8 / s);
    c.strokeStyle = '#060606';
    c.stroke(shape);
    if (signal > 0) {
      c.save();
      c.clip(shape);
      c.beginPath();
      const r = 6 * s,
        phase = (times[0] * 29 + instance) % 4;
      for (let i = -r; i < r; i += 4) {
        c.moveTo(z - 6, x + (i + phase - 1) / s);
        c.lineTo(z + 6, x + (i + phase + 1) / s);
      }
      c.strokeStyle = '#0008';
      c.lineWidth = 0.94 / s;
      c.stroke();
      c.restore();
    }
  }
  for (const trail of trails) {
    c.beginPath();
    for (const [x, , z] of trail) c.lineTo(z, x);
    c.lineWidth = 2 / s;
    c.strokeStyle = '#000';
    c.stroke();
    c.lineWidth = 0.65 / s;
    c.strokeStyle = '#777';
    c.stroke();
  }
  const half = Math.atan(innerWidth / (2 * cam.f * innerHeight * cos(cam.pitch)));
  const reach = min(38, (w * 0.76) / s),
    cone = c.createLinearGradient(Z, 0, Z + reach, 0);
  cone.addColorStop(0, '#fff');
  cone.addColorStop(1, '#fff0');
  c.beginPath();
  c.moveTo(Z, X);
  c.arc(Z, X, reach, cam.turn - half, cam.turn + half);
  c.closePath();
  c.fillStyle = cone;
  c.globalAlpha = 0.1;
  c.fill();
  c.globalAlpha = 1;
  c.strokeStyle = cone;
  c.lineWidth = 0.8 / s;
  c.stroke();
  c.beginPath();
  c.arc(Z, X, (full ? 3 : 2.2) / s, 0, 7);
  c.fillStyle = 'white';
  c.fill();
  if (pinned) {
    c.beginPath();
    c.arc(pinned.z, pinned.x, hypot(pinned.d, pinned.w) / 2 + 3 / s, 0, 7);
    c.strokeStyle = 'white';
    c.lineWidth = 1 / s;
    c.stroke();
  }
  if (full)
    return (x, y) => {
      const z = left + x / s,
        u = north + y / s;
      let nearest = 9 / s,
        found;
      for (const p of packs) {
        const dist = hypot(p.z - z, p.x - u);
        if (dist < nearest) {
          nearest = dist;
          found = p;
        }
      }
      return found?.index;
    };
}

export function quarry(bank, routes, choose) {
  const canvas = $('field'),
    map = $('map'),
    atlas = $('atlas'),
    leader = $('leader'),
    tag = $('tag');
  const { packs, byId, pages, path, trails } = terrain(bank, routes);
  // Near faces occlude most of the stacks. Draw them first to spare the
  // fragment shader, retaining the file index for route masks and inspection.
  const blocks = [...packs, ...path].sort((a, b) => a.z - b.z),
    marks = new Float32Array((blocks.length + 1) * 6);
  blocks.forEach((p, i) => (p.instance = i));
  const shelves = new Uint8Array(pages.length);
  for (const p of packs) {
    p.shape = new Path2D();
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      p.shape.lineTo(p.z + (p.s * p.w * u + p.c * p.d * v) / 2, p.x + (p.c * p.w * u - p.s * p.d * v) / 2);
    }
    p.shape.closePath();
    p.pulse = p.echo = 0;
  }
  let gpu,
    cam,
    chosen,
    watch,
    pinned,
    route,
    frame,
    shelved = 0;
  let rows = [],
    opened = new Set(),
    pen,
    reading,
    prior,
    recordedStage,
    latest = -1;
  let journey = 0,
    target = 0,
    look = 0,
    aim = 0,
    lift = 0,
    omitted = false,
    closeup = false,
    previous = 0;
  let crossing, locate;
  function request() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function init() {
    try {
      gpu = workshop(canvas, blocks);
      gpu?.shelve(shelves);
    } catch (e) {
      console.warn('Using the map:', e);
      gpu = null;
    }
    canvas.hidden = !gpu;
    $('render-note').hidden = !!gpu;
    request();
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    gpu = null;
    canvas.hidden = true;
    $('render-note').hidden = false;
    request();
  });
  canvas.addEventListener('webglcontextrestored', init);
  const observer = new ResizeObserver(request);
  for (const element of [canvas, map, atlas, $('title'), $('proposal'), $('near')]) observer.observe(element);
  document.addEventListener('visibilitychange', request);
  init();

  function count(matches) {
    const n = [0, 0, 0];
    for (const p of packs)
      if (matches(p)) {
        n[0]++;
        n[1] += p.size;
        n[2] += +p.here;
      }
    return n;
  }
  function tell() {
    request();
    if (!chosen) return;
    const p = chosen;
    watch({
      ...p,
      group: bank.groups[p.bundle],
      kin: count((q) => q.family === p.family),
      marked: !!(rows.length || reading),
      shelved,
      rows: p.kind === 2 ? rows.length : 0,
      page: opened.has(p.id),
    });
  }
  function reveal(saved, instant) {
    shelved = 0;
    for (const { id } of pages) {
      const here = saved.has(id);
      shelves[+id.slice(1)] = here ? 255 : 0;
      if (here) shelved++;
    }
    gpu?.shelve(shelves);
    const now = seconds();
    for (const p of packs) {
      const here = p.bundle < 0 ? shelved > 0 : saved.has(p.id);
      if (here && !p.here) p.arrival = instant ? -2 : now;
      p.here = here;
    }
    tell();
  }
  function read(ids = [], stage, picked = false, from) {
    pen = from;
    latest = picked ? ids.at(-1) / vocabulary : -1;
    rows = Array.from(new Set(ids.slice(-64)), (id) => id / vocabulary);
    opened = new Set();
    for (const id of picked ? ids.slice(0, -1) : ids) {
      const p = byId.get(`v${Math.floor(id / 256)}`);
      if (p?.here && bank.groups[p.bundle].stage <= stage) opened.add(p.id);
    }
    tell();
  }
  // The native trace has only FF energy. Never infer attention activity from
  // participation in a route. Both displays read the same two measured samples.
  function contour(sample, stage, on, omit) {
    prior = sample ? reading : null;
    reading = sample ? seconds() : null;
    recordedStage = sample && !on ? stage : undefined;
    const peak = sample?.attention ? max(...sample.attention) : 0;
    for (const p of packs) {
      const used = sample && p.here && p.id !== omit && (on ? on[p.index] : bank.groups[p.bundle]?.stage <= stage);
      p.share = used && p.cell >= 0 ? (sample.ff[p.cell] / 255) ** 2 : null;
      p.rms = used && p.family === 'a' && sample.attention ? sample.attention[p.layer] : null;
      p.echo = prior ? p.pulse : 0;
      p.pulse = p.rms && peak ? Math.sqrt(p.rms / peak) : Math.sqrt(p.share ?? 0);
    }
    tell();
  }
  function walk(list, i) {
    route = list[i];
    request();
    return count((p) => route?.on[p.index]);
  }
  function go(place) {
    target = place;
    aim = 0;
    closeup = false;
    crossing = null;
    request();
  }
  function depart(place, progress) {
    crossing = { from: journey, to: place };
    aim = 0;
    closeup = false;
    advance(progress);
  }
  function advance(fraction) {
    if (!crossing) return;
    target = crossing.from + (crossing.to - crossing.from) * fraction;
    request();
  }
  function pin(id, removed = false) {
    const next = byId.get(id);
    if (pinned !== next) lift = 0;
    pinned = next;
    omitted = removed;
    if (pinned) go(2);
    closeup = !!pinned && id !== 'a36';
    request();
  }
  $('map-open').onclick = () => {
    for (const b of $('chart').querySelectorAll('[data-place]')) {
      b.setAttribute('aria-current', String(!closeup && +b.dataset.place === Math.round(journey)));
    }
    $('chart').showModal();
    request();
  };
  $('chart').onclick = (e) => {
    if (e.target.dataset.place !== undefined) {
      go(+e.target.dataset.place);
      $('chart').close();
    }
    if (e.target === atlas) {
      const i = locate?.(e.offsetX, e.offsetY);
      if (i !== undefined) {
        $('chart').close();
        choose(i);
      }
    }
  };

  function pick(x, y) {
    if (!gpu || !cam) return -1;
    const { clientWidth: w, clientHeight: h } = canvas;
    return hit(blocks, cam, (x - w / 2) / (cam.f * h), (cam.h - y / h) / cam.f)?.index ?? -1;
  }
  function signs(w, h) {
    // The stair on the left stays on a saved route, the right adds weights.
    // For a long prompt, leave the choices in the scrollable HUD instead.
    const fork = $('fork'),
      near = $('near'),
      title = $('title');
    const show =
      gpu &&
      !chosen &&
      $('proposal').offsetWidth &&
      !$('status').textContent &&
      h > 605 &&
      $('line').textContent.length < 60 &&
      Number.isInteger(journey);
    document.body.classList.toggle('junction', !!show);
    fork.toggleAttribute('hidden', !show);
    if (!show) return;
    const stairs = journey === 0 ? [0, 1] : journey === 1 ? [2, 3] : [5, 4];
    const signs = near.hidden ? [title] : [near, title];
    for (let i = 0; i < 2; i++) {
      const line = fork.children[i * 2],
        ring = fork.children[i * 2 + 1];
      line.toggleAttribute('hidden', !signs[i]);
      ring.toggleAttribute('hidden', !signs[i]);
      if (!signs[i]) continue;
      const trail = trails[stairs[i]];
      const [x, y] = project(trail[Math.floor(trail.length * [0.48, 0.59, 0.16][journey])], cam, w, h);
      const rect = signs[i].getBoundingClientRect(),
        u = rect.left + rect.width / 2;
      line.setAttribute('points', `${u},${rect.bottom + 4} ${u},${(rect.bottom + y) / 2} ${x},${y}`);
      ring.setAttribute('cx', x);
      ring.setAttribute('cy', y);
    }
  }
  function annotate(w, h, t) {
    signs(w, h);
    tag.hidden = true;
    leader.toggleAttribute('hidden', true);
    if (!gpu || chosen) return;
    const label = pinned && (cam.cut || journey === 2);
    const text = pen?.isConnected ? pen : $('title');
    const answer = reading && t < 1.25 && text.textContent && !document.body.classList.contains('guided');
    let point;
    if (answer) {
      // Find a measured face in sight. Never tether the answer to a hidden
      // stone or to the selected stone just because it was selected.
      let strength = 0;
      for (const u of [0.5, 0.32, 0.68, 0.16, 0.84])
        for (const v of [0.43, 0.33, 0.54]) {
          const p = hit(blocks, cam, ((u - 0.5) * w) / (cam.f * h), (cam.h - v) / cam.f);
          if (p?.pulse > strength) {
            point = [u * w, v * h];
            strength = p.pulse;
          }
        }
    }
    if (!point && pen?.isConnected && journey === 0) {
      const p = byId.get('e0');
      point = project([0.39, p.y + latest * p.h, 9.85], cam, w, h);
    }
    let box = text.getBoundingClientRect();
    if (!point && label) {
      const p = pinned;
      const offset = p.w * 0.46;
      point = project(
        [
          p.x + p.d * 0.5 * p.s - offset * p.c,
          p.y + p.rise + (lift > 0.5 ? 0 : min(p.h * 0.42, (cam.cut ?? 8) * 0.47)),
          p.z - p.d * 0.5 * p.c - offset * p.s,
        ],
        cam,
        w,
        h,
      );
      if (point[0] < 0 || point[0] > w || point[1] < 0 || point[1] > h) return;
      tag.hidden = false;
      tag.firstElementChild.textContent = p.id;
      tag.lastElementChild.textContent = omitted
        ? 'Lifted'
        : `Layer ${p.layer} ${p.family === 'a' ? 'attention' : p.cell < 0 ? 'shared' : 'channels'}`;
      tag.style.left = `${max(90, min(w - 90, point[0] - 64 - lift * 74))}px`;
      tag.style.top = `${lift > 0.5 ? point[1] + 22 : max(126, min(0.36 * h, point[1] - 110))}px`;
      box = tag.getBoundingClientRect();
    }
    if (!point || !box.width) return;
    const [x, y] = point,
      end = box.left + box.width / 2,
      bottom = tag.hidden || y < box.top ? box.top - 9 : box.bottom + 6;
    const [line, ring] = leader.children;
    if (tag.hidden && answer) {
      const head = ease((t - 0.23) / 0.6),
        pts = [];
      const side = x < end ? -1 : 1,
        tip = end + side * (box.width / 2 + 8),
        base = box.top + 0.54 * box.height;
      for (let i = 0; i <= 48; i++) {
        const u = (head * i) / 48;
        const wave = sin(52 * (u - head)) * Math.exp(-88 * (u - head) ** 2) * sin(Math.PI * u) * 6;
        pts.push([x + (tip - x) * ease(u ** 3) + wave * (1 - u), y + (base - y) * ease(u * 1.15) + wave * u]);
      }
      line.setAttribute('points', pts.join(' '));
      ring.setAttribute('cx', pts.at(-1)[0]);
      ring.setAttribute('cy', pts.at(-1)[1]);
      leader.style.opacity = ease(t / 0.22) * ease((1.25 - t) / 0.28);
    } else {
      line.setAttribute('points', `${x},${y} ${end},${y + (bottom - y) * 0.46} ${end},${bottom}`);
      ring.setAttribute('cx', x);
      ring.setAttribute('cy', y);
      leader.style.opacity = 1;
    }
    leader.toggleAttribute('hidden', false);
  }
  function draw(ms) {
    frame = 0;
    const now = ms / 1000,
      dt = min(0.25, now - previous);
    previous = now;
    const w = canvas.clientWidth || innerWidth,
      h = canvas.clientHeight || innerHeight;
    const near = (v, to, speed) => v + max(-dt * speed, min(dt * speed, to - v));
    journey = near(journey, target, 0.46);
    lift = near(lift, +omitted, 1.25);
    look = near(look, aim, 6);
    const focus = closeup ? pinned : null;
    cam = camera(journey, w, h, look, ease(lift), focus);
    const times = [reading ? max(0, now - reading) : 2, prior ? max(0, now - prior) : 2];
    const moving = journey !== target || look !== aim || lift !== +omitted;
    let animate = moving || times[0] < 1.3;
    for (let i = 0; i < blocks.length; i++) {
      const p = blocks[i],
        k = i * 6;
      p.hidden = !!focus && p !== focus && p.z < focus.z + focus.d * 0.5;
      p.rise = p === pinned ? ease(lift) * (cam.cut ? 0.85 * cam.cut : 8.4) : 0;
      const fresh = p.here ? 1 - ease((now - p.arrival) / 0.88) : 0;
      if (fresh) animate = true;
      const on = route?.on[p.index],
        selected = p === chosen;
      const dim = chosen ? chosen.family !== p.family : route && p.ways && /^[afd]/.test(p.id) && !on;
      const page = rows.length && (p.kind === 2 || opened.has(p.id));
      const rim = recordedStage !== undefined && bank.groups[p.bundle]?.stage === recordedStage;
      p.toneMap = selected || page ? 224 : dim ? 23 : on ? (p.here ? 184 : 104) : p.here ? 88 : 38;
      marks[k] = p.here || !p.id ? 1 : 0;
      marks[k + 1] = p.rise;
      marks[k + 2] = p.hidden ? -1 : dim ? 0.32 : p.here ? 1.16 : 1;
      marks[k + 3] = selected
        ? 2.9
        : p === pinned
          ? 0.34 + lift * 0.34
          : dim
            ? 0
            : fresh * 0.6 + (on || page || rim ? 0.32 : 0);
      if (p.crossing && crossing && crossing.from < crossing.to && p.crossing === crossing.to) {
        // A riser takes ink only once that fraction of the crossing is saved.
        marks[k + 2] = p.crossing - 1 + p.fraction <= target ? 1.32 : 0.52;
      }
      marks[k + 4] = times[0] < 1.3 ? p.pulse || 0 : 0;
      marks[k + 5] = times[1] < 1.3 ? p.echo || 0 : 0;
    }
    if (gpu) {
      resize(canvas, w, h, min(2, devicePixelRatio, Math.sqrt((animate ? 9e5 : 1.65e6) / (w * h))));
      gpu.draw(cam, crossing && journey !== target ? cam.at[2] + 3 : 0, marks, rows, latest, times);
    }
    const place = focus ? 'Cutaway' : places[Math.round(journey)];
    if ($('place').textContent !== place) $('place').textContent = place;
    plan(map, packs, trails, cam, times, chosen ?? pinned, false);
    if ($('chart').open) locate = plan(atlas, packs, trails, cam, times, chosen ?? pinned, true);
    annotate(w, h, times[0]);
    if (animate) request();
  }
  return {
    reveal,
    read,
    walk,
    contour,
    pin,
    pick,
    depart,
    advance,
    go,
    select(i, sheet) {
      chosen = packs[i];
      watch = sheet;
      tell();
    },
    turn(delta) {
      aim = max(-1, min(1, aim + delta));
      request();
    },
  };
}

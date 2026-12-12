import { $, expand, examples, suggest, halving, mb } from './signs.js';
import { exits } from './world.js';
import { quarry, family, reading } from './geology.js';
import { legend, readings, points, profile } from './survey.js';
import { stage } from './lens.js';
import { cacheName, enableOffline, download, openSlice, generate, recoverIdleImage } from './inference.js';

const catalog = $('quarry-catalog');
const [bank, routes, cuts] = catalog
  ? JSON.parse(catalog.textContent)
  : await Promise.all(
      ['bank/index.json', 'routes.json', 'cuts.json'].map((file) => fetch(file).then((r) => r.json())),
    ).catch((error) => {
      $('help').textContent = 'Couldn’t load the map. Check your connection and reload.';
      throw error;
    });
const world = quarry(bank, routes, cuts),
  { rooms, byId, sizes } = world;
const key = `quarry-layers:1:${new URL('.', location.href).pathname}`;
const find = (mask) => routes.find((r) => r.mask === mask);
const input = $('question'),
  dialog = $('dialog'),
  foot = document.querySelector('footer');
let prior;
try {
  prior = JSON.parse(localStorage.getItem(key));
} catch {}
const s = {
  room: rooms[prior?.layer ?? 35],
  dir: prior?.dir ?? 1,
  walked: new Set(prior?.walked),
  saved: new Set(),
  walk: false,
  busy: false,
  moving: false,
  answer: null,
  proposal: null,
  lift: null,
  sample: null,
};
const amount = (ids) => [...ids].reduce((n, id) => n + sizes.get(id), 0);
const bankBytes = amount(sizes.keys());
const missing = (ids) => [...ids].filter((id) => !s.saved.has(id));
const cost = (r) => amount(missing(r.set));
const size = (p) => `${(sizes.get(p.id) / 1e6).toFixed(2)} MB`;
const label = (id, text) => ($(id).textContent = text);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function remember() {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ layer: s.room.i, dir: s.dir, walked: [...s.walked], mask: last?.mask }),
    );
  } catch {}
}
async function inventory() {
  const saved = new Set((await (await caches.open(cacheName)).keys()).map((r) => r.url.split('/').pop()));
  s.saved = new Set(
    bank.groups.flatMap((g) =>
      g.members.map(([id]) => id).filter((id) => saved.has(g.hash + '.bin') || saved.has(id + '.pack')),
    ),
  );
}
await inventory().catch(() => {});
let last = [find(prior?.mask), find('ADD'), ...routes].find((r) => r && !cost(r));
const view = stage(world, s);
function identify() {
  const p = (s.focus = s.room.packs[s.dir === 1 ? 0 : 27]);
  const saved = s.saved.has(p.id),
    active = s.route?.set.has(p.id);
  const status =
    p === s.lift
      ? 'Lifted'
      : !saved
        ? `${size(p)} missing`
        : !s.route
          ? 'Saved here'
          : active
            ? 'Saved, selected'
            : 'Saved, unused';
  label('stone', p.id);
  label('kind', `Layer ${p.layer} ${family(p).toLowerCase()}`);
  const level = active && p !== s.lift && reading(p, s.sample);
  label('signal', level ? `Signal ${level}` : status);
  $('nameplate').classList.toggle('saved', saved && p !== s.lift);
}
function ledger() {
  label('count', s.saved.size ? `${mb(amount(s.saved))} saved` : '0 MB saved');
  identify();
  view.reveal();
}
function action(id, title, fn, quiet = false) {
  const b = document.createElement('button');
  b.id = id;
  b.textContent = title;
  b.onclick = fn;
  b.classList.toggle('quiet', quiet);
  $('actions').append(b);
  return b;
}
function say(title = '', caption = '', detail = '', help = '') {
  label('title', title);
  label('caption', caption);
  label('detail', detail);
  label('help', help);
}
function reset() {
  s.walk = false;
  s.answer = s.proposal = s.lift = s.route = s.sample = null;
  input.value = '';
  render();
}
function resetRow() {
  row(
    'Reset progress',
    s.saved.size ? `Remove ${mb(amount(s.saved))}` : 'Clear trail',
    () => {
      sheet('Reset progress?');
      line(
        `Return to layer 35 and erase your trail and current answer.${s.saved.size ? ` This removes ${mb(amount(s.saved))} of weights shared with the guided degrees in this browser. You’ll need to download them again.` : ''}`,
      );
      const cancel = row('Cancel', 'Keep everything', () => dialog.close(), 'keep');
      cancel.focus();
      const confirm = row(
        s.saved.size ? 'Delete weights and reset' : 'Reset trail',
        'Start over',
        async () => {
          confirm.disabled = cancel.disabled = $('close').disabled = true;
          dialog.oncancel = (e) => e.preventDefault();
          try {
            const old = model;
            model = modelKey = null;
            await old?.close();
            await recoverIdleImage(
              async () => {
                if (globalThis.caches) await caches.delete(cacheName);
                localStorage.removeItem(key);
                localStorage.removeItem('violetto-quarry:last-run');
              },
              { ifAvailable: true },
            );
            s.saved.clear();
            s.walked.clear();
            s.room = rooms[35];
            s.dir = 1;
            s.path = [];
            s.selected = s.mapRoom = last = null;
            dialog.close();
            view.clear();
            reset();
            ledger();
          } catch (e) {
            await inventory().catch(() => {});
            ledger();
            sheet('Couldn’t reset');
            line(e.message);
            resetRow();
          } finally {
            $('close').disabled = false;
            dialog.oncancel = null;
          }
        },
        'erase',
      );
    },
    'resetProgress',
  );
}
function propose(r, q, other) {
  dialog.close();
  input.blur();
  s.walk = false;
  s.lift = s.sample = null;
  s.proposal = { r, q: expand(q), other };
  s.route = r;
  render();
}
function cancel() {
  s.proposal = null;
  s.route = s.answer?.r;
  s.lift = s.answer?.omit;
  s.sample = s.answer?.frames.at(-1)?.sample;
  render();
}
function render() {
  $('actions').replaceChildren();
  $('ask').hidden = $('bar').hidden = true;
  say();
  const { room, proposal, answer, busy, walk } = s;
  $('paths').hidden = !walk || busy;
  $('nameplate').hidden = walk;
  for (const id of ['about', 'chart', 'nameplate']) $(id).disabled = busy || s.moving;
  foot.hidden = busy;
  label('finds', `${room.title} / Layer ${room.i}`);
  label('turn', walk ? 'Turn around' : 'Walk');
  label('guide', walk ? 'Stay here' : 'Questions');
  label(
    'place',
    s.route && !walk
      ? `${world.all.filter((p) => s.route.set.has(p.id) && s.lift !== p).length} stones`
      : 'Map',
  );
  identify();
  view.pins();
  view.request();
  if (busy) return;
  if (walk) {
    const paths = exits(room, s.dir);
    for (const [i, e] of paths.entries()) {
      const b = i ? $('right') : $('left');
      b.firstElementChild.innerHTML = `${e.to.title}<small>${e.to.i} / ${(100 * e.to.probe.mean).toFixed(1)} pt shift</small>`;
      b.onclick = () => travel([e]);
      b.onmouseenter = () => view.hover(e);
      b.onmouseleave = () => view.hover();
    }
    say(
      room.title,
      `Layer ${room.i}   /   ${room.ids.filter((id) => s.saved.has(id)).length} of 28 stones saved`,
      room.name === 'Low water'
        ? `Waterline: ${((100 * amount(s.saved)) / bankBytes).toFixed(1)}% of the bank saved`
        : room.note,
    );
    action('resume', answer ? 'Back to answer' : 'Ask here', () => {
      s.walk = false;
      render();
    });
    action('why', `Why ${room.name}?`, () => tests(room), true);
    if (answer) action('here', 'Ask here', reset, true);
    return;
  }
  if (proposal) {
    const { r, q, other } = proposal,
      price = cost(r),
      reuse = amount(r.set) - price;
    const sample = rooms.filter((x) => x.ids.some((id) => r.set.has(id)));
    const alt = last && last !== r && !other && !cost(last);
    const note = other ? `${other.r.title} answered ${other.result}\n` : '';
    say(
      r.title,
      q,
      note +
        (reuse
          ? `${mb(reuse)} reused${price ? ' / ' + mb(price) + ' new' : ''}`
          : `${world.all.filter((p) => r.set.has(p.id)).length} stones across ${sample.length} layers`),
      price
        ? 'Your text stays here. Downloads can reveal a topic.\nAllow 670 MB of temporary space and 19 MB for setup.'
        : 'Ready on this device.',
    );
    if (alt) action('try', `Try with ${last.title}`, () => run(last, q, null, { next: r }));
    action('accept', price ? `Download ${mb(price)} & ask` : `Ask with ${r.title}`, () =>
      run(r, q, null, { other }),
    );
    action('back', 'Back', cancel, true);
    return;
  }
  if (answer) {
    const { r, q, result, next, other, frames, omit, restored } = answer;
    const compare = other
      ? `${other.omit ? 'Without ' + other.omit.id : other.r.title} answered ${other.result}`
      : '';
    const desc = omit
      ? `Without ${omit.id}   /   ${other.result} with it`
      : restored
        ? `Restored ${restored.id}   /   ${compare}`
        : compare
          ? `${r.title}   /   ${compare}`
          : `${r.title} weights`;
    say(result, q, desc);
    if (omit) {
      action('restore', `Restore ${omit.id}`, () => run(r, q, null, { restored: omit, other: answer }));
      if (frames[0]?.sample.index === 0 && other.frames[0]?.sample.index === 0)
        action('trace', 'What changed?', () => trace(omit.room), true);
    } else if (next)
      action('add', cost(next) ? `Add ${next.title}` : `Compare ${next.title}`, () =>
        propose(next, q, answer),
      );
    else if (r.mask === 'ADD') action('product', 'Try 6 × 7', () => propose(find('MUL2'), '6 × 7'));
    else if (r.mask === 'MUL2') {
      if (room.i !== 36 || s.dir !== 1) action('follow', 'Walk to a36', () => visit(rooms[36]));
      else if (!halving.includes(q)) action('trial', 'Half of 26?', () => run(r, halving[0]));
      else {
        action('lift', 'Lift a36', () => run(r, q, byId.get('a36'), { other: answer }));
        action(
          'another',
          q === halving[0] ? 'Half of 12?' : 'Half of 26?',
          () =>
            run(
              r,
              halving.find((t) => t !== q),
            ),
          true,
        );
      }
    }
    if (frames.length) action('replay', 'Replay', () => replay(answer), true);
    action('again', 'Ask again', reset, true);
    return;
  }
  $('ask').hidden = false;
  action('example', 'Try 1 + 1', () => propose(find('ADD'), '1 + 1'), true);
}

function sheet(title, map = false) {
  s.changes = null;
  $('sheet').replaceChildren();
  $('atlas').hidden = !map;
  label('heading', title);
  if (!dialog.open) dialog.showModal();
  $('folio').scrollTop = 0;
  view.request();
}
function line(t) {
  const el = document.createElement('p');
  el.textContent = t;
  $('sheet').append(el);
  return el;
}
function row(t, h, fn, id = '') {
  const el = document.createElement('button');
  el.id = id;
  el.onclick = fn;
  const name = document.createElement('span'),
    hint = document.createElement('small');
  name.textContent = t;
  hint.textContent = h;
  el.append(name, hint);
  $('sheet').append(el);
  return el;
}
function topics(q) {
  sheet(q ? 'Try a set of weights' : 'Questions');
  line(q || 'A question suggests weights. You can try a different set from any layer.');
  for (const r of [...routes].sort((a, b) => cost(a) - cost(b)))
    row(r.title, cost(r) ? `+${mb(cost(r))}` : 'Ready', () => propose(r, q || examples[r.mask]));
}
function tests(r, p, repeat = false) {
  const probe = p ? p.probe : repeat ? r.repeat : r.probe;
  sheet(p ? `Without ${p.id}` : repeat ? 'Other numbers' : `Why ${r.name}?`);
  let reason = r.reason;
  if (p) {
    reason = `The height of ${p.id} records what changed without it: ${points(probe.mean)} on average. The landing measures all 28 stones together.`;
  } else if (repeat) {
    const first = r.probe.groups[0], next = probe.groups[0];
    reason = `We kept the wording and changed the numbers. ${first.title} led the first time. This time the largest shift was for ${next.title.toLowerCase()}: ${points(next.shift)}.`;
  }
  line(reason).className = 'legend';
  if (!p && !repeat && (r.i === 0 || r.i === 46)) {
    const [a, d] = [r.packs[0], r.packs[27]];
    const other = rooms[r.i === 0 ? 46 : 0];
    // The follow-up matched the whole-layer cut on every question at both cliffs.
    const cuts = [[`${a.id} alone`, a.probe.mean], [`${d.id} alone`, d.probe.mean], ['Both together', probe.mean]];
    for (const [name, shift] of cuts) {
      const bar = line(name);
      bar.className = 'cut';
      bar.style.setProperty('--shift', `${100 * shift}%`);
      bar.appendChild(document.createElement('small')).textContent = points(shift);
    }
    line(`Lifting attention (${a.id}) and the shared output (${d.id}) together gave the same 24 scores as removing all 28 stones. We changed the numbers and saw the same pattern.`);
    row('Compare the other cliff', `Layer ${other.i}`, () => tests(other), 'otherCliff');
  }
  profile($('sheet'), probe);
  line(
    `24 scores without ${p ? p.id : `layer ${r.i}`} in full Violetto. Above the line, the expected answer became more likely. Below, less. Each group averages the distance moved in percentage points.`,
  );
  readings($('sheet'), probe);
  if (!p) {
    row(repeat ? 'Original numbers' : 'Change the numbers', points((repeat ? r.probe : r.repeat).mean) + ' avg',
      () => tests(r, null, !repeat), 'repeat');
    line(`Changing the numbers moved the effect by ${points(r.drift)} per question on average. Larger differences thicken the mist.`);
    if (r.probe.groups[0].key !== r.repeat.groups[0].key)
      line(`Why no subject in the name? ${r.probe.groups[0].title} led the first time, ${r.repeat.groups[0].title.toLowerCase()} the second.`);
    else line('A subject earns a name only when it stands out in both tests. Four questions per group can only give us a clue.');
  }
  if (!repeat) {
    line('Same questions, different cuts');
    for (const [pack, id, label] of [[r.packs[0], 'pillar', 'Attention'], [r.packs[27], 'output', 'Shared output']])
      if (p !== pack) row(`${pack.id}   /   ${label}`, points(pack.probe.mean), () => stone(pack), id);
    if (p) row('Whole layer', points(r.probe.mean), () => tests(r), 'whole');
  }
  row('All layers', 'Map', () => atlas(r));
  line(
    'Reference: native Violetto with a shared prompt prefix. We scored the expected digits and closing delimiter, then checked that the probabilities returned after restoring the weights. Browser answers use your chosen subset and can differ.',
  );
}

// Compare only the first prediction. Later tokens may have different prefixes.
function trace(r) {
  const { omit, other, frames } = s.answer;
  const before = other.frames[0].sample, after = frames[0].sample;
  sheet(`Without ${omit.id}`, true);
  s.mapRoom = r;
  const changes = (s.changes = new Map());
  const value = (p, f) => p.cell < 0 ? f.attention[p.layer] : (f.ff[p.cell] / 255) ** 2;
  for (const p of world.all) {
    if (p.id[0] === 'd' || !s.route.set.has(p.id)) continue;
    const a = value(p, before), b = value(p, after);
    if (a !== b) changes.set(p, (b - a) / Math.max(a, b));
  }
  const layers = new Set([...changes.keys()].map((p) => p.layer));
  line(`Before the first token, readings changed in ${layers.size} of 48 layers. Filled circles rose. Hollow ones fell.`).className = 'legend';
  line(`Layer ${r.i}   /   ${r.title}   /   Tap another number to compare.`);
  row('Back to all stones', 'Map', () => atlas(r), 'allStones');
  for (const p of r.packs.filter((p) => changes.has(p)))
    row(p.id, `${reading(p, before)} → ${reading(p, after)}`, () => stone(p));
  if (!layers.has(r.i)) line('No difference in the recorded readings here.');
  line('Size shows the change relative to the larger reading. We compare attention strength and rounded channel shares separately. The shared output has no live meter.');
  layerSlider(r, trace);
}

function atlas(r) {
  s.mapRoom = r;
  s.selected = null;
  sheet('48 layers', true);
  const count = r.ids.filter((id) => s.saved.has(id)).length;
  line(
    `Layer ${r.i}   /   ${r.title}   /   ${count} of 28 saved` +
      (s.route
        ? `\n${r.packs.filter((p) => s.route.set.has(p.id) && s.lift !== p).length} selected for ${s.route.title}`
        : ''),
  );
  if (s.answer?.frames.length && !s.proposal) {
    const b = row(
      'Replay on the map',
      s.answer.result,
      async () => {
        b.disabled = true;
        const a = s.answer;
        for (const f of a.frames) {
          if (!b.isConnected || !dialog.open || s.busy) break;
          view.pulse(f.sample);
          b.lastChild.textContent = f.heard;
          await wait(1250);
        }
        b.disabled = false;
      },
      'above',
    );
  }
  if (r !== s.room)
    row(
      `Walk to layer ${r.i}`,
      `${pathTo(r).length} crossing${pathTo(r).length === 1 ? '' : 's'}`,
      () => visit(r),
      'visit',
    );
  row(`Why ${r.name}?`, r.clue, () => tests(r), 'formation');
  row(`Inspect layer ${r.i}`, '28 stones', () => layer(r), 'list');
  line(
    'Tap a layer to explore. The arrow marks you. Higher ground means larger shifts across 24 questions. Stairs bend more between layers with different effects. Bright stones belong to your set.',
  );
  layerSlider(r, atlas);
  line(
    `The map shows the network. All sets also share ${mb(amount(world.common))} of core, vocabulary and value pages.`,
  );
  resetRow();
}
function layerSlider(r, inspect) {
  const range = document.createElement('input');
  range.type = 'range';
  range.min = 0;
  range.max = 47;
  range.value = r.i;
  range.setAttribute('aria-label', 'Layer');
  range.onchange = () => {
    inspect(rooms[range.value]);
    $('sheet').querySelector('input').focus({ preventScroll: true });
  };
  $('sheet').append(range);
}
function layer(r) {
  sheet(`Layer ${r.i}`);
  s.selected = null;
  line(`${r.title}   /   ${r.ids.filter((id) => s.saved.has(id)).length} of 28 saved`);
  line(r.reason).className = 'legend';
  row(`See the 24 tests`, `${points(r.probe.mean)} avg`, () => tests(r), 'study');
  if (r !== s.room) row(`Walk to layer ${r.i}`, r.title, () => visit(r));
  row('All layers', 'Map', () => atlas(r));
  for (const p of r.packs) {
    const active = s.route?.set.has(p.id);
    row(
      `${p.id}   /   ${family(p)}`,
      p === s.lift
        ? 'Lifted'
        : (active && reading(p, s.sample)) || (!p.here ? size(p) : active ? 'Selected' : 'Saved'),
      () => stone(p),
    );
  }
}
function stone(p) {
  if (!p?.id) return;
  s.selected = p;
  sheet(p.id);
  const active = s.route?.set.has(p.id),
    a = s.answer;
  line(legend(p)).className = 'legend';
  if (p.probe && p.id !== 'a36') line(`“${p.probe.example.question}”`).className = 'quote';
  if (p.probe) {
    profile($('sheet'), p.probe);
    line(`The seam on ${p.id} follows 24 tests without this stone. Above the line, the expected answer became more likely. Below, less.`);
    row('See the 24 tests', points(p.probe.mean) + ' avg', () => tests(p.room, p), 'study');
  }
  if (p.id === 'a36' && !a)
    row('Try half of 26', 'Multiplication', () => propose(find('MUL2'), halving[0]), 'halve');
  line(
    `Layer ${p.layer}   /   ${family(p)}\n${size(p)} ${p.here ? 'saved here' : 'missing'}   /   ${p.ways.length} of 17 sets include it.`,
  );
  if (s.route) {
    line(
      p === s.lift
        ? 'Lifted. Still saved, left out of this run.'
        : active
          ? `Selected for ${s.route.title}.`
          : `Outside ${s.route.title}.`,
    );
    if (active && a && !s.proposal && !s.lift && a.frames.length && p.id[0] !== 'd') {
      line(a.frames.map((f) => `Predicting “${f.heard}”    ${reading(p, f.sample)}`).join('\n'));
      line(
        p.cell >= 0
          ? 'Share of squared feed-forward activity in this layer, rounded.'
          : 'RMS measures the strength of the attention output. A strong signal alone cannot tell us whether the answer would change.',
      );
    }
    if (a && !s.proposal && active && !s.lift)
      row(`Lift ${p.id} and ask again`, a.result, () => run(a.r, a.q, p, { other: a }), 'cut');
  }
  if (!p.here) {
    line('Saving this pack alone won’t run the model. The host can see which weights you request.');
    row('Save just this stone', size(p), () => collect(p), 'save');
  }
  if (p.room !== s.room) row('Walk here', `Layer ${p.layer}`, () => visit(p.room));
  row('All stones here', `Layer ${p.layer}`, () => layer(p.room));
  row('Locate on map', p.room.title, () => atlas(p.room));
  line('Each vertical vein marks one set that uses this stone. The selected set shines brighter.' +
    (p.cell >= 0 ? ' More sets make a channel stone taller.' : ''));
  for (const r of p.ways)
    row(r.title, cost(r) ? `+${mb(cost(r))}` : 'Ready', () =>
      propose(r, s.proposal?.q || s.answer?.q || examples[r.mask]),
    );
}
$('close').onclick = () => dialog.close();
dialog.onclose = () => {
  s.changes = s.selected = null;
  view.request();
};
$('chart').onclick = () => atlas(s.room);
$('atlas').onclick = (e) => (s.changes ? trace : atlas)(view.landingAt(e.offsetX, e.offsetY) || s.room);
$('finds').onclick = () => layer(s.room);
$('nameplate').onclick = () => stone(s.focus);
$('about').onclick = () => {
  sheet('Reading the quarry');
  line(
    'Ask from anywhere. Each stone holds part of Violetto. Tap its name to see what changes when you take it away.',
  ).className = 'legend';
  row('What is Violetto by Degrees?', 'Watch the tour', () => location.assign('./walkthrough.html'), 'tour');
  line(
    'Broken outlines are missing weights. Solid stones are saved here. Bright edges mark the ones selected for a question. Your words stay on this device, though download requests can reveal a topic.',
  );
  line(
    'Walk to see two paths. The map follows you, then pulls back to show all 48 layers when you ask. Stairs are shortcuts, not links in the network.',
  );
  line(
    'Land rises where removing a layer moved 24 scores further. Mist gathers where the effect changed with different numbers. Water falls as you save more of the weight bank. Choose “Why” on a walk to inspect the tests.',
  );
  line(
    'The stone’s vertical veins show which sets share it. The wavering seam records a cut. Ripples come from your own run. Lift a stone and choose “What changed?” to compare.',
  );
  row(`Why ${s.room.name}?`, `Layer ${s.room.i}`, () => tests(s.room));
  row('Start with 1 + 1', 'Sums', () => propose(find('ADD'), '1 + 1'));
  row('Return to layer 35', rooms[35].title, () => visit(rooms[35]));
  resetRow();
  row('Guided degrees', 'Original experiment', () => location.assign('./classic.html#degrees'));
  row('Classic explorer', 'Notebook', () => location.assign('./classic.html'));
  const credit = document.createElement('a');
  credit.href = 'https://paradigma.inc/blog/limite-1b-violetto/';
  credit.textContent = 'Limite-1B-Violetto by Paradigma';
  line('').append(credit);
};
$('ask').onsubmit = (e) => {
  e.preventDefault();
  const q = input.value.trim();
  if (!q) return input.focus();
  const r = find(suggest(expand(q)));
  if (r) propose(r, q);
  else topics(q);
};
input.oninput = () => {
  $('example').hidden = !!input.value.trim();
};
$('guide').onclick = () => {
  if (s.walk) {
    s.walk = false;
    render();
  } else topics(s.proposal?.q || input.value.trim());
};
$('turn').onclick = () => {
  if (s.walk) travel([null]);
  else {
    s.walk = true;
    render();
  }
};
function pathTo(r) {
  const q = [[s.room, []]],
    seen = new Set([s.room]);
  for (const [room, path] of q) {
    if (room === r) return path;
    for (const e of room.edges)
      if (!seen.has(e.to)) {
        seen.add(e.to);
        q.push([e.to, path.concat(e)]);
      }
  }
}
function visit(r) {
  const path = [];
  let dir = s.dir;
  for (const e of pathTo(r)) {
    if (e.dir !== dir) {
      path.push(null);
      dir = e.dir;
    }
    path.push(e);
  }
  if (dir === -1) path.push(null);
  s.walk = false;
  travel(path);
}
async function travel(path) {
  if (s.busy || s.moving) return;
  dialog.close();
  s.moving = true;
  s.path = path;
  document.body.classList.add('flying');
  let stop = false;
  if (path.length > 1) {
    document.body.classList.add('following');
    $('actions').replaceChildren();
    action('stop', 'Stop at the next layer', () => {
      stop = true;
    });
  }
  for (const e of path) {
    await view.go(e, path.length > 2 ? 1.6 : 1);
    if (e) {
      s.room = e.to;
      s.walked.add(e.edge.id);
    } else s.dir *= -1;
    remember();
    s.path = s.path.slice(1);
    if (stop) break;
  }
  s.path = [];
  s.moving = false;
  document.body.classList.remove('flying', 'following');
  render();
}
let down;
$('field').onpointerdown = (e) => {
  if (e.isPrimary && !s.moving && !s.busy) down = e;
};
$('field').onpointermove = (e) => {
  if (down && e.buttons) view.look((-e.movementX * 3) / innerWidth);
};
$('field').onpointercancel = () => (down = null);
// Opening on pointerup would send the subsequent touch click to a sheet action.
$('field').onclick = (e) => {
  const tap = down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 10;
  down = null;
  if (!tap || s.busy || s.moving) return;
  const p = view.pick(e.clientX, e.clientY),
    pass = exits(s.room, s.dir).find((t) => t.edge === p?.edge);
  if (pass) travel([pass]);
  else if (p?.id) stone(p);
};
window.onkeydown = (e) => {
  if (e.target === input || dialog.open || s.moving || s.busy || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape') {
    s.walk = false;
    cancel();
    return;
  }
  if (e.key === 'ArrowDown') travel([null]);
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    travel([exits(s.room, s.dir)[+(e.key === 'ArrowRight')]]);
};

let model, modelKey;
async function process(ids, op) {
  dialog.close();
  s.busy = true;
  render();
  const controller = new AbortController(),
    wanted = [...ids],
    consent = missing(wanted),
    price = amount(consent);
  const cancel = action('pause', 'Stop', () => controller.abort(), true);
  function save(packs) {
    for (const id of packs) s.saved.add(id);
    ledger();
    const done = price - amount(missing(wanted));
    label('detail', `${mb(done)} of ${mb(price)} saved`);
    $('bar').hidden = false;
    $('bar').style.setProperty('--pct', `${(100 * done) / price}%`);
  }
  function phase(t) {
    label('caption', t);
    if (t === 'Opening the model') cancel.hidden = true;
  }
  let error;
  try {
    if (!globalThis.caches || !globalThis.DecompressionStream)
      throw Error('Enable site storage in a recent browser to save weights.');
    await op(
      { groups: bank.groups, wanted, consent, size: bank.size, cacheName },
      controller.signal,
      save,
      phase,
    );
  } catch (e) {
    error =
      e.message === 'Failed to fetch'
        ? 'Couldn’t reach the download host. Your saved weights are still here. Try again when connected.'
        : e.message;
  } finally {
    await inventory().catch(() => {});
    s.busy = false;
    if (error) {
      s.route = s.proposal?.r || s.answer?.r;
      s.lift = s.answer?.omit;
      s.sample = s.proposal ? null : s.answer?.frames.at(-1)?.sample;
    }
    ledger();
    render();
    if (error) label('help', error);
  }
}
async function collect(p) {
  await process([p.id], async (...args) => {
    say(p.id);
    await download(...args);
  });
  if (p.here) label('help', `${p.id} saved. ${p.ways.length} sets share this stone.`);
}
async function show(a) {
  $('actions').replaceChildren();
  $('bar').hidden = true;
  for (const f of a.frames) {
    s.sample = f.sample;
    identify();
    say(f.heard, a.q, `${a.r.title}   /   Token ${f.sample.index + 1}`);
    view.pulse(f.sample);
    await wait(1320);
  }
}
async function replay(a) {
  s.busy = true;
  render();
  await show(a);
  s.busy = false;
  render();
}
async function run(r, q, omit = null, compare = {}) {
  if (cost(r) && s.proposal?.r !== r) return propose(r, q);
  s.walk = false;
  s.route = r;
  s.lift = omit;
  s.sample = null;
  const ids = [...r.set].filter((id) => id !== omit?.id);
  await process(ids, async (opts, signal, save, phase) => {
    const name = r.mask + ':' + (omit?.id || '');
    say(r.title, 'Preparing', q);
    await enableOffline().catch(() => {});
    signal.throwIfAborted();
    if (modelKey !== name || opts.consent.length) {
      if (model) {
        await model.close();
        model = null;
        modelKey = null;
      }
      model = await openSlice(opts, signal, save, phase);
      modelKey = name;
    }
    $('pause').hidden = false;
    $('bar').hidden = true;
    say(r.title, q, omit ? `Reading without ${omit.id}` : 'Reading on this device');
    const frames = [];
    const { c } = await generate(model.model, { q, route: r }, signal, (text, input, ids, sample) => {
      if (sample && text && !text.includes('}')) frames.push({ sample, heard: text });
    });
    const result = c.text.split('}')[0] || 'No answer';
    const a = { r, q, frames, result, omit, ...compare };
    s.proposal = null;
    s.answer = a;
    last = r;
    remember();
    input.value = '';
    await show(a);
  });
}
ledger();
render();

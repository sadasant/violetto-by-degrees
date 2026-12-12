import { cacheName, enableOffline, recoverIdleImage, openSlice, download, generate } from './inference.js';
import { quarry } from './volume.js';
import { explorer } from './explore.js';

const $ = (id) => document.getElementById(id),
  mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
let stages; // One name per degree, from how many questions it adds.
let kinds; // Every kind of question: its listed questions, and the first degree with more than half of them.
let lastKind; // The kind last asked stays open in the list.
let firstRoute;
let routes, lab, packs, degrees;
let guided = location.hash === '#degrees';
let routeAt = -1; // The route the quarry shows, if any.
const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const top = () => degrees.length - 1;
const openScene = () => (scene ??= quarry(bank, routes, choose));
// The six-degree bank cut the same weights differently. None of its bundles can be used here.
globalThis.caches?.delete(cacheName.replace('-v2:', '-v1:')).catch(() => {});
const lastRunKey = 'violetto-quarry:last-run';
let bank,
  questions,
  scene,
  saved = new Set(),
  busy = false,
  slice,
  loaded = -1,
  step = '',
  controller;

// Only controlled labels go here. Never store a prompt, an answer or a raw error.
function record(line) {
  $('diagnostic').textContent = line;
  try {
    localStorage.setItem(lastRunKey, line);
  } catch {
    /* Storage may be disabled. */
  }
}
function readRecord() {
  try {
    return localStorage.getItem(lastRunKey);
  } catch {
    return null;
  }
}
const missing = (stage) => degrees[stage].filter((id) => !saved.has(id));
const bytes = (ids) => ids.reduce((n, id) => n + packs.get(id), 0);
// Old, whole bundles and individually fetched ranges share a single inventory.
function inventory(requests) {
  const files = new Set(requests.map((r) => r.url.split('/').pop()));
  return new Set(bank.groups.flatMap((g) => {
    const whole = files.has(`${g.hash}.bin`);
    return g.members.map(([id]) => id).filter((id) => whole || files.has(`${id}.pack`));
  }));
}
// A browser can take most of a second to open site storage for a new visitor. Ask now,
// while the catalogs are still on their way.
const cache = (async () => caches.open(cacheName))();
const savedRequests = async () => (await cache).keys();
const firstRequests = savedRequests();
firstRequests.catch(() => {}); // Reported at startup, where the menu waits for it.
async function refreshSaved() {
  saved = inventory(await savedRequests());
}
function ledger(instant = false) {
  const here = [...saved], total = bytes(degrees[top()]);
  if (here.length) openScene();
  scene?.reveal(saved, instant);
  $('held').textContent = `${mb(bytes(here))} of ${mb(total)} here`;
  // Pages of vocabulary rows are not stones of their own: together they are the five slabs.
  const stones = here.filter((id) => id[0] !== 't').length + (here.some((id) => id[0] === 't') ? 5 : 0);
  $('count').textContent = `${stones.toLocaleString('en-US')} stones`;
  $('held').closest('footer').style.setProperty('--saved', `${(100 * bytes(here)) / total}%`);
}
function choice(parent, q, cost) {
  const b = document.createElement('button');
  b.className = 'choice';
  b.dataset.question = q.id;
  const text = document.createElement('span'); // Underline the question, not its cost.
  text.textContent = q.q;
  b.append(text);
  if (cost) {
    const s = document.createElement('small');
    s.textContent = cost;
    b.append(s);
  }
  b.onclick = () => run(q);
  parent.append(b);
  return b;
}
const tested = () => {
  const next = stages.findIndex((_, i) => missing(i).length);
  return next < 0 ? questions : questions.filter((q) => q.stage < next);
};
const arrivals = (stage) => [...kinds.values()].filter((k) => k.arrives === stage).sort((a, b) => b.all.length - a.all.length);
// A degree is labelled by the kinds it completes past half: the three with the most questions, by name.
function label(stage) {
  const names = arrivals(stage).map((k) => k.name),
    rest = names.length - 3;
  if (!names.length) return '';
  const shown = rest > 1 ? names.slice(0, 3) : names;
  return `Now mostly here: ${
    rest > 1
      ? `${shown.join(', ')} and ${rest} more kinds`
      : shown.length > 1
        ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
        : shown[0]
  }.`;
}
// One new question from each of the kinds this degree adds most to. A kind that has had a single
// answer so far cannot show that the question was read, so it is not put forward.
function samples(stage, n) {
  const fresh = questions.filter((q) => q.stage === stage),
    open = fresh.filter((q) => !q.only),
    count = (kind) => open.filter((q) => q.kind === kind).length,
    first = [...new Set(open.map((q) => q.kind))].sort((a, b) => count(b) - count(a)).map((kind) => open.find((q) => q.kind === kind));
  return (first.length ? first : fresh).slice(0, n);
}
function menu() {
  const next = stages.findIndex((_, i) => missing(i).length);
  const first = next === 0,
    full = next === -1,
    list = $('choices');
  list.replaceChildren();
  $('instruction').hidden = full; // The headline and the question box already say it.
  $('shelf-open').hidden = tested().length < 2;
  $('route-open').hidden = first;
  $('free').hidden = !full;
  if (first) {
    const starters = questions.filter((q) => q.stage === 0).slice(0, 3);
    $('instruction').textContent =
      `${starters.length > 1 ? 'Choose one' : 'The first question'}: ${mb(bytes(missing(0)))} of weights plus runtime, 670 MB temporary storage`;
    for (const q of starters) choice(list, q);
  } else if (!full) {
    // The newest questions first, then the way up.
    $('instruction').textContent = `New at degree ${roman[next - 1]}`;
    for (const q of samples(next - 1, 3)) choice(list, q, q.kind).classList.add('sample');
    const more = questions.filter((q) => q.stage === next).length;
    const raise = choice(
      list,
      { id: 'raise', stage: next, q: 'Continue' },
      `+${mb(bytes(missing(next)))} ╱ ${next === top() ? 'any question' : `${more} more question${more === 1 ? '' : 's'}`}`,
    );
    raise.classList.add('raise');
    // A narrow screen keeps the cost on the same line and lets the folio name the degree on arrival.
    const far = document.createElement('i');
    far.textContent = ` to degree ${roman[next]}`;
    raise.firstChild.append(far);
  }
  if (!first) {
    const ready = tested(),
      here = full ? top() : next - 1,
      shelf = $('saved-choices');
    // The narrowest screen keeps the list and the routes on one row.
    const how = document.createElement('i');
    how.textContent = ', by kind';
    $('shelf-open').replaceChildren(`All ${ready.length} questions`, how);
    shelf.replaceChildren();
    // The kinds that are mostly here, newest degree first, then those with only a few questions so far.
    const groups = [];
    for (let stage = here; stage >= 0; stage--) groups.push([`Mostly here since degree ${roman[stage]}`, arrivals(stage)]);
    groups.push(['A few so far ╱ most at a later degree', [...kinds.values()].filter((k) => k.arrives > here)]);
    for (const [title, members] of groups) {
      const present = members
        .map((k) => [k, k.all.filter((q) => q.stage <= here)])
        .filter(([, list]) => list.length)
        .sort((a, b) => b[1].length - a[1].length);
      if (!present.length) continue;
      const heading = document.createElement('h3');
      heading.className = 'folio';
      heading.textContent = title;
      shelf.append(heading);
      for (const [k, list] of present) {
        const fold = document.createElement('details'),
          summary = document.createElement('summary'),
          row = document.createElement('span'), // Not every browser lays a summary out as a row.
          name = document.createElement('span'),
          share = document.createElement('small');
        fold.dataset.kind = k.name;
        fold.open = k.name === lastKind;
        fold.ontoggle = () => fold.open && (lastKind = k.name);
        name.textContent = k.name[0].toUpperCase() + k.name.slice(1);
        share.textContent = `${list.length} of ${k.all.length}`;
        row.append(name, share);
        summary.append(row);
        fold.append(summary);
        const only = list.at(-1).only; // The one answer of every question of the kind that is here.
        if (only) {
          const note = document.createElement('p');
          note.className = 'label';
          note.textContent = `Every answer listed so far is “${only}”. An exact answer here doesn’t show that the question was read.`;
          fold.append(note);
        }
        for (const q of list) choice(fold, q);
        shelf.append(fold);
      }
    }
  }
  fit();
}
function caption(folio, title, line, kinds) {
  $('comparison').hidden = true;
  $('using').textContent = '';
  $('folio').textContent = folio;
  $('title').textContent = title;
  $('title').classList.remove('writing', 'more');
  $('line').textContent = line;
  if (kinds) {
    const more = document.createElement('span');
    more.className = 'kinds';
    more.textContent = ` ${kinds}`;
    $('line').append(more);
  }
}
// The digest checks the answer as generated. For reading, drop TeX delimiters and spell
// out the few commands Violetto writes; anything else stays as written.
const symbols = {
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  leq: '≤',
  geq: '≥',
  neq: '≠',
  approx: '≈',
};
// A single glyph keeps 3½ distinct from 31/2 and ⅔^2 distinct from 2/3^2.
// Leave fractions without a glyph in TeX so their operands stay grouped.
const fractions = {
  '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾',
  '1/5': '⅕', '2/5': '⅖', '3/5': '⅗', '4/5': '⅘', '1/6': '⅙', '5/6': '⅚',
  '1/7': '⅐', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞', '1/9': '⅑', '1/10': '⅒',
};
function readable(text) {
  let s = text,
    before;
  do {
    before = s;
    s = s
      .replace(/\\(?:boxed|text|textbf|mathrm|mathbf)\{([^{}]*)\}/g, '$1')
      .replace(/\\[dt]?frac\{(\d+)\}\{(\d+)\}/g, (tex, n, d) => fractions[`${n}/${d}`] ?? tex);
  } while (s !== before);
  return s
    .replace(/(\d)([¼-¾⅐-⅞])/g, '$1\u00a0$2') // Give the whole number room beside the fraction.
    .replace(/\\[()[\]]/g, '')
    .replace(/\\([a-z]+)(?![a-zA-Z])/g, (command, name) => symbols[name] ?? command)
    .replace(/\\([%$#&])/g, '$1')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
function boxed(text) {
  const start = text.lastIndexOf('\\boxed{');
  for (let i = start + 6, depth = 0; start >= 0 && i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && !--depth) return readable(text.slice(start + 7, i));
  }
  return null;
}
const answer = $('answer');
// Whichever box scrolls, the answer or on a phone the whole column, fades out where more follows.
const scrolls = [answer, document.querySelector('.leaf')];
function fade() {
  for (const box of scrolls) {
    box.classList.toggle('more', box.scrollHeight - box.scrollTop - box.clientHeight > 2);
    box.classList.toggle('less', box.scrollTop > 2);
  }
}
// Every way on stays in view. Two things give way to that: the column of choices offers as many new
// questions as it holds, never fewer than one, and a phone's sheet drops the kinds an arrival names.
const column = document.querySelector('.action'),
  spills = (box) => box.scrollHeight - box.clientHeight > 1;
function fit() {
  // Not while a route or a stone's sheet is over the menu.
  if ($('choices').getClientRects().length) {
    const samples = [...$('choices').querySelectorAll('.sample')];
    for (const sample of samples) sample.hidden = false;
    scrolls[1].classList.remove('tight');
    for (let i = samples.length - 1; i > 0 && spills(column); i--) samples[i].hidden = true;
    scrolls[1].classList.toggle('tight', spills(scrolls[1]));
  }
  fade();
}
for (const box of scrolls) {
  box.addEventListener('scroll', fade, { passive: true });
  new ResizeObserver(fade).observe(box);
}
// The window changed, or the writing did: on a phone both parts of the sheet are as tall as their text.
const room = new ResizeObserver(fit);
for (const box of [column, document.querySelector('.entry')]) room.observe(box);

// One line under the question says what the stones are showing at this moment.
const used = 'Fine lines: recent token rows.';
const mapRest = 'On the map, dim packs are missing; lighter packs are saved here.';
function key(text, map = 'White on the map: vocabulary packs used for this answer.') {
  $('legend').textContent = text;
  $('map-key').textContent = map;
}
function restKey() {
  key(
    !saved.size
      ? 'Faint outlines: weight packs not here yet.'
      : missing(top()).length
        ? 'Stones: weight packs saved here. Faint outlines: the rest.'
        : 'Each stone is one weight pack. The five slabs in the Cleft hold the vocabulary.',
    mapRest,
  );
}
function resumeCaption() {
  restKey();
  if (!missing(top()).length)
    caption(
      `Degree ${roman[top()]} ╱ The complete quarry`,
      'Ask Violetto anything.',
      'Your question and the answer stay on this device.',
    );
  else if (!missing(0).length)
    caption(
      `Degree ${stages[stages.findIndex((_, i) => missing(i).length) - 1]}`,
      `${tested().length} question${tested().length === 1 ? '' : 's'} so far.`,
      `Of ${questions.length} tested, on these weights alone.`,
      label(stages.findIndex((_, i) => missing(i).length) - 1),
    );
  else
    caption(
      'The byte quarry',
      'Ask into the dark.',
      'A question downloads the weights it needs. Violetto answers on this device.',
    );
}

const survey = $('survey');
// Violetto writes in the headline, on one line: the newest words stay and older ones leave on the left.
const pen = document.createElement('span');
function write(line) {
  const title = $('title');
  pen.textContent = line;
  if (pen.parentElement !== title) title.replaceChildren(pen);
  title.classList.add('writing');
  title.classList.toggle('more', pen.offsetWidth > title.clientWidth + 1);
}
let recording, frameTimer;
function clearSurvey() {
  recording?.abort();
  clearTimeout(frameTimer);
  $('replay').hidden = $('overhead').hidden = true;
  $('replay').onclick = $('overhead').onclick = null;
  $('echo').textContent = '';
  survey.hidden = true;
  survey.onclick = null;
  scene?.read();
  scene?.contour();
}

// Fetch only the matched question's native recording. Neither the file nor its timing
// participates in generation; a new question can interrupt the fetch or the replay.
async function showSurvey(q, tokens, input) {
  recording = new AbortController();
  const { signal } = recording;
  const frameSize = 48 * 26;
  let data;
  try {
    const r = await fetch(`./traces/${q.id}.u8`, { signal });
    if (!r.ok) throw Error('Recording unavailable');
    data = new Uint8Array(await r.arrayBuffer());
    if (data.length !== tokens.length * frameSize) throw Error('Incomplete recording');
  } catch {
    if (!signal.aborted) key(`${used} The recording is unavailable.`);
    return;
  }
  if (signal.aborted) return;
  const frame = (k) => data.subarray(k * frameSize, (k + 1) * frameSize);
  const interval = Math.min(2350, 24000 / tokens.length); // Keep the worked answer under half a minute.
  function show(k) {
    const last = k === tokens.length - 1;
    const piece = tokens[k].token?.trim();
    const label = last
      ? 'the stop token'
      : !piece
        ? 'a space'
        : !q.worked && !/\d/.test(piece)
          ? 'a formatting token'
          : `“${piece}”`;
    scene.contour({ ff: frame(k) }, q.stage);
    // The bright row is the token this frame comes just before.
    scene.read([...input, ...tokens.slice(0, k + 1).map((t) => t.id)], q.stage, true);
    survey.hidden = true;
    key(`Bright line: the row of ${label}, ${k + 1} of ${tokens.length}. Silver bands: recorded activity before it.`);
    frameTimer = setTimeout(() => {
      if (!last) return show(k + 1);
      scene.contour();
      scene.read([...input, ...tokens.map((t) => t.id)], q.stage);
      key(used);
      survey.hidden = false;
    }, interval);
  }
  survey.onclick = () => show(0);
  show(0);
}

// Local samples belong only to this run. Pace a replay by visible output tokens,
// without delaying generation or inventing frames for unmeasured tokens.
function replayAnswer(q, samples, result, input) {
  const frames = samples.filter(({ index }) => index < result.tokens.length &&
    result.pieces.slice(0, index).join('').length < result.answer.length);
  if (!frames.length) return;
  const buttons = [$('overhead'), $('replay')], title = $('title');
  function play(i) {
    const sample = frames[i];
    for (const b of buttons) b.disabled = !!sample;
    if (!sample) {
      $('echo').textContent = result.answer;
      scene.read([...input, ...result.tokens], q.stage);
      return;
    }
    const prefix = result.pieces.slice(0, sample.index + 1).join('');
    $('echo').textContent = prefix;
    // Reveal only the ink the model actually wrote. Leave partial answers and
    // their explanatory headlines intact, including for screen readers.
    if (title.textContent === result.answer && result.answer.startsWith(prefix)) {
      const ink = document.createElement('span'), rest = document.createElement('span');
      ink.textContent = result.pieces[sample.index];
      rest.textContent = result.answer.slice(prefix.length);
      rest.style.opacity = '.32';
      title.replaceChildren(result.pieces.slice(0, sample.index).join(''), ink, rest);
      ink.animate([{ opacity: .32 }, { opacity: 1 }], { duration: 240, delay: 420, fill: 'backwards' });
    }
    scene.contour(sample, q.stage, q.route.on, q.omit);
    scene.read([...input, ...result.tokens.slice(0, sample.index + 1)], q.stage, true);
    frameTimer = setTimeout(() => play(i + 1), i === frames.length - 1 ? 1300 : 760);
  }
  for (const b of buttons) {
    b.hidden = b.disabled = false;
    b.onclick = () => play(0);
  }
}

async function run(q) {
  if (busy) return;
  busy = true;
  $('status').textContent = 'Checking saved weights…';
  if (!(await ready)) {
    busy = false;
    return;
  }
  clearSurvey();
  leaveRoute();
  $('book-open').hidden = $('routes-open').hidden = true;
  $('mode').hidden = $('explore').hidden = true;
  column.scrollTop = scrolls[1].scrollTop = 0;
  if (q.kind) lastKind = q.kind;
  if ($('shelf').open) $('shelf').close();
  $('choices').replaceChildren();
  $('free').hidden = $('shelf-open').hidden = $('route-open').hidden = $('answer').hidden = true;
  $('status').textContent = '';
  $('instruction').textContent = '';
  const wanted = new Set(q.route?.packs ?? degrees[q.stage]);
  if (q.omit) wanted.delete(q.omit);
  const consent = [...wanted].filter((id) => !saved.has(id)),
    cost = bytes(consent),
    mask = q.route ? `${q.route.mask}:${q.omit ?? ''}` : q.stage,
    heading = q.route ? '' : `Degree ${stages[q.stage]}`;
  if (q.route) {
    if (q.omit || q.restore) scene.pin(q.omit || $('pack').value, !!q.omit);
    else {
      scene.pin();
      // A new question on the same stones should leave you where you asked it.
      if (cost || loaded !== mask) scene.depart(firstRoute && firstRoute !== q.route.mask ? 2 : 1, cost ? 0 : 1);
    }
  }
  caption(
    heading,
    q.route ? q.route.title : cost ? 'Preparing the download.' : 'Preparing Violetto.',
    q.id === 'raise' ? `Bringing degree ${roman[q.stage]} here.` : q.q,
  );
  if (q.route) {
    $('progress').hidden = false;
    $('phase').textContent = 'Preparing';
    $('amount').textContent = '';
    $('progress').style.setProperty('--done', '0%');
  }
  restKey();
  if (cost) key('A stone brightens when its pack is checked and saved here.', mapRest);
  $('title').focus({ preventScroll: true });
  function phase(label) {
    step = `${q.route ? 'Exploration' : `Degree ${roman[q.stage]}`} · ${label}`;
    record(`In progress · ${step}`);
    const headlines = {
      'Downloading and unpacking': q.id === 'raise' ? 'Downloading the next degree…' : 'Downloading and unpacking…',
      'Writing the model file': 'Writing the temporary model file…',
      'Opening the model': 'Opening Violetto on this device…',
      'Generating an answer': 'Violetto is reading.',
    };
    if (q.route) {
      $('phase').textContent = label === 'Downloading and unpacking' ? 'Downloading' :
        label === 'Generating an answer' ? 'Thinking' : 'Preparing';
      if (label === 'Generating an answer') $('amount').textContent = '';
    } else $('title').textContent = headlines[label] ?? `${label}…`;
    if (label === 'Opening the model') {
      $('pause').hidden = true;
      controller = null;
    }
  }
  const progress = () => {
    if (cost) {
      const left = bytes(consent.filter((id) => !saved.has(id)));
      if (q.route) {
        scene.advance((cost - left) / cost);
        $('amount').textContent = `${mb(cost - left)} of ${mb(cost)}`;
        $('progress').style.setProperty('--done', `${100 * (cost - left) / cost}%`);
      } else $('status').textContent = `${mb(cost - left)} of ${mb(cost)} saved for this degree.`;
      if (!left && q.id !== 'raise') {
        if (q.route) $('phase').textContent = 'Preparing';
        else $('title').textContent = 'Unpacking saved weights…';
        $('pause').textContent = 'Cancel';
        restKey();
      }
    }
  };
  const arrived = (ids) => {
    const before = saved.size;
    for (const id of ids) saved.add(id);
    if (before === saved.size) return;
    ledger();
    progress();
  };
  const request = {
    groups: bank.groups.filter((g) => g.members.some(([id]) => wanted.has(id))),
    wanted: [...wanted],
    size: bank.size,
    cacheName,
    consent,
  };
  let result;
  try {
    if ((q.omit || q.restore) && cost) throw Error('A pack was evicted. Check the new cost before repeating.');
    if (q.route) await enableOffline().catch(() => {});
    if (q.id === 'raise') {
      // Bring the next degree's packs here. No model is opened until a question is asked.
      controller = new AbortController();
      $('pause').textContent = 'Pause download';
      $('pause').hidden = false;
      progress();
      await download(request, controller.signal, arrived, phase);
      record(`Completed · ${step}`);
      await refreshSaved();
      resumeCaption();
      $('status').textContent = '';
      return;
    }
    if (loaded !== mask || cost) {
      if (slice) {
        const previous = slice;
        slice = null;
        loaded = -1;
        await previous.close();
      }
      controller = new AbortController();
      $('pause').textContent = cost ? 'Pause download' : 'Cancel';
      $('pause').hidden = false;
      progress();
      slice = await openSlice(request, controller.signal, arrived, phase);
      loaded = mask;
    }
    if (q.route) scene.walk([], -1);
    $('title').setAttribute('aria-busy', 'true'); // Announce the finished answer, not each token.
    $('status').textContent = '';
    key(
      q.id === 'free'
        ? 'Fine lines: the rows of your question’s tokens. A free answer reports no token IDs of its own.'
        : 'Fine lines in the Cleft: the rows of your question’s tokens.',
    );
    phase('Generating an answer');
    controller = new AbortController();
    $('pause').textContent = 'Stop generation';
    $('pause').hidden = false;
    const samples = [];
    const { c, exact, input } = await generate(slice.model, q, controller.signal, (text, input, written, sample) => {
      // Only the newest line is written in the headline. Verify and retain the unmodified output.
      // Don't print a pending TeX box command as if “boxed” were part of the answer.
      const visible = q.worked ? text.replace(/\\boxed\{([^{}]*)$/, '$1').replace(/\\(?:boxed)?$/, '') : text.split('}')[0];
      const line = readable(visible).split('\n').at(-1);
      if (line) write(line);
      // Before the first token these are the prompt's rows. Free text reports no IDs of its own.
      const picked = written.length > 0;
      if (q.route && sample && !text.includes('}')) {
        samples.push(sample);
        scene.contour(sample, q.stage, q.route.on, q.omit);
      }
      if (picked) key('Bright line: the row of the token just written.');
      scene?.read([...input, ...written], q.stage, picked, picked && pen.isConnected ? pen : null);
    });
    $('title').removeAttribute('aria-busy');
    scene?.read([...input, ...c.logprobs.content.map((t) => t.id)], q.stage);
    const stopped = c.finish_reason === 'stop';
    const short = stopped && !q.worked && c.text.match(/^([^}]+)\}\\\)\.?$/)?.[1];
    const final = stopped && !short && boxed(c.text);
    const fallback = !stopped
      ? 'Partial answer.'
      : q.id === 'free' || q.route ? 'Your answer.' : 'A worked answer.';
    caption(
      heading,
      short || (final && final.length <= 24 ? final : fallback),
      q.q,
    );
    if (q.route) result = {
      text: c.text,
      tokens: c.logprobs.content.map((t) => t.id),
      pieces: c.logprobs.content.map((t) => t.token),
      stop: c.finish_reason,
      answer: short || readable(c.text),
    };
    if (result) {
      firstRoute ??= q.route.mask;
      replayAnswer(q, samples, result, input);
    }
    if (!short) {
      answer.textContent = readable(c.text);
      answer.hidden = false;
      answer.scrollTop = 0;
    }
    $('status').textContent = !stopped
      ? 'Generated here; token limit reached.'
      : q.digest && !exact
        ? 'Generated here; this differs from the reference.'
        : '';
    record(`Completed · ${step}`);
    if (q.id === 'free') key('Fine lines: the rows of your question’s tokens. A free answer has no token IDs or recording.');
    else key(used);
    if (exact) void showSurvey(q, c.logprobs.content, input);
  } catch (e) {
    $('title').removeAttribute('aria-busy');
    scene?.read();
    if (step)
      record(
        `${controller?.signal.aborted ? 'Stopped by you' : e.name === 'QuotaExceededError' ? 'Storage full' : 'Error'} · ${step}`,
      );
    if (guided) resumeCaption();
    $('status').textContent =
      e.name === 'QuotaExceededError'
        ? 'Not enough site storage. Allow 670 MB beyond the weights and try again. Private window? A regular tab may have more room.'
        : e.message || String(e);
  } finally {
    step = '';
    controller = null;
    $('pause').hidden = true;
    await refreshSaved();
    ledger();
    $('progress').hidden = true;
    busy = $('mode').hidden = false;
    if (guided) menu();
    else lab.finish(q, result);
    scrolls[1].scrollTop = 0;
    fade();
  }
}
$('pause').onclick = () => {
  if (step) record(`Stopped by you · ${step}`);
  controller?.abort();
  $('pause').hidden = true;
  $('status').textContent = 'Stopping…';
};
$('shelf-open').onclick = () => {
  $('shelf').showModal();
  $('saved-choices').querySelector('[open]')?.scrollIntoView({ block: 'nearest' });
};
$('menu-open').onclick = () => $('menu').showModal();
$('menu').addEventListener('click', (e) => {
  if (e.target.matches('button')) $('menu').close();
}, true);
$('notes-open').onclick = () => {
  const previous = readRecord();
  if (previous) $('diagnostic').textContent = previous;
  $('notes').showModal();
};
$('free').onsubmit = (e) => {
  e.preventDefault();
  const q = $('prompt').value.trim();
  if (q) run({ id: 'free', stage: top(), worked: true, q });
};

// Any stone can be asked what it holds. Its sheet takes the place of the writing until it is put
// back, and the quarry shows the stone with its family while it is open.
const count = (n) => n.toLocaleString('en-US'),
  weigh = (n) => (n < 1e6 ? `${Math.round(n / 1e3)} kB` : mb(n));
// By the first letter of a pack's ID and the numbers in it: its kind, its name, its family and
// one sentence. recipe/ranges.json.gz says which bytes of which tensors each pack holds.
const holds = {
  c: () => ['Core', 'File header', 'Core', 'The file’s header, its token list and its smallest tensors.'],
  e: (i) => [
    'Vocabulary',
    `Vocabulary, slice ${i} of 0–4`,
    'Vocabulary (token_embd)',
    'One row for each of the 151,680 tokens, at the same height in all five slices. Rows arrive a page of 256 at a time.',
  ],
  v: (i) => [
    'Value embeddings',
    `Tokens ${count(i * 256)}–${count(Math.min(151679, i * 256 + 255))}`,
    'Value embeddings (value_embd)',
    'One page of value-embedding rows, read whenever one of its tokens is read.',
  ],
  a: (l) => ['Attention', `Layer ${l}, attention`, 'Attention', 'This layer’s attention weights, kept whole.'],
  d: (l) => [
    'Feed-forward',
    `Layer ${l}, shared part`,
    `Feed-forward, layer ${l}`,
    'The part of this layer’s feed-forward output weights that is not split into channel groups.',
  ],
  f: (l, g) => [
    'Feed-forward',
    `Layer ${l}, channel group ${g}`,
    `Feed-forward, layer ${l}`,
    'One of 26 groups of channels in this layer’s feed-forward weights.',
  ],
};
let chosen = -1;
function sheet({ id, size, group, here, kin, marked, share, rms, rows, page, shelved, ways }) {
  const [kind, name, family, says] = holds[id[0]](...(id.match(/\d+/g) ?? [])),
    others = group ? group.members.length - 1 : 0;
  $('stone-kind').textContent = `${kind} ╱ stone ${count(chosen + 1)} of ${count(bank.order.length)}`;
  if ($('stone-name').textContent !== name) $('stone-name').textContent = name;
  $('stone-says').textContent = says;
  const facts = [
    ['Lit above', `${family}: ${count(kin[0])} stone${kin[0] > 1 ? 's' : ''}, ${weigh(kin[1])}, ${count(kin[2])} here`],
    ['Pack', id],
    ['Routes', ways.length === routes.length ? 'All 17 routes' : ways.map(r => r.kind).join(', ') || 'No named route'],
    ['Size', `${weigh(size)} compressed`],
    ...(group
      ? [
          ['Introduced', `Degree ${stages[group.stage]}`],
          ['Status', here ? 'on this device' : 'not here yet'],
          [
            'Bundle',
            `${others ? `${others} other pack${others > 1 ? 's' : ''}` : 'alone'}, ${weigh(group.size)} in all`,
          ],
        ]
      : [
          ['Introduced', 'A few pages at every degree'],
          ['Rows here', `${count(Math.min(151680, shelved * 256))} of 151,680, in ${shelved} of 593 pages`],
        ]),
  ];
  // Inspect the last measured token even after its ripple has faded.
  if (marked)
    facts.push([
      'This answer',
      rms != null ? `Attention output RMS ${rms.toPrecision(3)} in this frame` : share != null
        ? `${(100 * share).toFixed(1)}% of its layer’s squared activation in this frame`
        : rows
          ? `${rows} token rows marked`
          : page
            ? 'its page was read'
            : 'no mark',
    ]);
  $('stone-facts').replaceChildren(
    ...facts.flatMap((fact) =>
      fact.map((text, i) => Object.assign(document.createElement(i ? 'dd' : 'dt'), { textContent: text })),
    ),
  );
  $('lift').hidden = busy || guided || !lab.canLift(id);
  $('lift').onclick = () => {
    choose(-1);
    lab.select(id);
  };
}
function leaveRoute() {
  if (routeAt < 0) return false;
  routeAt = -1;
  scene.walk(routes, -1);
  document.querySelector('.leaf').classList.remove('route');
  $('route').hidden = true;
  fit(); // The window may have changed while the route was shown.
  return true;
}
// Preview a route without moving the camera or changing a guided question's mask.
function showRoute(i) {
  if (busy) return;
  if (i < 0) {
    if (leaveRoute()) resumeCaption();
    return;
  }
  if (i === Infinity) i = Math.max(0, routes.findIndex((r) => r.kind === lastKind)); // Begin at the kind last asked.
  if (routeAt < 0) clearSurvey(); // An answer's marks and a route would dim each other's stones.
  routeAt = i;
  const r = routes[i],
    [stones, size, here] = openScene().walk(routes, i);
  document.querySelector('.leaf').classList.add('route');
  $('route').hidden = false;
  $('status').textContent = '';
  caption(
    `Route ${i + 1} of ${routes.length} ╱ one that works`,
    r.kind[0].toUpperCase() + r.kind.slice(1),
    `These ${count(stones)} stones, ${mb(size)}, answered ${r.own[0]} of ${r.own[1]} of this kind with the rest of the network absent.${
      r.also.length ? ` Also ${r.also.map(([kind, a, n]) => `${a} of ${n} of ${kind}`).join(' and ')}.` : ''
    } ${count(here)} of them are here.`,
  );
  key('Heavier edges: the stones on this route. The rest stand back.', 'Highlighted on the map: packs on this route. The rest are dimmed.');
}
$('route-open').onclick = () => showRoute(Infinity);
$('route').onclick = (e) => {
  const step = e.target.dataset.walk;
  if (step) showRoute(+step ? (routeAt + +step + routes.length) % routes.length : -1);
};
addEventListener('keydown', (e) => {
  if (routeAt < 0 || chosen >= 0 || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') showRoute(-1);
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const step = e.key === 'ArrowRight' ? 1 : -1;
    showRoute((routeAt + step + routes.length) % routes.length);
  }
});
function choose(i) {
  const opening = chosen < 0;
  chosen = i;
  $('stone').hidden = i < 0; // The stylesheet hides the writing while a sheet is open.
  scene.select(i, sheet);
  if (i < 0) $('map-open').focus({ preventScroll: true });
  else if (opening) $('stone-name').focus();
}
$('inspect').onclick = () => { $('chart').close(); choose(0); };
$('stone').onclick = (e) => {
  const step = e.target.dataset.step;
  if (step) choose(+step ? (chosen + +step + bank.order.length) % bank.order.length : -1);
};
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape' && chosen >= 0) choose(-1);
  if (routeAt < 0 && !e.target.closest('input,textarea,select') && ['ArrowLeft','ArrowRight'].includes(e.key))
    scene?.turn(e.key === 'ArrowRight' ? .4 : -.4);
});
// The stone under the pointer, when the pointer is on the quarry and not on the page's writing.
const stoneAt = (e) =>
  e.target.closest('main, dialog, button, a, .plan') ? -1 : (scene?.pick(e.clientX, e.clientY) ?? -1);
// Not `click`: iOS Safari sends none for a tap on plain page background.
let down, lastX;
addEventListener('pointerdown', (e) => {
  down = e.isPrimary && !e.target.closest('main, dialog, button, a, header') ? e : null;
  lastX = e.clientX;
});
addEventListener('pointermove', (e) => {
  if (!down || e.pointerId !== down.pointerId) return;
  scene?.turn((lastX - e.clientX) * 3.6 / innerWidth);
  lastX = e.clientX;
});
addEventListener('pointercancel', () => (down = null));
addEventListener('pointerup', (e) => {
  const tap = down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 10;
  down = null;
  if (!tap || !scene || e.target.closest('main, dialog, button, a, .plan')) return;
  const i = stoneAt(e);
  if (i >= 0 || chosen >= 0) choose(i === chosen ? -1 : i); // The same stone again, or open ground, puts the sheet back.
});
if (matchMedia('(hover: hover)').matches) {
  addEventListener('pointermove', (e) => {
    document.documentElement.style.cursor = stoneAt(e) < 0 ? '' : 'pointer';
  });
}
async function readJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error(`Could not load ${url} (${r.status}).`);
  return r.json();
}
function show() {
  document.body.classList.toggle('guided', guided);
  $('mode').hidden = false;
  $('mode').textContent = guided ? 'Explore' : 'Guided degrees';
  $('routes-open').hidden = $('book-open').hidden = guided;
  $('instruction').hidden = $('choices').hidden = !guided;
  $('explore').hidden = guided;
  if (guided) {
    resumeCaption();
    menu();
  } else {
    $('free').hidden = $('shelf-open').hidden = $('route-open').hidden = true;
    lab.home();
  }
  column.scrollTop = scrolls[1].scrollTop = 0;
  fit();
}
$('mode').onclick = () => {
  clearSurvey();
  leaveRoute();
  scene?.walk([], -1);
  scene?.pin();
  scene?.go(0);
  $('status').textContent = '';
  answer.hidden = true;
  guided = !guided;
  history.replaceState(null, '', guided ? '#degrees' : location.pathname + location.search);
  show();
};
async function initialize() {
  const catalog = $('quarry-catalog');
  [bank, questions, routes] = catalog
    ? JSON.parse(catalog.textContent)
    : await Promise.all(['./bank/index.json', './questions.json', './routes.json'].map(readJSON));
  if (!bank.order) throw Error('The weight index is missing its published pack order.');
  kinds = new Map();
  for (const q of questions) {
    if (!kinds.has(q.kind)) kinds.set(q.kind, { name: q.kind, all: [] });
    kinds.get(q.kind).all.push(q);
  }
  // Questions are listed by degree, so the middle one marks the degree that passes half.
  for (const k of kinds.values()) k.arrives = k.all[k.all.length >> 1].stage;
  // Along the aisle the kinds stand in the order they arrive, as the routes do.
  kinds = new Map([...kinds].sort(([, a], [, b]) => a.arrives - b.arrives || b.all.length - a.all.length));
  packs = new Map(bank.groups.flatMap((g) => g.members));
  degrees = Array.from({ length: 1 + Math.max(...bank.groups.map((g) => g.stage)) }, (_, i) =>
    bank.groups.filter((g) => g.stage <= i).flatMap((g) => g.members.map(([id]) => id)),
  );
  stages = degrees.map((_, i) => {
    const n = questions.filter((q) => q.stage === i).length;
    // The last degree is the whole model: its listed questions are not what it is for.
    return `${roman[i]} ╱ ${i === top() ? 'Open questions' : `${n}${i ? ' new' : ''} question${n === 1 ? '' : 's'}`}`;
  });
  for (const r of routes) {
    const bits = Uint8Array.from(atob(r.bits), (c) => c.charCodeAt(0));
    r.on = Uint8Array.from(bank.order, (_, j) => (bits[j >> 3] >> (j & 7)) & 1);
  }
  lab = explorer({ bank, routes, top: top(), bytes, saved: () => saved, openScene, caption, key, run, clearSurvey });
  if (!globalThis.caches || !globalThis.DecompressionStream)
    throw Error('Use a recent browser on HTTPS with site storage enabled.');
  // Queue cleanup behind any live model in another tab, without delaying the menu.
  recoverIdleImage(() => {
    let last = readRecord();
    if (last?.startsWith('In progress · ')) {
      last = last.replace('In progress · ', 'Interrupted · ');
      record(last);
    }
    if (!busy && last?.startsWith('Interrupted · '))
      $('status').textContent = `${last}. A closed or reloaded tab can leave this mark.`;
  }).catch(() => {}); // If private file storage is unavailable, still show the tutorial.
  // Offer an upper bound now. Even an early choice uses the actual inventory below.
  const earlyMenu = guided && readRecord() === null;
  if (earlyMenu) {
    ledger(true);
    show();
    // Starting WebGL can hold the page for a moment. Let the questions paint first.
    await new Promise((painted) => requestAnimationFrame(() => setTimeout(painted)));
  }
  // Every pack has an outline before any weights arrive, so the quarry opens on a first visit too.
  openScene();
  $('inspect').hidden = false;
  const requests = await firstRequests;
  if (requests.length || !earlyMenu) {
    saved = inventory(requests);
    ledger(true);
    show();
  }
  return true;
}
const ready = initialize().catch((e) => {
  $('choices').replaceChildren();
  $('instruction').textContent = '';
  $('status').textContent = `Cannot open the quarry: ${e.message || e}`;
  return false;
});

import { recoverIdleImage, openSlice, generate } from './inference.js';
import { quarry } from './volume.js';

const $ = (id) => document.getElementById(id),
  mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
const stages = [
  'I · Number sense',
  'II · The calendar',
  'III · Halves',
  'IV · Units of time',
  'V · Combinations',
  'VI · Open questions',
];
const reading = document.querySelectorAll('.entry, .action'); // Contours stay out from behind these.
const cacheName = `violetto-degrees-v1:${new URL('.', location.href).pathname}`;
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
const groupsFor = (stage) => bank.groups.filter((g) => g.stage <= stage);
const missing = (stage) => groupsFor(stage).filter((g) => !saved.has(g.hash));
const bytes = (groups) => groups.reduce((n, g) => n + g.size, 0);
const hashes = (requests) => new Set(requests.map((r) => r.url.split('/').pop().split('.')[0]));
// A browser can take most of a second to open site storage for a new visitor. Ask now,
// while the catalogs are still on their way.
const cache = (async () => caches.open(cacheName))();
const savedRequests = async () => (await cache).keys();
const firstRequests = savedRequests();
firstRequests.catch(() => {}); // Reported at startup, where the menu waits for it.
async function refreshSaved() {
  saved = hashes(await savedRequests());
}
function ledger(instant = false) {
  const here = bank.groups.filter((g) => saved.has(g.hash));
  if (here.length) scene ??= quarry($('field'), bank, reading);
  scene?.reveal(saved, instant);
  $('held').textContent = `${mb(bytes(here))} of ${mb(bytes(bank.groups))} here`;
  const stones = here.reduce((s, g) => s + g.members.length, 0);
  $('count').textContent = `${stones.toLocaleString('en-US')} stones`;
  $('count').closest('footer').style.setProperty('--saved', `${100 * stones / bank.order.length}%`);
  $('ticks').replaceChildren(
    ...stages.map((_, i) => {
      const mark = document.createElement('span');
      mark.textContent = '╱';
      if (!missing(i).length) mark.className = 'on';
      return mark;
    }),
  );
}
function choice(parent, q, cost) {
  const b = document.createElement('button');
  b.className = 'choice';
  b.dataset.question = q.id;
  const text = document.createElement('span'); // Underline the question, not its cost.
  text.textContent = q.q || 'Finish downloading Violetto';
  b.append(text);
  if (cost) {
    const s = document.createElement('small');
    s.textContent = cost;
    b.append(s);
  }
  b.onclick = () => run(q);
  parent.append(b);
}
function menu() {
  const next = stages.findIndex((_, i) => missing(i).length);
  const first = next === 0,
    full = next === -1,
    list = $('choices');
  list.replaceChildren();
  $('instruction').hidden = false;
  $('shelf-open').hidden = first;
  $('free').hidden = !full;
  if (first) {
    $('instruction').textContent =
      `Choose one · up to ${mb(bytes(missing(0)))} of weights, plus runtime · 670 MB temporary storage`;
    for (const id of ['oddprime', 'm-0-1', 't-015'])
      choice(
        list,
        questions.find((q) => q.id === id),
      );
  } else if (!full) {
    $('instruction').textContent = `Next degree · ${stages[next]}`;
    const q = questions.find((q) => q.stage === next) || { id: 'finish', stage: 5 };
    choice(list, q, '+' + mb(bytes(missing(next))));
  } else {
    $('instruction').textContent = 'The full model is here · ask any question';
  }
  if (!first) {
    const ready = questions.filter((q) => !missing(q.stage).length);
    $('shelf-open').textContent = `Or ask one of ${ready.length} saved questions`;
    $('saved-choices').replaceChildren();
    for (const stage of [...new Set(ready.map((q) => q.stage))].reverse()) {
      const heading = document.createElement('h3');
      heading.className = 'folio';
      heading.textContent = stages[stage];
      $('saved-choices').append(heading);
      for (const q of ready.filter((q) => q.stage === stage)) choice($('saved-choices'), q);
    }
  }
}
function caption(folio, title, line) {
  $('folio').textContent = folio;
  $('title').textContent = title;
  $('line').textContent = line;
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
const fade = () =>
  answer.classList.toggle('more', answer.scrollHeight - answer.scrollTop - answer.clientHeight > 2);
answer.addEventListener('scroll', fade, { passive: true });
new ResizeObserver(fade).observe(answer);

function resumeCaption() {
  if (!missing(5).length)
    caption(
      'Degree VI · The complete quarry',
      'Ask Violetto anything.',
      'Your question and the answer stay on this device.',
    );
  else if (!missing(0).length)
    caption(
      `Degree ${stages[stages.findIndex((_, i) => missing(i).length) - 1]}`,
      'Pick up from here.',
      'Ask with the weights already here, or raise the next degree.',
    );
  else
    caption(
      'The byte quarry · I / VI',
      'Ask into the dark.',
      'One stone rises for each weight pack you download. Violetto answers on your device.',
    );
}

const survey = $('survey'), impression = $('impression');
function imprint(edition, text, stage, input) {
  $('lettering').textContent = text;
  impression.hidden = false;
  const pack = scene?.strike(stage, impression, input);
  $('edition').textContent = pack ? `${edition} · read stone ${pack.toUpperCase()}` : edition;
}
let recording, frameTimer;
function clearSurvey() {
  recording?.abort();
  clearTimeout(frameTimer);
  survey.hidden = true;
  survey.onclick = null;
  impression.hidden = true;
  scene?.strike();
  scene?.contour();
}
$('field').addEventListener('webglcontextlost', clearSurvey);

// Fetch only the matched question's native recording. Neither the file nor its timing
// participates in generation; a new question can interrupt the fetch or the replay.
async function showSurvey(q, tokens, promptTail) {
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
    if (!signal.aborted) {
      survey.textContent = 'Survey contours · Recording unavailable';
      survey.disabled = true;
      survey.hidden = false;
    }
    return;
  }
  if (signal.aborted) return;
  const frame = (k) => data.subarray(k * frameSize, (k + 1) * frameSize);
  const interval = Math.min(2350, 24000 / tokens.length); // Keep the worked answer under half a minute.
  function show(k) {
    const last = k === tokens.length - 1;
    const piece = tokens[k].token?.trim();
    const label = last
      ? 'stop'
      : !piece
        ? 'spacing'
        : !q.worked && !/\d/.test(piece)
          ? 'answer formatting'
          : `“${piece}”`;
    scene.contour(k ? frame(k - 1) : null, frame(k), q.stage, (interval * 0.65) / 1000);
    imprint(`Recorded ${k + 1}/${tokens.length}`, last ? '[stop]' : piece || '[space]', q.stage,
      k ? tokens[k - 1].id : promptTail);
    survey.disabled = true;
    survey.textContent = `Survey contours · Recorded ${k + 1}/${tokens.length} · Before ${label}`;
    frameTimer = setTimeout(() => {
      if (!last) return show(k + 1);
      impression.hidden = true;
      scene.strike();
      survey.textContent = `Replay survey contours · ${tokens.length} recorded tokens`;
      survey.disabled = false;
    }, interval);
  }
  survey.onclick = () => show(0);
  survey.hidden = false;
  show(0);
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
  if ($('shelf').open) $('shelf').close();
  $('choices').replaceChildren();
  $('free').hidden = $('shelf-open').hidden = $('answer').hidden = true;
  $('status').textContent = '';
  $('instruction').textContent = '';
  const consent = missing(q.stage),
    cost = bytes(consent);
  caption(
    `Degree ${stages[q.stage]}`,
    cost ? 'The quarry is rising.' : 'The stones are still.',
    q.q || 'Bring the rest of Violetto here.',
  );
  $('title').focus({ preventScroll: true });
  function phase(label) {
    step = `Degree ${stages[q.stage].split(' · ')[0]} · ${label}`;
    record(`In progress · ${step}`);
  }
  try {
    if (loaded !== q.stage || cost) {
      if (slice) {
        const previous = slice;
        slice = null;
        loaded = -1;
        await previous.close();
      }
      controller = new AbortController();
      $('pause').textContent = cost ? 'Pause download' : 'Cancel';
      $('pause').hidden = false;
      const progress = () => {
        $('status').textContent =
          cost && missing(q.stage).length
            ? `${mb(cost - bytes(missing(q.stage)))} of ${mb(cost)} saved for this degree.`
            : 'Opening the saved weights on this device…';
      };
      progress();
      slice = await openSlice(
        {
          groups: groupsFor(q.stage),
          size: bank.size,
          cacheName,
          consent: consent.map((g) => g.hash),
        },
        controller.signal,
        (hash) => {
          if (!saved.has(hash)) {
            saved.add(hash);
            ledger();
            progress();
          }
        },
        (label) => {
          phase(label);
          if (label === 'Writing the model file')
            $('status').textContent = 'Writing the temporary model file…';
          if (label === 'Opening the model') {
            $('pause').hidden = true;
            controller = null;
            $('status').textContent = 'Opening Violetto on this device…';
          }
        },
      );
      loaded = q.stage;
    }
    if (q.id === 'finish') {
      record(`Completed · ${step}`);
      resumeCaption();
      $('status').textContent = '';
      return;
    }
    $('title').textContent = 'Violetto is answering.';
    $('status').textContent = 'Generating here, on your device…';
    phase('Generating an answer');
    controller = new AbortController();
    $('pause').textContent = 'Stop generation';
    $('pause').hidden = false;
    const { c, exact, promptTail } = await generate(slice.model, q, controller.signal, (text, input) => {
      // Only the newest line is typeset in the aisle. Verify and retain the unmodified output.
      // Don't print a pending TeX box command as if “boxed” were part of the answer.
      const visible = q.worked ? text.replace(/\\boxed\{([^{}]*)$/, '$1').replace(/\\(?:boxed)?$/, '') : text.split('}')[0];
      const line = readable(visible).split('\n').at(-1), tail = Array.from(line);
      const lettering = tail.length > 32 ? '…' + tail.slice(-30).join('') : line;
      if (lettering && (impression.hidden || $('lettering').textContent !== lettering))
        imprint('Live', lettering, q.stage, input);
    });
    impression.hidden = true;
    scene?.strike();
    const stopped = c.finish_reason === 'stop';
    const short = stopped && !q.worked && c.text.match(/^([^}]+)\}\\\)\.?$/)?.[1];
    const result = stopped && !short && boxed(c.text);
    const fallback = !stopped
      ? 'Partial answer.'
      : q.id === 'free' ? 'Your answer.' : 'A worked answer.';
    caption(
      'Violetto has answered your call.',
      short || (result && result.length <= 24 ? result : fallback),
      q.q,
    );
    if (!short) {
      answer.textContent = readable(c.text);
      answer.hidden = false;
      answer.scrollTop = 0;
    }
    $('status').textContent = !stopped
      ? 'Generated here; token limit reached.'
      : q.digest && !exact
        ? 'Generated here; this differs from the reference.'
        : 'Generated on this device.';
    record(`Completed · ${step}`);
    if (exact && !$('field').hidden) void showSurvey(q, c.logprobs.content, promptTail);
  } catch (e) {
    impression.hidden = true;
    scene?.strike();
    if (step)
      record(
        `${controller?.signal.aborted ? 'Stopped by you' : e.name === 'QuotaExceededError' ? 'Storage full' : 'Error'} · ${step}`,
      );
    resumeCaption();
    $('status').textContent =
      e.name === 'QuotaExceededError'
        ? 'Not enough site storage. Allow about 670 MB beyond the weights, then choose again. Completed downloads stay saved.'
        : e.message || String(e);
  } finally {
    step = '';
    controller = null;
    $('pause').hidden = true;
    busy = false;
    await refreshSaved();
    ledger();
    menu();
  }
}
$('pause').onclick = () => {
  if (step) record(`Stopped by you · ${step}`);
  controller?.abort();
  $('pause').hidden = true;
  $('status').textContent = 'Stopping…';
};
$('shelf-open').onclick = () => $('shelf').showModal();
$('notes-open').onclick = () => {
  const previous = readRecord();
  if (previous) $('diagnostic').textContent = previous;
  $('notes').showModal();
};
$('free').onsubmit = (e) => {
  e.preventDefault();
  const q = $('prompt').value.trim();
  if (q) run({ id: 'free', stage: 5, worked: true, q });
};
async function readJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error(`Could not load ${url} (${r.status}).`);
  return r.json();
}
async function initialize() {
  const catalog = $('quarry-catalog');
  [bank, questions] = catalog
    ? JSON.parse(catalog.textContent)
    : await Promise.all(['./bank/index.json', './questions.json'].map(readJSON));
  if (!bank.order) throw Error('The weight index is missing its published pack order.');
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
  const show = () => {
    ledger(true);
    resumeCaption();
    menu();
  };
  // Offer an upper bound now. Even an early choice uses the actual inventory below.
  const firstVisit = readRecord() === null;
  if (firstVisit) {
    show();
    // Starting WebGL can hold the page for a moment. Let the questions paint first.
    await new Promise((painted) => requestAnimationFrame(() => setTimeout(painted)));
  }
  // The static entry reports WebGL availability on arrival; the preview waits for real stones.
  if (!catalog) scene ??= quarry($('field'), bank, reading);
  const requests = await firstRequests;
  if (requests.length || !firstVisit) {
    saved = hashes(requests);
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

import { recoverIdleImage, openSlice, download, generate } from './inference.js';
import { quarry } from './volume.js';

const $ = (id) => document.getElementById(id),
  mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
let stages; // One name per degree, from how many questions it adds.
const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const top = () => stages.length - 1;
const reading = document.querySelectorAll('.entry, .action'); // The stones stay above these.
const openScene = () =>
  (scene ??= quarry($('field'), bank, reading, $('leader'), document.querySelector('.signature'), $('map')));
const cacheName = `violetto-degrees-v2:${new URL('.', location.href).pathname}`;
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
  if (here.length) openScene();
  scene?.reveal(saved, instant);
  $('held').textContent = `${mb(bytes(here))} of ${mb(bytes(bank.groups))} here`;
  // Pages of vocabulary rows are not stones of their own: together they are the five slabs.
  const stones = here.reduce((s, g) => s + g.members.filter(([id]) => id[0] !== 't').length, 0) +
    (here.some((g) => g.members.some(([id]) => id[0] === 't')) ? 5 : 0);
  $('count').textContent = `${stones.toLocaleString('en-US')} stones`;
  $('held').closest('footer').style.setProperty('--saved', `${(100 * bytes(here)) / bytes(bank.groups)}%`);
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
const tested = () => questions.filter((q) => !missing(q.stage).length);
function menu() {
  const next = stages.findIndex((_, i) => missing(i).length);
  const first = next === 0,
    full = next === -1,
    list = $('choices');
  list.replaceChildren();
  $('instruction').hidden = full; // The headline and the question box already say it.
  $('shelf-open').hidden = tested().length < 2;
  $('free').hidden = !full;
  if (first) {
    const starters = questions.filter((q) => q.stage === 0).slice(0, 3);
    $('instruction').textContent =
      `${starters.length > 1 ? 'Choose one' : 'The first question'}: ${mb(bytes(missing(0)))} of weights plus runtime, 670 MB temporary storage`;
    for (const q of starters) choice(list, q);
  } else if (!full) {
    // The newest questions first, then the way up.
    $('instruction').textContent = `New at degree ${roman[next - 1]}`;
    for (const q of questions.filter((q) => q.stage === next - 1).slice(0, 2)) choice(list, q);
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
    const ready = tested();
    $('shelf-open').textContent = `All ${ready.length} questions`;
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
  $('title').classList.remove('writing', 'more');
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
// Whichever box scrolls, the answer or on a phone the whole column, fades out where more follows.
const scrolls = [answer, document.querySelector('.leaf')];
function fade() {
  for (const box of scrolls) {
    box.classList.toggle('more', box.scrollHeight - box.scrollTop - box.clientHeight > 2);
    box.classList.toggle('less', box.scrollTop > 2);
  }
}
for (const box of scrolls) {
  box.addEventListener('scroll', fade, { passive: true });
  new ResizeObserver(fade).observe(box);
}

// One line under the question says what the stones are showing at this moment.
const used = 'Fine lines: every row this answer used.';
const key = (text) => ($('legend').textContent = text);
function restKey() {
  key(
    !saved.size
      ? 'Faint outlines: weight packs not here yet.'
      : missing(top()).length
        ? 'Stones: weight packs saved here. Faint outlines: the rest.'
        : 'Each stone is one weight pack. The five tallest hold the vocabulary.',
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
  survey.hidden = true;
  survey.onclick = null;
  scene?.read();
  scene?.contour();
}
$('field').addEventListener('webglcontextlost', clearSurvey);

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
    scene.contour(k ? frame(k - 1) : null, frame(k), q.stage, (interval * 0.65) / 1000);
    // The heavier row is the token this frame comes just before.
    scene.read([...input, ...tokens.slice(0, k + 1).map((t) => t.id)], q.stage, true);
    survey.hidden = true;
    key(`Heavy line: the row of ${label}, ${k + 1} of ${tokens.length}. Silver bands: recorded activity before it.`);
    frameTimer = setTimeout(() => {
      if (!last) return show(k + 1);
      scene.read([...input, ...tokens.map((t) => t.id)], q.stage);
      key(used);
      survey.hidden = false;
    }, interval);
  }
  survey.onclick = () => show(0);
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
    q.id === 'raise' ? `Bringing degree ${roman[q.stage]} here.` : q.q,
  );
  restKey();
  if (cost) key('A stone rises when its pack is checked and saved here.');
  $('title').focus({ preventScroll: true });
  function phase(label) {
    step = `Degree ${stages[q.stage].split(' ╱ ')[0]} · ${label}`;
    record(`In progress · ${step}`);
  }
  const progress = () => {
    $('status').textContent =
      cost && missing(q.stage).length
        ? `${mb(cost - bytes(missing(q.stage)))} of ${mb(cost)} saved for this degree.`
        : q.id === 'raise'
          ? ''
          : 'Opening the saved weights on this device…';
  };
  const arrived = (hash) => {
    if (!saved.has(hash)) {
      saved.add(hash);
      ledger();
      progress();
    }
  };
  const request = (stage) => ({
    groups: groupsFor(stage),
    size: bank.size,
    cacheName,
    consent: consent.map((g) => g.hash),
  });
  try {
    if (q.id === 'raise') {
      // Bring the next degree's packs here. No model is opened until a question is asked.
      controller = new AbortController();
      $('pause').textContent = 'Pause download';
      $('pause').hidden = false;
      progress();
      await download(request(q.stage), controller.signal, arrived, phase);
      record(`Completed · ${step}`);
      await refreshSaved();
      resumeCaption();
      $('status').textContent = '';
      return;
    }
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
      progress();
      slice = await openSlice(
        request(q.stage),
        controller.signal,
        arrived,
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
    $('title').textContent = 'Violetto is reading.';
    $('title').setAttribute('aria-busy', 'true'); // Announce the finished answer, not each token.
    $('status').textContent = '';
    key(
      q.id === 'free'
        ? 'Fine lines: the rows of your question’s tokens. A free answer reports no token IDs of its own.'
        : 'Fine lines on the tallest stones: the rows of your question’s tokens.',
    );
    phase('Generating an answer');
    controller = new AbortController();
    $('pause').textContent = 'Stop generation';
    $('pause').hidden = false;
    const { c, exact, input } = await generate(slice.model, q, controller.signal, (text, input, written) => {
      // Only the newest line is written in the headline. Verify and retain the unmodified output.
      // Don't print a pending TeX box command as if “boxed” were part of the answer.
      const visible = q.worked ? text.replace(/\\boxed\{([^{}]*)$/, '$1').replace(/\\(?:boxed)?$/, '') : text.split('}')[0];
      const line = readable(visible).split('\n').at(-1);
      if (line) write(line);
      // Before the first token these are the prompt's rows. Free text reports no IDs of its own.
      const picked = written.length > 0;
      if (picked) key('Heavy line: the row of the token just written.');
      scene?.read([...input, ...written], q.stage, picked, picked && pen.isConnected ? pen : null);
    });
    $('title').removeAttribute('aria-busy');
    scene?.read([...input, ...c.logprobs.content.map((t) => t.id)], q.stage);
    const stopped = c.finish_reason === 'stop';
    const short = stopped && !q.worked && c.text.match(/^([^}]+)\}\\\)\.?$/)?.[1];
    const result = stopped && !short && boxed(c.text);
    const fallback = !stopped
      ? 'Partial answer.'
      : q.id === 'free' ? 'Your answer.' : 'A worked answer.';
    caption(
      `Degree ${stages[q.stage]}`,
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
        : '';
    record(`Completed · ${step}`);
    if (q.id === 'free') key('Fine lines: the rows of your question’s tokens. A free answer has no token IDs or recording.');
    else key(used);
    if (exact && !$('field').hidden) void showSurvey(q, c.logprobs.content, input);
  } catch (e) {
    $('title').removeAttribute('aria-busy');
    scene?.read();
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
$('shelf-open').onclick = () => $('shelf').showModal();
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
function sheet({ id, size, group, here, kin, marked, share, rows, page, shelved }) {
  const [kind, name, family, says] = holds[id[0]](...(id.match(/\d+/g) ?? [])),
    others = group ? group.members.length - 1 : 0;
  $('stone-kind').textContent = `${kind} ╱ stone ${count(chosen + 1)} of ${count(bank.order.length)}`;
  $('stone-name').textContent = name;
  $('stone-says').textContent = says;
  const facts = [
    ['Lit above', `${family}: ${count(kin[0])} stone${kin[0] > 1 ? 's' : ''}, ${weigh(kin[1])}, ${count(kin[2])} here`],
    ['Pack', id],
    ['Size', `${weigh(size)} compressed`],
    ...(group
      ? [
          ['Introduced', `Degree ${stages[group.stage]}`],
          ['Status', here ? 'on this device' : 'not here yet'],
          [
            here ? 'Arrived' : 'Arrives',
            `${others ? `with ${others} other${others > 1 ? 's' : ''}` : 'alone'}, ${weigh(group.size)} download`,
          ],
        ]
      : [
          ['Introduced', 'A few pages at every degree'],
          ['Rows here', `${count(Math.min(151680, shelved * 256))} of 151,680, in ${shelved} of 593 pages`],
        ]),
  ];
  // Only while an answer's marks show. The share is of the recording's frame on the stones now.
  if (marked)
    facts.push([
      'This answer',
      share !== null
        ? `${(100 * share).toFixed(1)}% of its layer’s recorded activation in the frame shown`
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
}
function choose(i) {
  chosen = i;
  $('stone').hidden = i < 0; // The stylesheet hides the writing while a sheet is open.
  scene.select(i, sheet);
}
$('stone').onclick = (e) => {
  const step = e.target.dataset.step;
  if (step) choose(+step ? (chosen + +step + bank.order.length) % bank.order.length : -1);
};
addEventListener('keydown', (e) => e.key === 'Escape' && chosen >= 0 && choose(-1));
// The stone under the pointer, when the pointer is on the quarry and not on the page's writing.
const stoneAt = (e) =>
  e.target.closest('main, dialog, button, a, .plan') ? -1 : (scene?.pick(e.clientX, e.clientY) ?? -1);
// Not `click`: iOS Safari sends none for a tap on plain page background.
let down;
addEventListener('pointerdown', (e) => (down = e.isPrimary ? e : null));
addEventListener('pointercancel', () => (down = null));
addEventListener('pointerup', (e) => {
  const tap = down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 10;
  down = null;
  if (!tap || !scene || e.target.closest('main, dialog, button, a, .plan')) return;
  const i = stoneAt(e);
  if (i >= 0 || chosen >= 0) choose(i === chosen ? -1 : i); // The same stone again, or open ground, puts the sheet back.
});
if (matchMedia('(hover: hover)').matches) {
  $('hint').textContent = $('hint').textContent.replace('Tap', 'Click');
  addEventListener('pointermove', (e) => {
    document.documentElement.style.cursor = stoneAt(e) < 0 ? '' : 'pointer';
  });
}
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
  const degrees = 1 + Math.max(...bank.groups.map((g) => g.stage));
  stages = Array.from({ length: degrees }, (_, i) => {
    const n = questions.filter((q) => q.stage === i).length;
    // The last degree is the whole model: its listed questions are not what it is for.
    return `${roman[i]} ╱ ${i === degrees - 1 ? 'Open questions' : `${n}${i ? ' new' : ''} question${n === 1 ? '' : 's'}`}`;
  });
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
  // Every pack has an outline before any weights arrive, so the quarry opens on a first visit too.
  openScene();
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

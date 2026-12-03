import { plate } from './score.js';
const $ = (id) => document.getElementById(id),
  el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
const mb = (b) => `${(b / 1e6).toFixed(1)} MB`,
  sum = (groups) => groups.reduce((s, g) => s + g.size, 0);
const cacheName = `violetto-degrees-v1:${new URL('.', location.href).pathname}`;
let bank,
  questions,
  cache,
  saved = new Set(),
  old = new Set(),
  busy = false,
  model,
  loaded = -1,
  cancel;
let trace,
  pieces = [],
  lastQuestion,
  lastCost = 0;
const groupsFor = (s) => bank.groups.filter((g) => g.stage <= s),
  missing = (s) => groupsFor(s).filter((g) => !saved.has(g.hash));
const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const tell = (t) => {
  $('status').textContent = t;
};
async function get(path) {
  const r = await fetch(path);
  if (!r.ok) throw Error(`Could not load ${path} (${r.status}).`);
  return r;
}
async function refreshSaved() {
  saved = new Set((await cache.keys()).map((r) => r.url.split('/').pop().split('.')[0]));
}
function ledger() {
  const total = sum(bank.groups),
    have = sum(bank.groups.filter((g) => saved.has(g.hash)));
  $('meter').value = have / total;
  $('percent').textContent = `${((100 * have) / total).toFixed(1)}%`;
  $('stored').textContent = `${mb(have)} of ${mb(total)} in weight files saved.`;
}
function savedGroups(stage) {
  const groups = new Map();
  for (const g of groupsFor(stage))
    if (saved.has(g.hash)) for (const [k] of g.members) groups.set(k, !old.has(g.hash));
  return groups;
}
function weightPlate(stage) {
  stopScore();
  plate(null, savedGroups(stage));
  $('plate-title').textContent = 'Weight files on this device';
  $('score').ariaLabel = 'Saved feed-forward channel groups by layer';
  $('caption').textContent =
    'One row per layer. Grey marks were already here; bright marks have just arrived. These are weights, before inference.';
  $('scrub').hidden = true;
}
function showFrame() {
  const k = Number($('frame').value);
  plate(trace.subarray(k * 1248, (k + 1) * 1248), savedGroups(loaded));
  $('frame-label').textContent = `${k + 1}/${pieces.length} · ${pieces[k]}`;
  $('score').ariaLabel =
    `Reference feed-forward activations for output token ${k + 1}: ${pieces[k]}`;
}
let playback;
function stopScore() {
  clearInterval(playback);
  playback = null;
  $('play').textContent = 'Play the score';
}
function playScore() {
  if (playback) return stopScore();
  if ($('frame').value === $('frame').max) $('frame').value = '0';
  showFrame();
  $('play').textContent = 'Pause the score';
  playback = setInterval(
    () => {
      $('frame').stepUp();
      showFrame();
      if ($('frame').value === $('frame').max) stopScore();
    },
    pieces.length < 8 ? 650 : 200,
  );
}
$('play').onclick = playScore;
$('frame').oninput = () => {
  stopScore();
  showFrame();
};
function choice(parent, q, label, index) {
  const b = el('button', '');
  b.className = 'choice';
  b.dataset.question = q.id;
  b.append(el('span', index), document.createTextNode(label), el('i', '↗'));
  b.disabled = busy;
  b.onclick = () => run(q);
  parent.append(b);
}
function menu() {
  const next = roman.findIndex((_, i) => missing(i).length > 0),
    stage = next === -1 ? 5 : next;
  $('degree').textContent = next === -1 ? 'Complete' : 'Degree ' + roman[stage];
  $('cost').textContent =
    stage === 0
      ? `Tap to download ${mb(sum(missing(0)))}`
      : next === -1
        ? 'No more weights to download'
        : 'Choose how far to go';
  $('pick-title').textContent =
    stage === 0
      ? 'Where shall we begin?'
      : next === -1
        ? 'The whole model is here.'
        : 'What shall we ask next?';
  const dest = $('choices');
  dest.replaceChildren();
  const starter = questions.filter((q) => q.stage === 0);
  const ids = ['oddprime', 't-197', 'm-0-1'];
  if (stage === 0) {
    ids.forEach((id, i) => {
      const q = starter.find((x) => x.id === id);
      choice(dest, q, q.q, '0' + (i + 1));
    });
  } else {
    const q = starter.find((q) => q.id === (lastQuestion === 't-197' ? 'm-0-1' : 't-197'));
    choice(dest, q, q.q, 'Saved');
    if (next !== -1) {
      const q = stage === 5 ? { stage: 5, id: 'finish' } : questions.find((q) => q.stage === stage);
      choice(dest, q, q.q || 'Finish downloading Violetto', '+' + mb(sum(missing(stage))));
    }
  }
  $('more').hidden = stage === 0;
  $('shelf').replaceChildren();
  for (const q of questions.filter((q) => !missing(q.stage).length))
    choice($('shelf'), q, q.q, 'Saved');
  $('more').querySelector('summary').textContent = 'Browse all saved questions';
  $('free').hidden = next !== -1;
  for (const e of $('free').elements) e.disabled = busy;
}
function assemble(stage) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./assemble.js');
    function end(fn, x) {
      worker.terminate();
      cancel = null;
      $('pause').hidden = true;
      fn(x);
    }
    cancel = () => end(reject, Error('Paused. Completed files are saved; choose again to resume.'));
    $('pause').textContent = 'Pause';
    $('pause').hidden = false;
    worker.onerror = (e) => end(reject, Error(e.message));
    worker.onmessage = ({ data }) => {
      if (data.error) end(reject, Error(data.error));
      else if (data.file) end(resolve, data.file);
      else {
        saved.add(data.saved);
        ledger();
        weightPlate(stage);
        const left = sum(missing(stage));
        tell(
          left
            ? `${mb(left)} still to save for this question.`
            : 'Weights saved. Reconstructing the model image…',
        );
      }
    };
    worker.postMessage({
      groups: groupsFor(stage),
      size: bank.size,
      cacheName,
      consent: missing(stage).map((g) => g.hash),
    });
  });
}
$('pause').onclick = () => cancel?.();
const promptFor = (q) =>
  `<|endoftext|><|im_start|>system\nYou are a helpful assistant.\nPlease reason step by step, and put your final answer within \\boxed{}.<|im_end|>\n<|im_start|>user\n${q.q}<|im_end|>\n<|im_start|>assistant\n<think>\n</think>\n\n${q.worked ? 'Solution: ' : 'The final answer is \\(\\boxed{'}`;
async function digest(v) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(v))),
    ),
    (x) => x.toString(16).padStart(2, '0'),
  ).join('');
}
function reply(q, text, meta, input, ids) {
  const a = el('article', ''),
    asked = el('p', q.q),
    out = el('p', q.worked ? text : text.match(/^([^}]+)\}\\\)\.?$/)?.[1] || text),
    info = el('p', meta);
  asked.className = 'asked';
  out.className = 'response';
  info.className = 'meta';
  const raw = el('details', '');
  raw.append(
    el('summary', 'Inspect the generation'),
    el(
      'pre',
      `Prompt supplied:\n${input}\n\nGenerated text:\n${text}\n\nGenerated token IDs:\n${ids.join(', ')}`,
    ),
  );
  a.append(asked, out, info, raw);
  $('chat').prepend(a);
}
async function run(q) {
  if (busy) return;
  busy = true;
  old = new Set(saved);
  lastCost = sum(missing(q.stage));
  menu();
  weightPlate(q.stage);
  $('more').open = false;
  try {
    if (loaded !== q.stage) {
      if (model) {
        await model.exit();
        model = null;
        loaded = -1;
      }
      tell(lastCost ? 'Bringing this slice here…' : 'Opening this slice from saved weights…');
      const file = await assemble(q.stage);
      tell('Opening Violetto on this device…');
      const { Wllama } = await import('./runtime/wllama.js');
      model = new Wllama({ default: './runtime/wllama.wasm' }, { cacheManager: {} });
      model.setCompat({ wasm: './runtime/compat.wasm' });
      await model.loadModel([file], {
        n_ctx: 1024,
        n_batch: 64,
        n_ubatch: 64,
        n_threads: 1,
        n_parallel: 1,
        n_gpu_layers: 0,
        warmup: false,
      });
      loaded = q.stage;
    }
    if (q.id === 'finish') {
      tell('All weights are here. You can ask your own math question.');
      return;
    }
    tell('Violetto is writing an answer on this device…');
    const prompt = promptFor(q),
      input = await model.tokenize(prompt),
      limit = q.worked ? 384 : 16;
    if (input.length + limit > 1024)
      throw Error('Please shorten the question to fit the model context.');
    const controller = new AbortController();
    cancel = () => controller.abort();
    $('pause').textContent = 'Stop generation';
    $('pause').hidden = false;
    const r = await model.createCompletion({
      prompt,
      max_tokens: limit,
      temperature: 0,
      seed: 42,
      n_probs: 1,
      logprobs: 1,
      cache_prompt: false,
      abortSignal: controller.signal,
    });
    if (controller.signal.aborted) throw Error('Generation stopped. Your weights are still saved.');
    const c = r.choices[0],
      entries = c.logprobs?.content || [],
      ids = entries.map((t) => t.id);
    const exact =
      !!q.digest &&
      c.finish_reason === 'stop' &&
      ids.at(-1) === 151643 &&
      (await digest([input, ids, c.text])) === q.digest;
    lastQuestion = q.id;
    const meta = `${ids.length} tokens · ${c.finish_reason === 'stop' ? 'stopped naturally' : 'token limit reached'} · ${mb(lastCost)} new weights`;
    reply(q, c.text, meta, prompt, ids);
    if (exact) {
      trace = traces.get(q.id);
      if (trace.length !== ids.length * 1248)
        throw Error('The reference score has the wrong length.');
      pieces = entries.map((t) => (t.id === 151643 ? 'stop' : t.token || `ID ${t.id}`));
      $('frame').value = '0';
      $('frame').max = String(ids.length - 1);
      $('scrub').hidden = false;
      showFrame();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) playScore();
      $('plate-title').textContent = 'The answer’s reference score';
      $('caption').textContent =
        `“${q.q}” Same slice, matching tokens. Height is reference activity. Bright points mark newly downloaded groups; grey points were already here.`;
      tell('Answer generated here. The reference score is ready to read.');
    } else
      tell(
        q.digest
          ? 'The local generation differed from the reference. No activation score is shown.'
          : 'Generated on the full model. No reference score for free input.',
      );
  } catch (e) {
    tell(
      `${e.message || e}${e.name === 'QuotaExceededError' ? ' Free some site storage and retry.' : ''}`,
    );
    if (loaded === -1 && model) {
      await model.exit().catch(() => {});
      model = null;
    }
  } finally {
    cancel = null;
    $('pause').hidden = true;
    busy = false;
    await refreshSaved();
    ledger();
    menu();
  }
}
$('free').onsubmit = (e) => {
  e.preventDefault();
  if ($('prompt').value.trim())
    run({ id: 'free', stage: 5, worked: true, q: $('prompt').value.trim() });
};
const traces = new Map();
try {
  [bank, questions] = await Promise.all(
    ['./bank/index.json', './questions.json'].map(async (u) => (await get(u)).json()),
  );
  // Small reference measurements, not weights or model outputs. In memory for the offline menu.
  await Promise.all(
    questions.map(async (q) =>
      traces.set(q.id, new Uint8Array(await (await get(`./traces/${q.id}.u8`)).arrayBuffer())),
    ),
  );
  plate(traces.get('oddprime').subarray(0, 1248));
  if (!globalThis.caches || !globalThis.DecompressionStream)
    throw Error('Use a current browser on HTTPS with site storage enabled.');
  cache = await caches.open(cacheName);
  await refreshSaved();
  ledger();
  menu();
} catch (e) {
  tell(
    `Cannot open this study: ${e.message}. Reload after checking the connection and site storage.`,
  );
}

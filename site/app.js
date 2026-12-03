import { reveal } from './pier.js';
const $ = (id) => document.getElementById(id),
  el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
const mb = (b) => `${(b / 1e6).toFixed(1)} MB`,
  sum = (groups) => groups.reduce((s, g) => s + g.size, 0);
const cacheName = `violetto-degrees-v1:${new URL('.', location.href).pathname}`;
let bank,
  questions,
  cache,
  saved = new Set(),
  busy = false,
  model,
  loaded = -1,
  cancel;
let lastQuestion;
const groupsFor = (s) => bank.groups.filter((g) => g.stage <= s),
  missing = (s) => groupsFor(s).filter((g) => !saved.has(g.hash));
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
  reveal(have / total);
  $('held').hidden = !have;
  $('percent').textContent = `${((100 * have) / total).toFixed(1)}%`;
}
function choice(parent, q, label, cost) {
  const b = el('button', label);
  b.className = 'choice';
  b.dataset.question = q.id;
  if (cost) b.append(el('small', cost));
  b.onclick = () => run(q);
  parent.append(b);
}
function menu() {
  const next = [0, 1, 2, 3, 4, 5].findIndex((i) => missing(i).length > 0),
    stage = next === -1 ? 5 : next;
  $('menu').hidden = false;
  $('cost').hidden = stage !== 0;
  $('cost').textContent =
    `Choose one to download ${mb(sum(missing(0)))} of weights, plus the runtime. Violetto answers on your device.`;
  $('pick-title').textContent =
    stage === 0 ? 'Ask into the storm.' : next === -1 ? 'All of Violetto is here.' : 'Ask again.';
  const dest = $('choices');
  dest.replaceChildren();
  const starter = questions.filter((q) => q.stage === 0);
  const ids = ['oddprime', 't-197', 'm-0-1'];
  if (stage === 0) {
    ids.forEach((id) => {
      const q = starter.find((x) => x.id === id);
      choice(dest, q, q.q);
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
  for (const q of questions.filter((q) => !missing(q.stage).length)) choice($('shelf'), q, q.q);
  $('more').querySelector('summary').textContent =
    `${$('shelf').childElementCount} questions already here`;
  $('free').hidden = next !== -1;
}
function assemble(stage) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./assemble.js');
    const cost = sum(missing(stage));
    let pausing = false;
    function end(fn, x) {
      worker.terminate();
      cancel = null;
      $('pause').hidden = true;
      $('transfer').hidden = true;
      fn(x);
    }
    cancel = () => {
      pausing = true;
      worker.postMessage({ pause: true });
      $('pause').hidden = true;
      tell('Pausing…');
    };
    $('pause').textContent = cost ? 'Pause download' : 'Cancel';
    $('pause').hidden = false;
    $('transfer').hidden = !cost;
    $('transfer').textContent = `0 MB of ${mb(cost)} saved`;
    worker.onerror = (e) => end(reject, Error(e.message));
    worker.onmessage = ({ data }) => {
      if (pausing && (data.error || data.file))
        end(reject, Error('Paused. Completed files are saved; choose again to resume.'));
      else if (data.error) end(reject, Error(data.error));
      else if (data.file) end(resolve, data.file);
      else if (!saved.has(data.saved)) {
        saved.add(data.saved);
        ledger();
        const left = sum(missing(stage));
        $('transfer').textContent = `${mb(cost - left)} of ${mb(cost)} saved`;
        if (!left && !pausing) tell('Weights saved. Gathering them on this device…');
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
function reply(q, text) {
  const a = el('article', ''),
    asked = el('p', q.q),
    out = el('p', q.worked ? text : text.match(/^([^}]+)\}\\\)\.?$/)?.[1] || text);
  asked.className = 'asked';
  out.className = q.worked ? 'response worked' : 'response';
  a.append(asked, out);
  $('chat').append(a);
}
async function run(q) {
  if (busy) return;
  busy = true;
  $('menu').hidden = true;
  $('more').open = false;
  $('earlier').open = false;
  if ($('chat').firstChild) $('history').prepend($('chat').firstChild);
  $('earlier').hidden = !$('history').childElementCount;
  $('asked').textContent = q.q || 'Bring the rest of Violetto here.';
  $('calling').hidden = false;
  window.scrollTo(0, 0);
  try {
    if (loaded !== q.stage) {
      if (model) {
        await model.exit();
        model = null;
        loaded = -1;
      }
      tell(
        missing(q.stage).length
          ? 'Drawing Violetto out of the storm…'
          : 'Opening the weights already here…',
      );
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
      tell('');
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
    reply(q, c.text);
    tell(
      q.digest && !exact
        ? 'Generated here; this answer differed from the reference.'
        : c.finish_reason !== 'stop'
          ? 'Generated here; token limit reached.'
          : 'Answered on this device.',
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
    $('calling').hidden = true;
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
try {
  [bank, questions] = await Promise.all(
    ['./bank/index.json', './questions.json'].map(async (u) => (await get(u)).json()),
  );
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

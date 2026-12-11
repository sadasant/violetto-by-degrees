const imageName = 'violetto-quarry-working.gguf';

async function removeImage(dir) {
  try {
    await dir.removeEntry(imageName);
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e;
  }
}

// The browser releases a document's Web Lock even if the renderer is killed.
// Never reap a file (or mark a run interrupted) while another tab still owns it.
export async function recoverIdleImage(onIdle) {
  if (!navigator.locks) return onIdle();
  await navigator.locks.request(imageName, async () => {
    onIdle();
    if (navigator.storage?.getDirectory) await removeImage(await navigator.storage.getDirectory());
  });
}

function assembleSlice(options, signal, onSaved, onPhase) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./assemble.js', import.meta.url));
    const pause = () => worker.postMessage({ pause: true });
    function end(complete, result) {
      signal.removeEventListener('abort', pause);
      worker.terminate();
      complete(result);
    }
    worker.onerror = (e) => end(reject, Error(e.message));
    worker.onmessage = ({ data }) => {
      if (data.saved) return onSaved(data.saved);
      if (data.phase) {
        if (!signal.aborted) onPhase(data.phase);
        return;
      }
      if (signal.aborted)
        return end(reject, Error('Paused. Completed files are saved; choose again to resume.'));
      if (data.error) return end(reject, new DOMException(data.error, data.name));
      if (data.ready) end(resolve);
    };
    worker.postMessage({ ...options, imageName });
    signal.addEventListener('abort', pause, { once: true });
    if (signal.aborted) pause();
  });
}

// Save a degree's bundles without opening a model. Nothing else on the device changes.
export const download = (options, signal, onSaved, onPhase) =>
  assembleSlice({ ...options, only: true }, signal, onSaved, onPhase);

// One working image per origin, held for as long as the runtime can read it.
// Keep the saved bundles; only the disposable GGUF is removed on exit or error.
export async function openSlice(options, signal, onSaved, onPhase) {
  if (!navigator.locks || !navigator.storage?.getDirectory) {
    onPhase('Checking browser storage');
    throw Error(
      'To run Violetto, use a recent browser with site storage enabled. No weights were requested.',
    );
  }
  let release;
  const lifetime = new Promise((resolve) => {
    release = resolve;
  });
  return new Promise((resolve, reject) => {
    // Allow a closing tab or a queued cleanup to finish; never wait for a live model indefinitely.
    let acquired = false;
    const done = navigator.locks.request(
      imageName,
      { signal: AbortSignal.timeout(1500) },
      async () => {
        acquired = true;
        onPhase('Preparing temporary storage');
        const dir = await navigator.storage.getDirectory();
        let model;
        try {
          await assembleSlice(options, signal, onSaved, onPhase);
          onPhase('Opening the model');
          const handle = await dir.getFileHandle(imageName);
          model = await loadModel(await handle.getFile());
          resolve({
            model,
            close: () => {
              release();
              return done;
            },
          });
          await lifetime;
        } finally {
          try {
            await model?.exit();
          } finally {
            await removeImage(dir);
          }
        }
      },
    );
    done.catch((error) =>
      reject(
        !acquired && error.name === 'TimeoutError'
          ? Error('Violetto is open in another tab. Close that tab, then choose again.')
          : error,
      ),
    );
  });
}

async function loadModel(file) {
  const { Wllama } = await import('./runtime/wllama.js');
  const model = new Wllama({ default: './runtime/wllama.wasm' }, { cacheManager: {} });
  model.setCompat({ wasm: './runtime/compat.wasm' });
  try {
    await model.loadModel([file], {
      n_ctx: 1024,
      n_batch: 64,
      n_ubatch: 64,
      n_threads: 1,
      n_parallel: 1,
      n_gpu_layers: 0,
      warmup: false,
    });
    return model;
  } catch (error) {
    await model.exit().catch(() => {});
    throw error;
  }
}

// `onStep(text, input, written)` reports the prompt's IDs before the model reads them, then the text
// so far with the IDs written so far. Free text has no written IDs (see below).
export async function generate(model, q, signal, onStep) {
  const prompt = `<|endoftext|><|im_start|>system\nYou are a helpful assistant.\nPlease reason step by step, and put your final answer within \\boxed{}.<|im_end|>\n<|im_start|>user\n${q.q}<|im_end|>\n<|im_start|>assistant\n<think>\n</think>\n\n${q.worked ? 'Solution: ' : 'The final answer is \\(\\boxed{'}`;
  const input = await model.tokenize(prompt),
    limit = q.worked ? 384 : 16;
  if (input.length + limit > 1024)
    throw Error('Please shorten the question to fit the model context.');
  const c = { text: '', finish_reason: null, logprobs: { content: [] } };
  onStep?.('', input, []);
  try {
    await model.createCompletion({
      prompt,
      max_tokens: limit,
      temperature: 0,
      seed: 42,
      stream: true,
      onData({ choices: [part] }) {
        if (signal.aborted) return;
        const tokens = part.logprobs?.content;
        if (tokens) c.logprobs.content.push(...tokens);
        if (part.text) c.text += part.text;
        if (part.text || tokens?.length)
          onStep?.(c.text, input, c.logprobs.content.map((t) => t.id));
        if (part.finish_reason) c.finish_reason = part.finish_reason;
      },
      // Compare actual generated IDs, never a retokenization of the displayed answer.
      ...((q.digest || q.route) && { n_probs: 1, logprobs: 1 }),
      cache_prompt: false,
      abortSignal: signal,
    });
  } catch (error) {
    if (signal.aborted) throw Error('Generation stopped. Your weights are still saved.');
    console.warn('Generation failed:', error);
    throw Error(
      'Violetto could not finish this answer. Your weights are still saved; try another wording.',
    );
  }
  if (signal.aborted) throw Error('Generation stopped. Your weights are still saved.');
  const ids = c.logprobs.content.map((t) => t.id);
  let exact = false;
  if (q.digest && c.finish_reason === 'stop' && ids.at(-1) === 151643) {
    const bytes = new TextEncoder().encode(JSON.stringify([input, ids, c.text]));
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    exact = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('') === q.digest;
  }
  return { c, exact, input };
}

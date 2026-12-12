// Run against a prepared local site with build/bank present. Seed real bundles
// locally, not from the Hub. The browser must assemble and run each mask itself.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] || 'http://localhost:8000/');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const bank = new URL('../build/bank/', import.meta.url);
const { groups, order, size } = JSON.parse(await readFile(new URL('index.json', bank)));
const routes = await (await fetch(new URL('routes.json', base))).json();
const bits = Buffer.from(routes.find((r) => r.mask === 'MUL2').bits, 'base64');
const mask = new Set(order.filter((_, i) => bits[i >> 3] & (1 << (i & 7))));
const packs = groups.flatMap((g) => g.members.map(([id]) => id)).filter((id) => /^[ctv]/.test(id) || mask.has(id));
const cacheName = 'runtime-check';
const context = await chromium.launchPersistentContext('', { executablePath: process.env.CHROME_BIN });
try {
  const page = context.pages()[0];
  await page.goto(new URL('questions.json', base).href);
  await page.route(/\/bank\/[a-f0-9]{64}\.bin$/, (route) => {
    const file = route.request().url().split('/').pop();
    return route.fulfill({ path: fileURLToPath(new URL(file, bank)) });
  });
  await page.evaluate(async ({ groups, cacheName }) => {
    const cache = await caches.open(cacheName);
    for (const { hash } of groups) await cache.add(`./bank/${hash}.bin`);
    await navigator.serviceWorker.register('./offline.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
  }, { groups, cacheName });

  async function run(cut) {
    const wanted = packs.filter((id) => !cut || id !== 'a36');
    const result = await page.evaluate(async (options) => {
      const { openSlice, generate } = await import('./inference.js');
      const { signal } = new AbortController();
      const slice = await openSlice(options, signal, () => {}, () => {});
      try {
        const frames = [];
        const { c } = await generate(slice.model, { route: true, q: 'What is half the number 26?' }, signal,
          (_, input, ids, frame) => {
            if (!ids.length && !frame) return;
            if (!(frame?.ff instanceof Uint8Array && frame.attention instanceof Float32Array))
              throw Error('No live measurement');
            frames.push({ index: frame.index, written: ids.length, ff: [...frame.ff], attention: [...frame.attention] });
          });
        return { tokens: c.logprobs.content.map((t) => t.id), frames };
      } finally {
        await slice.close();
      }
    }, { groups, size, wanted, cacheName, consent: [] });
    assert.deepEqual(result.tokens, [16, cut ? 15 : 18, 11035, 568, 151643]);
    assert.equal(result.frames.length, result.tokens.length);
    for (const [i, { index, written, ff, attention }] of result.frames.entries()) {
      assert.deepEqual([index, written, ff.length, attention.length], [i, i + 1, 1248, 48]);
      assert.equal(attention[36] > 0, !cut);
      assert(attention.every((x, l) => Number.isFinite(x) && x >= 0 && (!x || mask.has(`a${l}`))));
      assert(ff.some(Boolean) && ff.every((x, j) => !x || mask.has(`f${Math.floor(j / 26)}-${j % 26}`)));
      for (let j = 0; j < ff.length; j += 26) {
        const norm = Math.hypot(...ff.slice(j, j + 26));
        assert(!norm || Math.abs(norm - 255) <= Math.sqrt(26) / 2); // rounding each byte
      }
    }
    assert.notDeepEqual(result.frames[0].ff, result.frames[1].ff);
    console.log(result.tokens, 'a36 RMS:', result.frames.map((f) => f.attention[36]));
    return result;
  }

  const control = await run(false);
  await context.setOffline(true);
  await page.reload();
  const cut = await run(true);
  // Both predictions read the same prefix through token '1'. The changed second
  // token can affect early layers only in frame 2, not in the frame predicting it.
  for (const i of [0, 1]) {
    assert.deepEqual(cut.frames[i].attention.slice(0, 36), control.frames[i].attention.slice(0, 36));
    assert.deepEqual(cut.frames[i].ff.slice(0, 36 * 26), control.frames[i].ff.slice(0, 36 * 26));
  }
  assert.notDeepEqual(cut.frames[2].ff.slice(0, 26), control.frames[2].ff.slice(0, 26));
  assert.deepEqual(await run(false), control);
  console.log('Offline cut and restoration reproduced all token IDs and measurements.');
} finally {
  await context.close();
}

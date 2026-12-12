// Run against a static preview. Only two real bundles are needed; no runtime or inference.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] || 'http://localhost:8000');
const { groups, size } = await (await fetch(new URL('bank/index.json', base))).json();
const [split, whole] = groups,
  ids = (g) => g.members.map(([id]) => id),
  [[, start], [first, a], [second, b], [, gap], [fourth, d]] = split.members,
  end = start + a + b,
  cacheName = 'worker-check',
  imageName = 'worker-check.gguf';
const context = await chromium.launchPersistentContext('', { executablePath: process.env.CHROME_BIN });
try {
  const page = context.pages()[0];
  await page.goto(new URL('assemble.js', base).href);
  const requests = [];
  page.on('request', (r) => {
    if (r.redirectedFrom()) return;
    if (r.url().endsWith('/pack-hashes.json')) requests.push('checksums');
    if (r.url().endsWith('.bin')) requests.push(`${r.method()} ${r.url().split('/').pop()}`);
    if (r.headers().range) requests.push(r.headers().range);
  });
  const keys = () => page.evaluate(async (name) =>
    (await (await caches.open(name)).keys()).map((r) => r.url).sort(), cacheName);
  const key = (file) => new URL(`bank/${file}`, base).href;
  function run(wanted, consent = wanted, { only = true, cancelAt } = {}) {
    requests.length = 0;
    return page.evaluate(({ cancelAt, ...options }) => new Promise((resolve, reject) => {
      const worker = window.preloaded || new Worker('./assemble.js');
      window.worker = worker;
      const saved = [];
      worker.onerror = (e) => reject(Error(e.message));
      worker.onmessage = ({ data }) => {
        if (cancelAt && data.phase === cancelAt) worker.postMessage({ pause: true });
        if (data.saved) saved.push(...data.saved);
        if (data.error || data.ready) {
          worker.terminate();
          resolve({ ...data, saved });
        }
      };
      worker.postMessage(options);
    }), {
      groups: groups.filter((g) => ids(g).some((id) => wanted.includes(id))),
      wanted, consent, cacheName, imageName, size, only, cancelAt,
    });
  }

  // Simulate a frame longer than the lock deadline. An idle file must still
  // reach the worker's price check, but a held file must not reach assembly.
  const [free, held] = await page.evaluate(async (options) => {
    const { openSlice, recoverIdleImage } = await import('./inference.js');
    const open = () => openSlice(options, new AbortController().signal, () => {}, () => {}).catch((e) => e.message);
    const timeout = AbortSignal.timeout;
    try {
      AbortSignal.timeout = () => AbortSignal.abort(new DOMException('Expired', 'TimeoutError'));
      const free = await open();
      let held;
      await recoverIdleImage(async () => { held = await open(); });
      return [free, held];
    } finally {
      AbortSignal.timeout = timeout;
    }
  }, { groups: [split], wanted: [first], consent: [], cacheName, size });
  assert.match(free, /evicted/);
  assert.match(held, /another tab/);
  assert.deepEqual(requests, []);

  // A stale price, an ignored range and same-length corruption must all fail closed.
  assert.match((await run([first], [])).error, /evicted/);
  assert.deepEqual(requests, []);
  // Safari strips Range across origins. Only HEAD should go through the Hub redirect;
  // both disjoint GETs must go straight to the resolved file.
  const resolve = `HEAD ${split.hash}.bin`;
  for (const status of [200, 206]) {
    await page.route('**/*', (route) => {
      if (!route.request().headers().range) return route.continue();
      return route.fulfill({
        status, body: Buffer.alloc(a), headers: {
          'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Range',
          'Content-Range': `bytes ${start}-${start + a - 1}/${split.size}`,
        },
      });
    });
    assert.match((await run([first])).error, status === 200 ? /range/ : /SHA-256/);
    await page.unroute('**/*');
    assert.deepEqual(await keys(), []);
  }

  // Pause while the second run is in flight. Its predecessor must already be durable.
  await page.route('**/*', async (route) => {
    const range = route.request().headers().range;
    if (!range || range === `bytes=${start}-${end - 1}`) return route.continue();
    await page.evaluate(() => window.worker.postMessage({ pause: true }));
  });
  const paused = await run([first, second, fourth]);
  await page.unroute('**/*');
  assert.equal(paused.name, 'AbortError');
  assert.deepEqual(requests, ['checksums', resolve, `bytes=${start}-${end - 1}`, `bytes=${end + gap}-${end + gap + d - 1}`]);
  assert.deepEqual(paused.saved, [first, second]);
  assert.deepEqual(await keys(), [first, second].map((id) => key(`${id}.pack`)).sort());

  // The full group now costs just the prefix and suffix on either side of those packs.
  const missing = ids(split).filter((id) => !paused.saved.includes(id));
  assert.deepEqual(await run(ids(split), missing), { ready: true, saved: missing });
  assert.deepEqual(requests, ['checksums', resolve, `bytes=0-${start - 1}`, `bytes=${end}-${split.size - 1}`]);
  assert.deepEqual(await run(ids(whole)), { ready: true, saved: ids(whole) });
  assert.deepEqual(requests, [`GET ${whole.hash}.bin`]);
  assert.deepEqual(await keys(), [...ids(split).map((id) => key(`${id}.pack`)), key(`${whole.hash}.bin`)].sort());

  // Cancelling a write must release the OPFS handle for the next mask.
  const [included, excluded] = ids(whole);
  const cancelled = await run([second, excluded], [], { only: false, cancelAt: 'Writing the model file' });
  assert.equal(cancelled.name, 'AbortError');
  assert.deepEqual(requests, []);

  // Load just the worker script before disconnecting. Both caches contain a superset.
  const loaded = page.waitForEvent('worker');
  await page.evaluate(() => { window.preloaded = new Worker('./assemble.js'); });
  await (await loaded).evaluate(() => self.location.href);
  await page.context().setOffline(true);
  assert.deepEqual(await run([first, included], [], { only: false }), { ready: true, saved: [] });
  assert.deepEqual(requests, []);
  const spans = JSON.parse(gunzipSync(readFileSync(new URL('../recipe/ranges.json.gz', import.meta.url))));
  const present = await page.evaluate(async ({ imageName, offsets }) => {
    const dir = await navigator.storage.getDirectory();
    const image = await (await dir.getFileHandle(imageName)).getFile();
    return Promise.all(offsets.map(async (at) =>
      new Uint8Array(await image.slice(at, at + 128).arrayBuffer()).some(Boolean)));
  }, { imageName, offsets: [first, second, included, excluded].map((id) => spans[id][0][0]) });
  assert.deepEqual(present, [true, false, true, false]);
  console.log('Ranges, integrity, pause/resume, write cancellation, legacy keys and mixed-cache offline assembly passed');
} finally {
  await context.close();
}

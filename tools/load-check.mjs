// First-visit check against a running static site or bundled preview. Requests no weights.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const [url, mode] = process.argv.slice(2);
assert(url && ['static', 'bundled'].includes(mode), 'Usage: node tools/load-check.mjs URL static|bundled');
const bundled = mode === 'bundled';
// Decoded bytes of everything the static entry requests, and the compressed bundled document.
// Raise a budget only on purpose: every byte here arrives before the first question.
// Raised once, for the ladder: 533 questions with a SHA-256 each, and 593 vocabulary pages in the index.
// Raised again, for the kind of each question and the list folded by kind: 22 KB as text, 2.2 KB compressed.
// And for the walks, between routes and on a change of kind, which repeat the quarry down the aisle:
// 13 KB as text, 2.7 KB compressed. And for an answer's marks, which come and go gradually, and their rows
// drawn as hair fissures: 4.1 KB as text.
const staticBudget = 296_000,
  bundledBudget = 103_300;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
async function visit(prepare) {
  const context = await browser.newContext();
  const page = await context.newPage(),
    requests = [],
    problems = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await prepare?.(context, page);
  await page.goto(url);
  await page.locator('#choices button').first().waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(problems, []);
  assert(
    !requests.some((u) => /huggingface\.co|\/(runtime|traces)\/|\.bin$/.test(u)),
    'Opening the page must not request weights, the runtime or a recording',
  );
  return { context, page, requests };
}
try {
  const { context, page, requests } = await visit();
  assert.equal(await page.locator('#choices button').count(), 1); // The first degree answers one question.
  assert.equal(await page.locator('#count').innerText(), '0 stones');
  const load = await page.evaluate(() => {
    const [document] = performance.getEntriesByType('navigation');
    const resources = performance.getEntriesByType('resource');
    return {
      compressed: document.encodedBodySize,
      bytes: resources.reduce((n, r) => n + r.decodedBodySize, document.decodedBodySize),
      // A module or catalog found only by running code costs the visitor another round trip.
      late: resources
        .filter((r) => ['script', 'fetch', 'xmlhttprequest'].includes(r.initiatorType))
        .map((r) => r.name),
    };
  });
  assert.equal(await page.locator('#quarry-catalog').count(), bundled ? 1 : 0, `Expected the ${mode} entry`);
  if (bundled) {
    assert.deepEqual(requests, [page.url()], 'The bundled entry is one request');
    assert(
      load.compressed <= bundledBudget,
      `Bundled entry is ${load.compressed} bytes compressed`,
    );
  } else {
    assert.deepEqual(load.late, [], 'Preload every module and catalog from index.html');
    assert(load.bytes <= staticBudget, `Static entry requests ${load.bytes} bytes`);
  }
  await context.close();

  // Without WebGL2 the questions and the ledger still arrive. Both entries open the quarry on
  // arrival, to outline the packs that are not here yet, so both say when they cannot.
  const plain = await visit((context) =>
    context.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    }),
  );
  await plain.page.locator('#render-note').waitFor({ state: 'visible' });
  assert.equal(await plain.page.locator('#choices button').count(), 1);
  await plain.context.close();

  // Saved bundles restore their stones and questions, with or without a last-run record.
  // Empty stand-ins are enough: nothing reads a bundle until a question is asked.
  for (const record of [true, false]) {
    const back = await visit(async (_, page) => {
      await page.goto(url);
      await page.evaluate(async (record) => {
        const bank = await (await fetch('./bank/index.json')).json();
        const cache = await caches.open(
          `violetto-degrees-v2:${new URL('.', location.href).pathname}`,
        );
        for (const g of bank.groups.filter((g) => g.stage === 0))
          await cache.put(`./bank/${g.hash}.bin`, new Response(''));
        if (record) localStorage.setItem('violetto-quarry:last-run', 'Completed · Degree I');
      }, record);
    });
    await back.page.getByText('126 stones', { exact: true }).waitFor();
    // The first question again, and the way up with what it costs and what it adds.
    assert.equal(await back.page.locator('#choices button').count(), 2);
    assert.equal(await back.page.locator('#instruction').innerText(), 'New at degree I');
    assert.match(
      await back.page.locator('#choices .raise small').innerText(),
      /^\+\d+\.\d MB ╱ \d+ more questions$/,
    );
    assert.equal(await back.page.locator('#shelf-open').isVisible(), false, 'One question needs no list');
    await back.context.close();
  }
  console.log(
    bundled
      ? `Bundled entry: one request, ${load.compressed} bytes compressed`
      : `Static entry: ${requests.length} requests, ${load.bytes} bytes, all found from the document`,
  );
} finally {
  await browser.close();
}

// First-visit check against a running static site or bundled preview, and of the menu at every degree
// and several window sizes. Requests no weights.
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
// drawn as hair fissures: 4.1 KB as text. And for a menu that keeps every way on in view in any window:
// 1.7 KB as text, 0.3 KB compressed. The short landscape layout, map key and keyboard inspector
// add another 1.3 KB as text, 0.4 KB compressed.
// Free exploration adds the route catalog, selector, intervention and notebook to the entry.
// Pack checksums stay out of this budget: only a partial download needs them.
const staticBudget = 337_000,
  bundledBudget = 117_000;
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
  await page.locator('#question').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(problems, []);
  assert(
    !requests.some((u) => /huggingface\.co|\/(runtime|traces)\/|\.bin$|pack-hashes/.test(u)),
    'Opening the page must not request weights, the runtime or a recording',
  );
  return { context, page, requests };
}
async function guided(page) {
  await page.click('#menu-open');
  await page.click('#mode');
}
try {
  const { context, page, requests } = await visit();
  assert.deepEqual(await page.locator('main button:visible').allTextContents(), ['Ask', 'Try 1 + 1', 'Routes', 'Menu']);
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
  const before = requests.length;
  for (const [question, route, price] of [['13 × 4', 'Multiplication', '283.8'], ['1 + 1', 'Sums', '278.3'], ['Why?', 'Whole model', '581.9']]) {
    await page.fill('#question', question);
    if (route !== 'Whole model') assert.equal(await page.innerText('#hint'), `${route}: ${price} MB to download`);
    await page.press('#question', 'Enter');
    assert.equal(await page.innerText('#title'), route);
    assert.equal(await page.innerText('#accept'), `Download ${price} MB & ask`);
    await page.click('#edit');
    assert.equal(await page.inputValue('#question'), question);
  }
  await page.click('#routes-open');
  await page.click('#paths [value="MUL2"]');
  assert.equal(await page.innerText('#title'), 'Multiplication');
  assert.equal(await page.innerText('#line'), 'Why?');
  assert.equal(requests.length, before, 'A proposal must not download anything');
  await guided(page);
  assert.equal(await page.locator('#choices button').count(), 1);
  await context.close();

  // Without WebGL2 the questions and the ledger still arrive. Both entries open the quarry on
  // arrival, to outline the packs that are not here yet, so both say when they cannot.
  const plain = await visit((context) =>
    context.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args);
      };
    }),
  );
  await plain.page.locator('#render-note').waitFor({ state: 'visible' });
  assert(await plain.page.isVisible('#question'));
  assert.match(await plain.page.locator('#render-note').innerText(), /map/i);
  assert.equal(await plain.page.locator('#legend').isVisible(), false);
  // Enter the file without a pointer, step to the next pack, and return to the same control.
  const keys = plain.page.keyboard;
  await keys.press('Tab');
  await keys.press('Enter');
  await plain.page.locator('#chart').waitFor();
  for (const place of ['Cleft', 'Vault', 'Ridge']) {
    await keys.press('Tab');
    assert.match(await plain.page.locator(':focus').innerText(), new RegExp(place));
  }
  await keys.press('Tab');
  await keys.press('Enter');
  assert.equal(await plain.page.locator('#stone-name:focus').innerText(), 'File header');
  await keys.press('Tab'); // Previous
  await keys.press('Tab'); // Next
  await keys.press('Enter');
  assert.match(await plain.page.locator('#stone-kind').innerText(), /stone 2 of /i);
  await keys.press('Escape');
  assert.equal(await plain.page.locator('#stone').isVisible(), false);
  assert.equal(await plain.page.locator('#map-open:focus').count(), 1);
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
    await guided(back.page);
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
  // On the ladder every way on stays in view, whatever the window: a new question, the way up, the
  // list and the routes. The column of choices and a phone's sheet give way for that. A link added
  // to the menu once pushed the others under the fold at 31 of 162 window sizes and degrees.
  if (!bundled) {
    const { context, page } = await visit();
    await guided(page);
    const windows = [
      [320, 568], [375, 548], [390, 664], [480, 340], [560, 340], [600, 340], [667, 375], [680, 400],
      [768, 1024], [1024, 768], [1280, 720],
    ];
    for (let here = 0; here <= 8; here++) {
      await page.evaluate(async (here) => {
        const bank = await (await fetch('./bank/index.json')).json();
        const cache = await caches.open(`violetto-degrees-v2:${new URL('.', location.href).pathname}`);
        for (const g of bank.groups.filter((g) => g.stage === here - 1))
          await cache.put(`./bank/${g.hash}.bin`, new Response(''));
        localStorage.setItem('violetto-quarry:last-run', 'Completed · Degree I');
      }, here);
      await page.reload();
      await page.locator(!here ? '#choices .choice' : here < 8 ? '#choices .raise' : '#free').waitFor();
      for (const [width, height] of windows) {
        await page.setViewportSize({ width, height });
        const state = await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
          const edge = (selector, side) => document.querySelector(selector).getBoundingClientRect()[side],
            floor = Math.min(edge('.leaf', 'bottom'), edge('.action', 'bottom'), edge('footer', 'top')),
            ways = [...document.querySelectorAll('#choices .choice, #shelf-open, #route-open, #free')];
          return {
            under: ways
              .filter((way) => way.getClientRects().length && way.getBoundingClientRect().bottom > floor + 1)
              .map((way) => way.id || way.textContent),
            samples: ways.filter((way) => way.matches('.sample') && way.getClientRects().length).length,
            scrolls: document.documentElement.scrollHeight - innerHeight,
          };
        });
        const where = `${width} × ${height} with ${here} degree${here > 1 ? 's' : ''} here`;
        assert.deepEqual(state.under, [], `${where}: under the fold`);
        assert(!here || here === 8 || state.samples, `${where}: no new question is offered`);
        assert.equal(state.scrolls, 0, `${where}: the page scrolls`);
      }
    }
    await context.close();
  }
  console.log(
    bundled
      ? `Bundled entry: one request, ${load.compressed} bytes compressed`
      : `Static entry: ${requests.length} requests, ${load.bytes} bytes, all found from the document; every way on in view from first visit to degree VIII`,
  );
} finally {
  await browser.close();
}

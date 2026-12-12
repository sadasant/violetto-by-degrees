// Optional integration check against a running static preview. Uses a disposable normal profile.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] || 'http://localhost:8000');
// The published catalogs say what to expect, so this check follows a re-cut bank without edits.
const [bank, questions] = await Promise.all(
  ['bank/index.json', 'questions.json'].map(async (file) => (await fetch(new URL(file, base))).json()),
);
const top = Math.max(...bank.groups.map((g) => g.stage)),
  roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'],
  mb = (n) => `${(n / 1e6).toFixed(1)} MB`,
  upTo = (stage) => bank.groups.filter((g) => g.stage <= stage),
  size = (groups) => groups.reduce((n, g) => n + g.size, 0),
  held = (stage) => `${mb(size(upTo(stage)))} of ${mb(size(bank.groups))} here`,
  // Pages of vocabulary rows are not stones of their own: together they are the five slabs.
  stones = (stage) => {
    const ids = upTo(stage).flatMap((g) => g.members.map(([id]) => id));
    return (ids.filter((id) => id[0] !== 't').length + (ids.some((id) => id[0] === 't') ? 5 : 0)).toLocaleString('en-US');
  },
  listed = (stage) => questions.filter((q) => q.stage === stage),
  first = listed(0)[0];
// By default three questions of each degree are asked. ALL=1 asks every listed question and
// reports the ones that differ at the end; SHARD=1/3 takes every third, for parallel runs.
const all = !!process.env.ALL,
  [shard, shards] = (process.env.SHARD || '0/1').split('/').map(Number),
  differs = [];
const profile = await mkdtemp(join(tmpdir(), 'degrees-'));
const context = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME_BIN,
});
const page = context.pages()[0],
  requests = [];
context.on('request', (r) => { if (!r.redirectedFrom()) requests.push(r.url()); });
const weights = () => requests.filter((u) => /\/bank\/[a-f0-9]{64}\.bin$/.test(u));
// Any stone can be asked what it holds. The stone that answers must be the one drawn under the
// pointer, so look at the picture and not at the page's own arithmetic: the chosen stone's face
// gets lighter, and every stone outside its family gets darker.
async function inspect(quarry) {
  // Read from the whole window as the browser composes it. A small clip is drawn by itself and
  // once showed stones that an opaque sheet had made the browser leave out of the window.
  const tone = async ([x, y]) => {
    const shot = await quarry.screenshot();
    return quarry.evaluate(async ([png, x, y]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const c = new OffscreenCanvas(8, 8).getContext('2d');
      c.drawImage(image, 4 - x, 4 - y);
      return c.getImageData(0, 0, 8, 8).data.reduce((n, v, i) => n + (i % 4 < 3 ? v : 0), 0) / 192;
    }, [shot.toString('base64'), x, y]);
  };
  const sheet = quarry.locator('#stone'),
    pack = () => quarry.locator('#stone-facts dt:text-is("Pack") + dd').innerText(),
    place = async () => Number((await quarry.locator('#stone-kind').innerText()).match(/stone ([\d,]+) of [\d,]+$/i)[1].replace(',', '')),
    still = () => quarry.evaluate(() => [
      Math.round(document.querySelector('.entry').getBoundingClientRect().top),
      document.documentElement.scrollHeight - innerHeight,
    ]);
  await quarry.waitForFunction(() => document.getElementById('field').width !== 300); // The first frame is drawn.
  const [left, right] = [[470, 200], [1100, 180]], // Through the Cleft to the Vault, then a vocabulary slab.
    rest = [await tone(left), await tone(right)],
    ground = await still();
  assert.equal(await sheet.isVisible(), false);
  await quarry.mouse.click(...left);
  await sheet.waitFor();
  const first = await pack();
  assert.match(first, /^(core|[adev]\d+|f\d+-\d+)$/);
  assert((await tone(left)) > rest[0] + 12, 'The stone under the pointer lights up');
  assert((await tone(right)) < rest[1], 'A stone of another family stands back');
  assert.equal(await quarry.locator('.leaf').isVisible(), false, 'The sheet takes the place of the writing');
  await quarry.mouse.click(...right);
  await quarry.waitForFunction((first) => !document.getElementById('stone-facts').innerText.includes(first), first);
  assert((await tone(right)) > rest[1] + 12, 'The second stone lights up in its turn');
  assert((await tone(left)) < rest[0], 'and the first stands back');
  const at = await place();
  await quarry.getByRole('button', { name: 'Next ›' }).click();
  assert.equal(await place(), at + 1);
  assert.deepEqual(await still(), ground, 'A sheet must not move the writing or scroll the page');
  await quarry.getByRole('button', { name: 'Back to the question' }).click();
  await sheet.waitFor({ state: 'hidden' });
  assert.equal(await quarry.locator('.leaf').isVisible(), true);
  for (const [i, point] of [left, right].entries())
    assert(Math.abs((await tone(point)) - rest[i]) < 2, 'Putting the sheet back restores the quarry');
  await quarry.mouse.click(...left);
  assert.equal(await pack(), first);
  await quarry.mouse.click(...left); // The same stone again puts its sheet back.
  await sheet.waitFor({ state: 'hidden' });
}
async function visitQuarry(count, complete) {
  const quarry = await context.newPage();
  const before = weights().length;
  try {
    await quarry.goto(new URL('quarry.html#degrees', base).href);
    await quarry.getByText(`${count} stones`, { exact: true }).waitFor();
    assert.equal(await quarry.locator('#free').isVisible(), complete);
    assert.equal(weights().length, before, 'Reopening the landscape must not request weights');
    if (complete) await inspect(quarry);
  } finally {
    await quarry.close();
  }
}
// Where the writing begins, and how far the page could scroll. Neither may change with an answer:
// the stones stand on the top edge of the writing.
const ground = () =>
  page.evaluate(() => [
    Math.round(document.querySelector('.entry').getBoundingClientRect().top),
    document.documentElement.scrollHeight - innerHeight,
  ]);
// The menu is back and nothing is running.
const idle = () =>
  page.waitForFunction(
    () => document.querySelector('#choices .choice, #free:not([hidden])') && document.getElementById('pause').hidden,
    null, { timeout: 900000 },
  );
let rest;
// Ask and wait for the page's own verdict. The last-run record says when a run has ended. The
// legend cannot: the replay of a recording takes it over a moment after the answer is complete.
async function ask(click, id) {
  await page.evaluate(() => (document.getElementById('diagnostic').textContent = ''));
  await click();
  await page.waitForFunction(
    () => /^(Completed|Error|Storage full|Stopped by you) · /.test(document.getElementById('diagnostic').textContent) ||
      /differs|limit|Not enough|could not|Cannot|returned|incomplete|evicted/i.test(document.getElementById('status').textContent),
    null, { timeout: 300000 },
  );
  await idle();
  // The page stays quiet about an exact answer and names any difference.
  const status = await page.locator('#status').textContent();
  if (all && id && status) return differs.push(`${id}: ${await page.locator('#title').innerText()} (${status})`);
  assert.equal(status, '', `Expected exact prompt, text and tokens through EOS${id ? ` for ${id}` : ''}`);
  assert.deepEqual(await ground(), rest, 'An answer must not move the writing or scroll the page');
}
const fromMenu = (id) => ask(() => page.locator(`#choices [data-question="${id}"]`).click(), id);
// The list is folded by kind. The kind last asked is already open.
const pickFromList = async (id) => {
  await page.locator('#shelf-open').click();
  const kind = page.locator('#saved-choices details', { has: page.locator(`[data-question="${id}"]`) });
  if (!(await kind.evaluate((fold) => fold.open))) await kind.locator('summary').click();
  await kind.locator(`[data-question="${id}"]`).click();
};
const fromList = (id) => ask(() => pickFromList(id), id);
try {
  await page.goto(new URL('#degrees', base).href);
  await page.locator('#choices button').first().waitFor();
  assert.equal(await page.locator('#choices button').count(), 1);
  rest = await ground();
  assert.equal(rest[1], 0);
  assert.equal(await page.locator('#count').innerText(), '0 stones');
  assert.equal(weights().length, 0);
  assert(!requests.some((u) => /huggingface\.co|\/(runtime|traces)\//.test(u)));
  // The first degree is small enough to arrive whole before a pause on a fast network.
  // Let two bundles through and hold the rest until the pause, so it always lands partway.
  const bundle = /\/bank\/[a-f0-9]{64}\.bin$/;
  let through = 2,
    release;
  const paused = new Promise((resolve) => (release = resolve));
  await context.route(bundle, async (route) => {
    if (through-- <= 0) await paused;
    await route.continue().catch(() => {}); // A paused download has already cancelled its request.
  });
  await page.locator(`#choices [data-question="${first.id}"]`).click();
  await page.waitForFunction(() => document.querySelector('#count').textContent !== '0 stones');
  await page.locator('#pause').click();
  release();
  await context.unroute(bundle);
  await page.locator('#choices button').first().waitFor();
  assert.match(await page.locator('#status').innerText(), /Paused/);
  assert.match(await page.locator('#diagnostic').textContent(), /^Stopped by you · Degree I/);
  const quoted = await page.locator('#instruction').innerText();
  const part = await page.locator('#held').innerText();
  assert(parseFloat(part) > 0 && parseFloat(part) < parseFloat(held(0)));
  const beforePause = weights();
  await page.reload();
  await page.locator('#choices button').first().waitFor();
  assert.equal(await page.locator('#instruction').innerText(), quoted);
  assert.equal(await page.locator('#held').innerText(), part);
  assert.doesNotMatch(await page.locator('#status').textContent(), /Interrupted/);
  assert.deepEqual(weights(), beforePause);
  // Unfinished requests may legitimately be retried; count duplicates from resume.
  requests.length = 0;
  // A fast disk may only show the writing phase briefly. Keep the headline changes in order.
  await page.evaluate(() => {
    const title = document.querySelector('#title');
    window.headlines = [];
    new MutationObserver(() => window.headlines.push(title.textContent)).observe(title, { childList: true });
  });
  await Promise.all([
    page.waitForFunction(
      // The answer is written in the headline while it is generated, with a leader to its row.
      () => document.querySelector('#title.writing')?.textContent === '6' &&
        document.getElementById('title').getAttribute('aria-busy') === 'true' &&
        !document.getElementById('leader').hasAttribute('hidden') && !document.getElementById('pause').hidden,
      null, { timeout: 180000 },
    ),
    fromMenu(first.id),
  ]);
  const headlines = await page.evaluate(() => window.headlines);
  const writing = headlines.indexOf('Writing the temporary model file…');
  assert(writing >= 0 && headlines.indexOf('Opening Violetto on this device…') > writing, headlines.join(' → '));
  assert.equal(await page.locator('#title').innerText(), '6');
  assert.equal(await page.locator('#held').innerText(), held(0));
  const survey = page.locator('#survey'),
    legend = page.locator('#legend');
  await legend.filter({ hasText: 'the row of “6”' }).waitFor();
  await visitQuarry(stones(0), false);
  let asked = 1;
  for (let stage = 1; stage <= top; stage++) {
    // Continue brings the next degree's bundles here and opens no model.
    assert.match(
      await page.locator('#choices .raise small').innerText(),
      new RegExp(`^\\+${mb(size(upTo(stage)) - size(upTo(stage - 1))).replace('.', '\\.')} ╱ `),
    );
    await page.locator('#choices .raise').click();
    await page.locator('#held').filter({ hasText: held(stage) }).waitFor({ timeout: 900000 });
    await idle();
    assert.equal(await page.locator('#count').innerText(), `${stones(stage)} stones`);
    const tested = questions.filter((q) => q.stage <= stage).length;
    assert.equal(
      await page.locator('#title').innerText(),
      stage === top ? 'Ask Violetto anything.' : `${tested} questions so far.`,
    );
    assert.equal(await page.locator('#free').isVisible(), stage === top);
    assert.equal(await page.locator('#saved-choices button').count(), tested);
    assert.deepEqual(await ground(), rest, 'A new degree must not move the writing or scroll the page');
    const mine = all ? listed(stage).filter((_, i) => i % shards === shard) : listed(stage).slice(0, 3);
    if (stage === 1 && !all) {
      const [replayed, ...offline] = mine;
      await fromList(replayed.id);
      // The replay marks rows on the stones. It never rewrites the answer or leaves a leader behind.
      await legend.filter({ hasText: /the row of “.+”/ }).waitFor();
      await legend.filter({ hasText: 'the row of the stop token' }).waitFor();
      const written = await page.locator('#title').innerText();
      assert.equal(await page.locator('#title[aria-busy], #title.writing').count(), 0);
      assert.equal(await page.locator('#leader').getAttribute('hidden'), '');
      await page.getByRole('button', { name: 'Replay the recording' }).click();
      await legend.filter({ hasText: /the row of “.+”/ }).waitFor();
      assert.equal(await page.locator('#title').innerText(), written);
      // Saved weights answer with the network gone. Only the recording is missed.
      const count = weights().length;
      await context.setOffline(true);
      for (const q of offline) await fromList(q.id);
      await legend.filter({ hasText: /recording is unavailable/ }).waitFor();
      assert.equal(weights().length, count);
      await context.setOffline(false);
      console.log(`${offline.length} exact answers offline at degree II; zero new weight requests`);
    } else for (const q of mine) await fromList(q.id);
    asked += mine.length;
    console.log(`Degree ${roman[stage]}: ${held(stage)}; ${mine.length} of ${listed(stage).length} new questions asked`);
  }
  assert.deepEqual(differs, [], 'Every listed question is exact at its degree');
  // The one worked answer, on the complete model, with its recording.
  if (!all) {
    const worked = questions.find((q) => q.worked);
    await fromList(worked.id);
    await legend.filter({ hasText: /, \d+ of \d+\./ }).waitFor();
    assert.equal(await page.locator('#answer').isVisible(), true);
  }
  assert.equal(new Set(weights()).size, weights().length);
  const downloads = [...new Set([...beforePause, ...weights()])];
  assert.equal(downloads.length, bank.groups.length);
  const bases = [...new Set(downloads.map((url) => new URL('.', url).href))];
  assert.equal(bases.length, 1);
  assert.match(bases[0], /^https:\/\/huggingface\.co\/sadasat\/violetto-by-degrees\/resolve\/[0-9a-f]{40}\/bank\/$/);
  const keys = await page.evaluate(async () => {
    const cache = await caches.open(`violetto-degrees-v2:${new URL('.', location.href).pathname}`);
    return (await cache.keys()).map((r) => r.url);
  });
  assert.deepEqual(keys.sort(), downloads.map((u) => new URL(`bank/${u.split('/').pop()}`, page.url()).href).sort());
  await visitQuarry(bank.order.length.toLocaleString('en-US'), true);
  const recordings = () => requests.filter((url) => url.includes('/traces/'));
  const beforeFree = recordings();
  const free = () => ask(() => page.locator('#free button').click());
  await page.locator('#prompt').fill('What is 2 + 3?');
  await free();
  assert.match(await page.locator('#answer').innerText(), /5/);
  assert.equal(await survey.isVisible(), false);
  assert.match(await legend.innerText(), /no token IDs or recording/);
  assert.deepEqual(recordings(), beforeFree, 'Free answers have no recorded activity');
  // This answer splits a multi-byte character across two tokens. Free input must still finish.
  await page.locator('#prompt').fill('A train leaves at 3 pm and arrives at 7 pm. How long is the trip?');
  await free();

  // Exercise the answer display with fixed outputs, independent of how the model words a reply.
  async function display(text, finish_reason = 'stop') {
    await page.evaluate(async (choice) => {
      const { Wllama } = await import('./runtime/wllama.js');
      const complete = Wllama.prototype.createCompletion;
      Wllama.prototype.createCompletion = ({ onData }) => {
        Wllama.prototype.createCompletion = complete;
        onData({ choices: [choice] });
      };
    }, { text, finish_reason });
    await page.locator('#prompt').fill('Show your working.');
    await page.locator('#free button').click();
    await page.locator('#shelf-open').waitFor();
  }
  await display(String.raw`\(\frac{2}{3}^2\) and \(\frac{11}{12}^2\). Final: \boxed{3\frac{1}{2}}`);
  assert.match(await page.locator('#title').innerText(), /^3\s+½$/);
  assert.match(await page.locator('#answer').innerText(), /⅔\^2 and \\frac\{11\}\{12\}\^2\. Final: 3\s+½/);
  await display(String.raw`First term: \(\boxed{2}\). Next add 4, then`, 'length');
  assert.equal(await page.locator('#title').innerText(), 'Partial answer.');
  assert.match(await page.locator('#answer').innerText(), /Next add 4, then$/);
  assert.match(await page.locator('#status').innerText(), /token limit reached/);
  const viewport = page.viewportSize();
  const integer = '100000000000000000000000';
  await display(`Final: \\boxed{${integer}}`);
  assert.equal(await page.locator('#title').innerText(), integer);
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 740 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  await page.setViewportSize(viewport);
  console.log('Mixed fractions, partial answers and 24-digit mobile titles passed');

  // A smaller question must reopen its exact mask even after the complete bank was cached.
  const beforeReplay = weights();
  await pickFromList(first.id);
  await page.getByText('Opening Violetto on this device…', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#shelf-open').waitFor();
  await page.locator('#status').filter({ hasText: /^Interrupted · Degree I · Opening the model/ }).waitFor();

  // The diagnostic can be missing even when the weights survived. Click before the listing arrives.
  await page.evaluate(() => localStorage.removeItem('violetto-quarry:last-run'));
  await page.addInitScript(() => {
    const keys = Cache.prototype.keys;
    const gate = new Promise((resolve) => { window.finishListing = resolve; });
    Cache.prototype.keys = async function (...args) {
      await gate;
      return keys.apply(this, args);
    };
  });
  await page.reload({ waitUntil: 'commit' });
  await page.locator(`#choices [data-question="${first.id}"]`).click();
  assert.equal(await page.locator('#pause').isVisible(), false, 'No download before the inventory is known');
  await page.evaluate(() => window.finishListing());
  await page.getByRole('heading', { name: 'Unpacking saved weights…' }).waitFor();
  assert.equal(await page.locator('#count').innerText(), `${bank.order.length.toLocaleString('en-US')} stones`);
  await page.locator('#shelf-open').waitFor({ timeout: 180000 });
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#title').innerText(), '6');
  assert.deepEqual(weights(), beforeReplay);
  console.log(
    `${bank.groups.length} bundles from one pinned Hub revision under the site's cache keys; pause, resume, ${asked} exact answers and all ${top + 1} degrees passed`,
  );
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}

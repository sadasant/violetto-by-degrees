// Optional integration check against a running static preview. Uses a disposable normal profile.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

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
    place = async () => Number((await quarry.locator('#stone-kind').innerText()).match(/stone ([\d,]+) of 1,943$/i)[1].replace(',', '')),
    still = () => quarry.evaluate(() => [
      Math.round(document.querySelector('.entry').getBoundingClientRect().top),
      document.documentElement.scrollHeight - innerHeight,
    ]);
  await quarry.waitForFunction(() => document.getElementById('field').width !== 300); // The first frame is drawn.
  const [left, right] = [[300, 200], [1100, 180]], // A face in each bank, at Playwright's 1280 × 720.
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
    await quarry.goto(new URL('quarry.html', page.url()).href);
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
let rest;
async function ask(selector) {
  await page.locator(selector).click();
  await page.locator('#shelf-open').waitFor({ timeout: 180000 });
  // The page stays quiet about an exact answer and names any difference.
  assert.equal(
    await page.locator('#status').textContent(),
    '',
    'Expected exact prompt, text and tokens through EOS',
  );
  assert.deepEqual(await ground(), rest, 'An answer must not move the writing or scroll the page');
}
try {
  await page.goto(process.argv[2] || 'http://localhost:8000');
  await page.locator('#choices button').first().waitFor();
  assert.equal(await page.locator('#choices button').count(), 3);
  rest = await ground();
  assert.equal(rest[1], 0);
  assert.equal(await page.locator('#count').innerText(), '0 stones');
  assert.equal(weights().length, 0);
  assert(!requests.some((u) => /huggingface\.co|\/(runtime|traces)\//.test(u)));
  await page.locator('#choices [data-question=oddprime]').click();
  await page.waitForFunction(() => document.querySelector('#count').textContent !== '0 stones');
  await page.locator('#pause').click();
  await page.locator('#choices button').first().waitFor();
  assert.match(await page.locator('#status').innerText(), /Paused/);
  assert.match(await page.locator('#diagnostic').textContent(), /^Stopped by you · Degree I/);
  const quoted = await page.locator('#instruction').innerText();
  const held = await page.locator('#held').innerText();
  assert(parseFloat(held) > 0 && parseFloat(held) < 221.6);
  const beforePause = weights();
  await page.reload();
  await page.locator('#choices button').first().waitFor();
  assert.equal(await page.locator('#instruction').innerText(), quoted);
  assert.equal(await page.locator('#held').innerText(), held);
  assert.doesNotMatch(await page.locator('#status').textContent(), /Interrupted/);
  assert.deepEqual(weights(), beforePause);
  // Unfinished requests may legitimately be retried; count duplicates from resume.
  requests.length = 0;
  await Promise.all([
    page.waitForFunction(
      // The answer is written in the headline while it is generated, with a leader to its row.
      () => document.querySelector('#title.writing')?.textContent === '2' &&
        document.getElementById('title').getAttribute('aria-busy') === 'true' &&
        !document.getElementById('leader').hasAttribute('hidden') && !document.getElementById('pause').hidden,
      null, { timeout: 180000 },
    ),
    ask('#choices [data-question=oddprime]'),
  ]);
  assert.equal(await page.locator('#title').innerText(), '2');
  const survey = page.locator('#survey'),
    legend = page.locator('#legend');
  await legend.filter({ hasText: 'the row of “2”' }).waitFor();
  const count = weights().length;
  assert(count > 0);
  await visitQuarry('331', false);
  await context.setOffline(true);
  const ids = await page
    .locator('#saved-choices button')
    .evaluateAll((bs) => bs.map((b) => b.dataset.question));
  assert.equal(ids.length, 21); // Anchor and twenty curated questions, exactly one frozen mask.
  for (const id of ids.filter((id) => id !== 'oddprime')) {
    await page.locator('#shelf-open').click();
    await ask(`#saved-choices [data-question="${id}"]`);
  }
  await legend.filter({ hasText: /recording is unavailable/ }).waitFor();
  assert.equal(weights().length, count);
  console.log('20 exact starter answers offline; zero new weight requests');
  await context.setOffline(false);
  await ask('#choices [data-question=days]');
  await legend.filter({ hasText: 'the row of “7”' }).waitFor();
  await legend.filter({ hasText: 'the row of the stop token' }).waitFor();
  // The replay marks rows on the stones. It never rewrites the answer or leaves a leader behind.
  assert.equal(await page.locator('#title').innerText(), '7');
  assert.equal(await page.locator('#title[aria-busy], #title.writing').count(), 0);
  assert.equal(await page.locator('#leader').getAttribute('hidden'), '');
  await page.getByRole('button', { name: 'Replay the recording' }).click();
  await legend.filter({ hasText: 'the row of “7”' }).waitFor();
  for (const id of ['half', 'hours', 'outfits']) await ask(`#choices [data-question=${id}]`);
  await legend.filter({ hasText: /, \d+ of 79\./ }).waitFor();
  assert.equal(await page.locator('#free').isVisible(), false);
  assert.equal(await page.locator('#held').innerText(), '560.5 MB of 580.3 MB here');
  await page.locator('[data-question=finish]').click();
  await page.locator('#free:visible').waitFor({ timeout: 180000 });
  assert.equal(await survey.isVisible(), false);
  assert.equal(await page.locator('#held').innerText(), '580.3 MB of 580.3 MB here');
  assert.equal(new Set(weights()).size, weights().length);
  const downloads = [...new Set([...beforePause, ...weights()])];
  assert.equal(downloads.length, 124);
  const bases = [...new Set(downloads.map((url) => new URL('.', url).href))];
  assert.equal(bases.length, 1);
  assert.match(bases[0], /^https:\/\/huggingface\.co\/sadasat\/violetto-by-degrees\/resolve\/[0-9a-f]{40}\/bank\/$/);
  const keys = await page.evaluate(async () => {
    const cache = await caches.open(`violetto-degrees-v1:${new URL('.', location.href).pathname}`);
    return (await cache.keys()).map((r) => r.url);
  });
  assert.deepEqual(keys.sort(), downloads.map((u) => new URL(`bank/${u.split('/').pop()}`, page.url()).href).sort());
  await visitQuarry('1,943', true);
  const recordings = () => requests.filter((url) => url.includes('/traces/'));
  const beforeFree = recordings();
  await page.locator('#prompt').fill('What is 2 + 3?');
  await ask('#free button');
  assert.match(await page.locator('#answer').innerText(), /5/);
  assert.equal(await survey.isVisible(), false);
  assert.match(await legend.innerText(), /no token IDs or recording/);
  assert.deepEqual(recordings(), beforeFree, 'Free answers have no recorded activity');
  // This answer splits a multi-byte character across two tokens. Free input must still finish.
  await page.locator('#prompt').fill('A train leaves at 3 pm and arrives at 7 pm. How long is the trip?');
  await ask('#free button');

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
  await page.locator('#shelf-open').click();
  await page.locator('#saved-choices [data-question=oddprime]').click();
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
  await page.locator('#choices [data-question=oddprime]').click();
  assert.equal(await page.locator('#pause').isVisible(), false, 'No download before the inventory is known');
  await page.evaluate(() => window.finishListing());
  await page.getByText('The stones are still.', { exact: true }).waitFor();
  assert.equal(await page.locator('#count').innerText(), '1,943 stones');
  await page.locator('#shelf-open').waitFor({ timeout: 180000 });
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#title').innerText(), '2');
  assert.deepEqual(weights(), beforeReplay);
  console.log(
    '124 bundles from one pinned Hub revision under the original site cache keys; pause, resume and all six degrees passed',
  );
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}

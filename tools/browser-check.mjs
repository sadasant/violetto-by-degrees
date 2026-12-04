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
async function visitQuarry(count, complete) {
  const quarry = await context.newPage();
  const before = weights().length;
  try {
    await quarry.goto(new URL('quarry.html', page.url()).href);
    await quarry.getByText(`${count} stones`, { exact: true }).waitFor();
    assert.equal(await quarry.locator('#free').isVisible(), complete);
    assert.equal(weights().length, before, 'Reopening the landscape must not request weights');
  } finally {
    await quarry.close();
  }
}
async function ask(selector) {
  await page.locator(selector).click();
  await page.locator('#shelf-open').waitFor({ timeout: 180000 });
  assert.equal(
    await page.locator('#status').innerText(),
    'Generated on this device.',
    'Expected exact prompt, text and tokens through EOS',
  );
}
try {
  await page.goto(process.argv[2] || 'http://localhost:8000');
  await page.locator('#choices button').first().waitFor();
  assert.equal(await page.locator('#choices button').count(), 3);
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
      () => !document.getElementById('impression').hidden &&
        document.getElementById('edition').textContent === 'Live · read stone V0' &&
        document.getElementById('lettering').textContent === '2' && !document.getElementById('pause').hidden,
      null, { timeout: 180000 },
    ),
    ask('#choices [data-question=oddprime]'),
  ]);
  assert.equal(await page.locator('#title').innerText(), '2');
  const survey = page.locator('#survey');
  await survey.filter({ hasText: 'Before “2”' }).waitFor();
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
  await survey.filter({ hasText: /Recording unavailable/ }).waitFor();
  assert.equal(weights().length, count);
  console.log('20 exact starter answers offline; zero new weight requests');
  await context.setOffline(false);
  await ask('#choices [data-question=days]');
  await survey.filter({ hasText: 'Before “7”' }).waitFor();
  await survey.filter({ hasText: 'Before stop' }).waitFor();
  // The input to the stop step is ID 568 (V2), not the emitted ID 151643 (V592).
  assert.match(await page.locator('#edition').textContent(), /Recorded .*read stone V2$/);
  await page.getByRole('button', { name: /Replay survey contours/ }).click();
  await survey.filter({ hasText: 'Before “7”' }).waitFor();
  for (const id of ['half', 'hours', 'outfits']) await ask(`#choices [data-question=${id}]`);
  await survey.filter({ hasText: /\/79 · Before/ }).waitFor();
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
  assert.equal(await page.locator('#status').innerText(), 'Generated on this device.');
  assert.equal(await page.locator('#title').innerText(), '2');
  assert.deepEqual(weights(), beforeReplay);
  console.log(
    '124 bundles from one pinned Hub revision under the original site cache keys; pause, resume and all six degrees passed',
  );
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}

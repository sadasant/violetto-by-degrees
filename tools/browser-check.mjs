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
context.on('request', (r) => requests.push(r.url()));
const weights = () => requests.filter((u) => /\/bank\/[a-f0-9]{64}\.bin$/.test(u));
async function ask(selector) {
  const count = await page.locator('article').count();
  await page.locator(selector).click();
  await page.locator('#menu:visible').waitFor({ timeout: 180000 });
  assert.equal(
    await page.locator('article').count(),
    count + 1,
    await page.locator('#status').innerText(),
  );
  assert.equal(
    await page.locator('#status').innerText(),
    'Answered on this device.',
    'Expected exact prompt, text and tokens through EOS',
  );
}
try {
  await page.goto(process.argv[2] || 'http://localhost:8000');
  await page.waitForSelector('.choice');
  assert.equal(weights().length, 0);
  assert(!requests.some((u) => /\/(runtime|traces)\//.test(u)));
  await page.locator('#choices [data-question=oddprime]').click();
  await page.locator('#held:visible').waitFor();
  await page.locator('#pause').click();
  await page.locator('#menu:visible').waitFor();
  assert.match(await page.locator('#status').innerText(), /Paused/);
  const quoted = await page.locator('#cost').innerText();
  const held = await page.locator('#percent').innerText();
  assert(parseFloat(held) > 0 && parseFloat(held) < 38.2);
  await page.reload();
  await page.locator('#menu:visible').waitFor();
  assert.equal(await page.locator('#cost').innerText(), quoted);
  assert.equal(await page.locator('#percent').innerText(), held);
  // Unfinished requests may legitimately be retried; count duplicates from resume.
  requests.length = 0;
  await ask('#choices [data-question=oddprime]');
  assert.equal(await page.locator('.response').first().innerText(), '2');
  const count = weights().length;
  assert(count > 0);
  await context.setOffline(true);
  const ids = await page
    .locator('#shelf button')
    .evaluateAll((bs) => bs.map((b) => b.dataset.question));
  assert.equal(ids.length, 21); // Anchor and twenty curated questions, exactly one frozen mask.
  for (const id of ids.filter((id) => id !== 'oddprime')) {
    await page.locator('#more summary').click();
    await ask(`#shelf [data-question="${id}"]`);
  }
  assert.equal(weights().length, count);
  console.log('20 exact starter answers offline; zero new weight requests');
  await context.setOffline(false);
  for (const id of ['days', 'half', 'hours', 'outfits'])
    await ask(`#choices [data-question=${id}]`);
  assert.equal(await page.locator('#free').isVisible(), false);
  assert.equal(await page.locator('#percent').innerText(), '96.6%');
  await page.locator('[data-question=finish]').click();
  await page.locator('#free:visible').waitFor({ timeout: 180000 });
  assert.equal(await page.locator('#percent').innerText(), '100.0%');
  assert.equal(new Set(weights()).size, weights().length);
  console.log(
    'Pause survived reload; all five degrees matched; no duplicate weight requests after resume',
  );
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}

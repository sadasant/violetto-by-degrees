// Static and bundled check the first visit without weights. Only inference contacts the Hub.
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';

const [url, mode] = process.argv.slice(2);
assert(url && ['static', 'bundled', 'inference'].includes(mode),
  'Usage: node tools/layers-check.mjs URL static|bundled|inference');
const inference = mode === 'inference';

async function entry(page, requests) {
  const bundled = mode === 'bundled';
  assert.equal(await page.locator('#quarry-catalog').count(), bundled ? 1 : 0, `Expected the ${mode} entry`);
  const { bytes, compressed, late } = await page.evaluate(() => {
    const [doc] = performance.getEntriesByType('navigation');
    const resources = performance.getEntriesByType('resource');
    return {
      bytes: resources.reduce((n, r) => n + r.decodedBodySize, doc.decodedBodySize),
      compressed: doc.encodedBodySize,
      late: resources.filter((r) => ['script', 'fetch', 'xmlhttprequest'].includes(r.initiatorType)).map((r) => r.name),
    };
  });
  // Same first-visit budgets as load-check: decoded static resources, compressed bundle.
  if (bundled) {
    assert.deepEqual(requests, [page.url()], 'The bundled entry is one request');
    assert(compressed > 0 && compressed <= 117_000, `Bundled entry is ${compressed} bytes compressed`);
  } else {
    assert(bytes > 0 && bytes <= 337_000, `Static entry requests ${bytes} bytes`);
    assert.deepEqual(late, [], 'Preload every module and catalog from index.html');
  }
  console.log(bundled ? `Bundled: one request, ${compressed} bytes compressed` : `Static: ${requests.length} requests, ${bytes} bytes`);
}

async function explore(page) {
  await page.click('#back');
  await page.fill('#question', '13 × 4');
  await page.press('#question', 'Enter');
  assert.equal(await page.innerText('#title'), 'Multiplication');
  assert.equal(await page.innerText('#accept'), 'Download 283.8 MB & ask');
  await page.click('#back');
  assert.equal(await page.inputValue('#question'), '13 × 4');
  await page.click('#guide');
  assert.equal(await page.locator('#sheet button').count(), 17);
  await page.getByText('Sums', { exact: true }).click();
  assert.equal(await page.innerText('#caption'), 'Calculate 13 multiplied by 4.');
  assert.equal(await page.innerText('#accept'), 'Download 278.3 MB & ask');
  await page.keyboard.press('Escape');

  // Moving the map cursor inspects another layer without walking there.
  await page.click('#chart');
  assert(await page.isVisible('#atlas'));
  await page.press('#sheet input[type=range]', 'ArrowRight');
  await page.click('#list');
  assert.equal(await page.innerText('#heading'), 'Layer 36');
  assert.equal(await page.locator('#sheet button span').filter({ hasText: /^[afd]36\b/ }).count(), 28);
  await page.click('#study');
  assert.equal(await page.locator('#sheet details').count(), 6);
  assert.equal(await page.locator('#sheet details p').count(), 24);
  assert.equal(await page.innerText('#sheet details:first-of-type small'), '27.9 points');
  assert.equal(await page.locator('#sheet svg circle').count(), 24);
  await page.click('#repeat');
  assert.equal(await page.innerText('#heading'), 'Other numbers');
  assert.match(await page.textContent('#sheet'), /Counting up by two: 47, 49, 51/);
  assert.equal(await page.locator('#pillar').count(), 0, 'The repeat only measured whole layers');
  await page.click('#repeat');
  assert.match(await page.textContent('#sheet'), /Counting up by two: 37, 39, 41/);
  await page.click('#pillar');
  await page.click('#study');
  assert.equal(await page.innerText('#heading'), 'Without a36');
  assert.equal(await page.innerText('#sheet details:first-of-type small'), '17.4 points');
  await page.click('#sheet details:first-of-type summary');
  assert.match(await page.innerText('#sheet details[open]'), /85\.8% with\s+\/\s+85\.6% without/);
  await page.click('#whole');
  await page.click('#output');
  assert.equal(await page.innerText('#heading'), 'd36');
  await page.click('#study');
  assert.equal(await page.innerText('#heading'), 'Without d36');
  assert.equal(await page.locator('#sheet details p').count(), 24);
  await page.keyboard.press('Escape');
  assert.equal(await page.innerText('#stone'), 'a35');

  // Products lead at 34 only until we substitute new numbers. Sequences lead twice at 33.
  await page.click('#chart');
  await page.press('#sheet input[type=range]', 'ArrowLeft');
  assert.match(await page.innerText('#sheet'), /Layer 34\s+\/\s+Ridge\s+\//);
  await page.click('#formation');
  assert.match(await page.innerText('#sheet details:first-of-type'), /Products\s+54\.1 points/);
  await page.click('#repeat');
  assert.match(await page.innerText('#sheet details:first-of-type'), /Sums\s+39\.8 points/);
  await page.getByText('All layers', { exact: true }).click();
  await page.press('#sheet input[type=range]', 'ArrowLeft');
  assert.match(await page.innerText('#sheet'), /Layer 33\s+\/\s+Sequence Ridge/);
  await page.press('#sheet input[type=range]', 'Home');
  await page.click('#formation');
  assert.match(await page.innerText('#pillar'), /a0.*\s+89\.9 points/);
  const cliff = page.locator('#sheet .cut small');
  assert.deepEqual(await cliff.allTextContents(), ['89.9 points', '1.0 points', '85.6 points']);
  await page.click('#otherCliff');
  assert.deepEqual(await cliff.allTextContents(), ['1.0 points', '13.6 points', '87.4 points']);
  assert.match(await page.innerText('#pillar'), /a46.*\s+1\.0 points/);
  assert.match(await page.innerText('#output'), /d46.*\s+13\.6 points/);
  await page.click('#repeat');
  assert.equal(await cliff.count(), 0, 'Never show original stone shifts against a different panel');
  await page.click('#close');
}

async function walk(page) {
  await page.tap('#turn');
  assert.equal(await page.locator('#paths button:visible').count(), 2);
  await page.tap('#right');
  await page.tap('body:not(.flying) #why');
  assert.equal(await page.locator('#sheet details p').count(), 24);
  await page.tap('#close');
  assert.match(await page.innerText('#finds'), /Layer 36$/);
  await page.tap('#resume');
  await page.tap('#nameplate');
  assert.equal(await page.innerText('#heading'), 'a36');
  await page.tap('#halve');
  assert.equal(await page.innerText('#caption'), 'What is half the number 26?');
  assert.equal(await page.innerText('#accept'), 'Download 283.8 MB & ask');
}

async function reset(page, saved) {
  for (const choice of ['#keep', '#erase']) {
    await page.click('#chart');
    await page.click('#resetProgress');
    assert(await page.isVisible('#keep:focus'));
    assert((await page.innerText('#sheet')).includes(saved));
    await page.click(choice);
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.innerText('#count'), `${choice === '#keep' ? saved : '0 MB'} saved`);
    assert.equal(await page.innerText('#stone'), choice === '#keep' ? 'a36' : 'a35');
  }
  await page.reload();
  await page.locator('#question').waitFor();
  assert.equal(await page.innerText('#count'), '0 MB saved');
  assert.equal(await page.innerText('#stone'), 'a35');
}

async function infer(page, requests) {
  const run = async (button, answer) => {
    await page.click(button);
    await page.locator('footer').waitFor({ timeout: 600_000 });
    assert.equal(await page.innerText('#title'), answer, (await page.textContent('#help')) || button);
    assert(await page.isVisible('#replay'), 'The run must produce live token frames');
  };
  const downloads = () => requests.filter((u) => /^https:\/\/huggingface\.co\/.*\/bank\/.*\.bin$/.test(u)).length;
  await run('#accept', '2');
  const sums = downloads();
  assert(sums > 0);
  await page.click('#product');
  assert.equal(await page.innerText('#detail'), '232.0 MB reused / 51.7 MB new');
  await run('#try', '49');
  await page.click('#add');
  assert.equal(await page.innerText('#accept'), 'Download 51.7 MB & ask');
  assert.equal(downloads(), sums, 'Trying Sums must not fetch the extra weights');
  await run('#accept', '42');
  const both = downloads();
  assert(both > sums);
  console.log('Sums → multiplication: 49 → 42 with 51.7 MB added');
  await page.context().setOffline(true);
  await run('#replay', '42');
  await page.reload();
  await page.fill('#question', '13 × 4');
  assert.equal(await page.innerText('#count'), '330.0 MB saved');
  await page.click('#ask button');
  assert.equal(await page.innerText('#accept'), 'Ask with Multiplication');
  await run('#accept', '52');
  await page.click('#follow');
  await page.locator('#trial').waitFor();
  assert.equal(await page.innerText('#stone'), 'a36');
  for (const [button, control, cut] of [['#trial', '13', '10'], ['#another', '12', '6']]) {
    await run(button, control);
    assert.match(await page.innerText('#signal'), /Signal \d+\.\d RMS/);
    await run('#lift', cut);
    assert.equal(await page.innerText('#signal'), 'Lifted');
    await page.click('#trace');
    assert.match(await page.innerText('#sheet'), /readings changed in 12 of 48 layers/);
    assert.match(await page.innerText('#sheet'), /a36\s+.*RMS → 0\.0 RMS/);
    await page.press('#sheet input[type=range]', 'ArrowLeft');
    assert.match(await page.innerText('#sheet'), /No difference in the recorded readings here/);
    await page.press('#sheet input[type=range]', 'End');
    assert.match(await page.innerText('#sheet'), /f47-\d+\s+.*% of layer energy →/);
    await page.click('#allStones');
    assert.equal(await page.innerText('#heading'), '48 layers');
    await page.click('#close');
    await run('#restore', control);
    assert.match(await page.innerText('#detail'), /Restored a36/);
  }
  await reset(page, '330.0 MB');
  assert.equal(downloads(), both);
  console.log('Offline a36: 13 → 10 → 13 and 12 → 6 → 12. Reset survived reload.');
}

async function visit(mobile) {
  // A disposable normal profile has room for the working model alongside the saved packs.
  // Render 3D on the first visit. Walk by name without WebGL on touch and during CPU inference.
  const fallback = mobile || inference;
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROME_BIN,
    args: fallback ? ['--disable-webgl'] : [],
    ...(mobile ? { ...devices['Pixel 7'], deviceScaleFactor: 2 } : { viewport: { width: 720, height: 480 } }),
  });
  try {
    const page = context.pages()[0], requests = [], errors = [];
    context.on('request', (r) => requests.push(r.url()));
    page.on('pageerror', (e) => errors.push(e.message));
    if (!inference) page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);
    await page.locator('#question').waitFor();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.isVisible('#fallback'), fallback);
    assert.equal(await page.innerText('#count'), '0 MB saved');
    assert.equal(await page.innerText('#stone'), 'a35');
    if (!mobile && !inference) await entry(page, requests);
    const before = requests.length;
    if (mobile) await walk(page);
    else {
      await page.click('#example');
      assert.equal(await page.innerText('#accept'), 'Download 278.3 MB & ask');
      if (!inference) await explore(page);
    }
    assert.equal(requests.length, before, 'Navigation and proposals must not download anything');
    if (mobile) {
      // An empty cache entry suffices to check inventory and reset; never run it.
      await page.evaluate(async () => {
        const cache = await caches.open(`violetto-degrees-v2:${new URL('.', location.href).pathname}`);
        await cache.put('./bank/a36.pack', new Response(''));
      });
      await page.reload();
      await page.locator('#question').waitFor();
      assert.equal(await page.innerText('#signal'), 'Saved here');
      await reset(page, '2.2 MB');
    }
    assert(!requests.some((u) => /huggingface\.co|\/(runtime|traces)\/|\.(bin|pack|wasm)\b|pack-hashes|assemble\.js/.test(u)),
      'No model, runtime, recording or pack checksums before consent');
    if (mode === 'static') {
      await page.route('**/*.mp4', (route) => route.fulfill({ contentType: 'video/mp4', body: 'invalid video' }));
      await page.click('#about');
      await page.click('#tour');
      await page.locator('video').waitFor();
      assert(!requests.some((url) => url.endsWith('.mp4')), 'Wait for Play before requesting the film');
      // Hit the middle of the poster, not the browser’s small native play control.
      const { x, y, width, height } = await page.locator('video').boundingBox();
      const center = [x + width / 2, y + height / 2];
      if (mobile) await page.touchscreen.tap(...center);
      else await page.mouse.click(...center);
      const direct = page.locator('#error a');
      await direct.waitFor({ timeout: 5000 });
      assert.match(await direct.getAttribute('href'), /violetto-1080p\.mp4$/);
      assert(requests.includes(await direct.getAttribute('href')));
    }
    if (inference) await infer(page, requests);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

await visit(false);
if (!inference) await visit(true);

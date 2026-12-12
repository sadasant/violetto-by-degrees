// Two real first visits. Check the exact byte spans against the published masks, independently
// of the page's prices, then disconnect, reload and run new questions and an intervention.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright';

const base = new URL(process.argv[2] || 'http://localhost:8000');
const [bank, routes] = await Promise.all(['bank/index.json', 'routes.json'].map(async (s) => (await fetch(new URL(s, base))).json()));
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;

async function visit(context, mask, first, next, mobile) {
  const page = context.pages()[0], errors = [], spans = [];
  const bits = Buffer.from(routes.find((r) => r.mask === mask).bits, 'base64');
  const network = new Set(bank.order.filter((_, i) => bits[i >> 3] & (1 << (i & 7))));
  let bytes = 0;
  const expected = [];
  for (const g of bank.groups) {
    let offset = 0;
    for (const [id, n] of g.members) {
      if (network.has(id) || /^[ctv]/.test(id)) {
        expected.push(`${g.hash}:${offset}:${offset + n}`);
        bytes += n;
      }
      offset += n;
    }
  }
  page.on('pageerror', (e) => errors.push(e.message));
  // Link a direct range request to the bank entry that resolved its CDN address.
  const resolved = new Map();
  context.on('request', (request) => {
    const url = request.url();
    const hash = url.match(/\/bank\/(\w+)\.bin$/)?.[1] ?? resolved.get(request.redirectedFrom()?.url());
    if (request.method() === 'HEAD' && hash) return resolved.set(url, hash);
    if (request.redirectedFrom()) return;
    const bundle = resolved.get(url) ?? hash;
    if (!bundle) return;
    const g = bank.groups.find((g) => g.hash === bundle);
    const [, start, last] = /bytes=(\d+)-(\d+)/.exec(request.headers().range ?? `bytes=0-${g.size - 1}`);
    let offset = 0;
    for (const [, n] of g.members) {
      if (offset >= +start && offset <= +last) spans.push(`${bundle}:${offset}:${offset + n}`);
      offset += n;
    }
  });
  const click = (selector) => mobile ? page.tap(selector) : page.click(selector);
  const run = async (button, answer) => {
    await click(button);
    await page.waitForSelector('#explore', { timeout: 600000 });
    assert.equal(await page.isVisible('#proposal'), false, await page.textContent('#status'));
    if (answer) assert.equal(await page.textContent('#title'), answer);
  };
  await page.goto(new URL('classic.html', base).href);
  if (mobile) assert(await page.evaluate(() => matchMedia('(pointer: coarse)').matches));
  await page.fill('#question', first[0]);
  assert((await page.innerText('#hint')).includes(mb(bytes)));
  await click('#search button');
  assert.equal(spans.length, 0);
  assert((await page.textContent('#accept')).includes(mb(bytes)));
  await run('#accept', first[1]);
  assert.deepEqual(spans.sort(), expected.sort());
  console.log(`${mask}: ${first[0]} → ${first[1]}, exactly ${bytes} weight bytes`);
  assert(await page.isVisible('#question'));
  assert(!await page.isVisible('#pack'));
  await page.locator('#place').filter({ hasText: 'Vault' }).waitFor();
  await click('#map-open');
  await click('#overhead');
  await page.waitForFunction((answer) => document.getElementById('echo').textContent === answer, first[1]);
  await click('#chart .close');
  assert.equal(await page.innerText('#title'), first[1]);
  await click('#routes-open');
  assert.equal(await page.innerText(`#paths [value="${mask}"] small`), 'Ready');
  const extra = mobile ? '69.9 MB' : '59.1 MB';
  assert.equal(await page.innerText(`#paths [value="${mobile ? 'MUL2' : 'SLf'}"] small`), `+${extra}`);
  await click('#routes .close');
  await page.fill('#question', mobile ? '6 × 7' : 'Which value is smaller: 7 or 15?');
  assert((await page.innerText('#hint')).includes(extra));
  await click('#search button');
  assert.equal(await page.innerText('#quote'), '213.9 MB reused');
  assert((await page.innerText('#accept')).includes(extra));
  await context.setOffline(true);
  await run('#near');
  assert.match(await page.innerText('#hint'), mobile ? /Smaller or larger of two/ : /Multiplication/);
  const trial = await page.innerText('#line');
  await click('#retry');
  assert.equal(await page.innerText('#line'), trial);
  assert.equal(await page.innerText('#accept'), `Download ${extra} & ask`);
  assert.deepEqual(spans, expected, 'Retrying must still ask before downloading');
  await page.reload();
  await page.fill('#question', next[0]);
  assert.match(await page.innerText('#hint'), /No download/);
  await run('#search button', next[1]);
  console.log(`${mask}: offline reload, ${next[0]} → ${next[1]}`);
  await click('#test');
  assert(await page.isVisible('#pack'));
  assert(await page.locator('#again').evaluate((b) => b.getBoundingClientRect().bottom <= innerHeight));
  await click('#again');
  assert(await page.isVisible('#question'));
  assert(!await page.isVisible('#again'));
  if (mask === 'MUL2') {
    await click('#test');
    await run('#cross', '13');
    assert.equal(await page.textContent('#line'), 'What is half the number 26?');
    assert.equal(await page.inputValue('#pack'), 'a36');
    await run('#remove', '10');
    assert.equal(await page.textContent('#comparison span'), '13');
    assert.equal(await page.textContent('#using'), 'Without a36');
    assert.match(await page.textContent('#contrast'), /token 2: "3" \(#18\) → "0" \(#15\)/);
    await run('#restore', '13');
    assert.equal(await page.textContent('#comparison span'), '10');
    assert.equal(await page.textContent('#using'), 'Restored a36');
    assert.match(await page.textContent('#contrast'), /Same output, token for token/);
    await run('#cross', '12');
    assert.equal(await page.textContent('#line'), 'What is half the number 12?');
    assert.equal(await page.inputValue('#pack'), 'a36');
    await run('#remove', '6');
    assert.match(await page.textContent('#contrast'), /token 1: "1" \(#16\) → "6" \(#21\)/);
    await run('#restore', '12');
    console.log('Removing a36 changed half of 26 from 13 to 10 and half of 12 from 12 to 6');
    await click('#menu-open');
    await click('#book-open');
    await page.fill('#thought', 'A counterexample.');
    const [file] = await Promise.all([page.waitForEvent('download'), click('#write-note')]);
    const body = await readFile(await file.path());
    const note = JSON.parse(body);
    assert.equal(note.note, 'A counterexample.');
    assert.equal(note.omit, 'a36');
    assert.deepEqual(note.before, note.restored);
    assert.notDeepEqual(note.before.tokens, note.after.tokens);
    await page.reload();
    await click('#menu-open');
    await click('#book-open');
    assert.equal(await page.locator('#runs button').count(), 0);
    await page.setInputFiles('#note-file', { name: 'note.json', mimeType: 'application/json', buffer: body });
    await page.waitForSelector('#revisit', { timeout: 5000 });
    await click('#revisit');
    assert.equal(await page.textContent('#line'), note.question);
    assert.equal(await page.innerText('#title'), 'Multiplication');
    await run('#accept', '12');
    assert.equal(await page.inputValue('#pack'), note.omit);
    assert.match(await page.textContent('#contrast'), /Lift a36 to repeat/);
    assert.match(await page.textContent('#contrast'), /Compared with note: Same output/);
    console.log('Crossing, cut, restoration and reopened control all ran offline');
  }
  assert.deepEqual(spans, expected);
  assert.deepEqual(errors, []);
}

// Use disposable normal profiles, as in browser-check. A private window's storage quota can
// run out before the temporary image and the first route fit together.
await Promise.all([
  ['MUL2', ['6 × 7', '42'], ['13 × 4', '52'], false],
  ['SLf', ['Which value is smaller: 7 or 15?', '7'], ['Which value is larger: 24 or 13?', '24'], true],
].map(async ([mask, first, next, mobile]) => {
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROME_BIN,
    ...(mobile && { ...devices['Pixel 7'], deviceScaleFactor: 2 }),
  });
  try {
    await visit(context, mask, first, next, mobile);
  } finally {
    await context.close();
  }
}));

// Walk the ladder in real Safari through safaridriver (W3C WebDriver over HTTP, no packages).
// usage: node drive.mjs <port> <name> <maxDegree> [width height]   with CAPS='{"browserName":"safari"}'
import { writeFileSync } from 'node:fs';
const [port, name, maxDegree, width, height] = process.argv.slice(2);
const root = `http://localhost:${port}`;
async function wd(method, path, body) {
  const r = await fetch(root + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (j.value?.error) throw Error(`${path}: ${j.value.error}: ${j.value.message}`);
  return j.value;
}
const caps = JSON.parse(process.env.CAPS || '{"browserName":"safari"}');
const { sessionId } = await wd('POST', '/session', { capabilities: { alwaysMatch: caps } });
const s = `/session/${sessionId}`;
const js = (script, ...args) => wd('POST', `${s}/execute/sync`, { script, args });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(script, what, seconds = 900) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) if (await js(script)) return;
  throw Error(`Timed out: ${what}. Status: ${await js('return document.getElementById("status").textContent')}`);
}
const click = async (selector) => {
  const el = await wd('POST', `${s}/element`, { using: 'css selector', value: selector });
  await wd('POST', `${s}/element/${Object.values(el)[0]}/click`, {});
};
const shot = async (step) => writeFileSync(`/tmp/safari/${name}-${step}.png`, Buffer.from(await wd('GET', `${s}/screenshot`), 'base64'));
const state = () => js(`return {folio: document.getElementById('folio').textContent, title: document.getElementById('title').textContent, status: document.getElementById('status').textContent,
  legend: document.getElementById('legend').textContent, held: document.getElementById('held').textContent, count: document.getElementById('count').textContent,
  choices: [...document.querySelectorAll('#choices .choice')].map((b) => b.textContent), scroll: document.documentElement.scrollHeight - innerHeight,
  wide: document.documentElement.scrollWidth - innerWidth, size: [innerWidth, innerHeight], webgl: !document.getElementById('field').hidden, ua: navigator.userAgent}`);
const idle = `return !!document.querySelector('#choices .choice, #free:not([hidden])') && document.getElementById('pause').hidden`;
const answered = `return document.getElementById('legend').textContent.startsWith('Fine lines: ') || /differs|limit|Not enough|could not|Cannot|returned|incomplete|evicted|Error/i.test(document.getElementById('status').textContent)`;
const log = (step, v) => console.log(JSON.stringify({ name, step, ...v }));
try {
  if (width) await wd('POST', `${s}/window/rect`, { x: 0, y: 0, width: +width, height: +height });
  await wd('POST', `${s}/url`, { url: process.env.URL || 'http://localhost:8000/quarry.html' });
  await until(idle, 'the first menu', 60);
  await sleep(1500); await shot('0-first-visit'); log('first visit', await state());
  const ask = async (step, pick) => {
    await js(`document.getElementById('legend').textContent = ''`);
    const started = Date.now();
    await pick();
    await until(answered, step); await until(idle, step + ' idle');
    await sleep(2500); await shot(step);
    const v = await state(); log(step, { ...v, seconds: Math.round((Date.now() - started) / 1000), exact: v.status === '' });
  };
  await ask('1-first-answer', () => click('#choices .choice'));
  for (let degree = 2; degree <= +maxDegree; degree++) {
    const before = (await state()).held;
    await click('#choices .raise');
    await until(`return document.getElementById('held').textContent !== ${JSON.stringify(before)} && ${idle.slice(7)}`, `degree ${degree} download`);
    await until(idle, 'menu after continue'); await sleep(1500);
    await shot(`${degree}a-arrived`); log(`degree ${degree} arrived`, await state());
    if (await js(`return !!document.querySelector('#choices .choice')`)) await ask(`${degree}b-answer`, () => click('#choices .choice'));
  }
  if (await js(`return !document.getElementById('free').hidden`)) {
    await ask('9-free', async () => {
      await js(`const t = document.getElementById('prompt'); t.value = 'What is 2 + 3?'; t.dispatchEvent(new Event('input', { bubbles: true }))`);
      await click('#free button');
    });
    log('free answer', { answer: await js(`return document.getElementById('answer').textContent.slice(0, 200)`) });
  }
  // A stone's sheet: tap the quarry and read what opened.
  if (process.env.SHEET) {
    await js(`const f = document.getElementById('field'), r = f.getBoundingClientRect(); const at = { clientX: r.left + r.width * 0.25, clientY: r.top + r.height * 0.35, bubbles: true, pointerId: 1, isPrimary: true };
      for (const type of ['pointerdown', 'pointerup', 'click']) f.dispatchEvent(new PointerEvent(type, at));`);
    await sleep(1500); await shot('sheet'); log('sheet', { open: await js(`return !document.getElementById('stone').hidden`), kind: await js(`return document.getElementById('stone-kind').textContent`) });
  }
} catch (e) {
  console.log(JSON.stringify({ name, error: e.message }));
  try { await shot('error'); log('at error', await state()); } catch {}
  process.exitCode = 1;
} finally {
  await wd('DELETE', s).catch(() => {});
}

// Injected into a copy of the page to walk the ladder inside Mobile Safari, where WebDriver was not available.
// It only clicks what a visitor would click and reports what the page shows. ?auto=<max degree>
const max = +new URLSearchParams(location.search).get('auto');
if (max) {
  const $ = (id) => document.getElementById(id), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const state = () => ({ folio: $('folio').textContent, title: $('title').textContent, status: $('status').textContent, legend: $('legend').textContent, held: $('held').textContent,
    count: $('count').textContent, choices: [...document.querySelectorAll('#choices .choice')].map((b) => b.textContent), scroll: document.documentElement.scrollHeight - innerHeight,
    wide: document.documentElement.scrollWidth - innerWidth, size: [innerWidth, innerHeight], webgl: !$('field').hidden,
    fits: [...document.querySelectorAll('#choices .choice, #shelf-open:not([hidden]), #free:not([hidden])')].every((e) => { const r = e.getBoundingClientRect(), box = document.querySelector('.leaf').getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1; }),
    ua: navigator.userAgent });
  const log = async (step, extra = {}) => { await fetch('/log', { method: 'POST', body: JSON.stringify({ step, ...state(), ...extra }) }).catch(() => {}); await sleep(5000); };
  const until = async (f, what, seconds = 900) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(300)) if (f()) return; throw Error('Timed out: ' + what + '. Status: ' + $('status').textContent); };
  const idle = () => document.querySelector('#choices .choice, #free:not([hidden])') && $('pause').hidden;
  const answered = () => $('legend').textContent.startsWith('Fine lines: ') || /differs|limit|Not enough|could not|Cannot|returned|incomplete|evicted|Error/i.test($('status').textContent);
  const ask = async (step, pick) => {
    $('legend').textContent = ''; const started = Date.now(); pick();
    await until(answered, step); await until(idle, step + ' idle'); await sleep(2000);
    await log(step, { seconds: Math.round((Date.now() - started) / 1000), exact: $('status').textContent === '' });
  };
  (async () => {
    try {
      await until(idle, 'first menu', 60); await sleep(1500); await log('0 first visit');
      await ask('1 first answer', () => document.querySelector('#choices .choice').click());
      for (let degree = 2; degree <= max; degree++) {
        const before = $('held').textContent; document.querySelector('#choices .raise').click();
        await until(() => $('held').textContent !== before && idle(), 'degree ' + degree); await sleep(1500); await log(degree + 'a arrived');
        if (document.querySelector('#choices .choice')) await ask(degree + 'b answer', () => document.querySelector('#choices .choice').click());
      }
      if (!$('shelf-open').hidden) { $('shelf-open').click(); await sleep(800); await log('shelf open', { listed: document.querySelectorAll('#saved-choices button').length }); $('shelf').close(); }
      if (!$('free').hidden) {
        await ask('9 free answer', () => { $('prompt').value = 'What is 2 + 3?'; $('prompt').dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#free button').click(); });
        await log('9 free text', { answer: $('answer').textContent.slice(0, 160) });
      }
      await log('done');
    } catch (e) { await log('error', { error: String(e.message || e) }); }
  })();
}

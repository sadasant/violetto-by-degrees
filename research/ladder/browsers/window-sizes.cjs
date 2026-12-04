// Every degree at many window sizes, without downloading: empty cache entries stand in for saved bundles.
// Reports any state where the page scrolls, or a choice, the list link or the question box is cut off.
// usage: node matrix.cjs <url> <outdir>
const { chromium } = require('/tmp/wk/node_modules/playwright-core');
const sizes = (process.env.SIZES ? JSON.parse(process.env.SIZES) : [[320, 568, 1], [360, 740, 1], [375, 548, 1], [375, 667, 1], [390, 664, 1], [402, 714, 1], [430, 932, 1], [844, 390, 1], [932, 430, 1], [600, 960, 1], [768, 1024, 1], [820, 1180, 1], [1024, 768, 0], [1280, 720, 0], [1280, 800, 0], [1440, 900, 0], [1920, 1080, 0], [2560, 1440, 0]]);
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let bad = 0;
  for (const [width, height, touch] of sizes) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, hasTouch: !!touch, isMobile: !!touch });
    const page = await context.newPage();
    page.on('pageerror', (e) => { bad++; console.log('pageerror', width, height, e.message); });
    await page.goto(url);
    await page.locator('#choices button, #free:not([hidden])').first().waitFor();
    for (let d = 0; d <= 8; d++) {
      await page.evaluate(async (d) => {
        const bank = await (await fetch('./bank/index.json')).json();
        const name = `violetto-degrees-v2:${new URL('.', location.href).pathname}`;
        await caches.delete(name);
        const cache = await caches.open(name);
        for (const g of bank.groups) if (g.stage < d) await cache.put(new URL(`./bank/${g.hash}.bin`, location.href).href, new Response(''));
        if (d) localStorage.setItem('violetto-quarry:last-run', 'Completed · Degree I'); else localStorage.clear();
      }, d);
      await page.reload();
      await page.locator('#choices button, #free:not([hidden])').first().waitFor();
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => {
        const leaf = document.querySelector('.leaf').getBoundingClientRect(), foot = document.querySelector('footer').getBoundingClientRect();
        const cut = [...document.querySelectorAll('#choices .choice, #shelf-open, #free, #title, #line')].filter((e) => e.getClientRects().length).filter((e) => { const b = e.getBoundingClientRect(); return b.bottom > Math.min(leaf.bottom, foot.top) + 1 || b.right > innerWidth + 1 || b.top < leaf.top - 1; }).map((e) => e.id || e.textContent.slice(0, 30));
        return { cut, scroll: document.documentElement.scrollHeight - innerHeight, wide: document.documentElement.scrollWidth - innerWidth, choices: document.querySelectorAll('#choices .choice').length,
          shown: [...document.querySelectorAll('#choices .choice')].filter((e) => e.getClientRects().length).length, room: Math.round(Math.min(leaf.bottom, foot.top) - Math.max(...[...document.querySelectorAll('#choices .choice, #shelf-open, #free')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom))) };
      });
      const ok = !r.cut.length && !r.scroll && !r.wide;
      if (!ok) bad++;
      console.log(`${ok ? 'ok ' : 'BAD'} ${width}x${height} degree ${d}: shown ${r.shown}/${r.choices}, room ${r.room}px${ok ? '' : ' ' + JSON.stringify(r)}`);
      if (!ok || process.env.SHOTS?.split(',').includes(`${width}x${height}:${d}`)) await page.screenshot({ path: `${out}/m-${width}x${height}-d${d}.png` });
    }
    await context.close();
  }
  await browser.close();
  console.log(bad ? `${bad} problems` : 'all states fit');
})().catch((e) => { console.error(e); process.exit(1); });

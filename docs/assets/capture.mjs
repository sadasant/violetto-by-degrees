// Makes the pictures and the clip in this folder from a running copy of the site, with real
// downloads from the pinned Hub revision and real inference. Nothing is staged: every frame is
// what the page drew. Needs `python3 tools/prepare.py`, the site served, Playwright, ImageMagick
// and ffmpeg.
//
//   node docs/assets/capture.mjs http://localhost:8000 [stills|clip]
//
// CHROME_BIN can name an existing Chrome. Without a GPU, pass CHROME_ARGS for software WebGL,
// such as "--use-angle=swiftshader --enable-unsafe-swiftshader".
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = new URL('classic.html#degrees', process.argv[2] || 'http://localhost:8000').href,
  only = process.argv[3],
  here = dirname(fileURLToPath(import.meta.url)),
  work = await mkdtemp(join(tmpdir(), 'quarry-capture-'));
const launch = (options) =>
  chromium.launchPersistentContext(join(work, `profile-${Math.random().toString(36).slice(2)}`), {
    executablePath: process.env.CHROME_BIN,
    args: (process.env.CHROME_ARGS || '').split(' ').filter(Boolean),
    ...options,
  });
const legend = (page, text) => page.locator('#legend').filter({ hasText: text }).waitFor({ timeout: 300000 });
// The page's own sign that it is waiting for the visitor again.
const idle = (page) =>
  page.waitForFunction(
    () => document.querySelector('#choices .choice, #free:not([hidden])') && document.getElementById('pause').hidden,
    null,
    { timeout: 900000 },
  );
// Continue brings the next degree's bundles here and opens no model.
const raise = async (page, press = 'click') => {
  await page.locator('#choices .raise')[press]();
  await page.locator('#pause').waitFor({ timeout: 15000 }).catch(() => {}); // A degree already here needs no download.
  await idle(page);
};
// The last-run record says when an answer is complete.
const answered = (page) =>
  page.waitForFunction(() => /^Completed · /.test(document.getElementById('diagnostic').textContent), null, { timeout: 600000 });
const forget = (page) => page.evaluate(() => (document.getElementById('diagnostic').textContent = ''));
const fromList = async (page, id) => {
  await page.locator('#shelf-open').click();
  const kind = page.locator('#saved-choices details', { has: page.locator(`[data-question="${id}"]`) });
  if (!(await kind.evaluate((fold) => fold.open))) await kind.locator('summary').click();
  await kind.locator(`[data-question="${id}"]`).click();
};

async function stills() {
  const context = await launch({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const page = context.pages()[0];
  // Sample the chalk at 2x before reducing to a page-width grayscale image.
  const shot = async (name, picture) => {
    const file = join(here, `${name}.png`);
    await writeFile(file, picture ?? (await page.screenshot()));
    execFileSync('magick', [file, '-resize', '1280x', '-dither', 'None', '-colors', '64', `png8:${file}`]);
  };
  await page.goto(new URL('', base).href);
  await page.locator('#question').fill('6 × 7');
  await page.locator('#search button').click();
  await page.locator('#accept').waitFor();
  await page.waitForTimeout(1500);
  await shot('explore');
  await page.locator('#menu-open').click();
  await page.locator('#mode').click();
  await page.locator('#choices button').first().waitFor();
  await page.waitForTimeout(1500);
  await shot('first-visit');
  await page.locator('#choices [data-question="d-0864"]').click();
  await answered(page);
  await idle(page);
  for (let degree = 2; degree <= 5; degree++) await raise(page);
  await forget(page);
  // "Calculate 29 multiplied by 6." Its answer is exact, so the page replays its recording once.
  await fromList(page, 'd-0813');
  await answered(page);
  await page.locator('#survey').waitFor({ timeout: 120000 });
  await page.waitForTimeout(800);
  await shot('answered');
  await page.locator('#map-open').click();
  await page.locator('[data-place="1"]').click();
  await page.waitForTimeout(3000);
  await page.locator('#survey').click();
  await legend(page, ', 3 of 6.');
  await page.waitForTimeout(500);
  await shot('recording'); // Silver bands: recorded activity before the third token.
  await page.locator('#survey').waitFor({ timeout: 120000 });
  // A wall of the Vault that is on this device.
  const field = await page.locator('#field').boundingBox(),
    status = page.locator('#stone-facts dt:text-is("Status") + dd');
  for (const [x, y] of [[0.2, 0.3], [0.12, 0.25], [0.3, 0.3], [0.08, 0.45], [0.25, 0.2]]) {
    await page.mouse.click(field.x + field.width * x, field.y + field.height * y);
    await page.locator('#stone').waitFor();
    if (!/not here/.test(await status.innerText())) break;
  }
  await page.waitForTimeout(1200);
  await shot('stone');
  await page.keyboard.press('Escape');
  // The routes open on the kind last asked: multiplication.
  await page.locator('#route-open').click();
  await page.waitForTimeout(4000);
  await shot('route');
  await page.locator('#route [data-walk="0"]').click();
  await page.locator('#map-open').click();
  await page.locator('[data-place="0"]').click();
  // The worked answer needs the whole model and is long enough to be seen being written. Keep the
  // last picture taken while the leader showed and Violetto had not stopped, before and after it.
  for (let degree = 6; degree <= 8; degree++) await raise(page);
  await forget(page);
  await fromList(page, 'outfits');
  const midAnswer = () =>
    page.evaluate(() => !document.getElementById('leader').hasAttribute('hidden') && !document.getElementById('pause').hidden);
  const over = () => page.evaluate(() => /^Completed · /.test(document.getElementById('diagnostic').textContent));
  let writing;
  while (!(await over())) {
    if (!(await midAnswer())) continue;
    const picture = await page.screenshot();
    if (await midAnswer()) writing = picture;
  }
  if (!writing) throw Error('The answer ended before a picture of it could be taken.');
  await shot('writing', writing);
  await context.close();
}

// The first visit on a phone-sized window, in real time: ask, watch the first degree arrive, read the
// answer, continue, and ask a question of another kind.
async function clip() {
  const size = { width: 420, height: 760 };
  const context = await launch({ viewport: size, deviceScaleFactor: 1, hasTouch: true, isMobile: true, recordVideo: { dir: work, size } });
  const page = context.pages()[0];
  await page.goto(base);
  await page.locator('#choices button').first().waitFor();
  await page.waitForTimeout(2500);
  await page.locator('#choices [data-question="d-0864"]').tap();
  await answered(page);
  await idle(page);
  await page.waitForTimeout(2500);
  await raise(page, 'tap');
  await page.waitForTimeout(2000);
  await forget(page);
  await page.locator('#choices .choice').first().tap();
  await answered(page);
  await page.waitForTimeout(3000);
  const video = await page.video().path();
  await context.close();
  // Eight frames a second in 32 tones, 360 pixels wide.
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf',
    'fps=8,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=32:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    join(here, 'first-question.gif')]);
}

try {
  if (only !== 'clip') await stills();
  if (only !== 'stills') await clip();
} finally {
  await rm(work, { recursive: true, force: true });
}

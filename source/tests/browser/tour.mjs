/* Every screen at three phone widths, both ways, and on a computer, in both themes, with a notch and home bar.
   Run: NODE_PATH=$(npm root -g) node source/tests/browser/tour.mjs   (pictures in $SHOTS) */
import fs from 'node:fs';
import { startSite } from '../harness.mjs';
import { chromium, LAUNCH, log, done, sleep } from './kit.mjs';
import { layout, notch, clear } from './layout.mjs';
import { everyScreen } from './screens.mjs';
const SHOTS = process.env.SHOTS || '/tmp/tdp-shots'; fs.mkdirSync(SHOTS, { recursive: true });
const site = await startSite(); await site.install(); const browser = await chromium.launch(LAUNCH);
const SIZES = [[375, 667], [393, 852], [430, 932], [667, 375], [852, 393], [932, 430], [1280, 800]];
let n = 0;
const p = await everyScreen(browser, site, async (page, name) => {
  n++;
  for (const th of ['dark', 'light']) {
    await page.evaluate(t => { document.documentElement.dataset.theme = t; }, th);
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await sleep(120);
      const land = w > h;
      await layout(page, `${name} ${w}x${h} ${th}`);
      if (w < 1000) { await notch(page, true, land); await sleep(30); await layout(page, `${name} ${w}x${h} ${th} notch`); await clear(page, `${name} ${w}x${h} ${th}`, land); await notch(page, false); }
      if (w === 393 || (w === 375 && th === 'light') || (w === 852 && th === 'dark')) await page.screenshot({ path: `${SHOTS}/${String(n).padStart(2, '0')}-${name.replace(/\W+/g, '-')}-${w}-${th}.png` });
    }
  }
  await page.setViewportSize({ width: 393, height: 852 }); await page.evaluate(() => delete document.documentElement.dataset.theme);
});
log(await p.page.evaluate(() => getComputedStyle(document.querySelector('#toast')).pointerEvents) === 'none', 'a short message never blocks a tap');
log(!p.errs.length, 'no page errors on the tour', p.errs.join(' | '));
await browser.close(); await site.close(); process.exit(done() ? 1 : 0);

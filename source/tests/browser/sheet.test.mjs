/* Pop-ups fit the screen, scroll inside, always show the ✕, and the ✕ never sends, creates or deletes anything.
   Run: NODE_PATH=$(npm root -g) node source/tests/browser/sheet.test.mjs */
import { startSite } from '../harness.mjs';
import { chromium, LAUNCH, log, done, sleep, phone } from './kit.mjs';
const site = await startSite(); await site.install(); const browser = await chromium.launch(LAUNCH);
for (const [w, h] of [[375, 667], [667, 375]]) {
  const { page, errs, ctx } = await phone(browser, site.url + '/', { context: { viewport: { width: w, height: h } } });
  const open = () => page.evaluate(() => document.querySelector('#sheet').style.display === 'flex');
  const fits = async name => {
    const r = await page.evaluate(() => { const s = document.querySelector('#sheet > div').getBoundingClientRect(), x = document.querySelector('#shX').getBoundingClientRect(), b = document.querySelector('#sheetBody'); b.scrollTop = 9999; const x2 = document.querySelector('#shX').getBoundingClientRect(); const last = b.lastElementChild.getBoundingClientRect(); return { top: s.top, bottom: s.bottom, x: x.width, moved: x.top - x2.top, lastBottom: last.bottom, vh: innerHeight }; });
    log(r.top >= 0 && r.bottom <= r.vh + 1 && r.x >= 44 && r.moved === 0 && r.lastBottom <= r.vh + 1, `${name} ${w}x${h}: fits, scrolls inside, ✕ stays`, JSON.stringify(r));
  };
  await page.tap('#newRoom'); await sleep(150); await fits('which phone'); await page.tap('#shX');
  log(!(await open()) && !!(await page.$('#newRoom')), '✕ on "which phone" joins nothing');
  await page.tap('#newRoom'); await page.mouse.click(8, 8); log(!(await open()), 'a tap outside closes it');
  await page.tap('#newRoom'); await page.tap('#rStart'); await sleep(200); await page.tap('#show'); await fits('join code'); await page.tap('#shX');
  await page.tap('[data-tab="help"]'); await page.tap('#rep'); await page.fill('#rWhat', 'words'); await fits('report');
  await page.tap('#shX'); log(!(await open()) && page.url().startsWith('http') && !(await page.textContent('#toast')).includes('email'), '✕ on report closes and sends no email');
  log(!errs.length, 'no page errors', errs.join(' | '));
  await ctx.close();
}
await browser.close(); await site.close(); process.exit(done() ? 1 : 0);

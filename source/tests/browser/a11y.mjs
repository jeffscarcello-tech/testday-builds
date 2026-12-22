/* Tap targets at least 44 x 44, every button named, text contrast 4.5:1, on every screen in both themes.
   Run: NODE_PATH=$(npm root -g) node source/tests/browser/a11y.mjs */
import { startSite } from '../harness.mjs';
import { chromium, LAUNCH, log, done, sleep } from './kit.mjs';
import { a11y } from './layout.mjs';
import { everyScreen } from './screens.mjs';
const site = await startSite(); await site.install(); const browser = await chromium.launch(LAUNCH);
await everyScreen(browser, site, async (page, name) => {
  for (const th of ['dark', 'light']) { await page.evaluate(t => { document.documentElement.dataset.theme = t; }, th); await sleep(60); const bad = await a11y(page); log(!bad.length, `${name} ${th}`, bad.slice(0, 6).join(' | ')); }
});
await browser.close(); await site.close(); process.exit(done() ? 1 : 0);

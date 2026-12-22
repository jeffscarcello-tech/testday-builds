/* Walks to every screen and pop-up and calls fn(page, name) on each. Used by tour and a11y. */
import { phone, cam, sleep } from './kit.mjs';
import { seed } from './layout.mjs';
export async function everyScreen(browser, site, fn, opts = {}) {
  const p = await phone(browser, site.url + '/', opts), page = p.page, tap = async s => { await page.tap(s); await sleep(200); };
  const x = () => tap('#shX');
  await fn(page, 'home');
  await tap('#newRoom'); await fn(page, 'which phone'); await tap('#rStart'); await sleep(400);
  await fn(page, 'room, waiting');
  await tap('#show'); await fn(page, 'join code pop-up'); await x();
  await cam(page); await fn(page, 'camera on');
  await tap('#camOff');
  await seed(page, 30); await sleep(200); await fn(page, 'thirty runs');
  await tap('[data-del="0"]'); await fn(page, 'after a delete');
  await tap('#mCheck'); await fn(page, 'check, empty');
  await page.evaluate(() => { const t = now(); for (let i = 0; i < 20; i++) { __tdp.newEvent('start', t + i * 3000, 8, 'gate'); __tdp.newEvent('finish', t + i * 3000 + 12, 8, 'gate', { [EPOCH]: [0, 3] }); } });
  await sleep(200); await fn(page, 'check, passed');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); }); await tap('#ckCopy'); await fn(page, 'copy pop-up'); await x();
  await tap('[data-tab="slow"]'); await fn(page, 'slow-mo');
  await page.evaluate(() => { slowRows.push({ cls: 'good', html: '<b>From Photos: all the frames arrived</b><br>720 frames for 3 s filmed = about 240 a second.', text: 'x' }, { cls: 'warn', html: 'Photos, keep original: could not read this file (999 MB).', text: 'y' }); render(); });
  await fn(page, 'slow-mo results');
  await tap('[data-tab="help"]'); await fn(page, 'help');
  await tap('#rep'); await fn(page, 'report pop-up'); await x();
  await tap('[data-tab="gates"]'); await page.evaluate(() => { document.querySelector('#banner').style.display = 'flex'; }); await fn(page, 'new version banner');
  return p;
}

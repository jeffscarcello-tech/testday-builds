/* A "phone" for the tests: its own browser context, its own (possibly wrong) clock and a fake camera that draws a
   runner whose chest is exactly on the line at a chosen moment. */
import './no-news.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); export const { chromium } = require('playwright');
export const LAUNCH = { args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] };
let fails = 0, checks = 0;
export const log = (ok, name, extra) => { checks++; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !extra ? '' : '\n     ' + extra)); };
export const done = () => { console.log(`\n${checks - fails}/${checks} checks passed`); return fails; };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

function fakeCamera(o) {
  window.__skew = o.skew; window.__noDirect = o.noDirect; window.__passes = [];
  if (o.fake === false) return;
  window.__fakeCam = (frame, video) => {
    const c = document.createElement('canvas'); c.width = 360; c.height = 640;
    const x = c.getContext('2d'), k = o.light === 'dim' ? 0.35 : 1, col = (r, g, b) => `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`;
    const wall = document.createElement('canvas'); wall.width = 360; wall.height = 640;
    const w = wall.getContext('2d');
    for (let j = 0; j < 640; j += 18) for (let i = 0; i < 360; i += 18) { const d = (i / 18 + j / 18) % 2 ? 14 : 0; w.fillStyle = col(168 + d, 158 + d, 140 + d); w.fillRect(i, j, 18, 18); }
    const tick = () => {
      const perf = performance.now(), at = performance.timeOrigin + perf;
      x.drawImage(wall, 0, 0);
      for (const p of window.__passes) {
        const dir = p.dir || 1, front = 180 + dir * 540 * (at - p.at) / 1000;
        x.fillStyle = col(40, 70, 180); x.fillRect(dir > 0 ? front - 32 : front, 150, 32, 260);
        x.fillStyle = col(190, 140, 110); x.fillRect(dir > 0 ? front - 26 : front + 8, 118, 18, 30);
      }
      frame(c, 360, 640, toClock(perf), o.source || 'capture');
    };
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    video.parentNode.insertBefore(c, video.nextSibling);
    const id = setInterval(tick, 1000 / (o.fps || 60));
    return { stop() { clearInterval(id); c.remove(); } };
  };
}
export async function phone(browser, url, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, opts.context || {}));
  await ctx.addInitScript(fakeCamera, { fps: opts.fps, light: opts.light, skew: opts.skew, noDirect: opts.noDirect, source: opts.source, fake: opts.fake });
  const page = await ctx.newPage(), errs = [], sent = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_INTERNET|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('websocket', ws => ws.on('framesent', f => sent.push(String(f.payload))));
  page.on('request', r => { if (r.postData()) sent.push('POST ' + r.url() + ' ' + r.postData()); });
  if (opts.route) await opts.route(page);
  await page.goto(url, { waitUntil: 'load' });
  return { ctx, page, errs, sent };
}
/* two phones joined, cameras on and ready */
export async function pair(browser, site, a = {}, b = {}) {
  const start = await phone(browser, site.url + '/', a);
  await start.page.tap('#newRoom'); await start.page.tap('#rStart');
  const code = (await start.page.textContent('#show')).replace('Code ', '').trim();
  const finish = await phone(browser, site.url + '/#j=' + code + '&r=finish', b);
  await linked(start.page); await linked(finish.page);
  await cam(start.page); await cam(finish.page);
  return { start, finish, code };
}
export const linked = page => page.waitForFunction(() => /Clocks ±/.test(document.querySelector('#link')?.textContent || ''), null, { timeout: 15000 });
export async function cam(page) { await page.tap('#camGo'); await page.waitForFunction(() => document.querySelector('#camState')?.textContent === 'Ready', null, { timeout: 8000 }); }
export const wall = page => page.evaluate(() => performance.timeOrigin + performance.now());
export const pass = (page, at, dir) => page.evaluate(([at, dir]) => { window.__passes.push({ at, dir }); }, [at, dir || 1]);
export const runs = page => page.evaluate(() => Timing.runs(__tdp.events()).map(r => ({ ms: r.ms, err: r.err, lone: r.lone || null, text: r.ms ? Timing.show(r.ms, r.err) : null })));
/* one sprint: cross the start camera, then the finish camera `secs` later */
export async function sprint(start, finish, secs) {
  const t = await wall(start.page) + 900;
  await pass(start.page, t); await pass(finish.page, t + secs * 1000);
  await sleep(900 + secs * 1000 + 1200);
  return t;
}
export async function finished(page, n) { await page.waitForFunction(n => Timing.runs(__tdp.events()).filter(r => !r.lone).length >= n, n, { timeout: 12000 }).catch(() => {}); return runs(page); }

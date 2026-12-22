/* The buttons and states the other tests do not reach: joining by typed code, leaving, camera blocked, the slow-motion
   file choosers, updates (from an older build), offline opening and the report email.
   Run: NODE_PATH=$(npm root -g) node source/tests/browser/buttons.test.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { startSite } from '../harness.mjs';
import { chromium, LAUNCH, log, done, sleep, phone, linked, cam } from './kit.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tdp-'));
const next = path.join(tmp, 'next');
execFileSync('node', [path.join(here, '..', '..', 'build.mjs')], { env: Object.assign({}, process.env, { TDP_OUT: next, TDP_BUILD: 'tdp-test-next', TDP_LABEL: '0.1next' }) });
for (const [f, fps, s] of [['slow.mov', 240, 3], ['normal.mov', 30, 3]]) execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc=size=160x90:rate=${fps}:duration=${s}`, '-pix_fmt', 'yuv420p', path.join(tmp, f)]);
const site = await startSite(); await site.install(); const browser = await chromium.launch(LAUNCH);

const a = await phone(browser, site.url + '/'), b = await phone(browser, site.url + '/');
const A = a.page, B = b.page, text = (p, s) => p.textContent(s);
await A.tap('#newRoom'); await A.tap('#rFinish'); const code = (await text(A, '#show')).replace('Code ', '');
await B.fill('#code', 'ab'); await B.tap('#join'); log(/5 letters/.test(await text(B, '#toast')), 'a short code is refused with a reason');
await B.fill('#code', code.toLowerCase()); await B.tap('#join'); await B.tap('#rStart'); await linked(A); await linked(B); log(true, 'joined by typing the code');
await B.tap('#leave'); await B.waitForSelector('#newRoom'); await A.waitForFunction(() => /Waiting/.test(document.querySelector('#link').textContent)); log(true, 'Leave: back to the start screen; the other phone says it is waiting');
/* camera on, then another tab and back: it stays on */
await cam(A); await A.tap('[data-tab="help"]'); await sleep(300); await A.tap('[data-tab="gates"]');
log(await A.isVisible('.cam canvas') && await A.isVisible('#camOff'), 'the camera stays on after looking at Help');
await A.tap('#mCheck'); await A.tap('#mRuns'); log(await A.isVisible('.cam canvas'), 'and after switching what to do');
await A.tap('#camOff'); log(await A.isVisible('#camGo') && !(await A.isVisible('.cam')), 'camera off');

/* camera blocked */
{
  const c = await phone(browser, site.url + '/', { fake: false });
  await c.page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })); });
  await c.page.tap('#newRoom'); await c.page.tap('#rStart'); await c.page.tap('#camGo'); await c.page.waitForSelector('.err');
  log(/blocked/.test(await text(c.page, '.err')) && await c.page.isVisible('#camGo'), 'blocked camera: says how to allow it');
  await c.ctx.close();
}
/* the real camera path: a browser video stream, not the test drawing */
{
  const c = await phone(browser, site.url + '/', { fake: false });
  await c.page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { const k = document.createElement('canvas'); k.width = 720; k.height = 1280; const x = k.getContext('2d'); let t0 = 0; window.__go = () => { t0 = performance.now(); };
    setInterval(() => { x.fillStyle = '#a89c88'; x.fillRect(0, 0, 720, 1280); if (t0) { const front = (performance.now() - t0) * 1.1; x.fillStyle = '#284698'; x.fillRect(front - 64, 300, 64, 520); } x.fillStyle = '#999'; x.fillRect(0, performance.now() % 7, 2, 2); }, 16); return k.captureStream(60); }; });
  await c.page.tap('#newRoom'); await c.page.tap('#rStart'); await cam(c.page);
  await sleep(600); await c.page.evaluate(() => window.__go());
  await c.page.waitForFunction(() => Object.keys(__tdp.log).length === 1, null, { timeout: 5000 }).then(() => log(true, 'a real video stream: the crossing is seen once'), () => log(false, 'a real video stream: the crossing is seen'));
  log(/frames a second/.test(await text(c.page, '#camInfo')), 'camera details shown: ' + await text(c.page, '#camInfo'));
  log(!c.errs.length, 'no errors with a real stream', c.errs.join('|'));
  await c.ctx.close();
}

/* slow-motion choosers */
await B.tap('[data-tab="slow"]');
await B.setInputFiles('#pick1', path.join(tmp, 'slow.mov')); await B.waitForFunction(() => /all the frames/.test(document.querySelector('#slowOut').textContent));
await B.setInputFiles('#pick2', path.join(tmp, 'normal.mov')); await B.waitForFunction(() => /frames are missing/.test(document.querySelector('#slowOut').textContent));
fs.writeFileSync(path.join(tmp, 'junk.mov'), 'not a video'); await B.setInputFiles('#pick3', path.join(tmp, 'junk.mov')); await B.waitForFunction(() => /could not read/.test(document.querySelector('#slowOut').textContent));
log(/about 240 a second/.test(await text(B, '#slowOut')), 'slow-motion results: 240 found, 30 flagged, junk refused');
await B.evaluate(() => { window.__clip = ''; navigator.clipboard.writeText = t => { window.__clip = t; return Promise.resolve(); }; }); await B.tap('#slowCopy'); await sleep(100);
log(/720 frames/.test(await B.evaluate(() => window.__clip)) && /Copied/.test(await text(B, '#toast')), 'Copy results');
log((await B.getAttribute('#pick2', 'multiple')) !== null && (await B.getAttribute('#pick1', 'multiple')) === null, 'the second chooser asks for the original file');

/* report a problem */
await B.tap('[data-tab="help"]'); await B.tap('#rep'); await B.tap('#rNo'); log(await B.evaluate(() => document.querySelector('#sheet').style.display) === 'none', 'report: Cancel');
const url = await B.evaluate(() => __tdp.reportUrl('line one\nline two', 'x'));
const body = decodeURIComponent(url.split('&body=')[1]);
log(url.startsWith('mailto:support@shotpulse.app?subject=TestDayPulse%20problem%20(') && body.includes('1) What happened: line one / line two') && body.includes('2) What I expected: x') && body.includes('• Build: tdp-') && !/[^\r]\n/.test(body), 'report email: address, subject and body');
await B.tap('#rep'); await B.tap('#rGo'); await sleep(1400); log(/write to support@shotpulse.app/.test(await text(B, '#toast')), 'Open email shows the address if no mail app opens');

/* updates, from the older build that is open now */
await B.tap('#upd'); await sleep(500); log(/latest version/.test(await text(B, '#toast')), 'Check for updates: already newest');
await B.context().setOffline(true); await B.tap('#upd'); await sleep(200); log(/needs a connection/.test(await text(B, '#toast')), 'Check for updates with no signal');
await B.reload({ waitUntil: 'load' }); log(!!(await B.$('#main .logo')), 'the app opens with no signal');
await B.context().setOffline(false);
await site.install(next); await sleep(16000);   // the site keeps the old copy for up to 15 s
await B.tap('[data-tab="help"]'); await B.tap('#upd');
await B.waitForFunction(() => window.__tdp && __tdp.APP.build === 'tdp-test-next', null, { timeout: 20000 }).then(() => log(true, 'Check for updates moves to the new build'), () => log(false, 'update to the new build'));
await A.reload({ waitUntil: 'load' }); await sleep(3500);
if (await A.isVisible('#banner')) await A.tap('#bGo');
await A.waitForFunction(() => window.__tdp && __tdp.APP.build === 'tdp-test-next', null, { timeout: 20000 }).then(() => log(true, 'the other phone updates too (banner, Update now)'), () => log(false, 'banner update'));
log(!a.errs.length && !b.errs.length, 'no page errors', [...a.errs, ...b.errs].join(' | '));
await browser.close(); await site.close(); process.exit(done() ? 1 : 0);

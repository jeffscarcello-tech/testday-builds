/* Two separate phones end to end: known crossing times at 30 and 60 frames a second in bright and dim light, wrong
   clocks, slow and dropped links, a phone reloading mid-run, fixing runs, the side-by-side check and privacy.
   Run: NODE_PATH=$(npm root -g) node source/tests/browser/flows.mjs */
import { startSite } from '../harness.mjs';
import { chromium, LAUNCH, log, done, sleep, phone, pair, linked, cam, wall, pass, runs, sprint, finished } from './kit.mjs';
const site = await startSite(); await site.install();
const browser = await chromium.launch(LAUNCH);
const allErrs = [];
const close = async (...p) => { for (const x of p) { allErrs.push(...x.errs); await x.ctx.close(); } };
const SKEW_A = { off: 5e6, ppm: 60 }, SKEW_B = { off: -3e5, ppm: -40 };
const judge = (r, secs, name) => {
  const ok = r && !r.lone && Math.abs(r.ms - secs * 1000) <= r.err + 3;
  log(ok, `${name}: true ${secs.toFixed(3)} s, got ${r && r.ms ? (r.ms / 1000).toFixed(3) + ' ± ' + (r.err / 1000).toFixed(3) + ', off ' + (r.ms - secs * 1000).toFixed(1) + ' ms' : JSON.stringify(r)}`);
};

for (const fps of [30, 60]) for (const light of ['bright', 'dim']) for (const noDirect of [false, true]) {
  const a = { fps, light, noDirect, skew: SKEW_A }, b = { fps, light, noDirect, skew: SKEW_B };
  const { start, finish } = await pair(browser, site, a, b);
  await sprint(start, finish, 2.347);
  const rf = await finished(finish.page, 1), rs = await finished(start.page, 1);
  const name = `${fps} fps, ${light}, ${noDirect ? 'through server' : 'link open'} (${/Phone to phone/.test(await finish.page.textContent('#link')) ? 'direct' : 'server'})`;
  judge(rf[0], 2.347, name);
  log(JSON.stringify(rf[0]?.text) === JSON.stringify(rs[0]?.text), name + ': both phones show the same time', JSON.stringify([rf[0], rs[0]]));
  await close(start, finish);
}

/* slow link: 180 ms one way and 20 ms back through the server, the worst case for clock matching */
{
  const slow = async page => page.routeWebSocket(/\/api\/room\//, ws => {
    const s = ws.connectToServer();
    ws.onMessage(m => setTimeout(() => s.send(m), 180)); s.onMessage(m => setTimeout(() => ws.send(m), 20));
  });
  const { start, finish } = await pair(browser, site, { noDirect: true, skew: SKEW_A }, { noDirect: true, skew: SKEW_B, route: slow });
  await sprint(start, finish, 1.8);
  const r = (await finished(finish.page, 1))[0];
  judge(r, 1.8, 'slow one-sided link');
  log(r && r.text.time.split('.')[1].length === 1, 'slow link shows only one decimal', JSON.stringify(r?.text));
  await close(start, finish);
}

/* dropped link: the finish phone loses the server mid-run and gets it back */
{
  let cut = false, live = null;
  const flaky = async page => page.routeWebSocket(/\/api\/room\//, ws => {
    if (cut) return ws.close({ code: 1011 });
    live = ws; ws.connectToServer();
  });
  const { start, finish } = await pair(browser, site, { noDirect: true, skew: SKEW_A }, { noDirect: true, skew: SKEW_B, route: flaky });
  const t = await wall(start.page) + 900;
  await pass(start.page, t); await pass(finish.page, t + 3000);
  await sleep(1500); cut = true; await live.close({ code: 1011 });
  await finish.page.waitForFunction(() => /reconnecting/.test(document.querySelector('#link').textContent), null, { timeout: 5000 }).then(() => log(true, 'dropped link is shown'), () => log(false, 'dropped link is shown'));
  await sleep(3500);
  log((await runs(start.page))[0]?.lone === 'start', 'while dropped, the start phone shows the run as still open');
  cut = false;
  judge((await finished(finish.page, 1))[0], 3.0, 'finish seen while disconnected (timed on the phone)');
  judge((await finished(start.page, 1))[0], 3.0, 'and it reaches the start phone after reconnecting');
  await close(start, finish);
}

/* reload mid-run, each phone in turn */
for (const who of ['finish', 'start']) {
  const p = await pair(browser, site, { skew: SKEW_A }, { skew: SKEW_B });
  const t = await wall(p.start.page) + 900;
  await pass(p.start.page, t); await sleep(1700);
  await p[who].page.reload(); await linked(p[who].page); await cam(p[who].page);
  const at = Math.max(await wall(p.finish.page) + 900, t + 2500);
  await pass(p.finish.page, at);
  await sleep(at - await wall(p.finish.page) + 1000);
  judge((await finished(p.finish.page, 1))[0], (at - t) / 1000, `${who} phone reloaded mid-run`);
  judge((await finished(p.start.page, 1))[0], (at - t) / 1000, `${who} reload: start phone agrees`);
  await close(p.start, p.finish);
}

/* fixing things, then the side-by-side check */
{
  /* everything through the server here, so the test can see every message a phone sends */
  const { start, finish, code } = await pair(browser, site, { skew: SKEW_A, noDirect: true }, { skew: SKEW_B, noDirect: true });
  const s = start.page, f = finish.page;
  /* false start: delete it, on either phone, and put it back */
  await pass(s, await wall(s) + 500); await f.waitForSelector('[data-del]');
  await f.tap('[data-del="0"]'); await s.waitForFunction(() => !document.querySelector('[data-del]'));
  log((await runs(s)).length === 0 && (await runs(f)).length === 0, 'a false start deleted on one phone goes from both');
  await f.tap('#undo'); await s.waitForSelector('[data-del]');
  log((await runs(s))[0]?.lone === 'start', 'put back returns it on both');
  /* missed finish: finish by tap, on each phone */
  await sleep(700); await f.tap('[data-tap="0"]'); await sleep(500);
  let r = (await runs(s))[0]; log(r && !r.lone && r.err >= 150 && r.text.time.split('.')[1].length === 1, 'finish by tap on the finish phone: a time with one decimal', JSON.stringify(r));
  log(/finger tap/.test(await s.textContent('#runs')), 'a tapped time says so');
  await f.tap('[data-del="0"]'); await sleep(2000);
  await pass(s, await wall(s) + 500); await s.waitForSelector('[data-tap]'); await sleep(800); await s.tap('[data-tap="0"]'); await sleep(500);
  r = (await runs(f))[0]; log(r && !r.lone, 'finish by tap on the start phone works too', JSON.stringify(r));
  await s.tap('[data-del="0"]'); await sleep(1500);
  /* two runners close together: both timed, first out is first in */
  const t = await wall(s) + 900;
  await pass(s, t); await pass(s, t + 2000); await pass(f, t + 3000); await pass(f, t + 5200);
  await sleep(7500);
  const two = (await finished(f, 2)).filter(x => !x.lone);
  log(two.length === 2 && Math.abs(two[1].ms - 3000) < 60 && Math.abs(two[0].ms - 3200) < 60, 'two runners on the course: 3.0 s and 3.2 s', JSON.stringify(two.map(x => x.ms)));
  /* side by side: 20 passes seen by both at the same moment */
  await s.tap('#mCheck'); await f.waitForFunction(() => document.querySelector('#mCheck').getAttribute('aria-pressed') === 'true');
  log(true, 'choosing the check on one phone switches the other');
  await s.waitForTimeout(1800);
  let base = await wall(s) + 800;
  for (let i = 0; i < 21; i++) { const at = base + i * 2100 + (i % 7) * 3; await pass(s, at, i % 2 ? -1 : 1); await pass(f, at, i % 2 ? -1 : 1); }
  await sleep(21 * 2100 + 1500);
  const c = await f.evaluate(() => Timing.check(__tdp.events()));
  log(c.n >= 20 && c.p95 < 15 && c.pass === true, `check: ${c.n} passes, typical ${c.median?.toFixed(1)} ms, 95% within ${c.p95?.toFixed(1)} ms`);
  log(/Pass: 95%/.test(await s.textContent('#runs')), 'both phones give the verdict');
  await f.tap('#ckDrop'); await sleep(300);
  log((await f.evaluate(() => Timing.check(__tdp.events()).n)) === c.n - 1, 'delete last pass');
  log((await f.evaluate(() => __tdp.checkText())).includes('Passes: ' + (c.n - 1)), 'the copied result has the numbers');
  /* a third phone taking a spot replaces the old one */
  const third = await phone(browser, site.url + '/#j=' + code + '&r=finish');
  await f.waitForSelector('#newRoom', { timeout: 8000 }).then(() => log(true, 'a new phone takes the finish spot; the old one is told and leaves'), () => log(false, 'replaced phone leaves'));
  /* privacy: only small messages of numbers ever leave a phone */
  const sent = [...start.sent, ...finish.sent];
  log(sent.length > 100 && sent.every(m => !/data:|base64|blob:|POST/.test(m)) && Math.max(...sent.map(m => m.length)) < 30000, `no video or pictures sent: ${sent.length} messages, largest ${Math.max(...sent.map(m => m.length))} characters`);
  await close(start, finish, third);
}
log(!allErrs.length, 'no page errors', allErrs.slice(0, 4).join(' | '));
await browser.close(); await site.close();
process.exit(done() ? 1 : 0);

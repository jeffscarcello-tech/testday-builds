/* Known-answer tests for the pure parts. Run: node source/tests/unit.test.mjs */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { execFileSync } from 'node:child_process'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { scene } from './scene.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = vm.createContext({ console, DataView, Uint8Array, Uint8ClampedArray, Float32Array, Map, Set, Math });
vm.runInContext(['sync', 'detect', 'timing', 'jump', 'mov'].map(f => fs.readFileSync(path.join(here, '..', 'js', f + '.js'), 'utf8')).join('\n') + '\nthis.M={Sync,Detect,Timing,Jump,Mov}', ctx);
const { Sync, Detect, Timing, Jump, Mov } = ctx.M;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b} ±${tol}`);

/* jump */
near(Jump.height(0.50) * 100, 30.7, 0.05, '0.50 s');
near(Jump.height(0.60) * 100, 44.1, 0.05, '0.60 s');

/* clock sync: other clock is 123456.7 ahead and runs 40 ppm fast, with uneven delays */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const truth = t => 123456.7 + 40e-6 * t;
const samples = [];
for (let k = 0; k < 500; k++) {
  const t0 = k * 250, up = 3 + rnd() * rnd() * 120, down = 3 + rnd() * rnd() * 120;
  const t1 = t0 + up + truth(t0 + up), t2 = t1 + 1, t3 = t0 + up + 1 + down;
  samples.push(Sync.sample(t0, t1, t2, t3));
}
const est = Sync.estimate(samples, 125000);
near(est.off, truth(125000), 5, 'offset');
ok(Math.abs(est.off - truth(125000)) <= est.err, 'true offset inside the stated error');
ok(est.err < 12, 'error is small on a good link: ' + est.err);
const slow = []; for (let k = 0; k < 40; k++) { const t0 = k * 100, up = 180 + rnd() * 50, down = 20 + rnd() * 30; slow.push(Sync.sample(t0, t0 + up + 5000, t0 + up + 5000, t0 + up + down)); }
const es = Sync.estimate(slow, 4000);
ok(Math.abs(es.off - 5000) <= es.err, 'one-sided slow link still inside the stated error: ' + (es.off - 5000) + ' / ' + es.err);
ok(Sync.estimate([], 0) === null, 'no samples');

/* detector: drawn frames with an exact crossing time */
function run(o) {
  const s = scene(o), det = Detect.create(s.bandW, s.h), thumb0 = s.thumb(0);
  const hits = [];
  for (let k = 0; ; k++) {
    const t = o.phase * (1000 / o.fps) + k * 1000 / o.fps;
    if (t > o.cross + 1500) break;
    const g = Detect.gain(thumb0, s.thumb(t));
    const r = det.push(s.band(t), t, g);
    if (r) hits.push(r);
  }
  return hits;
}
const rows = [];
for (const fps of [30, 60]) for (const light of ['bright', 'dim']) for (const dir of [1, -1]) for (const speed of [2, 6, 9]) {
  const errs = [];
  for (let p = 0; p < 6; p++) {
    const o = { fps, light, dir, speed, cross: 1500 + p * 13.7, phase: (p * 0.173) % 1 };
    const h = run(o);
    ok(h.length === 1, `one crossing ${fps}fps ${light} dir ${dir} ${speed}m/s phase ${p}: got ${h.length}`);
    if (h.length) { const e = h[0].t - o.cross; errs.push(Math.abs(e)); ok(Math.abs(e) <= h[0].err + 4, `inside stated error ${fps} ${light} ${dir} ${speed} p${p}: off ${e.toFixed(1)} stated ${h[0].err.toFixed(1)}`); }
  }
  rows.push(`${fps}fps ${light} ${dir > 0 ? '→' : '←'} ${speed}m/s: worst ${Math.max(...errs).toFixed(1)} ms`);
}
console.log(rows.join('\n'));
const base = { fps: 60, light: 'bright', dir: 1, speed: 6, cross: 1500, phase: 0.3 };
for (const [name, extra, want] of [
  ['arm only', { only: 'arm' }, 0], ['leg only', { only: 'legs' }, 0], ['ball', { only: 'ball' }, 0],
  ['shadow only', { only: 'shadow' }, 0], ['lights dim 30% with nobody there', { only: 'none', ramp: -0.3 }, 0],
  ['lights jump 60% at once', { only: 'none', step: 0.6 }, 0], ['camera noise only', { only: 'none', noise: 10 }, 0],
  ['walker behind (small)', { only: 'far' }, 0], ['runner with arm out in front', { arm: true }, 1],
  ['runner with shadow ahead', { shadow: true }, 1], ['lights drift during the run', { ramp: -0.25 }, 1],
  ['grey shirt, noisy', { shirt: [120, 118, 122], noise: 6 }, 1]]) {
  const h = run(Object.assign({}, base, extra));
  ok(h.length === want, `${name}: ${h.length} crossings, wanted ${want}`);
  if (want && h.length) near(h[0].t, base.cross, h[0].err + 6, name + ' time');
}

/* errors and decimals */
ok(JSON.stringify(Timing.show(3456.7, 21)) === '{"time":"3.46","err":"0.03"}', '2 decimals ' + JSON.stringify(Timing.show(3456.7, 21)));
ok(JSON.stringify(Timing.show(3456.7, 20)) === '{"time":"3.46","err":"0.02"}', 'round 20ms');
ok(JSON.stringify(Timing.show(3456.7, 31)) === '{"time":"3.5","err":"0.1"}', '1 decimal ' + JSON.stringify(Timing.show(3456.7, 31)));
ok(JSON.stringify(Timing.show(3456.7, 2)) === '{"time":"3.46","err":"0.01"}', 'never ±0');
const ev = (id, kind, t, extra) => Object.assign({ id, kind, t, at: t, ep: kind === 'start' ? 'S' : 'F', err: 8, src: 'gate' }, extra);
const th = { S: [1000, 4] };
let r = Timing.runs([ev('a', 'start', 5000), ev('b', 'finish', 7500, { th })]);
ok(r.length === 1 && r[0].ms === 3500 && !r[0].lone, 'run time uses the clock difference'); near(r[0].err, Math.hypot(8, 8) + 4, 0.01, 'run error');
r = Timing.runs([ev('a', 'start', 5000), ev('b', 'finish', 7500, { th }), ev('c', 'start', 9000)]);
ok(r.length === 2 && r[0].lone === 'start', 'missed finish is shown');
r = Timing.runs([ev('a', 'start', 5000, { del: true }), ev('b', 'start', 6000), ev('f', 'finish', 9000, { th })]);
ok(r.length === 1 && r[0].s.id === 'b', 'deleted false start is skipped');
r = Timing.runs([ev('a', 'start', 5000), ev('b', 'start', 6000), ev('f', 'finish', 9000, { th }), ev('g', 'finish', 9800, { th })]);
ok(r.length === 2 && r.every(x => !x.lone) && r.find(x => x.s.id === 'a').f.id === 'f', 'two at once: first out, first in');
ok(Timing.merge({ id: 'a', del: true }, { id: 'a' }).del === true && Timing.merge({ id: 'a' }, { id: 'a', del: true }).del === true, 'delete wins');
const c = []; for (let i = 0; i < 20; i++) { c.push(ev('s' + i, 'start', i * 3000, { chk: true })); c.push(ev('f' + i, 'finish', i * 3000 - 1000 + (i % 2 ? 20 : -20), { th, chk: true })); }
let chk = Timing.check(c); ok(chk.n === 20 && chk.p95 === 20 && chk.pass === true, 'check passes ' + JSON.stringify([chk.n, chk.p95, chk.pass]));
chk = Timing.check(c.map(e => e.kind === 'finish' ? Object.assign({}, e, { t: e.t + 80 }) : e)); ok(chk.pass === false, 'check fails when 80 ms out');

ok(Timing.merge({ id: 'a', del: false, v: 2 }, { id: 'a', del: true, v: 1 }).del === false, 'put back wins when newer');
ok(Timing.runs(c).length === 0, 'check passes are not runs');

/* video reader on real files made by ffmpeg, one with its index at the end like a phone's */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mov-'));
const blob = p => { const b = fs.readFileSync(p); return new Blob([b]); };
for (const [name, fps, secs, args] of [['a.mov', 240, 2, []], ['b.mp4', 60, 3, ['-movflags', '+faststart']], ['c.mov', 30, 2, []]]) {
  const p = path.join(tmp, name);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc=size=160x90:rate=${fps}:duration=${secs}`, '-pix_fmt', 'yuv420p', ...args, p]);
  const i = await Mov.info(blob(p));
  ok(i && i.frames === fps * secs, `${name} frames ${i && i.frames}`); near(i.fps, fps, 0.5, name + ' fps');
  ok(Mov.verdict(i, secs).rate === fps, name + ' verdict ' + Mov.verdict(i, secs).rate);
}
/* a slow-motion export: all 240 frames a second kept, but played at 30 */
const sp = path.join(tmp, 'slow.mov');
execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=240:duration=2', '-vf', 'setpts=8*PTS', '-r', '30', '-pix_fmt', 'yuv420p', sp]);
const si = await Mov.info(blob(sp));
ok(si.frames === 480 && Mov.verdict(si, 2).rate === 240 && Mov.verdict(si, 2).full, 'stretched slow-mo still counts as 240: ' + JSON.stringify(si));
ok(await Mov.info(new Blob([new Uint8Array(100)])) === null, 'junk file');
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);

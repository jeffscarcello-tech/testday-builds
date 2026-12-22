/* Finds the moment a runner's body crosses the line, looking only at a band of the picture around it.
   Pure: it is handed pixels and a time, so the tests can drive it with drawn frames whose crossing time is known.
   A column of the band counts as "body" only when a tall unbroken piece of it has changed: an arm, a foot or a ball is
   too short. Plain darkening with the same colour is treated as a shadow. */
const Detect = (() => {
  const MIN_RUN = 0.45;        // part of the aim zone's height that must change in one column
  const LEARN = 15;            // frames used to learn the empty background
  const GAP = 3;               // rows of no change allowed inside a body
  const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  /* how much brighter the whole picture is now than the background (clouds, gym lights), from a small copy of it */
  function gain(bgThumb, thumb) {
    const r = [];
    for (let i = 0; i < thumb.length; i += 4 * 3) { const b = lum(bgThumb, i); if (b > 12) r.push(lum(thumb, i) / b); }
    if (r.length < 20) return 1;
    r.sort((a, b) => a - b);
    return Math.max(0.4, Math.min(2.5, r[r.length >> 1]));
  }

  function create(w, h, opt) {
    const line = (opt && opt.line) || w / 2;                 // the line, in pixels from the band's left edge
    const minW = Math.max(3, Math.round(w * 0.03));          // narrower than this is noise or a pole
    const n = w * h;
    let bg = null, prev = null, learned = 0, noise = 3, state = 'learning', track = null, tPrev = null, clearFor = 0, blockedAt = 0;
    const fg = new Uint8Array(n);

    function reset() { bg = null; prev = null; learned = 0; state = 'learning'; track = null; }

    function columns(px, g) {
      const thr = Math.max(14, Math.min(40, noise * 5 + 8));
      const occ = new Uint8Array(w);
      for (let x = 0; x < w; x++) {
        let run = 0, best = 0, gap = 0;
        for (let y = 0; y < h; y++) {
          const p = y * w + x, i = p * 4;
          const yc = lum(px, i) / g, yb = bg[p * 3];
          const sc = px[i] + px[i + 1] + px[i + 2] + 1;
          const chroma = Math.abs(px[i] / sc - bg[p * 3 + 1]) + Math.abs(px[i + 1] / sc - bg[p * 3 + 2]);
          const shadow = yc < yb && yc > yb * 0.55 && chroma < 0.035;
          const on = !shadow && (Math.abs(yc - yb) > thr || (chroma > 0.09 && Math.max(yc, yb) > 40));
          fg[p] = on ? 1 : 0;
          if (on) { run += 1 + (run ? gap : 0); gap = 0; if (run > best) best = run; }
          else if (run && ++gap > GAP) { run = 0; gap = 0; }
        }
        occ[x] = best >= h * MIN_RUN ? 1 : 0;
      }
      return occ;
    }

    /* runs of body columns at least minW wide (single missing columns are bridged) */
    function blobs(occ) {
      const out = [];
      let a = -1, last = -1;
      for (let x = 0; x <= w; x++) {
        if (x < w && occ[x]) { if (a < 0) a = x; last = x; }
        else if (a >= 0 && (x === w || x - last > 1)) { if (last - a + 1 >= minW) out.push([a, last]); a = -1; }
      }
      return out;
    }

    function learn(px, g, mix) {
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        const s = px[i] + px[i + 1] + px[i + 2] + 1;
        bg[p * 3] += (lum(px, i) / g - bg[p * 3]) * mix;
        bg[p * 3 + 1] += (px[i] / s - bg[p * 3 + 1]) * mix;
        bg[p * 3 + 2] += (px[i + 1] / s - bg[p * 3 + 2]) * mix;
      }
    }

    /* straight line through (time, leading edge) gives the moment the edge was on the line */
    function solve(tr) {
      const pts = tr.pts.slice(-4);
      const lo = tr.before, hi = tr.after;                // the crossing is certainly between these two frames
      let t = null, fitted = 0;
      if (pts.length >= 2) {
        const mt = pts.reduce((a, p) => a + p.t, 0) / pts.length, mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
        let num = 0, den = 0;
        for (const p of pts) { num += (p.t - mt) * (p.x - mx); den += (p.t - mt) * (p.t - mt); }
        const v = den > 0 ? num / den : 0;                // pixels per ms in the travel direction
        if (v > 0.02) { t = mt + (line - mx) / v; fitted = pts.length; }
      }
      const inside = t !== null && t >= lo - 1 && t <= hi + 1;
      const dt = hi - lo;
      if (t === null) t = (lo + hi) / 2;
      t = Math.max(lo, Math.min(hi, t));
      const err = inside && fitted >= 3 ? dt * 0.3 : inside && fitted === 2 ? dt * 0.4 : Math.max(dt / 2, 1);
      return { t, err, frames: fitted };
    }

    /* px: RGBA pixels of the band (w x h); t: the frame's time in ms; g: whole-picture brightness gain */
    function push(px, t, g) {
      g = g || 1;
      const before = tPrev; tPrev = t;
      if (state === 'learning') {
        if (!bg) { bg = new Float32Array(n * 3); learn(px, 1, 1); learned = 1; }
        else {
          let d = 0; for (let i = 0; i < n * 4; i += 16) d += Math.abs(px[i + 1] - prev[i + 1]);
          d /= n / 4; noise = noise * 0.8 + Math.min(12, d) * 0.2;
          learn(px, 1, 1 / ++learned);
        }
        prev = Uint8ClampedArray.from(px);
        if (learned >= LEARN) state = 'ready';
        return null;
      }
      const occ = columns(px, g), bl = blobs(occ);
      let count = 0; for (let x = 0; x < w; x++) count += occ[x];

      if (state === 'blocked') {                          // wait until the line is clear again
        if (!bl.length) { if (++clearFor >= 3) state = 'ready'; }
        else { clearFor = 0; if (t - blockedAt > 4000) reset(); }
        return null;
      }
      if (state === 'ready') {
        if (!bl.length) { if (!count) learn(px, g, 0.05); return null; }
        if (count > w * 0.9) { reset(); return null; }    // everything changed at once: lights or a bumped tripod
        const left = bl[0][0] <= 1, right = bl[bl.length - 1][1] >= w - 2;
        const mid = (bl[0][0] + bl[bl.length - 1][1]) / 2;
        const dir = left && !right ? 1 : right && !left ? -1 : mid < line ? 1 : -1;
        track = { dir, pts: [], before: before === null ? t : before, after: null, start: t, odd: !left && !right, two: false, wide: 0 };
        state = 'tracking';
      }
      /* tracking */
      if (!bl.length) {                                   // gone: passed right through, or went back the way it came
        const done = track.after !== null && track.wide >= minW * 2 ? finish(track) : null;
        state = 'ready'; track = null; return done;
      }
      const tr = track, d = tr.dir;
      const lead = d > 0 ? bl[bl.length - 1] : bl[0];
      const edge = d > 0 ? lead[1] + 1 : lead[0];          // pixel boundary at the front of the body
      const x = d > 0 ? edge : 2 * line - edge;            // flipped so travel is always towards bigger x
      const saturated = d > 0 ? lead[1] >= w - 1 : lead[0] <= 0;
      if (bl.length > 1) tr.two = true;
      tr.wide = Math.max(tr.wide, lead[1] - lead[0] + 1);
      if (tr.after === null) {
        if (x >= line) { tr.after = t; if (!saturated) tr.pts.push({ t, x }); }
        else { tr.before = t; tr.pts.push({ t, x }); if (t - tr.start > 1500) { state = 'blocked'; blockedAt = t; clearFor = 0; } return null; }
      } else if (!saturated) tr.pts.push({ t, x });
      /* wait for one frame past the line, so the fit can use it, and for the body to prove wide enough */
      const wideEnough = tr.wide >= minW * 2;
      if (t === tr.after && !saturated && tr.pts.length < 3) return null;
      if (!wideEnough && t - tr.after < 150) return null;
      state = 'blocked'; blockedAt = t; clearFor = 0; track = null;
      return wideEnough ? finish(tr) : null;
    }
    function finish(tr) {
      const r = solve(tr);
      r.flags = [];
      if (tr.two) r.flags.push('two');
      if (tr.odd) r.flags.push('odd');
      return r;
    }
    return { push, reset, get state() { return state; } };
  }
  return { create, gain };
})();

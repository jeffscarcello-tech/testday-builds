/* Turning two phones' events into runs, with the likely error, and never more decimals than we can back up. */
const Timing = (() => {
  const TAP_ERR = 150;       // a finger tap: about 0.15 s
  const ARRIVAL_ERR = 30;    // camera gives no capture time, so its delay is unknown
  const CAPTURE_ERR = 4;     // camera's own capture time (rolling shutter and exposure)

  /* error of one crossing from the frame estimate plus where its time came from */
  const gateErr = (frameErr, source) => Math.hypot(frameErr, source === 'capture' ? CAPTURE_ERR : ARRIVAL_ERR);

  /* seconds as text, with the error. Two decimals only when the error is 0.03 s or less. */
  function show(ms, errMs) {
    const e = Math.max(0.01, Math.ceil(errMs / 10 - 1e-9) / 100);
    if (e <= 0.03) return { time: (ms / 1000).toFixed(2), err: e.toFixed(2) };
    return { time: (ms / 1000).toFixed(1), err: (Math.ceil(errMs / 100 - 1e-9) / 10).toFixed(1) };
  }

  /* two copies of the same event: a delete always wins, and clock fits add up */
  function merge(a, b) {
    if (!a) return b;
    const o = Object.assign({}, a, b);
    /* delete and put back carry a version number; the newer choice wins, a tie stays deleted */
    const av = a.v || 0, bv = b.v || 0;
    o.del = av > bv ? !!a.del : bv > av ? !!b.del : !!(a.del || b.del);
    o.v = Math.max(av, bv);
    if (a.th || b.th) o.th = Object.assign({}, b.th, a.th);   // the first fit made for an event is kept
    return o;
  }

  /* events: {id, kind:'start'|'finish', t, ep, err, src:'gate'|'tap', th:{startEp:[offset,err]}, del}
     th on a finish says how far that start phone's clock was ahead of the finish phone's. */
  function runs(events) {
    const live = events.filter(e => !e.del && !e.chk);
    const starts = live.filter(e => e.kind === 'start').sort((a, b) => (a.ep === b.ep ? a.t - b.t : a.at - b.at));
    const fins = live.filter(e => e.kind === 'finish').sort((a, b) => a.at - b.at);
    const used = new Set(), out = [];
    for (const f of fins) {
      let hit = null;
      for (const s of starts) {
        if (used.has(s.id)) continue;
        const fit = f.th && f.th[s.ep];
        if (!fit) continue;
        const ms = f.t + fit[0] - s.t;
        if (ms < 500 || ms > 600000) continue;
        hit = { s, f, ms, err: Math.hypot(s.err, f.err) + fit[1] };
        break;                                             // the runner who started first finishes first
      }
      if (hit) { used.add(hit.s.id); out.push(Object.assign({ id: hit.s.id + '+' + f.id, at: f.at }, hit)); }
      else out.push({ id: f.id, at: f.at, f, lone: 'finish' });
    }
    for (const s of starts) if (!used.has(s.id)) out.push({ id: s.id, at: s.at, s, lone: 'start' });
    return out.sort((a, b) => b.at - a.at);
  }

  /* side-by-side check: both phones watched the same pass, so the true difference is zero */
  function check(events) {
    const live = events.filter(e => !e.del && e.chk && e.src === 'gate');
    const starts = live.filter(e => e.kind === 'start'), used = new Set(), diffs = [];
    for (const f of live.filter(e => e.kind === 'finish').sort((a, b) => a.at - b.at)) {
      let best = null;
      for (const s of starts) {
        const fit = f.th && f.th[s.ep];
        if (!fit || used.has(s.id)) continue;
        const d = f.t + fit[0] - s.t;
        if (Math.abs(d) < 700 && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, s };
      }
      if (best) { used.add(best.s.id); diffs.push({ d: best.d, at: f.at, ids: [best.s.id, f.id] }); }
    }
    const abs = diffs.map(x => Math.abs(x.d)).sort((a, b) => a - b), n = abs.length;
    const pc = p => (n ? abs[Math.min(n - 1, Math.ceil(p * n) - 1)] : null);
    const mean = n ? diffs.reduce((a, x) => a + x.d, 0) / n : null;
    const within = n ? abs.filter(a => a <= 50).length / n : null;
    return { n, diffs: diffs.reverse(), median: pc(0.5), p95: pc(0.95), mean, within, pass: n >= 20 ? within >= 0.95 : null };
  }
  return { gateErr, show, merge, runs, check, TAP_ERR };
})();

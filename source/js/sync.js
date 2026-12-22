/* Clock sync between two phones. All times are milliseconds on each phone's own steady clock.
   A sample: we send at t0, the other phone receives at t1 and replies at t2 (its clock), we receive at t3.
   offset = how far the other clock is ahead of ours. Its worst possible error is half the round trip. */
const Sync = (() => {
  const WINDOW = 120000;      // only the last 2 minutes count
  const DRIFT = 1e-4;         // unknown drift allowed for: 0.1 ms a second (100 parts in a million)
  const MAX_SLOPE = 2e-4;
  const sample = (t0, t1, t2, t3) => ({ rtt: (t3 - t0) - (t2 - t1), off: ((t1 - t0) + (t2 - t3)) / 2, at: (t0 + t3) / 2 });
  const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  /* keep the fastest round trips, fit a straight line through them when they span enough time to show drift */
  function estimate(samples, at) {
    if (!samples.length) return null;
    const last = samples.reduce((m, s) => Math.max(m, s.at), -Infinity);
    const recent = samples.filter(s => s.at > last - WINDOW && s.rtt >= 0);
    if (!recent.length) return null;
    const min = Math.min(...recent.map(s => s.rtt));
    const good = recent.filter(s => s.rtt <= min + Math.max(2, min * 0.25));
    const tm = good.reduce((a, s) => a + s.at, 0) / good.length;
    let a = median(good.map(s => s.off)), b = 0;
    const span = Math.max(...good.map(s => s.at)) - Math.min(...good.map(s => s.at));
    if (good.length >= 8 && span > 30000) {
      const om = good.reduce((x, s) => x + s.off, 0) / good.length;
      let num = 0, den = 0;
      for (const s of good) { num += (s.at - tm) * (s.off - om); den += (s.at - tm) * (s.at - tm); }
      if (den > 0) { b = Math.max(-MAX_SLOPE, Math.min(MAX_SLOPE, num / den)); a = om; }
    }
    const age = Math.min(...good.map(s => Math.abs(at - s.at)));
    const worst = Math.max(...good.map(s => s.rtt));
    return { off: a + b * (at - tm), err: worst / 2 + 1 + age * DRIFT, rtt: min, drift: b, n: good.length };
  }
  return { sample, estimate };
})();

/* Draws what a phone would see: a wall and floor, and a runner whose chest's front edge is exactly on the line at time
   `cross` (ms). View is 320 wide and about 4 m across; the band is the middle 40% of the width, torso height. */
export function scene(o) {
  const W = 320, pxPerM = W / 4, bandW = 128, h = 120, x0 = (W - bandW) / 2, line = x0 + bandW / 2;
  const light = o.light === 'dim' ? 0.35 : 1, noise = o.noise !== undefined ? o.noise : (o.light === 'dim' ? 5 : 2);
  let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const v = o.speed * pxPerM / 1000, d = o.dir || 1;
  const gainAt = t => { let g = light; if (o.ramp) g *= 1 + o.ramp * Math.max(0, Math.min(1, (t - 500) / 1500)); if (o.step && t > 900) g *= 1 + o.step; return g; };
  const wall = (x, y) => { const k = ((x >> 4) + (y >> 4)) % 2 ? 14 : 0; return [168 + k, 158 + k, 140 + k]; };
  /* rectangles of the moving thing, in picture pixels relative to the body's front edge (negative = behind it) */
  function parts() {
    const shirt = o.shirt || [40, 70, 180], only = o.only;
    if (only === 'none') return [];
    if (only === 'arm') return [{ x: -26, w: 26, y: 40, h: 9, c: [200, 150, 120] }];
    if (only === 'legs') return [{ x: -20, w: 8, y: 96, h: 24, c: [30, 30, 40] }, { x: -8, w: 8, y: 100, h: 20, c: [30, 30, 40] }];
    if (only === 'ball') return [{ x: -14, w: 14, y: 50, h: 14, c: [220, 120, 20] }];
    if (only === 'far') return [{ x: -10, w: 10, y: 34, h: 32, c: [50, 50, 60] }];
    if (only === 'shadow') return [{ x: -30, w: 30, y: 10, h: 110, shade: 0.72 }];
    const p = [{ x: -28, w: 28, y: 12, h: 92, c: shirt }, { x: -22, w: 16, y: 0, h: 14, c: [190, 140, 110] }];
    if (o.arm) p.push({ x: 0, w: 14, y: 36, h: 8, c: [200, 150, 120] });
    if (o.shadow) p.unshift({ x: 4, w: 16, y: 20, h: 100, shade: 0.72 });
    return p;
  }
  const ps = parts();
  function colour(x, y, t) {
    let [r, g, b] = wall(x, y);
    const front = line + d * v * (t - o.cross);
    for (const p of ps) {
      const rel = (x + 0.5 - front) * d;
      if (rel >= p.x && rel < p.x + p.w && y >= p.y && y < p.y + p.h) {
        if (p.shade) { r *= p.shade; g *= p.shade; b *= p.shade; } else { [r, g, b] = p.c; }
      }
    }
    const k = gainAt(t), n = () => (rnd() - 0.5) * 2 * noise;
    return [r * k + n(), g * k + n(), b * k + n()];
  }
  function band(t) {
    const px = new Uint8ClampedArray(bandW * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < bandW; x++) { const c = colour(x0 + x, y, t), i = (y * bandW + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; }
    return px;
  }
  function thumb(t) {
    const tw = 80, th = 45, px = new Uint8ClampedArray(tw * th * 4);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const c = colour(x * 4, y * 4, t), i = (y * tw + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; }
    return px;
  }
  return { W, bandW, h, x0, line, band, thumb, colour };
}

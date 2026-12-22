/* Layout and iPhone checks shared by tour, a11y, buttons and sheet tests (ideas and checks adapted from CrankPulse's
   tour.mjs and a11y.mjs, read only originals). */
import { log, sleep } from './kit.mjs';
export async function layout(page, name) {
  const bad = await page.evaluate(() => {
    const out = [], vw = innerWidth, vh = innerHeight, sheet = document.querySelector('#sheet').style.display === 'flex';
    const scope = sheet ? document.querySelector('#sheet') : document.querySelector('#app');
    const vis = e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed';
    for (const e of [document.querySelector('#main'), document.querySelector('#sheetBody')]) if (e && e.scrollWidth > e.clientWidth + 1) out.push('sideways scroll in ' + e.id);
    scope.querySelectorAll('*').forEach(e => {
      if (!vis(e) || e.closest('.hide, svg')) return;
      const b = e.getBoundingClientRect();
      if (b.width && (b.right > vw + 1 || b.left < -1) && !e.closest('.cam')) out.push('off screen: ' + e.tagName + '.' + e.className + ' ' + Math.round(b.left) + '..' + Math.round(b.right));
    });
    scope.querySelectorAll('.row, .seg, .stats').forEach(r => { if (!vis(r)) return; const k = [...r.children].map(c => c.getBoundingClientRect()); if (k.length > 1 && k.some(c => Math.abs(c.width - k[0].width) > 1.5 || Math.abs(c.height - k[0].height) > 1.5 || Math.abs(c.top - k[0].top) > 1.5)) out.push('row not equal: ' + r.className + ' ' + k.map(c => Math.round(c.width) + 'x' + Math.round(c.height))); });
    scope.querySelectorAll('.btn, .mini, .seg button, #banner button').forEach(e => {
      if (!vis(e)) return; const b = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e);
      const rs = [...r.getClientRects()].filter(q => q.width > 1); if (!rs.length) return;
      const l = Math.min(...rs.map(q => q.left)), rt = Math.max(...rs.map(q => q.right)), t = Math.min(...rs.map(q => q.top)), bt = Math.max(...rs.map(q => q.bottom));
      if (Math.abs((l + rt) / 2 - (b.left + b.right) / 2) > 2 || Math.abs((t + bt) / 2 - (b.top + b.bottom) / 2) > 2.5) out.push('label off centre: ' + e.textContent.trim().slice(0, 20));
      if (rt > b.right + 1 || l < b.left - 1) out.push('label spills: ' + e.textContent.trim().slice(0, 20));
    });
    scope.querySelectorAll('.big, .codeBig, .top h1').forEach(e => { if (vis(e) && (e.scrollWidth > e.parentElement.clientWidth + 1)) out.push('number or name does not fit: ' + e.textContent); });
    const app = document.querySelector('#app').getBoundingClientRect(); if (app.bottom > vh + 1) out.push('app taller than the screen');
    return [...new Set(out)];
  });
  log(!bad.length, name, bad.slice(0, 5).join(' | '));
}
/* simulated notch and home bar through the safe-area variables */
export async function notch(page, on, land) {
  await page.evaluate(([on, land]) => { const s = document.documentElement.style; const v = on ? { '--sat': land ? '0px' : '59px', '--sab': land ? '21px' : '34px', '--sal': land ? '59px' : '0px', '--sar': land ? '59px' : '0px' } : {};
    ['--sat', '--sab', '--sal', '--sar'].forEach(k => v[k] ? s.setProperty(k, v[k]) : s.removeProperty(k)); }, [on, land]);
}
export async function clear(page, name, land) {
  const bad = await page.evaluate(land => {
    const t = land ? 0 : 59, b = land ? 21 : 34, side = land ? 59 : 0, out = [], sheet = document.querySelector('#sheet').style.display === 'flex';
    const list = sheet ? '#shX, #sheet > div' : '.top h1, .top svg, .tab';
    document.querySelectorAll(list).forEach(e => { const r = e.getBoundingClientRect(); if (e.matches('#sheet > div')) { if (r.top < t - 1) out.push('pop-up under the notch ' + Math.round(r.top)); return; }
      if (r.top < t - 1 || r.bottom > innerHeight - b + 1 || r.left < side - 1 || r.right > innerWidth - side + 1) out.push((e.id || e.className || e.tagName) + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + ' to ' + Math.round(r.right) + ',' + Math.round(r.bottom)); });
    return out;
  }, land);
  log(!bad.length, name + ' clear of notch and home bar', bad.join(' | '));
}
/* tap targets 44 pt, a name on every button, text contrast 4.5:1 */
export const a11y = page => page.evaluate(() => {
  const out = [], rgb = c => c.match(/[\d.]+/g).map(Number);
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const bgOf = e => { for (let x = e; x; x = x.parentElement) { const m = rgb(getComputedStyle(x).backgroundColor); if (m.length < 4 || m[3] > 0.5) return m; } return rgb(getComputedStyle(document.body).backgroundColor); };
  const sheet = document.querySelector('#sheet').style.display === 'flex', scope = sheet ? document.querySelector('#sheet') : document.querySelector('#app');
  scope.querySelectorAll('button, a, input:not([type=file]), textarea, label.btn').forEach(e => {
    if (!e.offsetParent) return; const b = e.getBoundingClientRect();
    const name = (e.getAttribute('aria-label') || e.textContent || e.placeholder || (e.labels && e.labels[0] && e.labels[0].textContent) || '').trim();
    if (!name) out.push('no name: ' + e.tagName + '#' + e.id);
    if (b.width < 43.5 || b.height < 43.5) out.push('small: ' + name.slice(0, 18) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
  });
  const tw = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const e = n.parentElement; if (!n.textContent.trim() || !e.offsetParent || e.closest('svg')) continue; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity < 0.9) continue;
    const a = lum(rgb(cs.color)), b = lum(bgOf(e)), cr = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), size = parseFloat(cs.fontSize), big = size >= 24 || (size >= 18.6 && +cs.fontWeight >= 700);
    if (cr < (big ? 3 : 4.5)) out.push('contrast ' + cr.toFixed(2) + ': ' + n.textContent.trim().slice(0, 24)); }
  /* drawings carry words too */
  scope.querySelectorAll('.card svg text').forEach(t => { const a = lum(rgb(getComputedStyle(t).fill)), b = lum(bgOf(t.closest('.card'))), cr = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (cr < 4.5) out.push('contrast in picture ' + t.textContent); });
  return [...new Set(out)];
});
/* made-up events so list screens have something to show */
export const seed = (page, n) => page.evaluate(n => {
  const t = now();
  for (let i = 0; i < n; i++) __tdp.newEvent('start', t - 900000 + i * 20000, 8, 'gate', null, i === 1 ? ['two'] : []);
  for (let i = 0; i < n - 1; i++) __tdp.newEvent('finish', t - 900000 + i * 20000 + (i === 2 ? 599999 : 3000 + i * 37), i === 3 ? 150 : 8, i === 3 ? 'tap' : 'gate', { [EPOCH]: [0, i === 4 ? 90 : 3] });
}, n);

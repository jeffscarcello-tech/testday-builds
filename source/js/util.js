const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const APP = { name: 'TestDayPulse', build: '__BUILD__', label: '__LABEL__', support: 'support@shotpulse.app' };
/* this phone's steady clock in ms. __skew lets the tests give a phone a wrong, drifting clock. */
const now = () => { const t = performance.now(), k = window.__skew; return k ? t + k.off + t * (k.ppm || 0) / 1e6 : t; };
const toClock = perf => { const k = window.__skew; return k ? perf + k.off + perf * (k.ppm || 0) / 1e6 : perf; };
const rid = () => Math.random().toString(36).slice(2, 10);
const store = {
  get(k, d) { try { const v = localStorage.getItem('tdp.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('tdp.' + k, JSON.stringify(v)); } catch (e) {} }
};
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

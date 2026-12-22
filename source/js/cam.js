/* The camera: every frame goes to the detector with the time the camera took it. Pictures never leave this function. */
const Cam = (() => {
  const W = 320, BAND = 128, ZTOP = 0.22, ZBOT = 0.62;
  let stream = null, video = null, running = false, det = null, bgThumb = null, fake = null, wake = null, onHit = null, onInfo = null;
  const zone = document.createElement('canvas'), thumb = document.createElement('canvas');
  let zx, tx, stats = null;
  thumb.width = 80; thumb.height = 45;

  function frame(src, vw, vh, t, source) {
    if (!running || !vw) return;
    const h = Math.round(W * vh / vw), zh = Math.min(160, Math.round((ZBOT - ZTOP) * h));
    if (!det || zone.height !== zh) {
      zone.width = BAND; zone.height = zh;
      zx = zone.getContext('2d', { willReadFrequently: true }); tx = thumb.getContext('2d', { willReadFrequently: true });
      det = Detect.create(BAND, zh); bgThumb = null;
    }
    const k = vw / W;
    zx.drawImage(src, (W - BAND) / 2 * k, ZTOP * vh, BAND * k, (ZBOT - ZTOP) * vh, 0, 0, BAND, zh);
    tx.drawImage(src, 0, 0, vw, vh, 0, 0, 80, 45);
    const small = tx.getImageData(0, 0, 80, 45).data;
    if (!bgThumb || det.state === 'learning') bgThumb = Float32Array.from(small);
    const hit = det.push(zx.getImageData(0, 0, BAND, zh).data, t, Detect.gain(bgThumb, small));
    if (det.state === 'ready') for (let i = 0; i < bgThumb.length; i++) bgThumb[i] += (small[i] - bgThumb[i]) * 0.03;
    const s = stats;
    if (s.last !== null) { const d = t - s.last; if (d > 1 && d < 500) { s.gaps.push(d); if (s.gaps.length > 60) s.gaps.shift(); } }
    s.last = t; s.n++; s.source = source; s.w = vw; s.h = vh;
    if (hit) onHit({ t: hit.t, err: Timing.gateErr(hit.err, source), flags: hit.flags, source });
    if (s.n % 10 === 1 || hit) onInfo(info());
  }
  function info() {
    if (!stats) return null;
    const g = stats.gaps.slice().sort((a, b) => a - b), mid = g.length ? g[g.length >> 1] : 0;
    return { fps: mid ? Math.round(1000 / mid) : 0, source: stats.source, w: stats.w, h: stats.h, state: det ? det.state : 'learning' };
  }
  function loop(meta_now, meta) {
    if (!running) return;
    const cap = meta && typeof meta.captureTime === 'number' && meta.captureTime > 0;
    const perf = cap ? meta.captureTime : meta && meta.expectedDisplayTime ? meta.expectedDisplayTime : performance.now();
    frame(video, video.videoWidth, video.videoHeight, toClock(perf), cap ? 'capture' : 'arrival');
    next();
  }
  function next() {
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop);
    else requestAnimationFrame(() => loop());
  }
  const keepAwake = () => { if (navigator.wakeLock && running) navigator.wakeLock.request('screen').then(w => { wake = w; }).catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && running) { keepAwake(); if (det) det.reset(); } });

  async function start(el, hit, info_) {
    stop(); onHit = hit; onInfo = info_; video = el; stats = { n: 0, last: null, gaps: [], source: 'arrival', w: 0, h: 0 }; det = null;
    running = true;
    if (window.__fakeCam) { fake = window.__fakeCam(frame, el); keepAwake(); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } });
    } catch (e) { running = false; throw e; }
    if (!running) { stream.getTracks().forEach(t => t.stop()); return; }
    video.srcObject = stream; video.muted = true;
    await video.play().catch(() => {});
    keepAwake(); next();
  }
  function stop() {
    running = false;
    if (fake) { fake.stop(); fake = null; }
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (video) video.srcObject = null;
    if (wake) { wake.release().catch(() => {}); wake = null; }
    stats = null;
  }
  return { start, stop, info, ZTOP, ZBOT, get on() { return running; } };
})();

/* TestDayPulse, stage 1: the two-phone accuracy test page. */
const EPOCH = rid();                       // this phone's clock starts again on every load
const other = r => (r === 'start' ? 'finish' : 'start');
const roleName = r => (r === 'start' ? 'Start' : 'Finish');
let tab = 'gates', room = store.get('room', null), log = {}, mode = { check: false, v: 0 };
let samples = {}, peerEp = null, camErr = '', lastDel = null, shown = new Set();

const saveLog = () => { if (room) { store.set('log.' + room.code, log); store.set('mode.' + room.code, mode); } };
const events = () => Object.values(log);
const fits = () => { const o = {}; for (const ep in samples) { const f = Sync.estimate(samples[ep], now()); if (f) o[ep] = [f.off, f.err]; } return o; };

/* ---------- sharing events ---------- */
function put(list, fromPeer) {
  let changed = false;
  for (const e of list) {
    if (!e || typeof e.id !== 'string') continue;
    const m = Timing.merge(log[e.id], e);
    if (JSON.stringify(m) !== JSON.stringify(log[e.id])) { log[e.id] = m; changed = true; }
  }
  if (!changed) return;
  saveLog();
  if (!fromPeer) Link.sure({ t: 'ev', list });
  drawRuns();
}
function sendAll() {
  const all = events();
  for (let i = 0; i < all.length; i += 100) Link.sure({ t: 'ev', list: all.slice(i, i + 100) });
  if (mode.v) Link.sure({ t: 'mode', mode });
}
/* a finish seen before the clocks were matched gets the match as soon as there is one */
function lateFits() {
  const f = fits(), fix = [];
  for (const e of events()) {
    if (e.kind !== 'finish' || e.ep !== EPOCH || e.del || Date.now() - e.at > 60000) continue;
    const th = Object.assign({}, e.th);
    let add = false;
    for (const ep in f) if (!th[ep]) { th[ep] = f[ep]; add = true; }
    if (add) fix.push(Object.assign({}, e, { th }));
  }
  if (fix.length) put(fix);
}
function newEvent(kind, t, err, src, th, flags) {
  const e = { id: rid(), kind, t, at: Date.now(), ep: EPOCH, err, src };
  if (mode.check) e.chk = true;
  if (kind === 'finish') e.th = th || fits();
  if (flags && flags.length) e.flags = flags;
  put([e]);
}

/* ---------- room ---------- */
function enter(code, role) {
  room = { code, role }; store.set('room', room);
  log = store.get('log.' + code, {}); mode = store.get('mode.' + code, { check: false, v: 0 }); samples = {}; peerEp = null; shown = new Set();
  Timing.runs(events()).forEach(r => shown.add(r.id));
  Link.open({
    code, role, epoch: EPOCH,
    status: drawStatus,
    replaced: () => { Cam.stop(); toast('Another phone took the ' + roleName(role) + ' spot'); leave(); },
    peer: on => { if (on) { Link.sure({ t: 'hello', ep: EPOCH }); sendAll(); } drawStatus(); },
    sample: (ep, s) => { peerEp = ep; (samples[ep] = samples[ep] || []).push(s); if (samples[ep].length > 400) samples[ep].splice(0, 100); if (role === 'finish') lateFits(); },
    message: m => {
      if (m.t === 'ev' && Array.isArray(m.list)) put(m.list, true);
      if (m.t === 'mode' && m.mode && m.mode.v > mode.v) { mode = m.mode; saveLog(); render(); }
    }
  });
  render();
}
function leave() { Cam.stop(); Link.close(); room = null; store.set('room', null); camErr = ''; history.replaceState(null, '', location.pathname); render(); }
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const joinUrl = () => location.origin + '/#j=' + room.code + '&r=' + other(room.role);

function pickRole(code) {
  sheet('<h3>Which phone is this?</h3><p class="dim">One phone watches the start line, the other the finish line.</p>' +
    '<button class="btn pri" id="rStart">Start line</button><p></p><button class="btn" id="rFinish">Finish line</button>');
  $('#rStart').onclick = () => { closeSheet(); enter(code, 'start'); };
  $('#rFinish').onclick = () => { closeSheet(); enter(code, 'finish'); };
}
function joinSheet() {
  sheet('<h3>Add the other phone</h3><p class="dim">Point its camera at this code, or type <b>' + esc(room.code) + '</b> on it. It becomes the ' + roleName(other(room.role)) + ' phone.</p><div class="qr">' + QR.svg(joinUrl()) + '</div><p class="codeBig">' + esc(room.code) + '</p>');
}

/* ---------- camera ---------- */
async function camOn() {
  camErr = ''; render();
  try {
    await Cam.start($('#vid'), hit => { newEvent(room.role, hit.t, hit.err, 'gate', null, hit.flags); flash(); }, drawCam);
  } catch (e) {
    camErr = e && e.name === 'NotAllowedError' ? 'The camera is blocked. In Safari tap AA, Website Settings, Camera, Allow.' : 'The camera did not start. Close other camera apps and try again.';
  }
  render();
}
function flash() { const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function drawCam(i) {
  const el = $('#camState'); if (!el || !i) return;
  el.textContent = i.state === 'learning' ? 'Learning the background: keep the line clear' : i.state === 'blocked' ? 'Line is blocked: step clear' : i.state === 'tracking' ? 'Something is crossing' : 'Ready';
  el.className = 'camState ' + i.state;
  const box = $('.cam'); if (box && i.w) box.style.setProperty('--ar', i.w / i.h);
  const d = $('#camInfo'); if (d) d.textContent = i.fps + ' frames a second · ' + (i.source === 'capture' ? 'camera gives frame times' : 'no camera frame times');
}
function drawStatus() {
  const el = $('#link'); if (!el || !room) return;
  const f = peerEp && samples[peerEp] ? Sync.estimate(samples[peerEp], now()) : null;
  el.innerHTML = !Link.online ? '<span class="pill bad">No signal: reconnecting</span>'
    : !Link.peer ? '<span class="pill">Waiting for the other phone</span>'
    : !f ? '<span class="pill">Matching clocks…</span>'
    : '<span class="pill ok">Connected</span><span class="pill">Clocks ±' + Math.ceil(f.err) + ' ms</span><span class="pill">' + (Link.direct ? 'Phone to phone' : 'Through server') + '</span>';
}

/* ---------- runs and check ---------- */
function del(ids, on) { put(ids.filter(i => log[i]).map(i => Object.assign({}, log[i], { del: on, v: (log[i].v || 0) + 1 }))); }
const ids = r => [r.s && r.s.id, r.f && r.f.id].filter(Boolean);
function runHtml(r, k) {
  const flags = [].concat(r.s && r.s.flags || [], r.f && r.f.flags || []);
  const note = flags.includes('two') ? '<small class="warn">Two shapes seen: check this one</small>' : '';
  const btn = '<button class="mini" data-del="' + k + '">Delete</button>';
  if (r.lone === 'start') return '<div class="run"><div class="l"><b class="wait">Running…</b><small>No finish yet</small></div><button class="mini" data-tap="' + k + '">Finish by tap</button>' + btn + '</div>';
  if (r.lone === 'finish') return '<div class="run"><div class="l"><b class="wait">No time</b><small>Finish seen without a start</small></div>' + btn + '</div>';
  const t = Timing.show(r.ms, r.err), tap = r.s.src === 'tap' || r.f.src === 'tap';
  return '<div class="run"><div class="l"><b class="big">' + t.time + '<em> s</em></b><small>± ' + t.err + ' s' + (tap ? ' · finger tap' : '') + '</small>' + note + '</div>' + btn + '</div>';
}
function drawRuns() {
  const box = $('#runs'); if (!box || !room) return;
  if (mode.check) return drawCheck(box);
  const runs = Timing.runs(events());
  runs.forEach(r => { if (!r.lone && !shown.has(r.id)) { shown.add(r.id); flash(); } });
  box.innerHTML = (runs.length ? runs.map(runHtml).join('') : '<p class="dim">No runs yet. Turn on both cameras, then run past the start phone and past the finish phone.</p>') +
    (lastDel ? '<button class="btn" id="undo">Put back the deleted run</button>' : '');
  box.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { lastDel = ids(runs[+b.dataset.del]); del(lastDel, true); drawRuns(); }; });
  box.querySelectorAll('[data-tap]').forEach(b => { b.onclick = () => { newEvent('finish', now(), Timing.TAP_ERR, 'tap', room.role === 'start' ? { [EPOCH]: [0, 0] } : null); }; });
  if ($('#undo')) $('#undo').onclick = () => { const i = lastDel; lastDel = null; del(i, false); drawRuns(); };
}
const ms = v => (v === null ? '–' : Math.round(v) + ' ms');
function checkText() {
  const c = Timing.check(events()), i = Cam.info(), f = peerEp && samples[peerEp] ? Sync.estimate(samples[peerEp], now()) : null;
  return 'TestDayPulse side-by-side check, build ' + APP.build + '\nPasses: ' + c.n + '\nTypical difference: ' + ms(c.median) + '\n95% within: ' + ms(c.p95) +
    '\nWithin 50 ms: ' + (c.within === null ? '–' : Math.round(c.within * 100) + '%') + '\nAverage lean: ' + ms(c.mean) +
    '\nThis phone: ' + roleName(room.role) + (i ? ', ' + i.fps + ' fps, ' + i.source + ' times, ' + i.w + 'x' + i.h : ', camera off') +
    '\nClocks: ' + (f ? '±' + Math.ceil(f.err) + ' ms, fastest round trip ' + Math.round(f.rtt) + ' ms, ' + (Link.direct ? 'direct' : 'server') : 'not matched') +
    '\nDiffs (ms): ' + c.diffs.map(d => Math.round(d.d)).join(' ') + '\n' + navigator.userAgent;
}
function drawCheck(box) {
  const c = Timing.check(events());
  box.innerHTML = '<div class="stats"><div><b class="big">' + c.n + '</b><small>of 20 passes</small></div><div><b class="big">' + ms(c.median) + '</b><small>typical gap</small></div><div><b class="big">' + ms(c.p95) + '</b><small>95% within</small></div></div>' +
    '<p class="' + (c.pass === true ? 'good' : c.pass === false ? 'warn' : 'dim') + '">' + (c.pass === null ? plural(20 - c.n, 'more pass', 'more passes') + ' needed for a verdict.' : c.pass ? 'Pass: 95% are within 50 ms.' : 'Not yet: fewer than 95% are within 50 ms.') + '</p>' +
    (c.n ? '<div class="row"><button class="btn" id="ckCopy">Copy result</button><button class="btn" id="ckDrop">Delete last pass</button></div>' : '');
  if ($('#ckCopy')) $('#ckCopy').onclick = () => copy(checkText());
  if ($('#ckDrop')) $('#ckDrop').onclick = () => del(c.diffs[0].ids, true);
}
function copy(text) {
  const no = () => sheet('<h3>Copy this</h3><textarea class="field" rows="10" readonly>' + esc(text) + '</textarea>');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied. Paste it into the chat.'), no); else no();
}

/* ---------- screens ---------- */
function gates() {
  if (!room) {
    return '<div class="logo">' + LOGO + '<h1>TestDay<b>Pulse</b></h1><p>Stage 1: how exact can two phones be?</p></div>' +
      '<button class="btn pri" id="newRoom">Start a new test</button>' +
      '<div class="card join"><h2>Join the other phone</h2><input class="field" id="code" maxlength="5" autocapitalize="characters" autocomplete="off" placeholder="Code, for example K7PWM" aria-label="Code from the other phone"><button class="btn" id="join">Join</button></div>';
  }
  return '<div class="card roomTop"><div class="rh"><b>' + roleName(room.role) + ' phone</b><button class="mini" id="show">Code ' + esc(room.code) + '</button><button class="mini" id="leave">Leave</button></div><div id="link" class="pills"></div></div>' +
    '<div class="camWrap' + (Cam.on ? '' : ' off') + '"><div class="cam"><video id="vid" playsinline muted></video><i class="zone"></i><i class="line"></i></div><p id="camState" class="camState">Starting…</p><p id="camInfo" class="dim small"></p></div>' +
    (camErr ? '<p class="err">' + esc(camErr) + '</p>' : '') +
    (Cam.on ? '<button class="btn" id="camOff">Turn camera off</button>' : '<button class="btn pri" id="camGo">Turn camera on</button>') +
    '<div class="seg" role="group" aria-label="What to do"><button id="mRuns" aria-pressed="' + !mode.check + '">Time runs</button><button id="mCheck" aria-pressed="' + mode.check + '">Side-by-side check</button></div>' +
    '<div class="card"><h2>' + (mode.check ? 'Side-by-side check' : 'Runs') + '</h2><div id="runs"></div></div>';
}
function setMode(check) { mode = { check, v: Date.now() }; saveLog(); Link.sure({ t: 'mode', mode }); render(); }
let camNode = null;   // the live preview is kept when the screen is drawn again
function render() {
  const main = $('#main'), top = main.scrollTop, keep = Cam.on ? $('.camWrap') : null;
  if (keep) camNode = keep;
  main.innerHTML = tab === 'gates' ? gates() : tab === 'slow' ? slowPage() : helpPage();
  if (tab === 'gates' && room) {
    if (Cam.on && camNode) { camNode.classList.remove('off'); $('.camWrap').replaceWith(camNode); const v = $('#vid'); if (v.srcObject) v.play().catch(() => {}); }
    $('#show').onclick = joinSheet; $('#leave').onclick = leave;
    if ($('#camGo')) $('#camGo').onclick = camOn;
    if ($('#camOff')) $('#camOff').onclick = () => { Cam.stop(); render(); };
    $('#mRuns').onclick = () => setMode(false); $('#mCheck').onclick = () => setMode(true);
    drawStatus(); drawRuns();
  } else if (tab === 'gates') {
    $('#newRoom').onclick = () => pickRole(newCode());
    $('#join').onclick = () => { const c = $('#code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 5) return toast('The code is 5 letters or numbers'); pickRole(c); };
  } else if (tab === 'slow') bindSlow(); else bindHelp();
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab));
  main.scrollTop = top;
}
function show(t) {
  /* the camera stays on while looking at another tab */
  const w = $('.camWrap'); if (w && Cam.on) { camNode = w; $('#keep').appendChild(w); }
  tab = t; render(); $('#main').scrollTop = 0;
}

/* ---------- pop-ups and messages ---------- */
function sheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').style.display = 'flex'; $('#sheetBody').scrollTop = 0; }
function closeSheet() { $('#sheet').style.display = 'none'; }
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 3000); }
/* iOS can report the Home Screen app shorter than the screen: use the real height then */
function fullHeight() { const g = screen.height - innerHeight, on = navigator.standalone === true && innerHeight > innerWidth && g >= 20 && g <= 70; document.documentElement.style.setProperty('--ah', on ? screen.height + 'px' : 'auto'); }

function boot() {
  $('#shX').onclick = closeSheet;
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
  document.querySelectorAll('.tab').forEach(b => { b.onclick = () => show(b.dataset.tab); });
  addEventListener('resize', fullHeight); fullHeight();
  setInterval(drawStatus, 1000);
  const m = /[#&]j=([A-Z0-9]{5})(?:&r=(start|finish))?/.exec(location.hash);
  if (m) history.replaceState(null, '', location.pathname);
  if (m && m[2]) enter(m[1], m[2]);
  else if (room) enter(room.code, room.role);
  else { render(); if (m) pickRole(m[1]); }
  updates();
}
window.__tdp = { get log() { return log; }, events, get samples() { return samples; }, fits, EPOCH, APP, newEvent, checkText, reportInfo: () => reportInfo(), reportUrl: (a, b) => reportUrl(a, b) };

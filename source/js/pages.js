/* Slow-motion check, Help, updates and Report a problem. */
let slowRows = [];
function slowPage() {
  return '<div class="card"><h2>Slow-motion check</h2><p>Does your iPhone hand this page all the frames of a slow-motion video? The video is read on this phone and never sent.</p>' +
    '<ol><li>In Camera, choose <b>Slo-mo</b> at 240 (Settings, Camera, Record Slo-mo).</li><li>Film anything for about <b>3 seconds</b>. Count: one thousand, two thousand, three thousand.</li><li>Choose that clip below, both ways. For the third way, in Photos tap Share, <b>Options</b> or <b>Export Unmodified Original</b>, save to Files, then pick it from Files.</li></ol>' +
    '<label for="secs">Seconds you filmed</label><input class="field" id="secs" type="number" inputmode="decimal" min="1" max="60" step="0.5" value="3">' +
    '<label class="btn pri">1. Choose from Photos<input type="file" accept="video/*" id="pick1" class="hide"></label><p></p>' +
    '<label class="btn">2. Photos, keep original<input type="file" accept="video/*" multiple id="pick2" class="hide"></label><p></p>' +
    '<label class="btn">3. Choose from Files<input type="file" id="pick3" class="hide"></label></div>' +
    '<div class="card"><h2>Results</h2><div id="slowOut">' + (slowRows.length ? slowRows.map(r => '<p class="' + r.cls + '">' + r.html + '</p>').join('') + '<button class="btn" id="slowCopy">Copy results</button>' : '<p class="dim">Choose a clip to see how many frames arrive.</p>') + '</div></div>';
}
async function checkFile(input, way) {
  const f = input.files && input.files[0]; if (!f) return;
  const secs = parseFloat($('#secs').value) || 3;
  toast('Reading the video…');
  let i = null; try { i = await Mov.info(f); } catch (e) {}
  const mb = (f.size / 1e6).toFixed(0) + ' MB';
  if (!i) slowRows.push({ cls: 'warn', html: esc(way) + ': could not read this file (' + mb + ').', text: way + ': unreadable ' + f.type + ' ' + mb });
  else {
    const v = Mov.verdict(i, secs);
    let dec = 'no';
    if (window.VideoDecoder) { try { dec = (await VideoDecoder.isConfigSupported({ codec: i.codec === 'hvc1' || i.codec === 'hev1' ? 'hvc1.1.6.L123.B0' : 'avc1.640028' })).supported ? 'yes' : 'no'; } catch (e) {} }
    slowRows.push({ cls: v.full ? 'good' : 'warn',
      html: '<b>' + esc(way) + ': ' + (v.full ? 'all the frames arrived' : 'frames are missing') + '</b><br>' + i.frames + ' frames for ' + secs + ' s filmed = about ' + Math.round(v.per) + ' a second.',
      text: way + ': ' + i.frames + ' frames, filmed ' + secs + ' s (' + Math.round(v.per) + '/s); file ' + i.seconds.toFixed(2) + ' s at ' + i.fps.toFixed(1) + ' fps, top ' + Math.round(i.topFps) + '; ' + i.codec + (i.speedEdit ? ', speed edit' : '') + '; ' + mb + '; frame reader ' + dec });
  }
  input.value = '';
  render();
}
function bindSlow() {
  [['#pick1', 'From Photos'], ['#pick2', 'Photos, keep original'], ['#pick3', 'From Files']].forEach(([s, w]) => { $(s).onchange = e => checkFile(e.target, w); });
  if ($('#slowCopy')) $('#slowCopy').onclick = () => copy('TestDayPulse slow-motion check, build ' + APP.build + '\n' + slowRows.map(r => r.text).join('\n') + '\n' + navigator.userAgent);
}

/* ---------- help ---------- */
const PIC_SIDE = '<svg viewBox="0 0 300 130" role="img" aria-label="Both phones side by side, aiming at one tape mark on a wall, you walk past close to the wall"><path d="M10 14h280" stroke="var(--tx)" stroke-width="4"/><path d="M150 8v18" stroke="var(--acc)" stroke-width="6"/><text x="160" y="32">tape mark</text><path d="M135 104L150 18M165 104L150 18" stroke="var(--dim)" stroke-dasharray="4 4"/><rect x="124" y="100" width="18" height="26" rx="3" fill="var(--acc)"/><rect x="158" y="100" width="18" height="26" rx="3" fill="var(--acc)"/><path d="M30 45h80" stroke="var(--tx)" stroke-width="3" marker-end="url(#ah)"/><text x="30" y="64">walk past here</text><text x="190" y="118">3 to 4 m back</text><defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--tx)"/></marker></defs></svg>';
const PIC_GATES = '<svg viewBox="0 0 300 130" role="img" aria-label="A running lane seen from above with one phone on a tripod beside the start line and one beside the finish line, 3 to 5 metres to the side"><path d="M10 30h280M10 70h280" stroke="var(--line)" stroke-width="3"/><path d="M60 24v52M240 24v52" stroke="var(--acc)" stroke-width="3" stroke-dasharray="5 4"/><path d="M80 50h130" stroke="var(--tx)" stroke-width="3" marker-end="url(#ah)"/><rect x="51" y="98" width="18" height="26" rx="3" fill="var(--acc)"/><rect x="231" y="98" width="18" height="26" rx="3" fill="var(--acc)"/><path d="M60 98V78M240 98V78" stroke="var(--dim)" stroke-dasharray="3 3"/><text x="38" y="18">Start</text><text x="216" y="18">Finish</text><text x="100" y="115">3 to 5 m back</text></svg>';
function helpPage() {
  return '<div class="card"><h2>Test 1: side-by-side check</h2><p>Both phones watch the same pass, so they should agree exactly. The gap between them is the real error.</p>' + PIC_SIDE +
    '<ol><li>Put a strip of tape on a plain wall, about chest high.</li><li>Stand both phones upright, touching, 3 to 4 m from the wall. Aim <b>both</b> orange lines at the tape.</li><li>Connect them, turn both cameras on, tap <b>Side-by-side check</b>.</li><li>Walk or jog past <b>close to the wall</b>, both directions, until you have 20 passes. Wait for “Ready” between passes.</li><li>Tap <b>Copy result</b> and paste it into the chat.</li></ol></div>' +
    '<div class="card"><h2>Test 2: a real sprint</h2>' + PIC_GATES + '<ol><li>Phones upright on tripods at hip height, each 3 to 5 m to the side of its line.</li><li>Aim the orange line along the floor line. The box should cover the runner’s chest and hips.</li><li>Turn both cameras on, wait for “Ready”, then run through both lines.</li></ol></div>' +
    '<div class="card"><h2>What the numbers mean</h2><p><b>±</b> is how far off a time could be. Two decimals only show when it is 0.03 s or less. Not for official results.</p><p>One camera can be fooled by a person close behind the runner. Keep the area behind the line clear, and delete any run that looks wrong.</p></div>' +
    '<div class="card"><h2>This app</h2><p>Version ' + esc(APP.label) + ' · ' + esc(APP.build) + '</p><button class="btn" id="upd">Check for updates</button><p></p><button class="btn" id="rep">Report a problem</button></div>';
}
function bindHelp() { $('#upd').onclick = checkNow; $('#rep').onclick = reportSheet; }

/* ---------- updates (the server says which build is newest) ---------- */
let seenBuild = null;
const liveBuild = () => fetch('/api/health?t=' + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('server'); return r.json(); }).then(j => WhatsNew.now(j.build));
async function applyUpdate(b) {
  store.set('updTo', b);
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await Promise.race([reg.update(), new Promise(r => setTimeout(r, 4000))]); } catch (e) {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
  location.reload();
}
function checkNow() {
  if (!navigator.onLine) return toast('Check for updates needs a connection');
  liveBuild().then(b => { if (!b || b === APP.build) toast('You have the latest version (' + APP.label + ')'); else applyUpdate(b); }, () => toast('Could not check right now'));
}
function quietCheck() {
  if (!navigator.onLine) return;
  liveBuild().then(b => {
    if (!b || b === APP.build || b === seenBuild) return;
    return WhatsNew.get(b).then(ls => { if (seenBuild === b) return; seenBuild = b; WhatsNew.banner($('#banner'), $('#banner span'), ls); $('#banner').style.display = 'flex'; $('#bGo').onclick = () => applyUpdate(b); });
  }, () => {});
}
function updates() {
  if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', quietCheck); }
  const told = WhatsNew.after();
  if (store.get('updTo', null) === APP.build) { store.set('updTo', null); if (!told) toast('Updated to ' + APP.label); }
  setTimeout(quietCheck, 2500);
  addEventListener('online', quietCheck);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) quietCheck(); });
}

/* ---------- report a problem ---------- */
function reportInfo() {
  const u = navigator.userAgent, ios = /OS (\d+[_\d]*)/.exec(u), and = /Android ([\d.]+)/.exec(u);
  const dev = /iPhone/.test(u) ? 'iPhone, iOS ' + (ios ? ios[1].replace(/_/g, '.') : '?') : /iPad/.test(u) ? 'iPad' : and ? 'Android ' + and[1] : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Other';
  return ['Build: ' + APP.build, 'Device: ' + dev, 'Opened from: ' + (navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'Home Screen' : 'browser'),
    'Screen: ' + screen.width + 'x' + screen.height + ', window ' + innerWidth + 'x' + innerHeight, 'Page: ' + tab, 'Online: ' + navigator.onLine,
    'Saved events: ' + events().length, 'Time: ' + new Date().toISOString(), 'Browser: ' + u];
}
function reportUrl(what, expected) {
  const one = t => String(t || '').trim().replace(/\s*\n\s*/g, ' / ').slice(0, 1000);
  const body = ['1) What happened: ' + one(what), '', '2) What I expected: ' + one(expected), '', '— Details for the fix (please leave) —', ...reportInfo().map(l => '• ' + l)].join('\n');
  return 'mailto:' + APP.support + '?subject=' + encodeURIComponent(APP.name + ' problem (' + APP.build + ')') + '&body=' + encodeURIComponent(body).replace(/%0A/g, '%0D%0A');
}
function reportSheet() {
  sheet('<h3>Report a problem</h3><label for="rWhat">What happened?</label><textarea class="field" id="rWhat" maxlength="1000" placeholder="I ran past the finish phone and no time showed."></textarea>' +
    '<label for="rExp">What did you expect?</label><textarea class="field" id="rExp" maxlength="1000" placeholder="A time on both phones."></textarea>' +
    '<p class="dim">Next, your email app opens with this filled in, plus your version and phone type. Just tap Send.</p><div class="row"><button class="btn" id="rNo">Cancel</button><button class="btn pri" id="rGo">Open email</button></div>');
  $('#rNo').onclick = closeSheet;
  $('#rGo').onclick = () => { const url = reportUrl($('#rWhat').value, $('#rExp').value); closeSheet(); location.href = url; setTimeout(() => toast('If no email opened, write to ' + APP.support), 1200); };
}

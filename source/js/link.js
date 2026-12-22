/* The live link between two phones: through the site's "room", and straight from phone to phone when the network
   allows it (shorter round trips, so the clocks match more closely). Only numbers travel: times and ids. */
const Link = (() => {
  let ws = null, pc = null, dc = null, cfg = null, peer = false, timer = null, pings = null, back = 500, closed = true, burst = 0;
  const online = () => !!(ws && ws.readyState === 1);
  const direct = () => !!(dc && dc.readyState === 'open');

  function open(c) {
    close(); cfg = c; closed = false; connect();
  }
  function connect() {
    if (closed) return;
    clearTimeout(timer);
    const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/room/' + cfg.code + '?role=' + cfg.role;
    try { ws = new WebSocket(url); } catch (e) { return retry(); }
    const mine = ws;
    mine.onopen = () => { back = 500; cfg.status(); };
    mine.onmessage = e => { if (ws !== mine) return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } got(m, 'server'); };
    mine.onclose = e => {
      if (ws !== mine) return;
      ws = null; gone();
      if (e.code === 4001) { closed = true; cfg.replaced(); return; }
      cfg.status(); retry();
    };
  }
  function retry() { if (closed) return; clearTimeout(timer); timer = setTimeout(connect, back); back = Math.min(5000, back * 2); }
  function gone() { peer = false; clearInterval(pings); pings = null; dropDirect(); }
  function dropDirect() { if (dc) { dc.onmessage = dc.onopen = dc.onclose = null; dc = null; } if (pc) { pc.onicecandidate = pc.ondatachannel = null; pc.close(); pc = null; } }

  /* ping fast at first, then a few every 4 seconds to follow any drift */
  function startPings() {
    clearInterval(pings); burst = 0; let k = 0;
    pings = setInterval(() => { k++; if (burst < 30 || k % 40 < 5) { burst++; send({ t: 'ping', t0: now() }); } }, 100);
  }
  function got(m, via) {
    const at = now();
    if (m.t === 'peer') {
      if (m.on) { peer = true; dropDirect(); cfg.peer(true); startPings(); if (cfg.role === 'start') offer(); }
      else { gone(); cfg.peer(false); }
      cfg.status(); return;
    }
    if (m.t === 'ping') { send({ t: 'pong', t0: m.t0, t1: at, t2: now(), ep: cfg.epoch }, via); return; }
    if (m.t === 'pong') { cfg.sample(m.ep, Sync.sample(m.t0, m.t1, m.t2, at)); return; }
    if (m.t === 'sig') { signal(m); return; }
    cfg.message(m);
  }
  /* send over the direct link when it is open, otherwise through the server; a reply goes back the way it came */
  function send(m, via) {
    const s = JSON.stringify(m);
    if (direct() && via !== 'server' && m.t !== 'sig') { try { dc.send(s); return true; } catch (e) {} }
    if (online()) { ws.send(s); return true; }
    return false;
  }
  function newPc() {
    if (window.__noDirect || !window.RTCPeerConnection) return null;
    const p = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
    p.onicecandidate = e => { if (e.candidate) send({ t: 'sig', ice: e.candidate }); };
    return p;
  }
  function wire(ch) {
    dc = ch;
    ch.onopen = () => { startPings(); cfg.status(); };
    ch.onclose = () => cfg.status();
    ch.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } got(m, 'direct'); };
  }
  async function offer() {
    try {
      pc = newPc(); if (!pc) return;
      wire(pc.createDataChannel('t', { ordered: false, maxRetransmits: 0 }));
      await pc.setLocalDescription(await pc.createOffer());
      send({ t: 'sig', sdp: pc.localDescription });
    } catch (e) {}
  }
  async function signal(m) {
    try {
      if (m.sdp && m.sdp.type === 'offer') {
        dropDirect(); pc = newPc(); if (!pc) return;
        pc.ondatachannel = e => wire(e.channel);
        await pc.setRemoteDescription(m.sdp);
        await pc.setLocalDescription(await pc.createAnswer());
        send({ t: 'sig', sdp: pc.localDescription });
      } else if (m.sdp && pc) await pc.setRemoteDescription(m.sdp);
      else if (m.ice && pc) await pc.addIceCandidate(m.ice);
    } catch (e) {}
  }
  function close() { closed = true; clearTimeout(timer); gone(); if (ws) { const w = ws; ws = null; w.close(); } }
  function wakeUp() { if (!closed && !online()) { back = 500; if (ws) { const w = ws; ws = null; w.close(); gone(); } connect(); } }
  addEventListener('online', wakeUp);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeUp(); });
  /* events always go through the server (it never drops one) and also direct, for speed */
  const sure = m => { let ok = false; if (online()) { ws.send(JSON.stringify(m)); ok = true; } return ok; };
  return { open, close, send, sure, get online() { return online(); }, get peer() { return peer; }, get direct() { return direct(); } };
})();

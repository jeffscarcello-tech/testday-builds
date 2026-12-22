/* TestDayPulse site Worker. Serves the app from D1 (so app updates never need a Worker deploy) and runs the live-link
   rooms that two phones meet in. A room only passes messages (times and ids) from one phone to the other; it stores
   nothing. (Loader part copied from CrankPulse loader.js, read only original.) */
import { DurableObject } from 'cloudflare:workers';

const LOADER = 't1';
const APP_KIND = 'testdaypulse';
const MAX_MSG = 65000;                 // characters in one message
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
const res = (body, type, extra) => new Response(body, { headers: Object.assign({ 'Content-Type': type, 'Cache-Control': 'no-cache' }, SEC, extra || {}) });
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, SEC) });
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export class Room extends DurableObject {
  async fetch(request) {
    const role = new URL(request.url).searchParams.get('role');
    const [client, server] = Object.values(new WebSocketPair());
    /* one phone per spot: a newer phone (or the same one reconnecting) takes it over */
    for (const old of this.ctx.getWebSockets(role)) { old.serializeAttachment({ role, out: true }); try { old.close(4001, 'replaced'); } catch (e) {} }
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, out: false });
    const others = this.others(role);
    if (others.length) { this.tell(server, { t: 'peer', on: true }); for (const o of others) this.tell(o, { t: 'peer', on: true }); }
    return new Response(null, { status: 101, webSocket: client });
  }
  others(role) { return this.ctx.getWebSockets(role === 'start' ? 'finish' : 'start').filter(w => !(w.deserializeAttachment() || {}).out); }
  tell(ws, o) { try { ws.send(JSON.stringify(o)); } catch (e) {} }
  webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment() || {};
    if (a.out || typeof msg !== 'string' || msg.length > MAX_MSG) return;
    for (const o of this.others(a.role)) { try { o.send(msg); } catch (e) {} }
  }
  webSocketClose(ws, code) {
    const a = ws.deserializeAttachment() || {};
    if (!a.out) for (const o of this.others(a.role)) this.tell(o, { t: 'peer', on: false });
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch (e) {}
  }
  webSocketError(ws) { this.webSocketClose(ws, 1000); }
}

let appCache = null, appChecked = 0, ensured = false;
async function loadApp(db) {
  if (appCache && Date.now() - appChecked < 15000) return appCache;
  if (!ensured) {
    await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS appmeta (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS apppart (ver TEXT NOT NULL, i INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY (ver, i))')]);
    ensured = true;
  }
  const m = await db.prepare("SELECT v FROM appmeta WHERE k = 'cur'").first();
  appChecked = Date.now();
  if (!m) return (appCache = null);
  const cur = JSON.parse(m.v);
  if (appCache && appCache.ver === cur.ver) return appCache;
  const rows = (await db.prepare('SELECT d FROM apppart WHERE ver = ?1 ORDER BY i').bind(cur.ver).all()).results || [];
  if (rows.length !== cur.n) return appCache;
  try { const b = JSON.parse(rows.map(r => r.d).join('')); b.ver = cur.ver; appCache = b; } catch (e) {}
  return appCache;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname;
    const room = /^\/api\/room\/([A-HJKMNP-Z2-9]{5})$/.exec(p);
    if (room) {
      if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket_only' }, 426);
      const origin = request.headers.get('Origin');
      if (origin && new URL(origin).host !== url.host) return json({ error: 'wrong_site' }, 403);
      if (!['start', 'finish'].includes(url.searchParams.get('role'))) return json({ error: 'bad_role' }, 400);
      return env.ROOM.get(env.ROOM.idFromName(room[1])).fetch(request);
    }
    const app = await loadApp(env.DB);
    if (p === '/api/health') {
      const g = await env.DB.prepare("SELECT v FROM appmeta WHERE k = 'ghlast'").first().catch(() => null);
      return json({ ok: !!app, app: APP_KIND, build: app ? app.build : null, label: app ? app.label : null, loader: LOADER, updater: g ? JSON.parse(g.v) : null });
    }
    if (!app) return res('<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:-apple-system,sans-serif;text-align:center;padding:60px 20px;background:#110e0d;color:#fff"><h2>TestDayPulse</h2><p>Almost ready. The first version is being installed. Try again in a minute.</p>', 'text/html; charset=utf-8');
    if (p === '/' || p === '/index.html') {
      const etag = '"' + app.ver + '"', h = { ETag: etag, 'X-Frame-Options': 'DENY' };
      if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'no-cache' } });
      return res(app.html, 'text/html; charset=utf-8', h);
    }
    if (p === '/sw.js') return res(app.sw, 'application/javascript; charset=utf-8', { 'Service-Worker-Allowed': '/' });
    if (p === '/manifest.webmanifest') return res(app.manifest, 'application/manifest+json');
    if (p === '/icon.svg') return res(app.icon_svg, 'image/svg+xml');
    if (p === '/icon-192.png') return res(bytes(app.i192), 'image/png');
    if (p === '/icon-512.png') return res(bytes(app.i512), 'image/png');
    if (p === '/apple-touch-icon.png' || p === '/apple-touch-icon-precomposed.png') return res(bytes(app.apple), 'image/png');
    return new Response('Not found', { status: 404 });
  }
};

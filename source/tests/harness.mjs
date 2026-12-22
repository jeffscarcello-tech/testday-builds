/* Runs the real site Worker, its live-link room, its database and the real updater on this machine (miniflare).
   The updater reads dist/ instead of GitHub. Needs: npm i miniflare@4 (set MINIFLARE to its folder if not installed here). */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const { Miniflare, Response: MfResponse } = require(process.env.MINIFLARE || 'miniflare');
export const DIST = path.join(here, '..', '..', 'dist');
export async function startSite(dist = DIST) {
  const state = { dist };
  const w = f => fs.readFileSync(path.join(here, '..', 'workers', f), 'utf8');
  const mf = new Miniflare({ workers: [
    { name: 'loader', modules: true, script: w('loader.js'), compatibilityDate: '2026-06-01', d1Databases: { DB: 'db' }, durableObjects: { ROOM: { className: 'Room', useSQLite: true } } },
    { name: 'updater', modules: true, script: w('updater.js'), compatibilityDate: '2026-06-01', d1Databases: { TEST_DB: 'db' },
      outboundService: req => { const p = new URL(req.url).pathname.split('/test/')[1]; const f = p && path.join(state.dist, p);
        return f && fs.existsSync(f) ? new MfResponse(fs.readFileSync(f, 'utf8')) : new MfResponse('no', { status: 404 }); } }
  ], port: 0 });
  const url = (await mf.ready).href.replace(/\/$/, '');
  const install = async d => { if (d) state.dist = d; const u = await mf.getWorker('updater'); await u.scheduled({});
    const want = fs.readFileSync(path.join(state.dist, 'build.txt'), 'utf8').trim();
    for (let i = 0; i < 100; i++) { const h = await (await fetch(url + '/api/health')).json().catch(() => ({})); if (h.build === want) return h; await new Promise(r => setTimeout(r, 300)); }
    throw new Error('build not installed'); };
  return { mf, url, install, close: () => mf.dispose() };
}

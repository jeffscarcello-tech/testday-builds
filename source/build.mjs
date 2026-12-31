// Builds dist/app.json + dist/build.txt for the updater.  Run: node source/build.mjs
// (Build script shape copied from CrankPulse build.mjs, read only original.)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { whatsNew } from './whatsnew.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), out = process.env.TDP_OUT || path.join(here, '..', 'dist');
fs.mkdirSync(out, { recursive: true });
const v = JSON.parse(fs.readFileSync(path.join(here, 'version.json'), 'utf8'));
const build = process.env.TDP_BUILD || v.build, label = process.env.TDP_LABEL || v.label;   // overrides are for tests only
if (!/^[A-Za-z0-9._-]{3,40}$/.test(build)) throw new Error('bad build name');
if (/['"]/.test(label)) throw new Error('no quotes in label');
const news = whatsNew(here, build, 'testdaypulse_lastbuild', !!process.env.TDP_BUILD);   // the lines at Update now (news.json)
const sub = t => t.replaceAll('__BUILD__', build).replaceAll('__LABEL__', label);
const read = f => fs.readFileSync(path.join(here, f), 'utf8');
const MODULES = ['util', 'sync', 'detect', 'timing', 'mov', 'qr', 'cam', 'link', 'app', 'pages'];
const svg = read('icon.svg').trim();
const mark = svg.replace('<svg ', '<svg aria-hidden="true" ');
const js = `const LOGO = ${JSON.stringify(mark)};\n` + MODULES.map(m => read('js/' + m + '.js')).join('\n');
if (/<\/script/i.test(js)) throw new Error('script end tag inside js');
const html = sub(read('index.html').replace('__MARK__', () => mark).replace('__JS__', () => js)).replace('</head>', () => news.head + '</head>'), sw = sub(read('sw.js')) + news.sw;
if (/__BUILD__|__LABEL__|__JS__/.test(html + sw)) throw new Error('placeholder left');
const browser = await chromium.launch();
async function png(size, square) {
  const s = square ? svg.replace(/ rx="112"/, '') : svg;
  const pg = await browser.newPage({ viewport: { width: size, height: size } });
  await pg.setContent(`<body style="margin:0;background:transparent">${s.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}`);
  const b = await pg.screenshot({ omitBackground: !square }); await pg.close(); return b.toString('base64');
}
const manifest = JSON.stringify({ name: 'TestDayPulse', short_name: 'TestDayPulse', start_url: '/', scope: '/', display: 'standalone', background_color: '#110e0d', theme_color: '#110e0d',
  icons: [{ src: `/icon-192.png?v=${build}`, sizes: '192x192', type: 'image/png' }, { src: `/icon-512.png?v=${build}`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] });
const app = { app: 'testdaypulse', build, label, html, sw, manifest, icon_svg: svg, i192: await png(192), i512: await png(512, true), apple: await png(180, true), files: {} };
await browser.close();
/* plain ASCII only, so the updater's 50,000-character parts never split a character */
const ascii = JSON.stringify(app).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
if (JSON.stringify(JSON.parse(ascii)) !== JSON.stringify(app)) throw new Error('app.json escape check failed');
fs.writeFileSync(path.join(out, 'app.json'), ascii);
fs.writeFileSync(path.join(out, 'build.txt'), build + '\n');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('built', build, label, ascii.length, 'bytes');

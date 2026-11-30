// Dev tool: OBS' "Local file" browser source serves the file as http://absolute/<path> (not file://).
// This script serves the pack under that origin inside headless Chrome and checks: fonts, live goal (CORS), relay SSE, alert + sound.
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.wav': 'audio/wav', '.png': 'image/png' };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.route('http://absolute/**', (r) => { const u = new URL(r.request().url()); const f = path.join(root, decodeURIComponent(u.pathname.replace(/^\/pack/, ''))); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
const logs = []; const mk = async (page, q) => { const p = await ctx.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(page + ' ' + m.type() + ': ' + m.text()); }); p.on('pageerror', (e) => logs.push(page + ' pageerror ' + e.message)); await p.goto('http://absolute/pack/' + page + q); return p; };
const g = await mk('camera-frame.html', '?debug=1'); await g.waitForTimeout(3500);
console.log('origin', await g.evaluate(() => location.origin), '| font', await g.evaluate(() => document.fonts.check('16px "Archivo Black"')), '| goal', JSON.stringify(await g.evaluate(() => window.__goal)));
const a = await mk('alerts.html', '?debug=1'); await a.waitForTimeout(1500);
console.log('alerts relay status:', await a.evaluate(() => window.__relay));
await fetch('http://127.0.0.1:8787/test?type=sub&user=OriginTest'); await a.waitForTimeout(1000);
console.log('alert via relay:', JSON.stringify(await a.evaluate(() => window.__lastAlert && [window.__lastAlert.title, window.__lastAlert.name])), '| sounds:', await a.evaluate(() => window.__alertSound));
const c = await mk('chat.html', '?debug=1'); await c.waitForTimeout(1200); await fetch('http://127.0.0.1:8787/test?type=chat&user=OriginTest&text=hello'); await c.waitForTimeout(800);
console.log('chat via relay: status', await c.evaluate(() => window.__relay), '| msgs', await c.evaluate(() => document.querySelectorAll('#box .m').length));
console.log('--- A) Local-file origin (http://absolute): relay calls may be blocked by newer Chromium ("not a secure context -> loopback"):');
console.log(logs.length ? logs.join('\n') : 'no console errors');
// B) pages served by the relay itself (recommended for alerts/chat): same origin as the relay -> no restrictions
logs.length = 0;
const mk2 = async (page, q) => { const p = await ctx.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(page + ' ' + m.type() + ': ' + m.text()); }); p.on('pageerror', (e) => logs.push(page + ' pageerror ' + e.message)); await p.goto('http://127.0.0.1:8787/' + page + q); return p; };
const a2 = await mk2('alerts.html', '?debug=1'); await a2.waitForTimeout(1500);
await fetch('http://127.0.0.1:8787/test?type=gift_sub&user=RelayServed&count=3'); await a2.waitForTimeout(1000);
console.log('--- B) relay-served http://127.0.0.1:8787/alerts.html -> relay:', await a2.evaluate(() => window.__relay), '| alert:', JSON.stringify(await a2.evaluate(() => window.__lastAlert && [window.__lastAlert.title, window.__lastAlert.name, window.__lastAlert.line])), '| sounds:', await a2.evaluate(() => window.__alertSound));
const c2 = await mk2('chat.html', '?debug=1'); await c2.waitForTimeout(1200); await fetch('http://127.0.0.1:8787/test?type=chat&user=RelayServed&text=hello'); await c2.waitForTimeout(800);
console.log('--- B) chat relay:', await c2.evaluate(() => window.__relay), '| msgs', await c2.evaluate(() => document.querySelectorAll('#box .m').length));
const g2 = await mk2('camera-frame.html', '?debug=1'); await g2.waitForTimeout(3000); console.log('--- B) goal:', JSON.stringify(await g2.evaluate(() => window.__goal)));
console.log(logs.length ? logs.join('\n') : '--- B) no console errors'); await b.close();

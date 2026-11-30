// Dev tool (NOT needed to use the pack): renders every page with headless Chrome via playwright-core,
// checks the console for errors and writes previews/*.png.   usage: node render-previews.mjs   (CHROME=/path/to/chrome)
import { chromium } from 'playwright-core';
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'previews'); const cap = path.join(root, 'previews', 'transparent'); fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(cap, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const url = (f, q = '') => pathToFileURL(path.join(root, f)).href + q;
const results = [];
const FAKECAM = `(() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:48px;top:128px;width:1280px;height:720px;z-index:-1;background:linear-gradient(135deg,#3a3f4a,#1d2230);display:flex;align-items:center;justify-content:center;font:32px monospace;color:#8fa3c0'; d.textContent = 'CAMERA (GoPro) 1280x720'; document.body.appendChild(d); })()`;
async function run(name, file, q, { wait = 2500, transparent = false, pre, check } = {}) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); const logs = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await p.goto(url(file, q)); if (pre) await p.evaluate(pre); await p.waitForTimeout(wait);
  const extra = check ? await p.evaluate(check) : {};
  const fonts = await p.evaluate(() => document.fonts.check('16px "Archivo Black"'));
  await p.screenshot({ path: path.join(transparent ? cap : out, name + '.png'), omitBackground: transparent });
  results.push({ name, file: file + q, consoleErrors: logs, fontLoaded: fonts, ...extra }); await p.close();
}
await run('starting-soon', 'starting-soon.html', '?min=5', { wait: 3500, check: () => window.__countdown });
await run('brb', 'brb.html', '', { wait: 4500 });
await run('ending', 'ending.html', '?next=%C4%8Eal%C5%A1%C3%AD+stream%3A+utorok+19%3A00', { wait: 5200 });
await run('just-chatting-frame', 'just-chatting-frame.html', '?current=7&target=25', { wait: 2500, pre: FAKECAM, check: () => window.__goal });
await run('cap-camera-frame', 'camera-frame.html', '?current=7&target=25', { transparent: true, check: () => window.__goal });
await run('cap-camera-frame-live', 'camera-frame.html', '?debug=1', { transparent: true, wait: 4000, check: () => window.__goal });
await run('cap-camera-frame-reached', 'camera-frame.html', '?current=25&target=25', { transparent: true });
await run('cap-alerts-follow', 'alerts.html', '?test=follow', { transparent: true, wait: 2300, check: () => ({ lastAlert: window.__lastAlert && window.__lastAlert.title, soundPlayed: window.__alertSound }) });
await run('cap-alerts-sub', 'alerts.html', '?test=sub', { transparent: true, wait: 2300 });
await run('cap-alerts-gift', 'alerts.html', '?test=gift_sub&lang=sk', { transparent: true, wait: 2300 });
await run('cap-alerts-resub', 'alerts.html', '?test=resub', { transparent: true, wait: 2300 });
await run('cap-alerts-follow-br', 'alerts.html', '?test=follow&pos=br', { transparent: true, wait: 2300 });
await run('cap-alerts-kicks', 'alerts.html', '?test=kicks', { transparent: true, wait: 2300 });
await run('cap-alerts-raid', 'alerts.html', '?test=host', { transparent: true, wait: 2300 });
await run('cap-chat-jc', 'chat.html', '?test=1&x=1392&y=196&w=464&h=640&size=22&max=14', { transparent: true, wait: 4500 });
await run('cap-now-playing', 'now-playing.html', '?test=1', { transparent: true, wait: 2600 });
await run('cap-now-playing-mini', 'now-playing.html', '?test=1&size=mini', { transparent: true, wait: 2600 });
await run('cap-now-playing-full', 'now-playing.html', '?test=1&size=full', { transparent: true, wait: 2600 });
await run('cap-now-playing-br', 'now-playing.html', '?test=1&pos=br&scale=1.3&x=40&y=40', { transparent: true, wait: 2600 });
await run('cap-chat', 'chat.html', '?test=1', { transparent: true, wait: 4500 });
await b.close();
fs.writeFileSync(path.join(out, 'test-report.json'), JSON.stringify(results, null, 2));
for (const r of results) console.log((r.consoleErrors.length ? 'FAIL ' : 'ok   ') + r.name, r.fontLoaded ? '' : '(FONT NOT LOADED)', JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !['name','file','consoleErrors','fontLoaded'].includes(k)))), r.consoleErrors.join(' | '));

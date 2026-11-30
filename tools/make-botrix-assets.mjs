// Dev tool: renders yellow line-icon PNGs (512x512, transparent) for BotRix alerts into botrix-assets/. usage: node tools/make-botrix-assets.mjs
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const out = path.join(root, 'botrix-assets'); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 512, height: 512 } });
await p.goto(pathToFileURL(path.join(root, 'starting-soon.html')).href); await p.waitForTimeout(500);
for (const n of ['follow', 'sub', 'gift', 'kicks', 'host']) {
  await p.evaluate((n) => { document.body.innerHTML = '<div id="x" style="position:absolute;left:0;top:0;width:512px;height:512px;display:flex;align-items:center;justify-content:center;background:transparent"><div style="width:440px;height:440px;border-radius:50%;background:#0b0b0d;border:6px solid #ffd23f;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 0 #0000">' + PX.icon(n, 230, '#ffd23f', 1.5) + '</div></div>'; document.body.style.background = 'transparent'; document.documentElement.style.background = 'transparent'; }, n);
  await p.screenshot({ path: path.join(out, n + '.png'), omitBackground: true });
}
await b.close(); console.log('ok');

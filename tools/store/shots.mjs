// The store's pictures and preview video, made from the game served at $URL (default
// http://127.0.0.1:8857/) with Playwright in Docker (mcr.microsoft.com/playwright:v1.49.1-noble,
// Chromium with SwiftShader WebGL). Writes into the folder given (the repository's store/):
//   node tools/store/shots.mjs <store folder> [--video]
import { chromium } from 'playwright';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

const out = process.argv[2] || 'store';
const base = (process.env.URL || 'http://127.0.0.1:8857/') + '?shots';
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
const wait = (p, ms) => p.waitForTimeout(ms);
const HIDE = '#top, #panel, #bhud, #title, #toast, .label3d { display: none !important; }';
const plaque = (sub) => `<div id="plaque" style="position:fixed;left:6%;top:9%;padding:22px 36px;background:linear-gradient(#f6edd6,#e4d2a8);border:2px solid #7a4a10;border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.5);font-family:FellSC,serif;color:#9e2a2b;text-align:center;z-index:99">
  <div style="font-size:min(8vw,96px);letter-spacing:6px;line-height:1">Guerra di Corsa</div>${sub ? `<div style="font-family:Fell,serif;font-style:italic;color:#3a2a1c;font-size:min(2.6vw,30px);margin-top:8px">${sub}</div>` : ''}</div>`;

async function open(w, h, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...extra });
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForFunction(() => window.__corsa, null, { timeout: 60000 });
  await wait(page, 1500);
  return { ctx, page };
}

async function titleArt(page, sub) {
  await page.addStyleTag({ content: HIDE });
  await page.evaluate(() => { const v = window.__corsa.view(); v.setWeather({ windFrom: 300, force: 3, sea: 1.2, hour: 17.8, fog: 0, cloud: 0.4 }); Object.assign(v.orbit, { cx: 10, cz: -10, r: 58, h: 6, a: 2.9, speed: 0.0, look: 8 }); });
  await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), plaque(sub));
  await wait(page, 2500);
}

await mkdir(out, { recursive: true });
// the cover, the itch cover and banners
for (const [name, w, h, sub] of [['cover', 1920, 1080, 'Capitano di galere nel Mediterraneo dei corsari, 1500–1650'], ['itch-cover', 630, 500, ''], ['itch-banner', 1920, 600, ''], ['itch-banner-960', 960, 300, '']]) {
  const { ctx, page } = await open(w, h);
  await titleArt(page, sub);
  await page.screenshot({ path: join(out, `${name}.png`) });
  await ctx.close();
}
// screenshots
{
  const { ctx, page } = await open(1920, 1080);
  await page.evaluate(() => window.__corsa.scenario('lepanto-1571'));
  await wait(page, 1500);
  await page.evaluate(() => { window.__corsa.close(); window.__corsa.look(0.12, -0.04); window.__corsa.order({ k: 'helm', cadence: 3 }); window.__corsa.speed(4); });
  await wait(page, 12000);
  await page.evaluate(() => window.__corsa.speed(1));
  await wait(page, 600);
  await page.screenshot({ path: join(out, 'screenshot-1-deck.png') });
  await page.evaluate(() => window.__corsa.tactical());
  await wait(page, 1500);
  await page.screenshot({ path: join(out, 'screenshot-3-tactical.png') });
  await page.evaluate(() => window.__corsa.act('menu-title'));
  await page.evaluate(() => window.__corsa.scenario('soccorso-1565'));
  await wait(page, 1500);
  await page.evaluate(() => { window.__corsa.close(); window.__corsa.look(0.6, 0.02); });
  await wait(page, 1500);
  await page.screenshot({ path: join(out, 'screenshot-2-night.png') });
  await ctx.close();
}
{
  const { ctx, page } = await open(1920, 1080);
  await page.evaluate(() => window.__corsa.start({ seed: 5, year: 1593, patron: 'tuscany' }));
  await wait(page, 2500);
  await page.screenshot({ path: join(out, 'screenshot-4-harbour.png') });
  await page.evaluate(() => window.__corsa.chart());
  await wait(page, 3000);
  await page.evaluate(() => { window.CorsaChart.focus(14, 39, 1500); });
  await wait(page, 800);
  await page.screenshot({ path: join(out, 'screenshot-5-chart.png') });
  await ctx.close();
}
{
  // the telescope on a ship sighted
  const { ctx, page } = await open(1920, 1080);
  await page.evaluate(() => window.__corsa.scenario('focchies-1649'));
  await wait(page, 1500);
  await page.evaluate(() => {
    window.__corsa.close();
    const b = window.__corsa.battle(); const fs = b.B.ships[0]; const o = b.B.ships[6];
    window.__corsa.look(-(Math.atan2(o.x - fs.x, o.y - fs.y) - fs.h), 0.0); window.__corsa.scope(true);
  });
  await wait(page, 3500);
  await page.screenshot({ path: join(out, 'screenshot-6-telescope.png') });
  await ctx.close();
}
if (process.argv.includes('--video')) {
  const vdir = join(out, '.video');
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, recordVideo: { dir: vdir, size: { width: 1280, height: 720 } } });
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForFunction(() => window.__corsa, null, { timeout: 60000 });
  await wait(page, 4000);
  await page.evaluate(() => window.__corsa.scenario('lepanto-1571'));
  await wait(page, 800);
  await page.evaluate(() => { window.__corsa.close(); window.__corsa.order({ k: 'helm', cadence: 3 }); window.__corsa.speed(4); window.__corsa.signal('chase'); });
  await wait(page, 5000);
  for (let k = 0; k < 20; k++) { await page.evaluate((a) => window.__corsa.look(a, -0.05), -0.6 + k * 0.06); await wait(page, 150); }
  await page.evaluate(() => window.__corsa.scope(true));
  await wait(page, 3000);
  await page.evaluate(() => { window.__corsa.scope(false); window.__corsa.tactical(); });
  await wait(page, 4000);
  await page.evaluate(() => window.__corsa.act('menu-title'));
  await page.evaluate(() => window.__corsa.scenario('soccorso-1565'));
  await wait(page, 1000);
  await page.evaluate(() => { window.__corsa.close(); window.__corsa.look(0.5, 0.05); });
  await wait(page, 4000);
  await page.evaluate(() => { window.__corsa.act('menu-title'); window.__corsa.start({ seed: 5, year: 1593, patron: 'tuscany' }); });
  await wait(page, 3500);
  await page.evaluate(() => window.__corsa.chart());
  await wait(page, 3500);
  await ctx.close();
  const f = (await readdir(vdir)).find((x) => x.endsWith('.webm'));
  await rename(join(vdir, f), join(out, 'preview.webm'));
  await rm(vdir, { recursive: true });
}
await browser.close();
console.log('store art written to', out);

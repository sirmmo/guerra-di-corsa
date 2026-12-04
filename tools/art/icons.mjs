// Saves the icons drawn by tools/art/icons.html: run with the game served at $URL (default
// http://127.0.0.1:8857/) and Playwright (the Docker image mcr.microsoft.com/playwright:v1.49.1-noble):
//   node tools/art/icons.mjs <output folder: the repository's icons/>
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';

const out = process.argv[2] || 'icons';
const base = process.env.URL || 'http://127.0.0.1:8857/';
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${base}tools/art/icons.html`);
await page.waitForFunction(() => window.__icons);
const icons = await page.evaluate(() => window.__icons);
for (const { name, data } of icons) {
  const file = join(out, `${name}.png`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(data.split(',')[1], 'base64'));
}
console.log(`${icons.length} icons written to ${out}`);
await browser.close();

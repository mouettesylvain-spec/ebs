// Renders site/video/index.html frame by frame into JPEGs (render(t) is deterministic).
//   node capture.mjs frames <outdir> [fps=30]      every frame, then encode with ffmpeg (README.md)
//   node capture.mjs stills <outdir> t1 t2 …       a few frames, to review a scene
// Needs Playwright's Chromium (web/node_modules, `npx playwright install chromium`).
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../web/package.json'));
const { chromium } = require('playwright');

const [mode, out, ...rest] = process.argv.slice(2);
if (!['frames', 'stills'].includes(mode) || !out) {
  console.error('usage: node capture.mjs frames <outdir> [fps] | stills <outdir> t…');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(pathToFileURL(join(here, 'index.html')).href);
await page.evaluate(() => window.ready);
const total = await page.evaluate(() => window.TOTAL);

const shoot = async (t, file) => {
  await page.evaluate((x) => window.render(x), t);
  await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
};
if (mode === 'stills') {
  for (const t of rest.map(Number)) await shoot(t, join(out, `t${String(t).padStart(6, '0')}.jpg`));
} else {
  const fps = Number(rest[0] || 30);
  const n = Math.round(total * fps);
  for (let f = 0; f < n; f++) {
    await shoot(f / fps, join(out, `${String(f).padStart(5, '0')}.jpg`));
    if (f % 300 === 0) console.log(`${f}/${n}`);
  }
}
console.log(`total ${total} s`);
await browser.close();

#!/usr/bin/env node
// Blender 3D device shots for the film (opening fly-in + closing pull-out), cached per profile.
//
//   node competition/scripts/blender.mjs --preview      1920×1080 @ 30 fps  (opening 8 s = 240 frames, closing 6.5 s = 195)
//   node competition/scripts/blender.mjs --master       3840×2160 @ 60 fps
//   flags: --force (re-render)  --samples=N  --step=N / --frames=0,60 (tests)  --only=opening|closing
//   env:   BLENDER_PY (python with bpy, default python3) · CHROMIUM_PATH (Chromium for Playwright)
//
// 1. Captures the two screen textures from the built page (competition-deliverables/web-embed/index.html):
//    the 16:9 web home (view=web, 1280×720 design) and the ROG Phone home (view=phone, 412×934 design) at demo t=1.2 (the frame the film lands on).
// 2. Reads where the stage display sits in the 16:9 frame (MixView at demo t≈2, settled): the "land rect".
//    The opening ends — and the closing starts — with the 3D display exactly on that rect, front-facing.
// 3. Runs competition/blender/devices.py for each shot into
//    competition-deliverables/.cache/blender/<profile>-<hash>/{opening,closing}/00000.webp …
//    The key covers devices.py, this script, the profile/samples and the demo UI sources (not the PNG bytes),
//    so unchanged inputs reuse both the captured textures and the rendered frames.
// Prints the cache dir on the last line (the film page takes it as ?b3d=<path relative to web-embed/>).
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'competition-deliverables');
const PAGE = join(OUT, 'web-embed', 'index.html');
const PY = process.env.BLENDER_PY || 'python3';
const SCRIPT = join(ROOT, 'competition', 'blender', 'devices.py');

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => { const a = argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : d; };
const MASTER = flag('master');
// Master: the 3D flight is rendered at 1080p60 and scaled ×2 in the 4K page; its landing frame crossfades into the crisp 2D UI.
const P = MASTER ? { name: 'master', w: 1920, h: 1080, fps: 60, samples: 8, tex: 3 } : { name: 'preview', w: 1920, h: 1080, fps: 30, samples: 6, tex: 2 };
const SAMPLES = Number(opt('samples', P.samples));
const SHOTS = opt('only', 'opening,closing').split(',');
const DUR = { opening: 8, closing: 6.5 };   // must match devices.py and the film (opening lt 12–20, closing lt 0–6.5)

export const SHOT_DUR = DUR;

async function capture(texDir) {
  mkdirSync(texDir, { recursive: true });
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  const shot = async (view, vp, dsf, file) => {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dsf, colorScheme: 'light' });
    const page = await ctx.newPage();
    await page.goto(`${pathToFileURL(PAGE).href}?${new URLSearchParams({ mode: 'render', view, t: '1.2' })}`);
    await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
    await page.evaluate(() => new Promise((r) => { window.render(1.2); requestAnimationFrame(() => requestAnimationFrame(r)); }));
    await page.screenshot({ path: file, type: 'png' });
    await ctx.close();
  };
  await shot('web', { width: 1280, height: 720 }, P.tex, join(texDir, 'screen_16x9.png'));
  await shot('phone', { width: 412, height: 934 }, P.tex * 2, join(texDir, 'screen_phone.png'));
  // land rect: the stage display (outer edge incl. bezel) in the 1920×1080 mix frame, once settled
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`${pathToFileURL(PAGE).href}?${new URLSearchParams({ mode: 'render', view: 'mix' })}`);
  await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
  const rect = await page.evaluate(() => {
    window.render(2.0);
    const d = document.querySelector('.view.mix .st-display');
    const prevT = d.style.transform;
    d.style.transform = 'none'; // the settled pose (envelope → 1) is translate(0,0) scale(1): measure without the entry ease
    const r = d.getBoundingClientRect();
    d.style.transform = prevT;
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 100) / 100);
  });
  await browser.close();
  return rect;
}

function run(args) {
  return new Promise((res, rej) => {
    const p = spawn(PY, [SCRIPT, '--', ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
    let last = '';
    p.stdout.on('data', (b) => {
      for (const line of b.toString().split('\n')) if (line.includes('Cycles GPU') || line.includes('unavailable, using CPU')) process.stdout.write(`\n  ${line.trim()}\n`); else if (line.startsWith('[blender]')) { last = line; process.stdout.write(`\r  ${line.slice(10).padEnd(70)}`); }
    });
    p.on('close', (c) => { process.stdout.write('\n'); c === 0 ? res(last) : rej(new Error(`devices.py exited ${c}`)); });
  });
}

// Cache key (stable): devices.py + this script + profile + samples + the demo UI sources that decide what the
// screens show and where the stage display sits. Captured PNG bytes are NOT hashed (GPU raster differs by bits and
// web-embed is rebuilt often); textures + land rect are captured once per key and reused.
const UI_SRC = ['web.js', 'app.js', 'ui.js', 'web.css', 'app.css', 'styles.css', 'ui.css', 'stage.js', 'stage.css'].map((f) => join(ROOT, 'competition', 'src', 'embed', f));
const hash = createHash('sha1');
for (const f of [SCRIPT, fileURLToPath(import.meta.url), ...UI_SRC]) hash.update(f.split('/').pop()).update(readFileSync(f));
hash.update(JSON.stringify({ name: P.name, w: P.w, h: P.h, fps: P.fps, tex: P.tex, SAMPLES, DUR }));
const id = hash.digest('hex').slice(0, 12);
const dir = join(OUT, '.cache', 'blender', `${P.name}-${id}`);
const texDir = join(dir, 'textures');
console.log(`Blender 3D 裝置鏡頭 · ${P.name} ${P.w}×${P.h} @ ${P.fps}fps · samples ${SAMPLES} · key ${id}`);
let rect;
const rectFile = join(texDir, 'rect.json');
if (existsSync(rectFile) && existsSync(join(texDir, 'screen_16x9.png')) && existsSync(join(texDir, 'screen_phone.png'))) {
  rect = JSON.parse(readFileSync(rectFile, 'utf8'));
  console.log('  沿用快取的螢幕貼圖與落點');
} else {
  if (!existsSync(PAGE)) { console.error('✗ 先執行 npm run demo:build'); process.exit(1); }
  rect = await capture(texDir);
  writeFileSync(rectFile, JSON.stringify(rect));
}
console.log(`  land rect (1920 空間) ${rect.join(', ')}`);
const test = opt('step') || opt('frames');
for (const shot of SHOTS) {
  const out = join(dir, shot);
  const n = Math.round(DUR[shot] * P.fps);
  const have = existsSync(out) ? readdirSync(out).filter((f) => f.endsWith('.webp')).length : 0;
  if (!flag('force') && !test && have >= n) { console.log(`  ${shot}: 沿用快取 ${have} 格`); continue; }
  await run(['--shot', shot, '--w', String(P.w), '--h', String(P.h), '--fps', String(P.fps), '--out', out,
    '--ipad', join(texDir, 'screen_16x9.png'), '--phone', join(texDir, 'screen_phone.png'),
    '--land-rect', rect.join(','), '--rect-space', '1920', '--samples', String(SAMPLES),
    ...(opt('step') ? ['--step', opt('step')] : []), ...(opt('frames') ? ['--frames', opt('frames')] : [])]);
}
writeFileSync(join(dir, 'info.json'), JSON.stringify({ profile: P, samples: SAMPLES, rect, dur: DUR }, null, 2));
console.log(relative(join(OUT, 'web-embed'), dir));

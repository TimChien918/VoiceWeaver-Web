#!/usr/bin/env node
// motion-showreel frame-by-frame renderer for the competition deliverables.
//
//   npm run render:preview   → 1080p 30fps  (competition-deliverables/preview/)
//   npm run render:master    → 4K UHD 60fps (competition-deliverables/full-master, clips-16x9, clips-phone-vertical)
//   flags: --only=mix,stage,ui,phone,layers   --no-alpha (skip ProRes 4444)   --from=12 --to=20 (test a range)
//          --force (ignore the segment cache and re-render every segment)
//
// Segmented rendering: every pass is cut at the storyboard keyframes (chapters, 有人/無人 switches, phone
// close-ups). Each segment is its own encode in competition-deliverables/.cache/, with a fingerprint of
// the visible scene state at probe frames. On the next run only segments whose fingerprint changed are re-rendered; the rest
// are reused, then all segments are joined losslessly (concat, -c copy) and the audio is muxed once.
// Segments share no state: every frame is render(t) from scratch, so nothing from a previous frame survives.
//
// Outputs (虛實混剪 = iPad live footage + these 4K plates, cut in DaVinci Resolve):
//   full-master/full_complete_demo_4k.mp4            reference cut: stage + phone close-ups, 有人物/無人物 segments
//   clips-16x9/with-figures/  stage_*.mp4             有人物指向版: silhouettes point at the screen (every chapter)
//   clips-16x9/ui-only/       ui16_*.mp4 + _alpha.mov 無人物純介面版: the web UI full-bleed, no stage margins
//   clips-phone-vertical/     phone_*.mp4 + _alpha.mov ROG Phone 5s 20.4:9 (1694×3840), framed alpha for 3D flips
//   clips-16x9/layers/        figures_alpha.mov       人物指向層 (only the silhouettes, same timing as the master)
//                             device3d_alpha.mov      3D 轉場層 (the display swinging in 3D ↔ flat 2D full-bleed)
//
// M1-safe by design: ONE browser, ONE page, frames rendered strictly in sequence (concurrency = 1),
// each screenshot piped straight into FFmpeg's stdin with back-pressure — no PNG files ever touch the disk.
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, statSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'); // repo root
const OUT = join(ROOT, 'competition-deliverables');
const PAGE = join(OUT, 'web-embed', 'index.html');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => { const a = argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : d; };
const MASTER = flag('master');
const ALPHA = !flag('no-alpha');
const ONLY = opt('only', 'mix,stage,ui,phone,layers').split(',');
const FORCE = flag('force');

// Profiles. Master = DaVinci Resolve (free, macOS) friendly: UHD, CFR 60, H.264 High 8-bit 4:2:0 bt709,
// CRF 12, closed 0.5 s GOP for smooth scrubbing, faststart, AAC 48 kHz 320 kbps.
const P = MASTER
  ? { name: 'master', fps: 60, stage: [3840, 2160], phone: [1694, 3840], img: 'png', crf: 12, preset: 'slow' }
  : { name: 'preview', fps: 30, stage: [1920, 1080], phone: [846, 1920], img: 'jpeg', crf: 20, preset: 'veryfast' };

const TL = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'embed', 'timeline.js')).href);
// Keyframes = every point where the storyboard changes shot: chapters, 有人/無人, phone close-ups.
const KEYS = [...new Set([0, TL.DUR, ...TL.CHAPTERS.map((c) => c.t0), ...TL.CAST_SEGMENTS.flatMap((c) => [c.t0, c.t1]), ...TL.CLOSEUPS.flat()]
  .map((x) => Math.round(x * 10) / 10))].filter((x) => x >= 0 && x <= TL.DUR).sort((a, b) => a - b);
export const SEGMENTS = KEYS.slice(0, -1).map((a, i) => [a, KEYS[i + 1]]);

const CHAPTERS = [
  ['01_intro', 0, 5], ['02_aac', 5, 19], ['03_compose', 19, 33], ['04_settings', 33, 54],
  ['05_rehab', 54, 64], ['06_report', 64, 73], ['07_outro', 73, 79],
];

function need(bin) {
  const r = spawnSync(bin, ['-version'], { encoding: 'utf8' });
  if (r.error) { console.error(`\n✗ 找不到 ${bin}。macOS 請先安裝：brew install ffmpeg\n`); process.exit(1); }
}

const x264 = (crf, preset, fps) => [
  '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-profile:v', 'high',
  '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-r', String(fps), '-fps_mode', 'cfr', '-g', String(fps / 2), '-keyint_min', String(fps / 2), '-sc_threshold', '0',
  '-movflags', '+faststart',
];
const aac = ['-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2'];

function encoder(outFile, { fps, size, img, alpha, audio }) {
  const vin = ['-f', 'image2pipe', '-framerate', String(fps), '-c:v', img === 'png' ? 'png' : 'mjpeg', '-i', 'pipe:0'];
  const ain = audio ? ['-i', audio] : [];
  const scale = `scale=${size[0]}:${size[1]}:flags=lanczos`;
  let vout;
  if (alpha) vout = ['-vf', `${scale},format=yuva444p10le`, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16', '-vendor', 'apl0', '-r', String(fps)];
  else { vout = x264(P.crf, P.preset, fps); vout[vout.indexOf('-vf') + 1] = `${scale},${vout[vout.indexOf('-vf') + 1]}`; }
  const args = ['-y', '-hide_banner', '-loglevel', 'error', ...vin, ...ain, '-map', '0:v', ...(audio ? ['-map', '1:a', ...aac, '-shortest'] : []), ...vout, outFile];
  const ff = spawn(FFMPEG, args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c} for ${outFile}`)))));
  const write = (buf) => (ff.stdin.write(buf) ? Promise.resolve() : new Promise((r) => ff.stdin.once('drain', r)));
  return { write, end: async () => { ff.stdin.end(); await done; } };
}

async function renderPass(browser, { label, view, viewport, size, alpha = false, cast = 'auto', touch = true, layer, outFile, audio, from = 0, to }) {
  const dsf = size[0] / viewport[0];
  const ctx = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, deviceScaleFactor: dsf, colorScheme: 'light', reducedMotion: 'no-preference' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(`  [${label}] page error:`, e.message));
  const params = { mode: 'render', view, cast, ...(touch ? {} : { touch: '0' }), ...(alpha ? { frame: '1', transparent: '1' } : {}), ...(layer ? { layer } : {}) };
  await page.goto(`${pathToFileURL(PAGE).href}?${new URLSearchParams(params)}`);
  await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
  const dur = await page.evaluate('window.DUR');
  const end = Math.min(to ?? dur, dur);
  // Raw CDP capture (optimizeForSpeed) is markedly faster than page.screenshot on 4K frames.
  const cdp = await ctx.newCDPSession(page);
  if (alpha) await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const fmt = alpha ? 'png' : P.img;
  const ext = alpha ? 'mov' : 'mp4';
  const passId = createHash('sha1').update(JSON.stringify({ P, size, viewport, params })).digest('hex').slice(0, 12);
  const cacheDir = join(OUT, '.cache', `${relative(OUT, outFile).replace(/[\/]/g, '__').replace(/\.(mp4|mov)$/, '')}-${passId}`);
  mkdirSync(cacheDir, { recursive: true });
  const segs = SEGMENTS.map(([a, b]) => [Math.max(a, from), Math.min(b, end)]).filter(([a, b]) => b - a > 1e-6);
  const shot = async (t, small) => {
    // wait two animation frames after render(t) so the capture is guaranteed to show this frame's paint
    // (capturing straight away can return the previous frame on heavy glass scenes → duplicate + jump)
    await page.evaluate((t) => new Promise((done) => { window.render(t); requestAnimationFrame(() => requestAnimationFrame(done)); }), t);
    const o = small ? { format: 'jpeg', quality: 70, clip: { x: 0, y: 0, width: viewport[0], height: viewport[1], scale: 0.125 / dsf } } : { format: fmt, ...(fmt === 'jpeg' ? { quality: 94 } : {}) };
    const { data } = await cdp.send('Page.captureScreenshot', { ...o, optimizeForSpeed: true, captureBeyondViewport: false, fromSurface: true });
    return Buffer.from(data, 'base64');
  };
  const files = [];
  let rendered = 0, reused = 0;
  const t0 = Date.now();
  const fresh = async () => { // every segment starts from a freshly loaded page: no state crosses a segment boundary
    await page.reload();
    await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
    if (alpha) await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  };
  for (const [a, b] of segs) {
    const f0 = Math.round(a * P.fps), f1 = Math.round(b * P.fps);
    await fresh();
    const segFile = join(cacheDir, `${String(f0).padStart(6, '0')}-${String(f1).padStart(6, '0')}.${ext}`);
    // fingerprint: state probes every 0.2 s plus the first and last frame of the segment
    const fp = createHash('sha1');
    const probes = [f0, f1 - 1];
    for (let x = f0; x < f1; x += Math.max(1, Math.round(P.fps * 0.2))) probes.push(x);
    // DOM state of every visible element (deterministic; GPU raster of glass/3D can differ by a few bits)
    for (const fr of [...new Set(probes)].sort((x, y) => x - y)) { await page.evaluate((t) => window.render(t), fr / P.fps); fp.update(await page.evaluate(() => window.frameState())); }
    const sig = fp.digest('hex');
    const sigFile = segFile + '.sig';
    files.push(segFile);
    if (!FORCE && existsSync(segFile) && existsSync(sigFile) && readFileSync(sigFile, 'utf8') === sig) { reused++; continue; }
    rmSync(sigFile, { force: true });
    await fresh();
    const enc = encoder(segFile, { fps: P.fps, size, img: fmt, alpha });
    for (let i = f0; i < f1; i++) {
      await enc.write(await shot(i / P.fps, false));
      if ((i - f0) % P.fps === 0 || i === f1 - 1) process.stdout.write(`\r  ${label.padEnd(18)} 片段 ${a.toFixed(1)}–${b.toFixed(1)}s  ${String(i - f0 + 1).padStart(5)}/${f1 - f0}   `);
    }
    await enc.end();
    writeFileSync(sigFile, sig);
    rendered++;
  }
  process.stdout.write(`\r  ${label.padEnd(18)} 重算 ${rendered} 段、沿用 ${reused} 段（共 ${segs.length} 段）· ${Math.round((Date.now() - t0) / 1000)}s          \n`);
  await ctx.close();
  // join losslessly, then add the audio once
  const list = join(cacheDir, 'concat.txt');
  writeFileSync(list, files.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, ...(audio ? ['-i', audio] : []),
    '-map', '0:v', ...(audio ? ['-map', '1:a', ...aac, '-shortest'] : []), '-c:v', 'copy', ...(ext === 'mp4' ? ['-movflags', '+faststart'] : []), outFile];
  const r = spawnSync(FFMPEG, args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`concat failed: ${outFile}`);
}

async function renderAudio(browser, file) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const page = await ctx.newPage();
  await page.goto(`${pathToFileURL(PAGE).href}?mode=render&view=stage`);
  await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
  const b64 = await page.evaluate(() => window.renderAudio());
  writeFileSync(file, Buffer.from(b64, 'base64'));
  await ctx.close();
}

function cut(src, dst, a, b, withAudio = true) {
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(a), '-to', String(b), '-i', src,
    ...x264(P.crf, P.preset, P.fps).filter((v, i, arr) => !(v === '-vf' || arr[i - 1] === '-vf')),
    ...(withAudio ? aac : ['-an']), dst];
  const r = spawnSync(FFMPEG, args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`cut failed: ${dst}`);
}

function probe(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,profile,width,height,r_frame_rate,pix_fmt,color_space,sample_rate,bit_rate:format=duration,bit_rate', '-of', 'json', file], { encoding: 'utf8' });
  try { return JSON.parse(r.stdout); } catch { return null; }
}

function writeManifest() {
  const rows = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : rows.push(p); } };
  walk(OUT);
  const media = rows.filter((p) => /\.(mp4|mov)$/.test(p)).sort();
  const lines = media.map((p) => {
    const j = probe(p), v = j?.streams?.find((s) => s.codec_type === 'video'), a = j?.streams?.find((s) => s.codec_type === 'audio');
    const fps = v ? eval(v.r_frame_rate).toFixed(2).replace(/\.00$/, '') : '';
    const mb = (statSync(p).size / 1048576).toFixed(1);
    const rel = relative(OUT, p);
    const who = rel.includes('figures_alpha') ? '人物指向層（透明）' : rel.includes('device3d') ? '3D 轉場層（透明）' : rel.includes('with-figures') ? '有人物（小黑人/小白人指向）' : rel.startsWith('full-master') || rel.includes('full_complete') ? '交替（見下方段落表）' : '無人物 · 適合疊加實拍';
    return `| \`${rel}\` | ${who} | ${v ? `${v.width}×${v.height}` : ''} | ${fps} | ${v ? `${v.codec_name} ${v.profile || ''} ${v.pix_fmt || ''} ${v.color_space || ''}`.trim() : ''} | ${a ? `${a.codec_name} ${a.sample_rate / 1000}kHz ${Math.round((a.bit_rate || 0) / 1000)}k` : '—'} | ${Number(j?.format?.duration || 0).toFixed(2)}s | ${mb} MB |`;
  });
  const md = `# competition-deliverables · 檔案規格清單

產生時間：${new Date().toISOString()}　·　模式：${flag('manifest-only') ? '（尚未算圖）' : P.name}

| 檔案 | 人物 | 解析度 | fps | 視訊 | 音訊 | 長度 | 大小 |
|---|---|---|---|---|---|---|---|
${lines.join('\n') || '| （尚未算圖：在 M1 執行 npm run render:master） | | | | | | | |'}

## 章節與段落（完整動畫參考版）
| 時間 | 章節 | 小人 | 手機特寫 |
|---|---|---|---|
| 0–5s | 開場 VoiceWeaver | 有（兩人揮手） | — |
| 5–19s | 圖卡：點「我／想要／喝水」→ 朗讀 | 有（指向圖卡、朗讀鍵） | 11.0–15.8s 朗讀鍵（近拍，不帶人） |
| 19–33s | 重組：碎詞 → 三個候選句 → 確認朗讀 | **無**（介面滿版，可翻飛） | — |
| 33–54s | 設定 › 偏好：玻璃效果 毛玻璃／不用毛玻璃、透明度／模糊度、深色 ↔ 淺色、視覺輔助 標準／色盲友善／低視力 | 有（深色時變白色剪影） | 40.0–43.4s 設定頁滑桿（近拍，不帶人） |
| 54–64s | 復健：選句、錄音光圈、92 分 | **無**（介面滿版） | — |
| 64–73s | 報表：週趨勢、點今天 → 右側抽屜 | 有（指向表格列） | 67.2–72.0s 表格展開（近拍，不帶人） |
| 73–79s | 收尾 VoiceWeaver | 有（兩人揮手） | — |

人物：固定兩位（左右各一），依 55 吋顯示器真實比例（約 170 cm 對 122×69 cm），手停在螢幕邊框，不遮介面。

## 規格
- 母帶：3840×2160 UHD · CFR 60 · H.264 High 8-bit yuv420p · bt709 (tv range) · CRF 12 · GOP 30（-g 30 -keyint_min 30）· +faststart
- 音訊：AAC 48 kHz 320 kbps · 僅 Web Audio 合成（無語音）· 400–2000 Hz 帶通 · DynamicsCompressor + 固定 Master Gain
- 手機直式：1694×3840（20.4:9 · ROG Phone 5s 外框）· H.264 .mp4 ＋ ProRes 4444 .mov（含 Alpha，外框外透明）
- 16:9 無人物純介面：3840×2160 介面滿版（無舞台邊距）· H.264 .mp4 ＋ ProRes 4444 .mov（圓角外透明）
- ProRes 4444 檔案很大（4K 60fps 約每分鐘 8–10 GB），只在需要翻飛合成時匯入達芬奇
- web-embed/index.html：單一檔案、無 <video>。預設＝iPad 實拍純淨模式；?mode=tutorial＝App 內教學播放（1080p · DPR ≤ 1.5）；?mode=render＝算圖
`;
  writeFileSync(join(OUT, 'manifest.md'), md);
}

// ───────── main ─────────
if (flag('manifest-only')) { writeManifest(); console.log('✓ manifest.md'); process.exit(0); }
need(FFMPEG);
if (!existsSync(PAGE)) { console.error('✗ 找不到 web-embed/index.html，請先執行 npm run build'); process.exit(1); }
const dirs = MASTER
  ? { full: join(OUT, 'full-master'), stage: join(OUT, 'clips-16x9'), phone: join(OUT, 'clips-phone-vertical') }
  : { full: join(OUT, 'preview'), stage: join(OUT, 'preview', 'clips-16x9'), phone: join(OUT, 'preview', 'clips-phone-vertical') };
Object.values(dirs).forEach((d) => mkdirSync(d, { recursive: true }));
const from = Number(opt('from', 0)), to = opt('to') ? Number(opt('to')) : undefined;
const partial = from > 0 || to != null;

console.log(`▶ ${P.name}: ${P.stage.join('×')} @ ${P.fps}fps · 單一瀏覽器、循序算圖、Pipe → FFmpeg`);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const tmp = join(tmpdir(), `gs-render-${process.pid}`);
mkdirSync(tmp, { recursive: true });
try {
  const wav = join(tmp, 'audio.wav');
  await renderAudio(browser, wav);
  console.log('  ♪ 音訊：Web Audio 離線算圖完成（400–2000 Hz · 壓縮器 · 固定增益）');
  const audio = partial ? undefined : wav;
  const suffix = partial ? `_${from}-${to ?? 'end'}` : '';

  if (ONLY.includes('mix')) {
    const name = MASTER ? 'full_complete_demo_4k.mp4' : 'full_complete_demo_preview.mp4';
    await renderPass(browser, { label: '完整動畫參考版', view: 'mix', viewport: [1920, 1080], size: P.stage, outFile: join(dirs.full, name.replace('.mp4', `${suffix}.mp4`)), audio, from, to });
  }
  if (ONLY.includes('stage')) {
    const d = join(dirs.stage, 'with-figures'); mkdirSync(d, { recursive: true });
    const full = join(d, `stage_figures_full${suffix}.mp4`);
    await renderPass(browser, { label: '16:9 有人物', view: 'stage', cast: 'on', viewport: [1920, 1080], size: P.stage, outFile: full, audio, from, to });
    if (!partial) for (const [n, a, b] of CHAPTERS) cut(full, join(d, `stage_figures_${n}.mp4`), a, b);
  }
  if (ONLY.includes('ui')) {
    const d = join(dirs.stage, 'ui-only'); mkdirSync(d, { recursive: true });
    const full = join(d, `ui16_full${suffix}.mp4`);
    await renderPass(browser, { label: '16:9 無人物純介面', view: 'web', cast: 'off', viewport: [1280, 720], size: P.stage, outFile: full, audio, from, to });
    if (!partial) for (const [n, a, b] of CHAPTERS.slice(1, -1)) cut(full, join(d, `ui16_${n}.mp4`), a, b);
    if (ALPHA) await renderPass(browser, { label: '16:9 介面 ProRes 4444', view: 'web', cast: 'off', alpha: true, viewport: [1280, 720], size: P.stage, outFile: join(d, `ui16_full_alpha${suffix}.mov`), from, to });
  }
  if (ONLY.includes('layers') && ALPHA) {
    const d = join(dirs.stage, 'layers'); mkdirSync(d, { recursive: true });
    await renderPass(browser, { label: '人物指向層 4444', view: 'stage', layer: 'figures', alpha: true, viewport: [1920, 1080], size: P.stage, outFile: join(d, `figures_alpha${suffix}.mov`), from, to });
    await renderPass(browser, { label: '3D 轉場層 4444', view: 'stage', layer: 'device', alpha: true, viewport: [1920, 1080], size: P.stage, outFile: join(d, `device3d_alpha${suffix}.mov`), from, to });
  }
  if (ONLY.includes('phone')) {
    const full = join(dirs.phone, `phone_rog5s_full${suffix}.mp4`);
    await renderPass(browser, { label: '手機直式 20.4:9', view: 'phone', viewport: [412, 934], size: P.phone, outFile: full, audio, from, to });
    if (!partial) for (const [n, a, b] of CHAPTERS.slice(1, -1)) cut(full, join(dirs.phone, `phone_${n}.mp4`), a, b);
    if (ALPHA) await renderPass(browser, { label: '手機 ProRes 4444', view: 'phone', alpha: true, viewport: [412, 934], size: P.phone, outFile: join(dirs.phone, `phone_rog5s_framed_alpha${suffix}.mov`), from, to });
  }
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
writeManifest();
console.log(`✓ 完成 → ${relative(process.cwd(), OUT)}/  （規格清單：manifest.md）`);

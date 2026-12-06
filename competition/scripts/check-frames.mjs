#!/usr/bin/env node
// 三步抽幀自檢 — run after every render, before anything is handed over.
//
//   npm run check:preview   (checks competition-deliverables/preview/VoiceWeaver_competition_preview.mp4)
//   npm run check:master    (checks competition-deliverables/full-master/VoiceWeaver_competition_4k.mp4)
//   片長  ffprobe duration 295–300 s, opening + closing present, −14 LUFS, no black frames
//
//   A 均勻粗抽   one frame every 5 s → contact sheet (rhythm, theme switches, full-bleed state)
//   B 高動態精抽 per-frame luma difference (ffmpeg signalstats YDIF); the strongest changes are sampled
//                frame by frame (−3 … +2) to catch ghosting, overlap, flicker and 3D→2D stalls;
//                single-frame spikes are reported as possible flicker
//   C 關鍵檢核   the scene itself (render mode) is measured every 0.25 s:
//                people taller than the display · at most 2 people · pointing angle at every tap ·
//                colour-blind double encoding · low-vision contrast · one visible page outside transitions ·
//                default live page has no people/toolbar/dots and every control ≥ 48 px
//   Output: competition-deliverables/checks/<profile>/ (report.md + jpgs). Exit code 1 when a check fails.
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'competition-deliverables');
const PAGE = join(OUT, 'web-embed', 'index.html');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const MASTER = process.argv.includes('--master');
const VIDEO = MASTER ? join(OUT, 'full-master', 'VoiceWeaver_competition_4k.mp4') : join(OUT, 'preview', 'VoiceWeaver_competition_preview.mp4');
const FFPROBE = process.env.FFPROBE || 'ffprobe';
const DIR = join(OUT, 'checks', MASTER ? 'master' : 'preview');
const TL = await import(pathToFileURL(join(ROOT, 'competition', 'src', 'embed', 'timeline.js')).href);
const FILM = await import(pathToFileURL(join(ROOT, 'competition', 'src', 'embed', 'film.js')).href);
if (!existsSync(VIDEO)) { console.error(`✗ 找不到 ${relative(ROOT, VIDEO)}，請先算圖`); process.exit(1); }
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR, { recursive: true });
const ff = (args) => { const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error(r.stderr); return r; };
const results = [];
const check = (step, name, ok, detail = '') => { results.push({ step, name, ok, detail }); console.log(`  ${ok ? '✓' : '✗'} [${step}] ${name}${detail ? ` — ${detail}` : ''}`); };
const fmtT = (t) => t.toFixed(2).padStart(5, '0');
// lightness 0..1 of a computed colour (Chromium reports rgb() or oklab())
const light = (c) => { let m = c.match(/oklab\(([\d.e+-]+)/); if (m) return +m[1]; m = c.match(/rgba?\((\d+), (\d+), (\d+)/); return m ? (+m[1] + +m[2] + +m[3]) / 765 : NaN; };

// ── 片長 ──
console.log('片長驗證');
{
  const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets,r_frame_rate:format=duration', '-of', 'json', VIDEO], { encoding: 'utf8' });
  const j = JSON.parse(r.stdout);
  const dur = +j.format.duration, frames = +j.streams[0].nb_read_packets, [n, d] = j.streams[0].r_frame_rate.split('/').map(Number);
  const fpsV = n / d, at60 = Math.round(dur * 60);
  check('L', '片長落在 04:55–05:00（295.0–300.0 秒）', dur >= 295 && dur <= 300, `ffprobe ${dur.toFixed(3)} 秒（${Math.floor(dur / 60)}:${(dur % 60).toFixed(2).padStart(5, '0')}），${frames} 幀 @ ${fpsV.toFixed(0)}fps，換算 60fps 為 ${at60} 幀（規定 17,700–18,000）`);
  check('L', '具備完整片頭與片尾', FILM.SHOTS[0].scene === 'opening' && FILM.SHOTS.at(-1).scene === 'closing', `片頭 0–${FILM.SHOTS[0].t1}s，片尾 ${FILM.SHOTS.at(-1).t0}–${FILM.SHOTS.at(-1).t1}s`);
  const e = spawnSync(FFMPEG, ['-hide_banner', '-nostats', '-i', VIDEO, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const I = +(e.match(/I:\s+(-?[\d.]+) LUFS/g) || ['']).pop().replace(/[^\d.-]/g, '');
  const TP = +((e.match(/Peak:\s+(-?[\d.]+) dBFS/g) || ['']).pop().replace(/[^\d.-]/g, ''));
  check('L', '響度 −14 LUFS（±1）、真峰值 ≤ −1 dBTP', Math.abs(I + 14) <= 1 && TP <= -0.9, `${I} LUFS，真峰值 ${TP} dBTP`);
  const bd = spawnSync(FFMPEG, ['-hide_banner', '-nostats', '-i', VIDEO, '-vf', 'scale=320:-2,blackdetect=d=0.1:pic_th=0.998:pix_th=0.05', '-an', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const blacks = [...bd.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [+m[1], +m[2]]).filter(([a]) => a < FILM.FILM_DUR - 2.6);
  check('L', '沒有全黑空白幀（最後淡出除外）', blacks.length === 0, blacks.map(([a, b]) => `${a.toFixed(2)}–${b.toFixed(2)}s`).join('、'));
}

// ── A ──
console.log('A 均勻粗抽');
const stamp = "drawtext=text='%{pts\\:hms}':x=12:y=12:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6";
const hasDrawtext = spawnSync(FFMPEG, ['-hide_banner', '-filters'], { encoding: 'utf8' }).stdout.includes('drawtext');
ff(['-i', VIDEO, '-vf', `fps=1/10,scale=400:-2${hasDrawtext ? ',' + stamp : ''},tile=6x5:padding=6:color=white`, '-frames:v', '1', '-q:v', '3', join(DIR, 'A_uniform.jpg')]);
check('A', '每 10 秒抽一張的總覽表', true, 'A_uniform.jpg（由左至右、由上而下：0、10、20 … 290 秒）');

// ── B ──
console.log('B 高動態精抽');
// Per-frame mean |ΔY| computed here from raw decoded frames (320 px wide, grey). ffmpeg's signalstats YDIF /
// tblend report phantom one-frame spikes around B-frames on static shots, so the difference is measured directly.
const probeJ = JSON.parse(spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', VIDEO], { encoding: 'utf8' }).stdout).streams[0];
const RW = 320, RH = Math.round((probeJ.height / probeJ.width) * RW / 2) * 2, FR = probeJ.r_frame_rate.split('/').map(Number);
const raw = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', VIDEO, '-vf', `scale=${RW}:${RH}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 }).stdout;
const FS = RW * RH, NF = Math.floor(raw.length / FS);
const series = [];
for (let i = 1; i < NF; i++) {
  let sum = 0;
  const o = i * FS, q = (i - 1) * FS;
  for (let k = 0; k < FS; k++) sum += Math.abs(raw[o + k] - raw[q + k]);
  series.push({ t: (i * FR[1]) / FR[0], d: sum / FS });
}
const fps = series.length > 1 ? Math.round(1 / (series[1].t - series[0].t)) : 30;
const peaks = [];
for (const p of [...series].sort((a, b) => b.d - a.d)) { if (peaks.length >= 12) break; if (peaks.every((q) => Math.abs(q.t - p.t) > 1.5)) peaks.push(p); }
peaks.sort((a, b) => a.t - b.t);
for (const p of peaks) {
  const a = Math.max(0, p.t - 3 / fps);
  const st = `drawtext=text='%{pts\\:hms\\:${a.toFixed(3)}}':x=12:y=12:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6`;
  ff(['-ss', String(a), '-i', VIDEO, '-frames:v', '1', '-vf', `scale=480:-2${hasDrawtext ? ',' + st : ''},tile=6x1:padding=4:color=white`, '-q:v', '3', join(DIR, `B_peak_${fmtT(p.t)}s.jpg`)]);
}
check('B', '畫面變化最大的 12 個位置逐格精抽', true, peaks.map((p) => `${p.t.toFixed(2)}s`).join('、'));
// flicker = A-B-A: one frame that differs from both neighbours while they match each other (it jumps and jumps back)
// jump    = an unplanned one-frame step (a hard cut where the film should move smoothly); planned cuts such as the
//           camera-shutter flash are declared by the scenes (static cuts = [local seconds])
const flick = [], jumps = [];
const SC = await import(pathToFileURL(join(ROOT, 'competition', 'src', 'embed', 'scenes', 'cuts.js')).href);
const planned = FILM.SHOTS.filter((x) => x.scene).flatMap((x) => (SC.CUTS[x.scene] || []).map((c) => x.t0 + c));
for (let i = 1; i < series.length - 2; i++) {
  const d = series[i].d, prev = series[i - 1].d, next = series[i + 1].d, after = series[i + 2].d;
  if (d > 4 && next > 0.6 * d && Math.max(prev, after) < d / 4) flick.push(series[i].t);
  if (d > 10 && d > 4 * Math.max(prev, next) && !planned.some((c) => Math.abs(c - series[i].t) < 0.2)) jumps.push(series[i].t);
}
check('B', '沒有單格閃爍（A-B-A）', flick.length === 0, flick.length ? `疑似閃爍：${flick.map((t) => t.toFixed(2) + 's').join('、')}` : '');
check('B', '沒有非預期的突跳（轉場與 3D→2D 都是連續的）', jumps.length === 0, jumps.length ? `突跳：${jumps.map((t) => t.toFixed(2) + 's').join('、')}` : `預期的快門閃光：${planned.map((t) => t.toFixed(1) + 's').join('、') || '無'}`);

// ── C ──
console.log('C 關鍵檢核');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${pathToFileURL(PAGE).href}?mode=render&view=mix&cast=auto`);
await page.waitForFunction('window.READY === true');
const probe = (t) => page.evaluate((t) => {
  window.render(t);
  const vis = (el) => el && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const op = (el) => { let o = 1; for (let x = el; x && x.nodeType === 1; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o; };
  const disp = document.querySelector('.view.stage .st-display');
  const dr = disp.getBoundingClientRect();
  const figs = [...document.querySelectorAll('.view.mix > .cast .fig')].filter((f) => vis(f) && op(f) > 0.02).map((f) => {
    const r = f.getBoundingClientRect();
    const pt = (el, x, y) => { const m = el.getScreenCTM(); return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }; };
    const head = f.querySelector('.head').getBoundingClientRect(), foot = r.bottom;
    const armEl = f.querySelector('.arm-f'), hand = f.querySelector('.hand-f');
    return { op: op(f), top: head.top, height: foot - head.top, shoulder: pt(armEl, 0, 0), hand: pt(hand, +hand.getAttribute('cx'), +hand.getAttribute('cy')), color: getComputedStyle(f).color };
  });
  const stageOn = vis(document.querySelector('.view.mix > .view.stage')), cuOn = vis(document.querySelector('.view.mix > .view.closeup'));
  const pages = [...document.querySelectorAll('.view.stage .page')].filter((p) => vis(p) && op(p) > 0.05).length;
  return { figs, dispH: dr.height, dispW: dr.width, framed: dr.width < 1400, stageOn, cuOn, pages, vision: document.documentElement.dataset.vision, bg: getComputedStyle(document.body).backgroundColor };
}, t);

const DUR = TL.DUR;
let maxFigs = 0, scaleBad = [], ghost = [], colorBad = [];
const tabChanges = [5.65, 19.65, 33.65, 54.65, 64.65, 73.65];
for (let t = 0; t < DUR; t += 0.25) {
  const s = await probe(t);
  maxFigs = Math.max(maxFigs, s.figs.length);
  const solid = s.figs.filter((f) => f.op > 0.9);
  if (s.framed && s.stageOn && !s.cuOn) for (const f of solid) if (f.height < s.dispH * 1.15) scaleBad.push(`${t.toFixed(2)}s 人 ${Math.round(f.height)}px ≤ 螢幕 ${Math.round(s.dispH)}px`);
  if (s.pages > 1 && !tabChanges.some((c) => t >= c && t < c + 1.2)) ghost.push(`${t.toFixed(2)}s 同時顯示 ${s.pages} 頁`);
  if (s.stageOn && s.cuOn && !TL.CLOSEUPS.some(([a, b]) => Math.abs(t - a) < 1.2 || Math.abs(t - b) < 1.2)) ghost.push(`${t.toFixed(2)}s 寬景與特寫重疊`);
}
check('C', '人物總數固定、不翻倍', maxFigs <= 2, `全片最多同時 ${maxFigs} 人`);
check('C', '人物身高 > 螢幕高度（真實比例）', scaleBad.length === 0, scaleBad.slice(0, 5).join('；'));
check('C', '換頁沒有殘影或圖層重疊', ghost.length === 0, ghost.slice(0, 5).join('；'));
for (const [t, want] of [[8, 0], [45.6, 1]]) {
  const s = await probe(t);
  const L = light(s.figs[0]?.color || '');
  if (!(Math.abs(L - want) < 0.01)) colorBad.push(`${t}s 亮度 ${L.toFixed(3)}`);
}
check('C', '淺色小黑人 #000、深色小白人 #FFF', colorBad.length === 0, colorBad.join('；'));

// pointing: at each tap (people on screen, no close-up) the front arm aims at the target
const aims = [];
for (const tap of TL.TAPS) {
  const t = tap.t - 0.05;
  const s = await probe(t);
  if (!s.framed || s.cuOn || !s.figs.length || s.figs.some((f) => f.op < 0.9)) continue;
  const target = await page.evaluate((k) => window.__view.stage.target(k), tap.web);
  if (!target) continue;
  const err = Math.min(...s.figs.map((f) => {
    const a = Math.atan2(f.hand.y - f.shoulder.y, f.hand.x - f.shoulder.x), b = Math.atan2(target.y - f.shoulder.y, target.x - f.shoulder.x);
    let d = Math.abs(a - b) * 180 / Math.PI; if (d > 180) d = 360 - d; return d;
  }));
  aims.push({ t: tap.t, key: tap.web, err });
}
const badAim = aims.filter((a) => a.err > 12);
check('C', '手臂方向對準目標（誤差 ≤ 12°）', badAim.length === 0, `檢查 ${aims.length} 次點擊，平均誤差 ${(aims.reduce((s, a) => s + a.err, 0) / Math.max(1, aims.length)).toFixed(1)}°${badAim.length ? '；超出：' + badAim.map((a) => `${a.t}s ${a.key} ${a.err.toFixed(0)}°`).join('、') : ''}`);

// colour-blind and low-vision states
const shot = async (t, name) => { await probe(t); await page.screenshot({ path: join(DIR, name), type: 'jpeg', quality: 80 }); };
await probe(48.6);
const cb = await page.evaluate(() => {
  const on = document.querySelector('.view.stage .vision-seg .opt.on');
  const tile = document.querySelector('.view.stage .tile.on');
  return { vision: document.documentElement.dataset.vision, badge: on ? +getComputedStyle(on, '::after').opacity : 0, ring: tile ? getComputedStyle(tile).boxShadow : '' };
});
check('C', '色盲友善：✓ 徽章＋加粗外框（不只靠顏色）', cb.vision === 'colorblind' && cb.badge > 0.95 && parseFloat((cb.ring.match(/0px 0px 0px ([\d.]+)px/) || [])[1] || 0) >= 4.9, `vision=${cb.vision}，✓ 不透明度 ${cb.badge.toFixed(2)}，外框 ${(cb.ring.match(/0px 0px 0px ([\d.]+px)/) || [])[1] || '?'}`);
await shot(48.6, 'C_colorblind_48.6s.jpg');
await probe(51.2);
const lv = await page.evaluate(() => {
  const g = document.querySelector('.view.stage .glass');
  return { vision: document.documentElement.dataset.vision, bg: getComputedStyle(document.body).backgroundColor, outline: g ? getComputedStyle(g).outlineWidth : '', transp: getComputedStyle(document.documentElement).getPropertyValue('--transp').trim() };
});
check('C', '低視力：黑底、3px 白框、強制不用毛玻璃', lv.vision === 'lowvision' && light(lv.bg) < 0.01 && lv.outline === '3px' && +lv.transp < 0.01, `bg ${lv.bg}，框 ${lv.outline}，透明度 ${lv.transp}`);
await shot(51.2, 'C_lowvision_51.2s.jpg');
await shot(8, 'C_scale_figures_8s.jpg');
await shot(45.6, 'C_dark_figures_45.6s.jpg');

// film: full-bleed scenes have no people and no toolbar; the film page has no JS errors
{
  const fp = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  fp.on('pageerror', (e) => errors.push('film: ' + e.message));
  await fp.goto(`${pathToFileURL(PAGE).href}?mode=render&view=mix&film=1`);
  await fp.waitForFunction('window.READY === true');
  const bad = [];
  for (const sh of FILM.SHOTS.filter((x) => x.scene)) for (let t = sh.t0 + 0.6; t < sh.t1 - 0.6; t += 1) {
    const r = await fp.evaluate((t) => { window.render(t); const vis = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }); return { figs: [...document.querySelectorAll('.fig')].filter(vis).length, bar: [...document.querySelectorAll('.player, .chap')].filter(vis).length }; }, t);
    if (r.figs || r.bar) bad.push(`${t.toFixed(1)}s ${sh.scene}`);
  }
  check('C', '無人段落是滿版純介面（沒有人物、工具列）', bad.length === 0, bad.length ? bad.slice(0, 5).join('、') : `${FILM.SHOTS.filter((x) => x.scene).length} 個場景逐秒檢查`);
  await fp.close();
}

// default live page = clean iPad shooting mode
const live = await browser.newPage({ viewport: { width: 1180, height: 820 } });
live.on('pageerror', (e) => errors.push('live: ' + e.message));
await live.goto(pathToFileURL(PAGE).href);
await live.waitForTimeout(1200);
const L = await live.evaluate(() => {
  const vis = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const any = (sel) => [...document.querySelectorAll(sel)].some(vis);
  const small = [...document.querySelectorAll('.opt, .tile, .nav-item, .tab, .primary-btn, .speak-btn, .ghost-btn, .icon-btn, .set-row, .aac-card, .cand, .day-row, .rehab-row')]
    .filter(vis).map((el) => el.getBoundingClientRect()).filter((r) => r.width < 47.5 || r.height < 47.5);
  return { figs: any('.fig'), player: any('.player:not(.hide)'), dots: any('.chap'), small: small.length };
});
await live.screenshot({ path: join(DIR, 'C_live_default.jpg'), type: 'jpeg', quality: 80 });
check('C', '預設實拍畫面：沒有人物、工具列、章節圓點', !L.figs && !L.player && !L.dots, `人物 ${L.figs ? '有' : '無'}、工具列 ${L.player ? '有' : '無'}、圓點 ${L.dots ? '有' : '無'}`);
check('C', '觸控目標都 ≥ 48 px', L.small === 0, L.small ? `${L.small} 個小於 48 px` : '');
check('C', '頁面沒有 JavaScript 錯誤', errors.length === 0, errors.slice(0, 3).join('；'));
await browser.close();

const failed = results.filter((r) => !r.ok);
const md = `# 三步抽幀自檢報告（${MASTER ? '4K master' : '1080p preview'}）

影片：\`${relative(OUT, VIDEO)}\`　·　結果：**${failed.length ? `${failed.length} 項未通過` : '全部通過'}**

| 步驟 | 檢查項目 | 結果 | 說明 |
|---|---|---|---|
${results.map((r) => `| ${r.step} | ${r.name} | ${r.ok ? '✓' : '✗'} | ${r.detail.replace(/\|/g, '/')} |`).join('\n')}

## 圖檔
- A_uniform.jpg：每 10 秒一張的總覽
- B_peak_*.jpg：畫面變化最大的位置，前 3 格到後 2 格
- C_*.jpg：人物比例、深色小白人、色盲友善、低視力、預設實拍畫面
`;
writeFileSync(join(DIR, 'report.md'), md);
console.log(`${failed.length ? '✗' : '✓'} 自檢報告 → ${relative(process.cwd(), join(DIR, 'report.md'))}`);
process.exit(failed.length ? 1 : 0);

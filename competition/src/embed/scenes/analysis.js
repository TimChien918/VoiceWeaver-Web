// 復健分析 (44 s) — a manim-style derivation, every step growing out of the previous one:
// waveform 「我想喝水」 → sliding frame → FFT spectrum → mel filterbank → MFCC heatmap → DTW against the template
// (real cost matrix + optimal warping path) → similarity score 92 → personal voiceprint + 7-day progress.
// All maths is real (lib/dsp.js) and computed once; render(lt) only moves attributes.
import { h, css, cls, f, clamp, smooth, easeInOut, rise, enter, header } from './common.js';
import { synth, analyse, dtw, MEL, SYLLABLES, DURATION, SR, N, HOP, NCEP, hann } from './lib/dsp.js';
import { WEEK } from '../timeline.js';
import './analysis.css';

const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}, parent) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); if (parent) parent.append(el); return el; };
const lerp = (a, b, k) => a + (b - a) * k;
const r1 = (v) => Math.round(v * 10) / 10;

const STEPS = [
  { at: 0, n: '1', t: '波形「我想喝水」' }, { at: 5.2, n: '2', t: 'FFT 頻譜' }, { at: 11.0, n: '3', t: 'Mel 濾波器組' },
  { at: 17.0, n: '4', t: 'MFCC 倒頻譜係數' }, { at: 23.0, n: '5', t: 'DTW 動態時間校正' }, { at: 31.0, n: '6', t: '相似度分數' },
  { at: 35.5, n: '7', t: '個人聲紋 · 每週進度' },
];

// Panel layout keyframes: [t, {x, y, s, o}] — before the first key a panel is invisible and enters on it.
const LAND = {
  wave: [[0.2, { x: 160, y: 380, s: 1, o: 1 }], [5.2, { x: 160, y: 150, s: 1, o: 1 }], [22.8, { x: 160, y: 100, s: 1, o: 0 }]],
  frame: [[5.6, { x: 160, y: 450, s: 1, o: 1 }], [16.8, { x: 120, y: 450, s: 1, o: 0 }]],
  spec: [[5.9, { x: 960, y: 450, s: 1, o: 1 }], [17.0, { x: 160, y: 450, s: 1, o: 1 }], [22.8, { x: 120, y: 420, s: 1, o: 0 }]],
  heat: [[17.3, { x: 1000, y: 450, s: 1, o: 1 }], [23.0, { x: 900, y: 120, s: 0.9, o: 0 }]],
  dtw: [[23.2, { x: 520, y: 140, s: 0.88, o: 1 }], [35.3, { x: 340, y: 300, s: 0.6, o: 0 }]],
  score: [[31.2, { x: 1360, y: 330, s: 1, o: 1 }]],
  vp: [[35.9, { x: 140, y: 230, s: 1, o: 1 }]],
  week: [[36.1, { x: 880, y: 270, s: 1, o: 1 }]],
};
const PORT = {
  wave: [[0.2, { x: 40, y: 900, s: 0.625, o: 1 }], [5.2, { x: 40, y: 270, s: 0.625, o: 1 }], [22.8, { x: 40, y: 220, s: 0.625, o: 0 }]],
  frame: [[5.6, { x: 137, y: 490, s: 1.15, o: 1 }], [16.8, { x: 137, y: 430, s: 1.15, o: 0 }]],
  spec: [[5.9, { x: 80, y: 980, s: 1.15, o: 1 }], [17.0, { x: 80, y: 490, s: 1.15, o: 1 }], [22.8, { x: 80, y: 430, s: 1.15, o: 0 }]],
  heat: [[17.3, { x: 103, y: 980, s: 1.15, o: 1 }], [23.0, { x: 103, y: 380, s: 1, o: 0 }]],
  dtw: [[23.2, { x: 56, y: 300, s: 1.1, o: 1 }], [35.3, { x: 200, y: 300, s: 0.7, o: 0 }]],
  score: [[31.2, { x: 288, y: 1340, s: 1.2, o: 1 }]],
  vp: [[35.9, { x: 150, y: 290, s: 1.3, o: 1 }]],
  week: [[36.1, { x: 67, y: 1190, s: 1.1, o: 1 }]],
};
function layoutAt(keys, lt) {
  let cur = { ...keys[0][1], o: 0 };
  const k0 = rise(lt, keys[0][0], { response: 0.8 });
  cur = { ...keys[0][1], o: keys[0][1].o * k0, dy: (1 - k0) * 30 };
  for (let i = 1; i < keys.length; i++) {
    const k = easeInOut((lt - keys[i][0]) / 1.1);
    if (k <= 0) break;
    const nx = keys[i][1];
    cur = { x: lerp(cur.x, nx.x, k), y: lerp(cur.y, nx.y, k), s: lerp(cur.s, nx.s, k), o: lerp(cur.o, nx.o, k), dy: cur.dy };
  }
  return cur;
}

// Frame index of the analysis window over time
function frameAt(lt, F) {
  if (lt < 5.6) return 0;
  if (lt < 10.6) return Math.round(easeInOut((lt - 5.6) / 5.0) * F * 0.62);
  if (lt < 17.6) return Math.round(F * 0.62);
  if (lt < 21.8) return Math.round((F - 1) * smooth((lt - 17.6) / 4.2));
  return F - 1;
}

export default class AnalysisScene {
  static id = 'analysis';
  static dur = 44;
  constructor({ portrait }) {
    this.portrait = portrait;
    const W = portrait ? 1080 : 1920, H = portrait ? 2448 : 1080;
    this.L = portrait ? PORT : LAND;
    // ── maths (once) ──
    this.x = synth();
    this.tpl = synth({ warp: (t) => t * 0.92 + 0.05 * Math.sin(t * 3), f0k: 0.94, seed: 5 });
    this.A = analyse(this.x); this.B = analyse(this.tpl);
    this.D = dtw(this.A.mfcc, this.B.mfcc);
    this.K = -this.D.d / Math.log(0.92);                 // score = 100·e^(−d/K) → 92 for this take
    this.score = Math.round(100 * Math.exp(-this.D.d / this.K));
    const F = (this.F = this.A.F);

    this.head = header('chart', '復健分析');
    this.svg = S('svg', { class: 'an-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    const defs = S('defs', {}, this.svg);
    this.panels = {};
    const panel = (id, w, hh, title) => {
      const g = S('g', { class: `an-p an-${id}` }, this.svg);
      S('rect', { class: 'an-card', x: 0, y: 0, width: w, height: hh, rx: 28 }, g);
      if (title) { const t = S('text', { class: 'an-title', x: 28, y: 46 }, g); t.textContent = title; g.title = t; }
      this.panels[id] = g;
      return g;
    };

    // ── WAVE (1600×260) ──
    const wv = panel('wave', 1600, 260);
    const cols = 840, spc = Math.floor(this.x.length / cols);
    let top = '', bot = '';
    for (let c = 0; c < cols; c++) {
      let mn = 0, mx = 0;
      for (let i = c * spc; i < (c + 1) * spc; i++) { mn = Math.min(mn, this.x[i]); mx = Math.max(mx, this.x[i]); }
      const xx = r1(40 + ((c * spc) / SR / DURATION) * 1520);
      top += `${c ? 'L' : 'M'}${xx} ${r1(120 - mx * 86)}`;
      bot = `L${xx} ${r1(120 - mn * 86)}` + bot;
    }
    const clip = S('clipPath', { id: `an-wclip-${portrait ? 'p' : 'l'}` }, defs);
    this.wClip = S('rect', { x: 0, y: 0, width: 0, height: 260 }, clip);
    S('line', { class: 'an-axis', x1: 40, y1: 120, x2: 1560, y2: 120 }, wv);
    S('path', { class: 'an-wave', d: top + bot + 'Z', 'clip-path': `url(#an-wclip-${portrait ? 'p' : 'l'})` }, wv);
    const tx = (t) => 40 + (t / DURATION) * 1520;
    this.syl = SYLLABLES.map((sy) => { const t = S('text', { class: 'an-syl', x: r1(tx((sy.t0 + sy.t1) / 2)), y: 238, 'text-anchor': 'middle' }, wv); t.textContent = sy.ch; return t; });
    for (const [t, l] of [[0, '0'], [DURATION, `${DURATION.toFixed(2)} s`]]) { const e = S('text', { class: 'an-ax', x: tx(t), y: 238, 'text-anchor': t ? 'end' : 'start' }, wv); e.textContent = l; }
    this.win = S('rect', { class: 'an-win', x: 0, y: 14, width: r1((N / SR / DURATION) * 1520), height: 196, rx: 6 }, wv);
    this.txAt = (fi) => tx((fi * HOP) / SR);

    // ── FRAME (700×380): one 32 ms frame, raw + Hann-windowed ──
    const fr = panel('frame', 700, 380, '一幀 · 32 ms');
    S('line', { class: 'an-axis', x1: 30, y1: 220, x2: 670, y2: 220 }, fr);
    let hp = '';
    for (let i = 0; i < N; i += 4) hp += `${i ? 'L' : 'M'}${r1(30 + (i * 640) / (N - 1))} ${r1(220 - hann[i] * 140)}`;
    S('path', { class: 'an-hann', d: hp }, fr);
    this.frRaw = S('path', { class: 'an-fraw' }, fr);
    this.frWin = S('path', { class: 'an-fwin' }, fr);
    const lab = S('text', { class: 'an-ax', x: 670, y: 70, 'text-anchor': 'end' }, fr); lab.textContent = 'Hann 視窗';

    // ── SPEC (800×380): 128 FFT bins, mel triangles, mel energies ──
    const sp = panel('spec', 800, 380, 'FFT 頻譜');
    this.spTitle = sp.title;
    const BASE = 330, fx = (hz) => 40 + (hz / 4000) * 720;
    S('line', { class: 'an-axis', x1: 40, y1: BASE, x2: 760, y2: BASE }, sp);
    for (const k of [0, 1, 2, 3, 4]) { const t = S('text', { class: 'an-ax', x: fx(k * 1000), y: BASE + 30, 'text-anchor': 'middle' }, sp); t.textContent = k ? `${k}k` : '0'; }
    const hz = S('text', { class: 'an-ax', x: 760, y: 70, 'text-anchor': 'end' }, sp); hz.textContent = 'Hz';
    this.bins = [...Array(128)].map((_, k) => S('rect', { class: 'an-bin', x: r1(fx(((k + 1) * SR) / N) - 2.2), y: BASE, width: 4.4, height: 0, rx: 1.5 }, sp));
    this.tri = MEL.map((m) => S('path', { class: 'an-tri', d: `M${r1(fx(m.lo))} ${BASE}L${r1(fx(m.mid))} ${BASE - 220}L${r1(fx(m.hi))} ${BASE}`, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 }, sp));
    this.melMid = MEL.map((m) => fx(m.mid));
    this.melEven = MEL.map((_, j) => 58 + j * 35.5);
    this.melBars = MEL.map(() => S('rect', { class: 'an-mel', x: 0, y: BASE, width: 26, height: 0, rx: 6 }, sp));
    const allMel = this.A.melE.flat(); this.melLo = Math.min(...allMel); this.melHi = Math.max(...allMel);
    this.dbOf = (m) => clamp((20 * Math.log10(m + 1e-3) + 10) / 45);

    // ── HEAT (760×380): current MFCC column + heatmap built column by column ──
    const ht = panel('heat', 760, 380, 'MFCC');
    const cellH = 22, y0 = 64;
    this.curCells = [...Array(NCEP)].map((_, q) => S('rect', { class: 'an-cell cur', x: 30, y: y0 + q * cellH, width: 40, height: cellH - 3, rx: 4 }, ht));
    const dct = S('text', { class: 'an-ax', x: 50, y: y0 + NCEP * cellH + 26, 'text-anchor': 'middle' }, ht); dct.textContent = 'DCT';
    const cw = 640 / F;
    this.heatCols = [];
    for (let fi = 0; fi < F; fi++) {
      const g = S('g', { opacity: 0 }, ht);
      for (let q = 0; q < NCEP; q++) S('rect', { x: r1(96 + fi * cw), y: y0 + q * cellH, width: r1(cw + 0.6), height: cellH - 2, style: `fill:${this.heatFill(this.A.mfcc[fi][q])}` }, g);
      this.heatCols.push(g);
    }
    for (const [q, l] of [[0, 'c0'], [12, 'c12']]) { const t = S('text', { class: 'an-ax', x: 744, y: y0 + q * cellH + 16, 'text-anchor': 'end' }, ht); t.textContent = l; }
    this.heatCursor = S('rect', { class: 'an-hcur', x: 96, y: y0 - 4, width: 3, height: NCEP * cellH + 6, rx: 1.5 }, ht);
    this.cw = cw;

    // ── DTW (880×880): user strip on top, template strip at left, cost matrix, optimal path ──
    const dt = panel('dtw', 880, 900);
    const M0 = 120, MW = 740, G = 55;            // matrix origin + size, downsampled grid
    const Fb = this.B.F, ga = F / G, gb = Fb / G, cs = MW / G;
    const strip = (seq, n, horiz) => {
      const g = S('g', {}, dt);
      for (let c = 0; c < G; c++) for (let q = 0; q < NCEP; q++) {
        const v = seq[Math.min(n - 1, Math.floor(c * (n / G)))][q];
        const a = horiz ? { x: r1(M0 + c * cs), y: 10 + q * 7.4, width: r1(cs + 0.4), height: 7 } : { x: 10 + q * 7.4, y: r1(M0 + c * cs), width: 7, height: r1(cs + 0.4) };
        S('rect', { ...a, style: `fill:${this.heatFill(v)}` }, g);
      }
      return g;
    };
    this.stripA = strip(this.A.mfcc, F, true);
    this.stripB = strip(this.B.mfcc, Fb, false);
    const la = S('text', { class: 'an-ax', x: M0 + MW, y: 116, 'text-anchor': 'end' }, dt); la.textContent = '你的發音 →';
    const lb = S('text', { class: 'an-ax', x: 112, y: M0 + MW, 'text-anchor': 'end', transform: `rotate(-90 112 ${M0 + MW})` }, dt); lb.textContent = '';
    const lb2 = S('text', { class: 'an-ax v', x: 0, y: 0, transform: `translate(112 ${M0 + MW}) rotate(-90)` }, dt); lb2.textContent = '範本 →';
    void lb;
    let cmax = 0; for (const row of this.D.cost) for (const v of row) cmax = Math.max(cmax, v);
    this.diag = [...Array(G * 2 - 1)].map(() => S('g', { opacity: 0 }, dt));
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      let v = 0, n = 0;
      for (let a = Math.floor(i * ga); a < Math.floor((i + 1) * ga); a++) for (let b = Math.floor(j * gb); b < Math.floor((j + 1) * gb); b++) { v += this.D.cost[a][b]; n++; }
      const k = 1 - clamp(v / (n || 1) / (cmax * 0.75));
      S('rect', { x: r1(M0 + i * cs), y: r1(M0 + j * cs), width: r1(cs - 1), height: r1(cs - 1), rx: 2, style: `fill:color-mix(in oklab, var(--accent) ${Math.round(k ** 3 * 74)}%, var(--solid))` }, this.diag[i + j]);
    }
    const pd = this.D.path.map(([a, b], i) => `${i ? 'L' : 'M'}${r1(M0 + ((a + 0.5) / F) * MW)} ${r1(M0 + ((b + 0.5) / Fb) * MW)}`).join('');
    this.pathHalo = S('path', { class: 'an-path-h', d: pd, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 }, dt);
    this.path = S('path', { class: 'an-path', d: pd, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 }, dt);
    this.pathPts = this.D.path.map(([a, b]) => [M0 + ((a + 0.5) / F) * MW, M0 + ((b + 0.5) / Fb) * MW]);
    this.pathDot = S('circle', { class: 'an-pdot', r: 9, cx: M0, cy: M0 }, dt);
    this.dRead = S('text', { class: 'an-read', x: M0 + MW, y: M0 + MW + 0, 'text-anchor': 'end' }, dt);

    // ── SCORE (420×420) ──
    const sc = panel('score', 420, 420);
    const R = 150, C = 2 * Math.PI * R;
    S('circle', { class: 'an-ring-t', cx: 210, cy: 200, r: R }, sc);
    this.arc = S('circle', { class: 'an-ring', cx: 210, cy: 200, r: R, 'stroke-dasharray': r1(C), 'stroke-dashoffset': r1(C), transform: 'rotate(-90 210 200)' }, sc);
    this.C = C;
    this.num = S('text', { class: 'an-num', x: 210, y: 228, 'text-anchor': 'middle' }, sc);
    const sl = S('text', { class: 'an-ax', x: 210, y: 268, 'text-anchor': 'middle' }, sc); sl.textContent = '相似度';
    this.form = S('text', { class: 'an-form', x: 210, y: 396, 'text-anchor': 'middle' }, sc);

    // ── VOICEPRINT (600×600): 64 radial bars = the long-term spectral envelope of this voice ──
    const vp = panel('vp', 600, 600, '個人聲紋');
    const env = new Float64Array(64); let nV = 0;
    this.A.spec.forEach((mag) => { const e = mag.reduce((s, v) => s + v, 0); if (e < 20) return; nV++; for (let k = 0; k < 64; k++) env[k] += 20 * Math.log10(1e-3 + mag[k * 2 + 1] + mag[k * 2 + 2]); });
    const lo = Math.min(...env), hi = Math.max(...env);
    this.vpLen = Array.from(env, (v) => (v - lo) / (hi - lo || 1));
    this.vpG = S('g', { transform: 'translate(300 320)' }, vp);
    S('circle', { class: 'an-vp-c', r: 96 }, this.vpG);
    S('circle', { class: 'an-vp-o', r: 236 }, this.vpG);
    this.vpBars = this.vpLen.map((_, i) => S('line', { class: i % 8 === 0 ? 'an-vpb k' : 'an-vpb' }, this.vpG));
    const vt = S('text', { class: 'an-vp-t', x: 300, y: 330, 'text-anchor': 'middle' }, vp); vt.textContent = '64-D';
    void nV;

    // ── WEEK (860×520): 7-day score line ──
    const wk = panel('week', 860, 520, '每週進度');
    const xs = WEEK.map((_, i) => 80 + i * 118), ys = WEEK.map((d) => 440 - ((d.score - 70) / 25) * 320);
    for (const v of [70, 80, 90]) { const y = 440 - ((v - 70) / 25) * 320; S('line', { class: 'an-grid', x1: 60, y1: y, x2: 820, y2: y }, wk); const t = S('text', { class: 'an-ax', x: 44, y: y + 7, 'text-anchor': 'end' }, wk); t.textContent = String(v); }
    let d = `M${xs[0]} ${ys[0]}`;
    for (let i = 1; i < xs.length; i++) { const cx = (xs[i - 1] + xs[i]) / 2; d += ` C${cx} ${ys[i - 1]} ${cx} ${ys[i]} ${xs[i]} ${ys[i]}`; }
    this.wLine = S('path', { class: 'an-wline', d, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 }, wk);
    this.wDots = WEEK.map((dd, i) => S('circle', { class: i === WEEK.length - 1 ? 'an-wdot last' : 'an-wdot', cx: xs[i], cy: ys[i], r: i === WEEK.length - 1 ? 16 : 8 }, wk));
    this.wVals = WEEK.map((dd, i) => { const t = S('text', { class: i === WEEK.length - 1 ? 'an-wval last' : 'an-wval', x: xs[i], y: ys[i] - (i === WEEK.length - 1 ? 34 : 24), 'text-anchor': 'middle' }, wk); t.textContent = String(dd.score); return t; });
    WEEK.forEach((dd, i) => { const t = S('text', { class: 'an-ax', x: xs[i], y: 488, 'text-anchor': 'middle' }, wk); t.textContent = dd.d; });
    this.lastPt = { x: xs[6], y: ys[6] };

    // Step caption
    this.capN = h('span', { class: 'an-cap-n' });
    this.capT = h('b', { class: 'an-cap-t' });
    this.dots = STEPS.map(() => h('i'));
    this.cap = h('div', { class: 'an-cap' }, h('div', { class: 'an-cap-row' }, this.capN, this.capT), h('div', { class: 'an-dots' }, ...this.dots));
    this.el = h('div', { class: `scn scn-analysis ${portrait ? 'port' : 'land'}` }, this.svg, this.head, this.cap);
    this._frame = -1;
  }

  heatFill(v) {
    const k = Math.round(clamp(Math.abs(v) / 2.2) * 88);
    return v >= 0 ? `color-mix(in oklab, var(--accent) ${k}%, var(--solid))` : `color-mix(in oklab, var(--ink) ${Math.round(k * 0.62)}%, var(--solid))`;
  }

  place(id, lt) {
    const L = layoutAt(this.L[id], lt);
    const g = this.panels[id];
    g.setAttribute('transform', `translate(${f(L.x, 2)} ${f(L.y + (L.dy || 0), 2)}) scale(${f(L.s, 4)})`);
    g.setAttribute('opacity', f(clamp(L.o), 3));
    g.style.visibility = L.o > 0.002 ? 'inherit' : 'hidden';
    return L;
  }

  render(lt) {
    const F = this.F;
    enter(this.head, rise(lt, 0.05));
    for (const id of Object.keys(this.panels)) this.place(id, lt);

    // Step caption
    let st = 0; STEPS.forEach((s, i) => { if (lt >= s.at) st = i; });
    this.capN.textContent = STEPS[st].n;
    this.capT.textContent = STEPS[st].t;
    const ck = rise(lt, STEPS[st].at + 0.05, { response: 0.6 });
    enter(this.cap, Math.min(rise(lt, 0.3), 1), 10);
    css(this.capT, 'opacity', String(f(ck, 3)));
    this.dots.forEach((d, i) => { cls(d, 'on', i === st); cls(d, 'done', i < st); });

    // 1 · waveform draws, syllables appear
    this.wClip.setAttribute('width', f(40 + 1520 * easeInOut((lt - 0.5) / 2.2), 1));
    this.syl.forEach((t, i) => t.setAttribute('opacity', f(rise(lt, 1.2 + i * 0.45), 3)));

    // 2–4 · analysis window position
    const fi = Math.max(0, Math.min(F - 1, frameAt(lt, F)));
    this.win.setAttribute('x', f(this.txAt(fi), 1));
    this.win.setAttribute('opacity', f(clamp((lt - 5.4) / 0.4) * (1 - clamp((lt - 22.2) / 0.5)) * (1 - Math.sin(Math.PI * clamp((lt - 17.2) / 0.6))), 3));
    if (fi !== this._frame) {
      this._frame = fi;
      let raw = '', wd = '';
      for (let i = 0; i < N; i += 2) {
        const v = this.x[fi * HOP + i] || 0, x = r1(30 + (i * 640) / (N - 1));
        raw += `${i ? 'L' : 'M'}${x} ${r1(220 - v * 140)}`;
        wd += `${i ? 'L' : 'M'}${x} ${r1(220 - v * hann[i] * 140)}`;
      }
      this.frRaw.setAttribute('d', raw); this.frWin.setAttribute('d', wd);
      const mag = this.A.spec[fi];
      this.bins.forEach((b, k) => { const hh = this.dbOf(mag[k + 1]) * 250; b.setAttribute('y', f(330 - hh, 1)); b.setAttribute('height', f(hh, 1)); });
      this.curCells.forEach((c, q) => c.setAttribute('style', `fill:${this.heatFill(this.A.mfcc[fi][q])}`));
      this._mel = this.A.melE[fi];
    }
    // spectrum grows out of the frame (S2)
    const grow = easeInOut((lt - 6.1) / 0.9);
    const melOn = easeInOut((lt - 13.4) / 1.4);
    this.bins.forEach((b, k) => b.setAttribute('opacity', f(clamp(grow * 1.4 - k / 200) * (1 - 0.78 * melOn), 3)));
    // S3 · filterbank triangles draw one by one, then the energies collapse into 20 mel bars
    this.tri.forEach((p, j) => {
      const k = easeInOut((lt - 11.3 - j * 0.08) / 0.7);
      p.setAttribute('stroke-dashoffset', f(1 - k, 4));
      p.setAttribute('opacity', f(1 - 0.75 * melOn, 3));
    });
    this.melBars.forEach((b, j) => {
      const v = clamp((this._mel[j] - this.melLo) / (this.melHi - this.melLo));
      const hh = v * 250 * melOn;
      const x = lerp(this.melMid[j], this.melEven[j] + 13, easeInOut((lt - 14.6) / 1.0)) - 13;
      b.setAttribute('x', f(x, 1)); b.setAttribute('y', f(330 - hh, 1)); b.setAttribute('height', f(hh, 1));
      b.setAttribute('opacity', f(melOn, 3));
    });
    this.spTitle.textContent = lt < 11 ? 'FFT 頻譜' : lt < 14.4 ? 'Mel 濾波器組' : 'Mel 能量（log）';

    // S4 · MFCC columns build behind the sweeping window
    const built = lt < 17.6 ? -1 : fi;
    this.heatCols.forEach((g, i) => g.setAttribute('opacity', i <= built ? '1' : '0'));
    this.heatCursor.setAttribute('x', f(96 + (built + 1) * this.cw - 1.5, 1));
    this.heatCursor.setAttribute('opacity', lt > 17.6 && lt < 22.2 ? '1' : '0');
    this.curCells.forEach((c) => c.setAttribute('opacity', f(rise(lt, 17.5), 3)));

    // S5 · DTW: strips, matrix sweeps in by anti-diagonals, then the optimal path draws itself
    const sw = clamp((lt - 23.8) / 3.0);
    const G2 = this.diag.length;
    this.diag.forEach((g, k) => g.setAttribute('opacity', f(clamp(sw * (G2 + 12) / 12 - k / 12), 3)));
    this.stripA.setAttribute('opacity', f(rise(lt, 23.4), 3));
    this.stripB.setAttribute('opacity', f(rise(lt, 23.6), 3));
    const pk = easeInOut((lt - 27.2) / 3.0);
    this.path.setAttribute('stroke-dashoffset', f(1 - pk, 4));
    this.pathHalo.setAttribute('stroke-dashoffset', f(1 - pk, 4));
    const pi = Math.min(this.pathPts.length - 1, Math.floor(pk * (this.pathPts.length - 1)));
    this.pathDot.setAttribute('cx', f(this.pathPts[pi][0], 1)); this.pathDot.setAttribute('cy', f(this.pathPts[pi][1], 1));
    this.pathDot.setAttribute('opacity', f(pk > 0 && pk < 1 ? 1 : pk >= 1 ? 1 - clamp((lt - 30.4) / 0.4) : 0, 3));
    this.dRead.textContent = pk > 0.02 ? `DTW 距離 ${(this.D.d * Math.min(1, pk * 1.05)).toFixed(2)}` : '';
    this.dRead.setAttribute('y', '892');

    // S6 · score
    const sk = easeInOut((lt - 31.6) / 1.8);
    const val = this.score * sk;
    this.arc.setAttribute('stroke-dashoffset', f(this.C * (1 - val / 100), 1));
    this.num.textContent = sk > 0.01 ? String(Math.round(val)) : '—';
    this.form.textContent = sk > 0.01 ? `100 · e^(−${this.D.d.toFixed(2)} / ${this.K.toFixed(2)})` : '';
    // S7 · the score flies into the chart's last point
    const fly = easeInOut((lt - 35.6) / 1.1);
    if (fly > 0) {
      const W0 = this.L.week[0][1], sc = this.L.score[0][1];
      const tx = W0.x + this.lastPt.x * W0.s - 210 * 0.12, ty = W0.y + this.lastPt.y * W0.s - 200 * 0.12;
      this.panels.score.setAttribute('transform', `translate(${f(lerp(sc.x, tx, fly), 2)} ${f(lerp(sc.y, ty, fly), 2)}) scale(${f(lerp(sc.s, 0.12, fly), 4)})`);
      this.panels.score.setAttribute('opacity', f(1 - clamp((fly - 0.75) / 0.25), 3));
    }

    // S7 · voiceprint + week
    const vk = easeInOut((lt - 36.3) / 2.2);
    const rot = (lt - 35.9) * 2.2;
    this.vpG.setAttribute('transform', `translate(300 320) rotate(${f(rot, 2)})`);
    this.vpBars.forEach((l, i) => {
      const a = (i / 64) * Math.PI * 2, k = clamp(vk * 1.6 - (i / 64) * 0.6);
      const r0 = 108, r = r0 + (16 + 112 * this.vpLen[i]) * easeInOut(k);
      l.setAttribute('x1', f(Math.cos(a) * r0, 1)); l.setAttribute('y1', f(Math.sin(a) * r0, 1));
      l.setAttribute('x2', f(Math.cos(a) * r, 1)); l.setAttribute('y2', f(Math.sin(a) * r, 1));
    });
    const wl = easeInOut((lt - 36.8) / 2.6);
    this.wLine.setAttribute('stroke-dashoffset', f(1 - wl, 4));
    this.wDots.forEach((d, i) => { const k = clamp((wl - i / 6) * 6 + 0.5); d.setAttribute('opacity', f(k, 3)); });
    this.wVals.forEach((t, i) => t.setAttribute('opacity', f(clamp((wl * 1.08 - i / 6) * 7), 3)));
    cls(this.wDots[6], 'hot', lt > 39.2);
  }

  sounds() {
    return [
      { t: 0.6, kind: 'swoosh' }, { t: 5.9, kind: 'step' }, { t: 11.3, kind: 'tick' }, { t: 14.6, kind: 'step' },
      { t: 17.6, kind: 'swoosh' }, { t: 23.8, kind: 'swoosh' }, { t: 27.2, kind: 'tick' }, { t: 30.2, kind: 'step' },
      { t: 33.4, kind: 'success' }, { t: 36.3, kind: 'swoosh' }, { t: 39.4, kind: 'chime' },
    ];
  }
}

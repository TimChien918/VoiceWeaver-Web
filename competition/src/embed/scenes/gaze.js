// 眼動操作 (26 s): front camera finds the face → 5-point calibration → a gaze cursor dwells 1.2 s to pick
// 我 → 想要 → 喝水 (one glance at 休息 is cancelled), then dwells on 朗讀. Pure function of lt.
import './gaze.css';
import { h, css, cls, f, icon, clamp, smooth, easeInOut, rise, win, ramp, lerp, enter, header, seeded } from './common.js';
import { AAC } from '../timeline.js';
import { Wave } from '../ui.js';

const DWELL = 1.2;
const CAL = [1.3, 2.4, 3.5, 4.6, 5.7];              // calibration point times (cursor arrives, ring fills 0.8 s)
const CAL_DONE = 6.6, GRID_IN = 7.2;
// Gaze plan: [arrive, target]. target: {card:i} | {cal:i} | {speak} | {rest:[x,y]}
const PICKS = [{ card: 0, at: 9.0 }, { card: 1, at: 11.4 }, { card: 4, at: 13.5, cancel: 0.62 }, { card: 2, at: 14.9 }];
const SPEAK_AT = 17.3, SPEAK_DONE = SPEAK_AT + DWELL;  // 18.5
const BLINKS = [3.05, 8.3, 13.1, 20.4, 23.6];

function layout(portrait) {
  if (!portrait) {
    const grid = { x: 730, y: 372, w: 1090, h: 640, cols: 3, rows: 3, gap: 22 };
    return {
      cam: { x: 100, y: 196, w: 570, h: 470 },
      legend: { x: 100, y: 690, w: 570, h: 322 },
      strip: { x: 730, y: 196, w: 1090, h: 150 },
      speak: { w: 210, h: 92 },
      grid, chipW: 150,
    };
  }
  const grid = { x: 60, y: 1150, w: 960, h: 1160, cols: 3, rows: 3, gap: 26 };
  return {
    cam: { x: 60, y: 250, w: 960, h: 560 },
    legend: null,
    strip: { x: 60, y: 850, w: 960, h: 250 },
    speak: { w: 250, h: 110 },
    grid, chipW: 170,
  };
}

export default class GazeScene {
  static id = 'gaze';
  static dur = 26;
  constructor({ portrait }) {
    this.portrait = portrait;
    const L = (this.L = layout(portrait));
    const box = (el, r) => { css(el, 'left', `${r.x}px`); css(el, 'top', `${r.y}px`); css(el, 'width', `${r.w}px`); css(el, 'height', `${r.h}px`); return el; };
    this.amb = h('div', { class: 'gz-amb' }, h('i'), h('i'), h('i'));
    this.head = header('eye', '眼動操作');

    // ── Front camera card with an abstract face (outline, landmarks, eyes that follow the gaze) ──
    const NS = 'http://www.w3.org/2000/svg';
    const S = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
    this.svg = S('svg', { class: 'gz-face', viewBox: '-200 -170 400 340' });
    this.svg.append(S('ellipse', { class: 'gz-oval', cx: 0, cy: 0, rx: 112, ry: 142 }));
    this.mesh = S('g', { class: 'gz-mesh' });
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; this.mesh.append(S('circle', { cx: f(Math.cos(a) * 112, 1), cy: f(Math.sin(a) * 142, 1), r: 2.6 })); }
    for (const [x, y] of [[0, 18], [-10, 34], [10, 34], [-34, 74], [-14, 80], [0, 82], [14, 80], [34, 74], [-56, -60], [-26, -66], [26, -66], [56, -60]]) this.mesh.append(S('circle', { cx: x, cy: y, r: 2.6 }));
    this.mesh.append(S('path', { class: 'gz-line', d: 'M0 -30 L0 26 M-34 74 Q0 92 34 74 M-58 -62 Q-40 -72 -22 -66 M58 -62 Q40 -72 22 -66' }));
    this.svg.append(this.mesh);
    this.eyes = [-44, 44].map((cx) => {
      const g = S('g', { transform: `translate(${cx} -26)` });
      const lid = S('ellipse', { class: 'gz-eye', cx: 0, cy: 0, rx: 30, ry: 16 });
      const iris = S('circle', { class: 'gz-iris', cx: 0, cy: 0, r: 10 });
      const glint = S('circle', { class: 'gz-glint', cx: 3, cy: -3, r: 2.6 });
      const clip = S('clipPath', { id: `gzc${cx}` }); const cl = S('ellipse', { cx: 0, cy: 0, rx: 30, ry: 16 }); clip.append(cl);
      const ig = S('g', { 'clip-path': `url(#gzc${cx})` }); ig.append(iris, glint);
      g.append(clip, lid, ig);
      this.svg.append(g);
      return { lid, cl, iris, glint };
    });
    this.track = S('path', { class: 'gz-track', d: '' });
    this.svg.append(this.track);
    this.camTag = h('span', { class: 'gz-cam-tag', html: `${icon('camera', 24)}<b>前鏡頭</b><i class="gz-live"></i>` });
    this.readout = h('span', { class: 'gz-readout mono' });
    this.calDots = [0, 1, 2, 3, 4].map(() => h('i'));
    this.calChip = h('span', { class: 'gz-cal-chip' }, h('span', { class: 'gz-cal-dots' }, ...this.calDots), h('b', { class: 'gz-cal-l', text: '校正' }), h('span', { class: 'gz-cal-ok', html: icon('check', 22, 2.6) }));
    this.cam = box(h('div', { class: 'gz-cam glass' }, this.svg, this.camTag, this.readout, this.calChip), L.cam);

    // Legend (landscape): look = tap
    if (L.legend) {
      this.legRing = h('span', { class: 'gz-leg-ring' }, h('i'));
      this.legend = box(h('div', { class: 'gz-legend glass' },
        h('div', { class: 'gz-leg-row' }, h('span', { class: 'gz-leg-ic', html: icon('eye', 46) }), h('b', { class: 'gz-leg-eq', text: '=' }), h('span', { class: 'gz-leg-ic', html: icon('hand', 46) })),
        h('div', { class: 'gz-leg-row sm' }, this.legRing, h('b', { class: 'mono gz-leg-s', text: '1.2 s' }))), L.legend);
    }

    // Sentence strip + 朗讀 (warm amber: the single key focus)
    this.chips = PICKS.filter((p) => !p.cancel).map((p) => h('span', { class: 'gz-chip', html: icon(AAC[p.card].icon, 30) + `<b>${AAC[p.card].w}</b>` }));
    this.wave = new Wave(13, 'gz-wave');
    this.speak = h('div', { class: 'gz-speak', html: icon('speaker', 34) + '<span>朗讀</span>' });
    this.strip = box(h('div', { class: 'gz-strip glass' }, this.wave.el, this.speak), L.strip);
    const sp = this.speakRect();
    css(this.speak, 'left', `${sp.x - L.strip.x}px`); css(this.speak, 'top', `${sp.y - L.strip.y}px`); css(this.speak, 'width', `${sp.w}px`); css(this.speak, 'height', `${sp.h}px`);
    if (portrait) { css(this.wave.el, 'left', '40px'); css(this.wave.el, 'top', '186px'); } else css(this.wave.el, 'left', `${f(26 + (L.chipW + 14) * 3 + 26, 1)}px`);

    // 3×3 AAC grid
    this.cards = AAC.map((c, i) => {
      const r = this.cardRect(i);
      const el = box(h('div', { class: 'gz-card glass' }, h('span', { class: 'gz-ic', html: icon(c.icon, portrait ? 92 : 66, 1.7) }), h('b', { text: c.w }), h('span', { class: 'gz-badge', html: icon('check', 20, 3) })), r);
      return el;
    });
    this.calPts = this.calPoints().map(() => h('div', { class: 'gz-calpt' }, h('i'), h('b')));

    // Gaze cursor + dwell ring
    this.ringArc = h('svg', { svg: true, class: 'gz-dwell', viewBox: '-60 -60 120 120' });
    this.ringArc.innerHTML = '<circle class="bg" r="50"/><circle class="fg" r="50" pathLength="100" transform="rotate(-90)"/>';
    this.fg = this.ringArc.querySelector('.fg');
    this.cursor = h('div', { class: 'gz-cursor' }, h('i', { class: 'halo' }), h('i', { class: 'core' }), this.ringArc);
    // chips fly from the card into the strip
    this.flyLayer = h('div', { class: 'gz-fly' }, ...this.chips);

    this.el = h('div', { class: `scn scn-gaze ${portrait ? 'port' : 'land'}` }, this.amb, this.head, this.cam, ...(this.legend ? [this.legend] : []), this.strip, ...this.cards, ...this.calPts, this.flyLayer, this.cursor);
  }

  cardRect(i) {
    const g = this.L.grid, cw = (g.w - g.gap * (g.cols - 1)) / g.cols, ch = (g.h - g.gap * (g.rows - 1)) / g.rows;
    return { x: g.x + (i % 3) * (cw + g.gap), y: g.y + Math.floor(i / 3) * (ch + g.gap), w: cw, h: ch };
  }
  speakRect() { const s = this.L.strip, sp = this.L.speak; return { x: s.x + s.w - sp.w - 26, y: s.y + (s.h - sp.h) / 2, w: sp.w, h: sp.h }; }
  calPoints() { const g = this.L.grid, m = 70; return [[g.x + m, g.y + m], [g.x + g.w - m, g.y + m], [g.x + g.w / 2, g.y + g.h / 2], [g.x + m, g.y + g.h - m], [g.x + g.w - m, g.y + g.h - m]]; }
  chipSlot(j) { const s = this.L.strip; return { x: s.x + 26 + j * (this.L.chipW + 14), y: this.portrait ? s.y + 34 : s.y + (s.h - 78) / 2 }; }
  center(r) { return [r.x + r.w / 2, r.y + r.h / 2]; }

  // Gaze path: piecewise holds with smooth saccade-like glides (0.45 s) and tiny deterministic drift.
  gazeKeys() {
    if (this._keys) return this._keys;
    const g = this.L.grid, k = [[0, g.x + g.w * 0.5, g.y + g.h * 0.42]];
    const cal = this.calPoints();
    CAL.forEach((t, i) => k.push([t - 0.5, ...cal[i]]));
    k.push([CAL_DONE + 0.2, g.x + g.w * 0.5, g.y + g.h * 0.5]);
    for (const p of PICKS) k.push([p.at - 0.55, ...this.center(this.cardRect(p.card))]);
    k.push([SPEAK_AT - 0.55, ...this.center(this.speakRect())]);
    const s = this.L.strip;
    k.push([SPEAK_DONE + 1.4, this.portrait ? s.x + 420 : s.x + 26 + (this.L.chipW + 14) * 3 + 120, s.y + s.h + (this.portrait ? 26 : 12)]);
    return (this._keys = k);
  }
  gaze(lt) {
    const k = this.gazeKeys();
    let i = 0;
    while (i + 1 < k.length && lt >= k[i + 1][0]) i++;
    let x = k[i][1], y = k[i][2];
    if (i > 0) { const u = easeInOut((lt - k[i][0]) / 0.45); x = lerp(k[i - 1][1], k[i][1], u); y = lerp(k[i - 1][2], k[i][2], u); }
    // fixational drift: small, smooth, deterministic
    const d = this.portrait ? 1.4 : 1;
    x += d * (3.2 * Math.sin(lt * 2.3 + 0.7) + 1.6 * Math.sin(lt * 5.9 + seeded(3) * 6));
    y += d * (2.6 * Math.cos(lt * 1.9 + 1.1) + 1.4 * Math.sin(lt * 6.7 + seeded(9) * 6));
    return [x, y];
  }

  render(lt) {
    const L = this.L, P = this.portrait;
    [...this.amb.children].forEach((b, i) => css(b, 'transform', `translate(${f(Math.sin(lt * 0.21 + i * 2) * 40, 1)}px, ${f(Math.cos(lt * 0.17 + i) * 30, 1)}px)`));
    enter(this.head, rise(lt, 0.05));
    enter(this.cam, rise(lt, 0.12), 30);
    if (this.legend) enter(this.legend, rise(lt, 0.3), 30);
    enter(this.strip, rise(lt, 0.22), 30);

    const [gx, gy] = this.gaze(lt);
    // ── face: eyes follow the gaze, blinks, tracking line, readout ──
    const nx = clamp((gx - L.grid.x) / L.grid.w, 0, 1), ny = clamp((gy - L.grid.y) / L.grid.h, 0, 1);
    let blink = 0;
    for (const b of BLINKS) blink = Math.max(blink, Math.max(0, 1 - Math.abs(lt - b) / 0.11));
    const ry = f(16 * (1 - 0.92 * blink), 2);
    for (const e of this.eyes) {
      e.lid.setAttribute('ry', ry); e.cl.setAttribute('ry', ry);
      const ix = f((nx - 0.5) * 30, 2), iy = f((ny - 0.5) * 12, 2);
      e.iris.setAttribute('cx', ix); e.iris.setAttribute('cy', iy);
      e.glint.setAttribute('cx', f(+ix + 3, 2)); e.glint.setAttribute('cy', f(+iy - 3, 2));
    }
    const faceOn = rise(lt, 0.6, { response: 0.9 });
    css(this.mesh, 'opacity', String(f(faceOn, 3)));
    this.track.setAttribute('d', `M${f(-44 + (nx - 0.5) * 30, 1)} -26 L${f((nx - 0.5) * 120, 1)} ${f(150 + (ny - 0.5) * 20, 1)} M${f(44 + (nx - 0.5) * 30, 1)} -26 L${f((nx - 0.5) * 120, 1)} ${f(150 + (ny - 0.5) * 20, 1)}`);
    css(this.track, 'opacity', String(f(0.55 * faceOn, 3)));
    this.readout.textContent = `x ${nx.toFixed(2)}  y ${ny.toFixed(2)}`;
    css(this.readout, 'opacity', String(f(faceOn, 3)));

    // ── calibration ──
    const cal = this.calPoints();
    const calVis = rise(lt, 0.7) * (1 - smooth((lt - CAL_DONE - 0.2) / 0.5));
    this.calPts.forEach((el, i) => {
      const p = clamp((lt - CAL[i]) / 0.8);
      css(el, 'transform', `translate(${f(cal[i][0], 1)}px, ${f(cal[i][1], 1)}px)`);
      css(el, 'opacity', String(f(calVis, 3)));
      cls(el, 'done', p >= 1);
      css(el, '--p', String(f(p, 3)));
      css(el.children[0], 'transform', `scale(${f(1 + 0.5 * win(lt, CAL[i] - 0.1, CAL[i] + 0.8) * (1 - p), 3)})`);
    });
    this.calDots.forEach((d, i) => cls(d, 'on', lt >= CAL[i] + 0.8));
    const ok = rise(lt, CAL_DONE, { response: 0.5 });
    css(this.calChip, '--ok', String(f(ok, 3)));
    cls(this.calChip, 'ok', lt >= CAL_DONE);

    // ── grid ──
    const sel = (i) => PICKS.find((p) => p.card === i && !p.cancel);
    this.cards.forEach((el, i) => {
      const k = rise(lt, GRID_IN + 0.05 * i, { response: 0.75 });
      const p = sel(i);
      const chosen = p && lt >= p.at + DWELL;
      const pulse = p ? win(lt, p.at + DWELL, p.at + DWELL + 0.25, { response: 0.3 }) : 0;
      css(el, 'opacity', String(f(k, 3)));
      css(el, 'transform', `translateY(${f((1 - k) * 26, 2)}px) scale(${f((1 - 0.04 * (1 - k)) * (1 - 0.05 * pulse), 4)})`);
      cls(el, 'on', !!chosen);
    });

    // ── dwell ring (around the cursor) ──
    let dw = 0;
    for (let i = 0; i < CAL.length; i++) if (lt >= CAL[i] && lt < CAL[i] + 0.8) dw = (lt - CAL[i]) / 0.8;
    for (const p of PICKS) {
      const lim = p.cancel ?? DWELL;
      if (lt >= p.at && lt < p.at + lim) dw = (lt - p.at) / DWELL;
      if (p.cancel && lt >= p.at + lim && lt < p.at + lim + 0.25) dw = (lim / DWELL) * (1 - (lt - p.at - lim) / 0.25); // looked away: drains
    }
    if (lt >= SPEAK_AT && lt < SPEAK_DONE) dw = (lt - SPEAK_AT) / DWELL;
    const done = [...CAL.map((c) => c + 0.8), ...PICKS.filter((p) => !p.cancel).map((p) => p.at + DWELL), SPEAK_DONE].some((x) => lt >= x && lt < x + 0.3);
    this.fg.setAttribute('stroke-dasharray', `${f(clamp(dw) * 100, 2)} 100`);
    const cOn = rise(lt, 0.7, { response: 0.8 });
    css(this.cursor, 'transform', `translate(${f(gx, 1)}px, ${f(gy, 1)}px) scale(${f((P ? 1.35 : 1) * (1 - 0.12 * (done ? 1 : 0)), 3)})`);
    css(this.cursor, 'opacity', String(f(cOn * (1 - 0.35 * smooth((lt - SPEAK_DONE - 2.5) / 1)), 3)));
    cls(this.cursor, 'dwelling', dw > 0.01);

    // ── chips fly into the strip ──
    PICKS.filter((p) => !p.cancel).forEach((p, j) => {
      const el = this.chips[j], t0 = p.at + DWELL;
      const u = easeInOut((lt - t0) / 0.6);
      const [cx, cy] = this.center(this.cardRect(p.card));
      const slot = this.chipSlot(j);
      const x = lerp(cx - L.chipW / 2, slot.x, u), y = lerp(cy - 39, slot.y, u) - Math.sin(Math.PI * u) * 60;
      css(el, 'width', `${L.chipW}px`);
      css(el, 'transform', `translate(${f(x, 1)}px, ${f(y, 1)}px) scale(${f(lerp(1.15, 1, u), 3)})`);
      css(el, 'opacity', String(f(lt >= t0 ? clamp((lt - t0) / 0.15) : 0, 3)));
    });

    // ── 朗讀 ──
    const spIn = rise(lt, GRID_IN + 0.2);
    const press = win(lt, SPEAK_DONE, SPEAK_DONE + 0.22, { response: 0.28 });
    css(this.speak, 'opacity', String(f(spIn, 3)));
    css(this.speak, 'transform', `scale(${f(1 - 0.06 * press + 0.04 * win(lt, SPEAK_AT, SPEAK_DONE, { response: 0.5 }), 4)})`);
    cls(this.speak, 'on', lt >= SPEAK_DONE && lt < SPEAK_DONE + 4.6);
    const lvl = win(lt, SPEAK_DONE + 0.05, SPEAK_DONE + 3.9, { response: 0.5 });
    this.wave.update(lvl, lt);
    if (this.legRing) css(this.legRing, '--p', String(f(clamp(dw), 3)));
  }

  sounds() {
    const ev = [];
    CAL.forEach((t) => ev.push({ t: t + 0.8, kind: 'detent' }));
    ev.push({ t: CAL_DONE, kind: 'step' });
    PICKS.filter((p) => !p.cancel).forEach((p) => ev.push({ t: p.at + DWELL, kind: 'tick' }));
    ev.push({ t: SPEAK_DONE, kind: 'speak' });
    return ev;
  }
}

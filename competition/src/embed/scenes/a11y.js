// 無障礙 (26 s): the look slides into 低視力 (black, white, #FFE600, 3px borders, no glass) — a huge-type list is
// walked by a thick focus ring (switch / keyboard), every move is announced by aria-live (shown, never spoken)
// and felt as a vibration pulse; the sound chain is drawn: 400–2000 Hz band-pass + compressor. Back to 標準.
import './a11y.css';
import { h, css, cls, f, icon, clamp, smooth, easeInOut, rise, win, ramp, lerp, enter, header } from './common.js';
import { track } from '../spring.js';
import { stateAt } from '../timeline.js';
import { demoTime } from '../film.js';

const ITEMS = [{ w: '喝水', icon: 'cup' }, { w: '休息', icon: 'bed' }, { w: '廁所', icon: 'door' }, { w: '家人', icon: 'family' }];
const FOCUS = [[6.0, 0], [7.5, 1], [9.0, 2], [10.5, 1], [12.0, 0]];
const SELECT = 13.6;
const LV_IN = 3.6, LV_OUT = 21.0;
// vibration pulses: [t, length s, amplitude]
const PULSES = [...FOCUS.map(([t]) => [t, 0.07, 0.5]), [SELECT, 0.22, 1], [SELECT + 0.34, 0.07, 0.6], [SELECT + 0.52, 0.22, 1]];
const LANE = [4.6, 16.4]; // time window shown on the haptic lane

const fx = (hz) => (Math.log10(hz) - 2) / (Math.log10(8000) - 2);                  // 100 Hz … 8 kHz → 0..1
const bandDb = (hz) => { const hp = 1 / (1 + (400 / hz) ** 4), lp = 1 / (1 + (hz / 2000) ** 4); return 10 * Math.log10(hp * lp); }; // two cascaded Butterworth biquads per side → 24 dB/oct
const comp = (x) => { const T = -26, R = 6, K = 10; if (x < T - K / 2) return x; if (x > T + K / 2) return T + (x - T) / R; const d = x - T + K / 2; return x + ((1 / R - 1) * d * d) / (2 * K); };

function layout(P) {
  return P
    ? { list: { x: 60, y: 250, w: 960, h: 960 }, ann: { x: 60, y: 1250, w: 960, h: 210 }, hap: { x: 60, y: 1490, w: 960, h: 290 }, fr: { x: 60, y: 1810, w: 468, h: 560 }, cp: { x: 552, y: 1810, w: 468, h: 560 } }
    : { list: { x: 100, y: 190, w: 760, h: 830 }, ann: { x: 910, y: 190, w: 910, h: 170 }, hap: { x: 910, y: 384, w: 910, h: 230 }, fr: { x: 910, y: 638, w: 443, h: 382 }, cp: { x: 1377, y: 638, w: 443, h: 382 } };
}

export default class A11yScene {
  static id = 'a11y';
  static dur = 26;
  constructor({ portrait }) {
    this.P = portrait;
    const L = (this.L = layout(portrait));
    const box = (el, r) => { css(el, 'left', `${r.x}px`); css(el, 'top', `${r.y}px`); css(el, 'width', `${r.w}px`); css(el, 'height', `${r.h}px`); return el; };
    this.amb = h('div', { class: 'ay-amb' }, h('i'), h('i'), h('i'));
    this.head = header('contrast', '無障礙');

    // huge-type list
    const gap = 20, rh = (L.list.h - gap * 3) / 4;
    this.rowH = rh; this.gap = gap;
    this.rows = ITEMS.map((it, i) => box(h('div', { class: 'ay-row glass' },
      h('span', { class: 'ay-ic', html: icon(it.icon, portrait ? 96 : 80, 1.8) }), h('b', { class: 'ay-w', text: it.w }),
      h('span', { class: 'ay-num mono', text: `${i + 1}` }), h('span', { class: 'ay-badge', html: icon('check', 30, 3) })),
    { x: L.list.x, y: L.list.y + i * (rh + gap), w: L.list.w, h: rh }));
    this.focus = h('div', { class: 'ay-focus' });
    css(this.focus, 'left', `${L.list.x - 12}px`); css(this.focus, 'width', `${L.list.w + 24}px`); css(this.focus, 'height', `${rh + 24}px`);
    this.focusY = track([[0, 0], ...FOCUS.map(([t, i]) => [t, i])], { response: 0.45, damping: 1 });

    // aria-live announcement (visual only)
    this.annText = h('b', { class: 'ay-ann-t' });
    this.annIc = h('span', { class: 'ay-ann-ic', html: icon('sound', portrait ? 48 : 40) });
    this.ann = box(h('div', { class: 'ay-ann glass' }, h('span', { class: 'ay-code mono', text: 'aria-live="polite"' }), h('div', { class: 'ay-ann-row' }, this.annIc, this.annText)), L.ann);

    // haptic lane
    const NS = 'http://www.w3.org/2000/svg';
    const S = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
    const hw = L.hap.w - 150, hh = L.hap.h - 70;
    this.hw = hw; this.hh = hh;
    this.hapSvg = S('svg', { class: 'ay-hap-svg', viewBox: `0 0 ${hw} ${hh}`, width: hw, height: hh });
    this.hapSvg.append(S('line', { class: 'ay-axis', x1: 0, y1: hh / 2, x2: hw, y2: hh / 2 }));
    this.bars = PULSES.map(([t, d, a]) => {
      const x = ((t - LANE[0]) / (LANE[1] - LANE[0])) * hw, w = Math.max(8, (d / (LANE[1] - LANE[0])) * hw), bh = a * (hh - 16);
      const r = S('rect', { class: 'ay-bar', x: f(x, 1), y: f(hh / 2 - bh / 2, 1), width: f(w, 1), height: f(bh, 1), rx: 4 });
      this.hapSvg.append(r); return { r, t };
    });
    this.playhead = S('line', { class: 'ay-play', x1: 0, y1: 0, x2: 0, y2: hh });
    this.hapSvg.append(this.playhead);
    this.phone = h('span', { class: 'ay-phone', html: icon('phone', portrait ? 64 : 54, 1.8) });
    this.hap = box(h('div', { class: 'ay-hap glass' }, h('span', { class: 'ay-lbl', html: `${icon('hand', 24)}<b>震動</b>` }), this.phone, this.hapSvg), L.hap);

    // frequency response (band-pass)
    const plot = (r) => ({ w: r.w - 70, h: r.h - 120 });
    const pf = plot(L.fr);
    this.pf = pf;
    const dbY = (db) => (clamp(-db / 48, 0, 1)) * pf.h;
    let d = '';
    for (let i = 0; i <= 120; i++) { const u = i / 120, hz = 10 ** (2 + u * (Math.log10(8000) - 2)); d += `${i ? 'L' : 'M'}${f(u * pf.w, 1)} ${f(dbY(bandDb(hz)), 1)}`; }
    this.frCurve = S('path', { class: 'ay-curve', d, pathLength: 100 });
    this.frFill = S('path', { class: 'ay-fill', d: `${d} L${pf.w} ${pf.h} L0 ${pf.h} Z` });
    this.band = S('rect', { class: 'ay-band', x: f(fx(400) * pf.w, 1), y: 0, width: f((fx(2000) - fx(400)) * pf.w, 1), height: pf.h });
    const frSvg = S('svg', { class: 'ay-plot', viewBox: `-4 -4 ${pf.w + 8} ${pf.h + 8}`, width: pf.w + 8, height: pf.h + 8 });
    frSvg.append(this.band, S('line', { class: 'ay-axis', x1: 0, y1: pf.h, x2: pf.w, y2: pf.h }), S('line', { class: 'ay-axis', x1: 0, y1: 0, x2: 0, y2: pf.h }), this.frFill, this.frCurve);
    const tick = (hz, l) => h('span', { class: 'ay-tick mono', text: l, style: `left:${f(35 + fx(hz) * pf.w, 1)}px` });
    this.frBandLbl = h('span', { class: 'ay-bandlbl mono', text: '400–2000 Hz', style: `left:${f(35 + ((fx(400) + fx(2000)) / 2) * pf.w, 1)}px` });
    this.fr = box(h('div', { class: 'ay-card glass' }, h('span', { class: 'ay-lbl', html: `${icon('sound', 24)}<b>帶通</b>` }), h('div', { class: 'ay-plotwrap' }, frSvg), this.frBandLbl, tick(100, '100'), tick(400, '400'), tick(2000, '2k'), tick(8000, '8k')), L.fr);

    // compressor transfer curve
    const pc = plot(L.cp);
    this.pc = pc;
    const cx = (db) => ((db + 60) / 60) * pc.w, cy = (db) => (1 - (db + 60) / 60) * pc.h;
    this.cx = cx; this.cy = cy;
    let c = '';
    for (let i = 0; i <= 120; i++) { const x = -60 + (i / 120) * 60; c += `${i ? 'L' : 'M'}${f(cx(x), 1)} ${f(cy(comp(x)), 1)}`; }
    this.cpCurve = S('path', { class: 'ay-curve', d: c, pathLength: 100 });
    this.cpDot = S('circle', { class: 'ay-dot', r: 9 });
    const cpSvg = S('svg', { class: 'ay-plot', viewBox: `-4 -4 ${pc.w + 8} ${pc.h + 8}`, width: pc.w + 8, height: pc.h + 8 });
    cpSvg.append(S('line', { class: 'ay-axis', x1: 0, y1: pc.h, x2: pc.w, y2: pc.h }), S('line', { class: 'ay-axis', x1: 0, y1: 0, x2: 0, y2: pc.h }),
      S('line', { class: 'ay-unity', x1: 0, y1: pc.h, x2: pc.w, y2: 0 }), S('line', { class: 'ay-thr', x1: f(cx(-26), 1), y1: 0, x2: f(cx(-26), 1), y2: pc.h }), this.cpCurve, this.cpDot);
    this.cp = box(h('div', { class: 'ay-card glass' }, h('span', { class: 'ay-lbl', html: `${icon('sliders', 24)}<b>壓縮</b>` }), h('div', { class: 'ay-plotwrap' }, cpSvg),
      h('span', { class: 'ay-thrlbl mono', text: '−26 dB', style: `left:${f(35 + cx(-26), 1)}px` }), h('span', { class: 'ay-ratio mono', text: '6 : 1' })), L.cp);

    this.el = h('div', { class: `scn scn-a11y ${portrait ? 'port' : 'land'}` }, this.amb, this.head, ...this.rows, this.focus, this.ann, this.hap, this.fr, this.cp);
  }

  lvAt(lt) { return smooth((lt - LV_IN) / 1.2) * (1 - smooth((lt - LV_OUT) / 1.4)); }

  render(lt, ctx = {}) {
    const L = this.L;
    [...this.amb.children].forEach((b, i) => css(b, 'transform', `translate(${f(Math.sin(lt * 0.21 + i * 2) * 40, 1)}px, ${f(Math.cos(lt * 0.17 + i) * 30, 1)}px)`));
    enter(this.head, rise(lt, 0.05));
    this.rows.forEach((r, i) => enter(r, rise(lt, 0.1 + i * 0.06), 26));
    [this.ann, this.hap, this.fr, this.cp].forEach((el, i) => enter(el, rise(lt, 0.2 + i * 0.08), 26));

    // plots draw in, then stay
    const draw = easeInOut((lt - 0.9) / 1.6);
    this.frCurve.setAttribute('stroke-dasharray', `${f(draw * 100, 2)} 100`);
    this.cpCurve.setAttribute('stroke-dasharray', `${f(easeInOut((lt - 1.4) / 1.6) * 100, 2)} 100`);
    css(this.frFill, 'opacity', String(f(smooth((lt - 2.2) / 0.8), 3)));
    css(this.band, 'opacity', String(f(smooth((lt - 2.4) / 0.8), 3)));
    css(this.frBandLbl, 'opacity', String(f(smooth((lt - 2.6) / 0.8), 3)));

    // focus ring walks the list
    const fy = this.focusY(lt);
    const fOn = rise(lt, FOCUS[0][0] - 0.25, { response: 0.5 });
    const press = win(lt, SELECT, SELECT + 0.25, { response: 0.3 });
    css(this.focus, 'top', `${f(L.list.y - 12 + fy * (this.rowH + this.gap), 2)}px`);
    css(this.focus, 'opacity', String(f(fOn, 3)));
    css(this.focus, 'transform', `scale(${f(1 - 0.02 * press, 4)})`);
    const cur = FOCUS.reduce((a, [t, i]) => (lt >= t ? i : a), -1);
    this.rows.forEach((r, i) => { cls(r, 'focus', lt >= FOCUS[0][0] && cur === i); cls(r, 'on', i === 0 && lt >= SELECT); });

    // aria-live text: what a screen reader would say, shown on screen (no voice)
    let msg = '', at = 0;
    for (const [t, i] of FOCUS) if (lt >= t) { msg = `${ITEMS[i].w}・按鈕 ${i + 1}/4`; at = t; }
    if (lt >= SELECT) { msg = '已選擇：喝水'; at = SELECT; }
    if (this.annText.textContent !== msg) this.annText.textContent = msg;
    const ak = rise(lt, at, { response: 0.35 });
    css(this.annText, 'opacity', String(f(msg ? ak : 0, 3)));
    css(this.annText, 'transform', `translateY(${f((1 - ak) * 14, 2)}px)`);
    cls(this.ann, 'done', lt >= SELECT);
    css(this.annIc, 'transform', `scale(${f(1 + 0.18 * win(lt, at, at + 0.3, { response: 0.25 }), 3)})`);

    // haptics: playhead, lit bars, phone shake
    const ph = clamp((lt - LANE[0]) / (LANE[1] - LANE[0]));
    this.playhead.setAttribute('x1', f(ph * this.hw, 1)); this.playhead.setAttribute('x2', f(ph * this.hw, 1));
    css(this.playhead, 'opacity', String(f(smooth((lt - LANE[0] + 0.3) / 0.4) * (1 - smooth((lt - LANE[1]) / 0.5)), 3)));
    let buzz = 0;
    PULSES.forEach(([t, d, a], j) => {
      cls(this.bars[j].r, 'lit', lt >= t);
      if (lt >= t && lt < t + d + 0.05) buzz = Math.max(buzz, a);
    });
    css(this.phone, 'transform', `translateX(${f(buzz * 5 * Math.sin(lt * 190), 2)}px) rotate(${f(buzz * 4 * Math.sin(lt * 230), 2)}deg)`);

    // compressor dot: input level jumps with each pulse and is held down above the threshold
    let env = 0;
    for (const [t, d, a] of PULSES) if (lt >= t) env = Math.max(env, a * Math.exp(-Math.max(0, lt - t - d) / 0.18));
    const inDb = -44 + 40 * env;
    this.cpDot.setAttribute('cx', f(this.cx(inDb), 1)); this.cpDot.setAttribute('cy', f(this.cy(comp(inDb)), 1));
    css(this.cpDot, 'opacity', String(f(smooth((lt - 3) / 0.6), 3)));

    // global look: 低視力 in the middle, back to the viewer's own at the end (glass forced off while on)
    const lv = this.lvAt(lt);
    const base = ctx.T != null ? stateAt(demoTime(ctx.T)) : { transp: 0.45, blur: 0.6, vision: 0, cb: 0 };
    return { lv, cb: (base.cb || 0) * (1 - lv), vision: lv > 0.5 ? 2 : base.vision, transp: base.transp * (1 - lv), blur: base.blur * (1 - lv), modePill: Math.max(base.modePill ?? 0, lv) };
  }

  sounds() {
    const ev = PULSES.map(([t]) => ({ t, kind: 'detent' }));
    ev.push({ t: SELECT, kind: 'tick' }, { t: SELECT + 0.6, kind: 'success' });
    return ev;
  }
}

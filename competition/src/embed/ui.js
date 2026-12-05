// Shared atoms used by both layouts (each layout composes them in its own information architecture).
import { h, css, txt, cls, f } from './dom.js';
import { icon } from './icons.js';
import { springStep, clamp, easeInOut } from './spring.js';
import { microFx, addSheen, applyFx } from './fx.js';
import { WEEK } from './timeline.js';

export const btn = (cl, html, kids = []) => addSheen(h('div', { class: cl, html }, ...kids));

// Page visibility: active page springs in (opacity + rise), others hidden.
export function showPage(el, on, since, rise = 16) {
  const k = on ? springStep(since, { response: 0.75 }) : 0;
  css(el, 'opacity', String(f(k)));
  css(el, 'visibility', k < 0.002 ? 'hidden' : 'inherit');
  css(el, 'transform', `translateY(${f((1 - k) * rise, 2)}px)`);
  return k;
}
// Staggered entrance for children (filter / results): each item i starts at i*gap.
export function stagger(items, since, gap = 0.07, dist = 18) {
  items.forEach((el, i) => {
    const k = since < 0 ? 0 : springStep(since - i * gap, { response: 0.6, damping: 0.9 });
    css(el, 'opacity', String(f(clamp(k * 1.2))));
    css(el, 'transform', `translateY(${f((1 - k) * dist, 2)}px) scale(${f(0.97 + 0.03 * k, 4)})`);
  });
}

// Slider (track / fill / knob / value)
export class Slider {
  constructor(key, ic, label, k) {
    this.fill = h('div', { class: 'fill' });
    this.knob = k[key] = h('div', { class: 'knob' });
    this.val = h('span', { class: 'val mono' });
    this.el = h('div', { class: 'vw-slider' }, h('div', { class: 'sl-head', html: icon(ic, 22) + `<span>${label}</span>` }, this.val), h('div', { class: 'track' }, this.fill, this.knob));
  }
  update(v, disabled = false) {
    css(this.fill, 'width', `${f(v * 100, 3)}%`);
    css(this.knob, 'left', `${f(v * 100, 3)}%`);
    txt(this.val, `${Math.round(v * 100)}%`);
    cls(this.el, 'off', disabled);
  }
}

// Segmented control with a shared-layout pill
export class Seg {
  constructor(opts, keyOf, k, cl = '') {
    this.pill = h('div', { class: 'pill' });
    this.opts = opts.map((o, i) => (k[keyOf(i)] = btn('opt', icon(o.icon, 22) + `<span>${o.label}</span>`)));
    this.el = h('div', { class: `seg ${cl}` }, this.pill, ...this.opts);
    this.n = opts.length;
    css(this.el, '--n', String(this.n));
    this.keyOf = keyOf;
  }
  update(pos, on, taps, t) {
    css(this.el, '--x', String(f(pos, 4)));
    this.opts.forEach((el, i) => { cls(el, 'on', on === i); applyFx(el, microFx(taps, this.keyOf(i), t)); });
  }
}

// Voice bars — "speaking" visual (no audio voice; amplitude comes from the timeline)
export class Wave {
  constructor(n = 9, cl = '') {
    this.bars = [...Array(n)].map(() => h('i'));
    this.el = h('div', { class: `wave ${cl}` }, ...this.bars);
  }
  update(level, t) {
    css(this.el, 'opacity', String(f(clamp(level * 1.4))));
    this.bars.forEach((b, i) => {
      const v = 0.18 + level * (0.45 + 0.4 * Math.abs(Math.sin(t * 7.3 + i * 1.7) * Math.cos(t * 3.1 + i * 0.9)));
      css(b, 'transform', `scaleY(${f(v, 3)})`);
    });
  }
}

// Score ring
export class Ring {
  constructor(size = 180, stroke = 14) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    this.c = c;
    this.el = h('div', { class: 'ring-score', style: `width:${size}px;height:${size}px` });
    this.el.innerHTML = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--seg)" stroke-width="${stroke}"/><circle class="arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--accent)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><b class="num"></b>`;
    this.arc = this.el.querySelector('.arc');
    this.num = this.el.querySelector('.num');
  }
  update(v) {
    css(this.arc, 'stroke-dashoffset', String(f(this.c * (1 - v / 100), 2)));
    txt(this.num, v > 0.5 ? String(Math.round(v)) : '—');
  }
}

// Weekly line chart (score) + bars (things said), drawn by progress p
export class Chart {
  constructor(w, h0) {
    const pad = 24, n = WEEK.length;
    const xs = WEEK.map((_, i) => pad + (i * (w - pad * 2)) / (n - 1));
    const ys = WEEK.map((d) => h0 - pad - ((d.score - 60) / 40) * (h0 - pad * 2.4));
    const bh = WEEK.map((d) => (d.says / 30) * (h0 - pad * 2.6));
    let path = `M${xs[0]} ${ys[0]}`;
    for (let i = 1; i < n; i++) { const cx = (xs[i - 1] + xs[i]) / 2; path += ` C${cx} ${ys[i - 1]} ${cx} ${ys[i]} ${xs[i]} ${ys[i]}`; }
    this.el = h('div', { class: 'chart' });
    this.el.innerHTML = `<svg viewBox="0 0 ${w} ${h0}" width="100%" height="100%" preserveAspectRatio="none">
      ${xs.map((x, i) => `<rect class="bar" x="${x - 9}" y="${h0 - pad - bh[i]}" width="18" height="${bh[i]}" rx="6" style="transform-origin:${x}px ${h0 - pad}px"/>`).join('')}
      <path class="line" d="${path}" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
      ${xs.map((x, i) => `<circle class="dot" cx="${x}" cy="${ys[i]}" r="6"/>`).join('')}
    </svg>
    <div class="ch-x">${WEEK.map((d) => `<span>${d.d}</span>`).join('')}</div>`;
    this.line = this.el.querySelector('.line');
    this.bars = [...this.el.querySelectorAll('.bar')];
    this.dots = [...this.el.querySelectorAll('.dot')];
  }
  update(p) {
    css(this.line, 'stroke-dashoffset', String(f(1 - p, 4)));
    const n = this.bars.length;
    this.bars.forEach((b, i) => { const k = clamp(p * 1.3 - i * 0.06); css(b, 'transform', `scaleY(${f(easeInOut(k), 4)})`); });
    this.dots.forEach((d, i) => css(d, 'opacity', String(f(clamp((p - i / (n - 1)) * 6 + 0.2)))));
  }
}

// Material preview tile (static look for each preset)
export const materialTile = (m, i, k) => (k[`mode-${i}`] = btn(`tile mode-tile m-${m.id}`, '', [h('span', { class: 'tile-prev' }, h('i'), h('b')), h('span', { class: 'tile-l', html: icon(m.id, 20) + `<span>${m.label}</span>` })]));

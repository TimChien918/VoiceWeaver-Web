// Shared helpers for full-bleed film scenes (DIRECTOR.md §2). Everything here is a pure function of time.
import { h, css, cls, f } from '../dom.js';
import { icon } from '../icons.js';
import { springStep, clamp, smooth, easeInOut, hash } from '../spring.js';

export { h, css, cls, f, icon, springStep, clamp, smooth, easeInOut };
export const seeded = (n, s = 7) => hash(n, s);                   // 0..1, deterministic
export const rise = (lt, at, o = { response: 0.7 }) => clamp(springStep(lt - at, o)); // 0 → 1 from `at`
export const win = (lt, a, b, o = { response: 0.6 }) => clamp(springStep(lt - a, o) - springStep(lt - b, o));
export const ramp = (lt, a, b) => clamp((lt - a) / (b - a));      // linear 0..1 between a and b
export const lerp = (a, b, k) => a + (b - a) * k;

// Enter: fade + rise. Use for every element that appears (k = 0..1).
export function enter(el, k, dy = 24, scale = 0) {
  css(el, 'opacity', String(f(clamp(k), 3)));
  css(el, 'transform', `translateY(${f((1 - k) * dy, 2)}px)${scale ? ` scale(${f(1 - (1 - k) * scale, 4)})` : ''}`);
}

// Tap ring: where a touch lands (no figures in scenes). press = 0..1 around the tap time.
export class TapRing {
  constructor(parent) {
    this.el = h('div', { class: 'scn-tap' }, h('i'), h('i'), h('b'));
    parent.append(this.el);
  }
  // at: tap time; x,y: centre in design px. Visible from at-0.6 to at+0.9
  render(lt, at, x, y) {
    const tau = lt - at;
    const on = tau > -0.6 && tau < 0.9;
    css(this.el, 'visibility', on ? 'inherit' : 'hidden');
    if (!on) return;
    css(this.el, 'transform', `translate(${f(x, 1)}px, ${f(y, 1)}px)`);
    const approach = smooth((tau + 0.6) / 0.5);
    const [r1, r2, dot] = this.el.children;
    css(dot, 'opacity', String(f(approach * (1 - smooth((tau - 0.3) / 0.6)), 3)));
    css(dot, 'transform', `scale(${f(1 - 0.25 * Math.exp(-((tau) ** 2) / 0.01), 3)})`);
    [r1, r2].forEach((r, i) => {
      const k = clamp((tau - i * 0.12) / 0.7);
      css(r, 'opacity', String(f(tau >= i * 0.12 ? (1 - k) * 0.9 : 0, 3)));
      css(r, 'transform', `scale(${f(0.4 + 1.6 * easeInOut(k), 3)})`);
    });
  }
}

// Scene header chip (icon + short title), same language as the app's page titles.
export function header(ic, title) {
  return h('div', { class: 'scn-head' }, h('span', { class: 'scn-head-ic', html: icon(ic, 34) }), h('b', { text: title }));
}

// Count-up number
export const countTo = (k, to, d = 0) => (to * clamp(k)).toFixed(d);

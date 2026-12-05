// Shared micro-interaction physics for scripted taps: hover lift + specular sheen, press to 0.95, spring rebound.
import { TAPS, DRAGS } from './timeline.js';
import { springStep, clamp, smooth } from './spring.js';
import { h, css, f } from './dom.js';

export function tapsFor(view) {
  return TAPS.filter((x) => x[view]).map((x) => ({ t: x.t, key: x[view], who: x.who }));
}
export function dragsFor(view) {
  return DRAGS.map((d) => ({ ...d, key: d.key }));
}

// Press curve: 0 → 1 in 120 ms on pointer-down, then an under-damped spring back (slight overshoot = rebound).
export function pressAmount(tau) {
  if (tau < 0) return 0;
  if (tau < 0.12) return smooth(tau / 0.12);
  return 1 - springStep(tau - 0.12, { response: 0.42, damping: 0.55 });
}
// Hover: lift before the tap, settle after.
export function hoverAmount(tau) {
  return clamp(springStep(tau + 0.7, { response: 0.45 }) - springStep(tau - 0.5, { response: 0.6 }));
}

// Scale + sheen for a key at time t. Returns { scale, sheen } (sheen: -1..1 sweep position or null).
export function microFx(taps, key, t) {
  let scale = 1, sheen = null;
  for (const tp of taps) {
    if (tp.key !== key) continue;
    const tau = t - tp.t;
    if (tau < -0.8 || tau > 1.4) continue;
    scale *= 1 + 0.035 * hoverAmount(tau) - 0.05 * pressAmount(tau);
    if (tau > -0.7 && tau < 0.2) sheen = (tau + 0.7) / 0.9;
  }
  return { scale, sheen };
}

export function addSheen(el) {
  const s = h('span', { class: 'sheen' }, h('i'));
  el.append(s);
  el._sheen = s.firstChild;
  return el;
}
export function applyFx(el, fx, extra = '') {
  css(el, 'transform', `${extra} scale(${f(fx.scale, 4)})`.trim());
  if (el._sheen) {
    const on = fx.sheen != null;
    css(el._sheen, 'opacity', on ? '1' : '0');
    if (on) css(el._sheen, 'transform', `translateX(${f(-120 + fx.sheen * 240, 1)}%) skewX(-18deg)`);
  }
}

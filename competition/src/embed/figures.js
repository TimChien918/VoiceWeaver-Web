// Four faceless jointed silhouettes (no features, motion only). Fill follows --sil: black in light, white in dark.
import { h, css, f } from './dom.js';
import { TAPS, DRAGS } from './timeline.js';
import { springStep, clamp, win } from './spring.js';

const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };

// Rig units: hips at (0,0), y down. Head top ≈ -272, feet ≈ +232.
const SHOULDER = { x: 33, y: -160 }, UPPER = 90, FORE = 84;

export class Figure {
  constructor(mirror = false, scale = 1) {
    this.mirror = mirror; this.scale = scale;
    const limb = { stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' };
    // Lanky Conan-style silhouette: big round head, thin neck, narrow sloped shoulders, tapered limbs.
    const leg = (sx) => S('g', {},
      S('path', { ...limb, 'stroke-width': 30, d: `M${sx * 15} 0 L${sx * 18} 112` }),
      S('path', { ...limb, 'stroke-width': 23, d: `M${sx * 18} 112 L${sx * 20} 220` }),
      S('path', { d: `M${sx * 20 - 11} 214 Q${sx * 20 - 12} 234 ${sx * 20 + 2} 236 L${sx * 20 + sx * 24} 236 Q${sx * 20 + sx * 30} 228 ${sx * 20 + 10 * sx} 218 Z`, fill: 'currentColor' }));
    this.legs = S('g', {}, leg(-1), leg(1));
    this.torso = S('path', { d: 'M-27 8 L-40 -136 Q-44 -170 -16 -176 L16 -176 Q44 -170 40 -136 L27 8 Q0 18 -27 8 Z', fill: 'currentColor' });
    this.head = S('g', {}, S('path', { d: 'M-8 -176 L-7 -198 L7 -198 L8 -176 Z', fill: 'currentColor' }), S('ellipse', { class: 'head', cx: 0, cy: -236, rx: 39, ry: 42, fill: 'currentColor' }));
    const arm = (side) => {
      const fore = S('g', {}, S('line', { ...limb, 'stroke-width': 19, x1: 0, y1: 0, x2: 0, y2: FORE }), S('ellipse', { class: `hand hand-${side}`, cx: 0, cy: FORE + 6, rx: 11, ry: 14, fill: 'currentColor' }));
      const upper = S('g', { class: `arm arm-${side}` }, S('line', { class: 'shoulder', ...limb, 'stroke-width': 24, x1: 0, y1: 0, x2: 0, y2: UPPER }), fore);
      return { upper, fore };
    };
    this.armF = arm('f'); // front arm (+x, toward the screen)
    this.armB = arm('b'); // back arm
    this.upperBody = S('g', {}, this.armB.upper, this.torso, this.head, this.armF.upper);
    this.body = S('g', {}, this.legs, this.upperBody);
    this.el = S('svg', { class: 'fig', viewBox: '-170 -300 340 540', width: 340 * scale, height: 540 * scale }, this.body);
  }
  // pose: { a, b } front arm (deg, 0 = hanging), back arm { a2, b2 }, lean, head, breath, sway
  pose(p) {
    const m = this.mirror ? -1 : 1;
    this.body.setAttribute('transform', `translate(${f(p.sway, 2)} 0) scale(${m} 1)`);
    this.upperBody.setAttribute('transform', `rotate(${f(p.lean, 2)} 0 0) scale(1 ${f(p.breath, 4)})`);
    this.head.setAttribute('transform', `rotate(${f(p.head, 2)} 0 -190)`);
    this.armF.upper.setAttribute('transform', `translate(${SHOULDER.x} ${SHOULDER.y}) rotate(${f(p.a, 2)})`);
    this.armF.fore.setAttribute('transform', `translate(0 ${UPPER}) rotate(${f(p.b, 2)})`);
    this.armB.upper.setAttribute('transform', `translate(${-SHOULDER.x} ${SHOULDER.y}) rotate(${f(p.a2, 2)})`);
    this.armB.fore.setAttribute('transform', `translate(0 ${UPPER}) rotate(${f(p.b2, 2)})`);
  }
}

// Who does what, when — derived from the shared timeline.
// Two people at real-world scale, one each side of the display. Every tap/drag is offered to both; at render
// time only the person on the target's side of the screen points (see Cast.update), the other nods along.
export function actionsFor(i, view) {
  const acts = [];
  const keyOf = (tp) => (view === 'both' ? { web: tp.web, app: tp.app } : tp[view]);
  for (const tp of TAPS) {
    if (view !== 'both' && !tp[view]) continue;
    acts.push({ type: 'point', a: tp.t - 1.5, b: tp.t + 0.5, key: keyOf(tp) });
    acts.push({ type: 'nod', at: tp.t + 0.35, amp: 6 });
  }
  for (const d of DRAGS) acts.push({ type: 'point', a: d.t0 - 0.9, b: d.t1 + 0.3, key: view === 'both' ? { web: d.key, app: d.key } : d.key });
  acts.push({ type: 'wave', a: 0.4 + i * 0.25, b: 4.4 }, { type: 'wave', a: 73.3 + i * 0.2, b: 77.6 });
  acts.push({ type: 'nod', at: 69.95 + i * 0.08, amp: 11 });
  return acts;
}

const angleTo = (dx, dy) => (Math.atan2(-dx, dy) * 180) / Math.PI;

// Compute a pose. `shoulderWorld()` gives the front shoulder in world coords; `target(key)` a point.
// Two-link arm: hand on the ray shoulder→target at distance R (elbow kept low, like a presenter's open-hand gesture).
function armIK(phi, R) {
  const U = UPPER, F = FORE;
  R = Math.max(Math.abs(U - F) + 1, Math.min(U + F - 0.5, R));
  const th = Math.acos(clamp((R * R - U * U - F * F) / (2 * U * F), -1, 1)) * 180 / Math.PI;
  const al = Math.atan2(F * Math.sin(th * Math.PI / 180), U + F * Math.cos(th * Math.PI / 180)) * 180 / Math.PI;
  const elbowY = (a) => Math.cos(a * Math.PI / 180);           // y of the elbow (down = +)
  return elbowY(phi - al) >= elbowY(phi + al) ? { a: phi - al, b: th } : { a: phi + al, b: -th };
}

// ik (optional): { s, edgeX } — the hand stops just past the display's edge instead of sweeping across the
// picture, so the arm indicates the target without covering the interface.
export function solvePose(t, i, acts, shoulderWorld, target, mirror, ik) {
  const ph = i * 1.7;
  const idleA = -9 + 2.5 * Math.sin(t * 1.1 + ph), idleB = 8;
  let a = idleA, b = idleB, lean = 0, head = 1.5 * Math.sin(t * 0.7 + ph);
  let a2 = 9 - 2 * Math.sin(t * 1.1 + ph), b2 = -6;
  // Waves — front arm for the inner figures (open space toward the screen), back arm for the outer ones.
  for (const w of acts) {
    if (w.type !== 'wave') continue;
    const k = win(t, w.a, w.b, { response: 0.9 });
    if (k <= 0) continue;
    const osc = 18 + 26 * Math.sin(2 * Math.PI * 1.15 * (t - w.a));
    if (w.back) { a2 += k * (165 - a2); b2 += k * (-osc - b2); }
    else { a += k * (-152 - a); b += k * (osc - b); }
    head += k * 4 * Math.sin(2 * Math.PI * 0.6 * (t - w.a));
  }
  // Attentive lean (outer figures follow their partner's demo with the body, arms stay down)
  for (const l of acts) {
    if (l.type !== 'lean') continue;
    const k = win(t, l.a, l.b, { response: 0.8 });
    if (k > 0) { lean += k * -3; head += k * -4; }
  }
  // Points (blend consecutive targets by weight)
  let wsum = 0, ang = 0, bsum = 0;
  for (const p of acts) {
    if (p.type !== 'point') continue;
    const k0 = win(t, p.a, p.b, { response: 0.75 });
    if (k0 <= 0.001) continue;
    const tg = target(p.key);
    if (!tg) continue;
    const k = k0 * (tg.w ?? 1); // side weight: a target sliding across the middle hands over smoothly
    const sh = shoulderWorld();
    let dx = tg.x - sh.x, dy = tg.y - sh.y;
    let pb = 4, pa;
    if (ik) {
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const toEdge = Math.abs(ux) > 0.05 ? (ik.edgeX - sh.x) / ux : d;       // distance along the ray to the display edge
      const R = (Math.min(d, Math.max(0, toEdge) + 6 * ik.s)) / ik.s;          // rig units
      const sol = armIK(angleTo(mirror ? -dx : dx, dy), R);
      pa = sol.a; pb = sol.b;
    } else pa = angleTo(mirror ? -dx : dx, dy);
    ang += k * pa; bsum += k * pb; wsum += k;
  }
  if (wsum > 0) {
    const k = clamp(wsum);
    const pa = ang / wsum, pb = bsum / wsum;
    a += k * (pa - a); b += k * (pb - b); lean += k * -4.5; head += k * -6;
  }
  // Nods
  for (const n of acts) {
    if (n.type !== 'nod') continue;
    const tau = t - n.at;
    if (tau < 0 || tau > 1.1) continue;
    head += n.amp * Math.sin((Math.PI * tau) / 0.45) * Math.max(0, 1 - tau / 1.1) * (tau < 0.9 ? 1 : 0.5);
  }
  return { a, b, a2, b2, lean, head, breath: 1 + 0.008 * Math.sin(t * 1.6 + ph), sway: 2.2 * Math.sin(t * 0.45 + ph) };
}

export const shoulderOffset = (mirror, scale) => ({ x: (mirror ? -SHOULDER.x : SHOULDER.x) * scale, y: SHOULDER.y * scale });

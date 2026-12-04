// Views composed from the two independent layouts, the silhouettes, touch guidance and chapter markers.
//   StageView   16:9 1920×1080 — web lite (Version B) on a display, four silhouettes, chapter marker
//   CloseupView 16:9 1920×1080 — ROG Phone 5s (20.4:9) device close-up running the App (Version A)
//   PhoneView   412×934       — the App full-bleed (or framed on transparency) for vertical clips
//   MixView     16:9          — stage with phone close-ups cut in over CLOSEUPS (the 混剪完全版)
import { h, css, txt, cls, f } from './dom.js';
import { icon } from './icons.js';
import { CHAPTERS, CLOSEUPS, DRAGS, castWeight } from './timeline.js';
import { springStep, clamp, smooth, win, easeInOut } from './spring.js';
import { tapsFor, pressAmount } from './fx.js';
import { WebScene } from './web.js';
import { AppScene } from './app.js';
import { Figure, actionsFor, solvePose, shoulderOffset } from './figures.js';

// Theme + glass live on :root so every surface (and the silhouettes) follow the same springs.
export const opts = { cast: 'auto' };
export function applyRoot(s, glassMul = 1) {
  const r = document.documentElement;
  css(r, '--dk', String(f(s.dk, 4)));
  css(r, '--cb', String(f(s.cb || 0, 4)));
  css(r, '--lv', String(f(s.lv || 0, 4)));
  r.dataset.vision = ['standard', 'colorblind', 'lowvision'][s.vision || 0];
  css(r, '--transp', String(f(clamp(s.transp * glassMul), 4)));
  css(r, '--blur', String(f(clamp(s.blur * Math.min(1, glassMul * 1.2)), 4)));
}

function relRect(el, root) {
  if (!el) return null;
  const a = el.getBoundingClientRect();
  if (!a.width && !a.height) return null;
  const b = root.getBoundingClientRect();
  const k = root.offsetWidth ? b.width / root.offsetWidth : 1;
  return { x: (a.left - b.left) / k, y: (a.top - b.top) / k, w: a.width / k, h: a.height / k };
}
const center = (r) => (r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : null);

// Intro / outro envelope so the loop seams cleanly (t = 72 ≡ t = 0).
const envelope = (t) => springStep(t - 0.1, { response: 1.1 }) * (1 - smooth((t - 77.9) / 1.0));

// ───────── Touch guidance: dot, double ripple, bobbing arrow ─────────
class Touch {
  constructor(view, scale = 1) {
    this.taps = tapsFor(view);
    this.scale = scale;
    this.dot = h('div', { class: 'dot' });
    this.rings = [h('div', { class: 'ring' }), h('div', { class: 'ring' }), h('div', { class: 'ring soft' })];
    this.guide = h('div', { class: 'guide', html: icon('arrow', 56, 2.6) });
    this.el = h('div', { class: 'touch' }, ...this.rings, this.dot, this.guide);
  }
  update(t, locate) {
    // Nearest tap in its window, else an active drag.
    let tap = null, best = 9;
    for (const tp of this.taps) {
      const tau = t - tp.t;
      if (tau > -1.0 && tau < 1.1 && Math.abs(tau) < best) { best = Math.abs(tau); tap = tp; }
    }
    let pos = null, tau = 0, pres = 0, drag = null;
    if (tap) {
      tau = t - tap.t;
      pos = center(locate(tap.key));
      pres = clamp(springStep(tau + 0.85, { response: 0.55 }) - springStep(tau - 0.55, { response: 0.6 }));
    } else {
      for (const d of DRAGS) if (t > d.t0 - 0.6 && t < d.t1 + 0.6) drag = d;
      if (drag) {
        tau = t - drag.t0;
        pos = center(locate(drag.key));
        pres = win(t, drag.t0 - 0.55, drag.t1 + 0.15, { response: 0.5 });
      }
    }
    if (!pos || pres < 0.004) { css(this.el, 'visibility', 'hidden'); return; }
    css(this.el, 'visibility', 'inherit');
    const sc = this.scale;
    css(this.el, 'transform', `translate(${f(pos.x, 2)}px, ${f(pos.y, 2)}px) scale(${sc})`);

    const press = drag ? (t >= drag.t0 && t <= drag.t1 ? 1 : pressAmount(t - drag.t0) * (t < drag.t0 ? 1 : 0)) : pressAmount(tau);
    const breathe = 1 + 0.06 * Math.sin(t * 2 * Math.PI * 0.9);
    css(this.dot, 'opacity', String(f(pres)));
    css(this.dot, 'transform', `scale(${f((0.6 + 0.4 * pres) * breathe * (1 - 0.22 * press), 4)})`);

    // Ripples: two crisp rings on press, plus a soft slow pulse while waiting (pulse ring for low-vision viewers).
    const ringAt = (el, u, max, op) => {
      if (u <= 0 || u >= 1) { css(el, 'opacity', '0'); return; }
      const e = 1 - Math.pow(1 - u, 3);
      css(el, 'opacity', String(f((1 - u) * op * pres)));
      css(el, 'transform', `scale(${f(1 + max * e, 4)})`);
    };
    ringAt(this.rings[0], tau / 0.95, 1.9, 0.95);
    ringAt(this.rings[1], (tau - 0.3) / 1.05, 2.5, 0.6);
    ringAt(this.rings[2], tau < 0 || drag ? ((t * 0.8) % 1) : 0, 1.4, 0.5);

    // Arrow: points at the target before the press; flips below when the target hugs the top edge.
    const g = drag ? win(t, drag.t0 - 0.6, drag.t0 + 0.1, { response: 0.45 }) : clamp(springStep(tau + 0.95, { response: 0.5 }) - springStep(tau - 0.05, { response: 0.35 }));
    const flip = pos.y < 170 * sc ? 1 : 0;
    const bob = 10 * Math.sin(t * 2 * Math.PI * 1.1);
    css(this.guide, 'opacity', String(f(g)));
    css(this.guide, 'transform', flip ? `translateY(${f(216 - bob - (1 - g) * 20, 2)}px) rotate(180deg)` : `translateY(${f(bob - (1 - g) * 20, 2)}px)`);
  }
}

// ───────── Chapter marker: large icon disc, short label, progress dots ─────────
class Chapter {
  constructor(kind = 'big') {
    this.items = CHAPTERS.map((c) => h('div', { class: 'ch-item' }, h('div', { class: 'ch-disc', html: icon(c.icon, kind === 'big' ? 46 : 26, 2.1) }), h('span', { class: 'ch-label', text: c.label })));
    this.dots = CHAPTERS.slice(1, -1).map(() => h('i', {}, h('b')));
    this.el = h('div', { class: `chap ${kind}` }, h('div', { class: 'ch-stack' }, ...this.items), h('div', { class: 'ch-dots' }, ...this.dots));
  }
  update(t, vis = 1) {
    css(this.el, 'opacity', String(f(vis)));
    CHAPTERS.forEach((c, i) => {
      const o = win(t, c.t0, c.t1, { response: 0.8 });
      const el = this.items[i];
      css(el, 'opacity', String(f(o)));
      css(el, 'transform', `translateY(${f((1 - o) * 14, 2)}px) scale(${f(0.96 + 0.04 * o, 4)})`);
      css(el, 'visibility', o < 0.003 ? 'hidden' : 'inherit');
    });
    CHAPTERS.slice(1, -1).forEach((c, i) => {
      const o = win(t, c.t0, c.t1, { response: 0.7 });
      const done = smooth((t - c.t1) / 0.6) * (t < 73 ? 1 : 1 - smooth((t - 77.6) / 0.8));
      css(this.dots[i], 'width', `${f(14 + 30 * o, 2)}px`);
      css(this.dots[i].firstChild, 'opacity', String(f(Math.max(o, done * 0.45))));
    });
  }
}

// ───────── Silhouette cast ─────────
// Real-world proportions: a 55" presentation display (≈122 × 69 cm) next to adults (≈170 cm). The shot is a
// medium shot — people cropped mid-thigh, heads well above the screen — so the screen stays readable while
// the people are clearly taller than the device. Exactly two people for the whole film (one each side).
// Phone close-ups are insert shots: the camera pushes in on the device and the people are out of frame.
const lerp = (a, b, k) => a + (b - a) * k;
const PX_PER_CM = 540 / 69;                 // the display's screen is 540 px for 69 cm
const RIG_PER_CM = 514 / 170;               // rig units (head top → sole) per cm of a 170 cm adult
export function castLayout(dev) {
  const s = PX_PER_CM / RIG_PER_CM;         // ≈ 2.59
  const screenBottomCm = 92;                // display bottom edge above the floor
  const floor = dev.bottom + screenBottomCm * PX_PER_CM;
  const gap = 150 + 44 * s;                 // body centre ↔ display edge
  return { s, floor, edges: [dev.l, dev.r], slots: [{ x: dev.l - gap, mirror: false }, { x: dev.r + gap, mirror: true }] };
}

class Cast {
  constructor(view) {
    this.figs = [0, 1].map((i) => {
      const fig = new Figure(i === 1, 1);
      css(fig.el, 'left', '0px'); css(fig.el, 'top', '0px'); css(fig.el, 'transform-origin', '0 0');
      return { fig, acts: actionsFor(i, view) };
    });
    this.el = h('div', { class: 'cast' }, ...this.figs.map((x) => x.fig.el));
  }
  // target(key) → {x, y} in view px. mid = the display's centre line: each person only points at their half.
  update(t, layout, target, cw = castWeight(t, opts.cast), mid = 960) {
    css(this.el, 'visibility', cw < 0.003 ? 'hidden' : 'inherit');
    if (cw < 0.003) return;
    const { s, floor, slots } = layout;
    this.figs.forEach((x, i) => {
      const sl = slots[i];
      const hip = { x: sl.x, y: floor - 232 * s };
      const so = shoulderOffset(sl.mirror, s);
      const sh = { x: hip.x + so.x, y: hip.y + so.y };
      // side weight instead of a hard split, so a target that slides across the middle (page push) is handed
      // from one person to the other smoothly rather than snapping
      const mine = (key) => { const p = target(key); if (!p) return null; const w = smooth(((i === 0 ? mid - p.x : p.x - mid) + 90) / 180); return w > 0.001 ? { ...p, w } : null; };
      x.fig.pose(solvePose(t, i, x.acts, () => sh, mine, sl.mirror, layout.edges ? { s, edgeX: layout.edges[i] } : null));
      const e = smooth((cw - 0.55) / 0.45) * springStep(t - 0.15 - i * 0.14, { response: 1.0 }) * (1 - smooth((t - 77.7 - i * 0.05) / 0.9));
      css(x.fig.el, 'opacity', String(f(e)));
      css(x.fig.el, 'transform', `translate(${f(sl.x - 170 * s, 2)}px, ${f(floor - 532 * s + (1 - e) * 40, 2)}px) scale(${f(s, 4)})`);
    });
  }
}

// ───────── 16:9 stage: web lite on a display ─────────
// In 無人物 segments the display grows to fill the whole frame (full-bleed UI); with people it settles back
// to the framed display so there is room for them to stand and point.
const DISPLAY = { l: 470, t: 230, w: 980, h: 560, pad: 10, sw: 960, sh: 540 };
export class StageView {
  constructor({ cast = true } = {}) {
    this.W = 1920; this.H = 1080;
    this.web = new WebScene();
    this.screen = h('div', { class: 'st-screen' }, this.web.el);
    this.pole = h('div', { class: 'st-chin' });
    this.glare = h('div', { class: 'st-glare' });
    this.display = h('div', { class: 'st-display' }, this.screen, this.glare, this.pole);
    this.brand = h('div', { class: 'st-brand', html: icon('logo', 34) + '<span>VoiceWeaver</span><em>語織者</em>' });
    this.chap = new Chapter('big');
    this.layout = castLayout({ l: DISPLAY.l, r: DISPLAY.l + DISPLAY.w, bottom: DISPLAY.t + DISPLAY.h });
    this.cast = cast ? new Cast('web') : null;
    this.touch = new Touch('web', 1);
    this.floor = h('div', { class: 'st-floor' });
    this.el = h('div', { class: 'view stage' }, this.floor, this.brand, this.display, this.chap.el, ...(this.cast ? [this.cast.el] : []), this.touch.el);
  }
  locate = (key) => relRect(this.web.k[key], this.el);
  target = (key) => center(this.locate(typeof key === 'string' ? key : key.web));
  // full: 0 = framed display, 1 = full-bleed
  render(t, s, full = 1 - castWeight(t, opts.cast)) {
    this.web.update(s);
    const e = envelope(t);
    const u = easeInOut(full);
    const k = 1920 / DISPLAY.sw;                         // screen → frame width
    const sc = lerp(1, k, u);
    const tx = lerp(0, -DISPLAY.l - DISPLAY.pad * k, u), ty = lerp(0, -DISPLAY.t - DISPLAY.pad * k, u);
    const ent = (1 - e) * (1 - u);
    css(this.display, 'opacity', String(f(Math.max(e, u))));
    // 3D → 2D: while the screen travels between framed and full-bleed it swings in perspective, and it is
    // perfectly flat (pure 2D, readable) at both ends. Direction follows the move (in = left swing, out = right).
    const amt = Math.sin(Math.PI * clamp(u));
    const dir = full >= (1 - castWeight(Math.max(0, t - 0.05), opts.cast)) ? 1 : -1;
    const cx = DISPLAY.w / 2, cy = DISPLAY.h / 2;
    const rot = amt > 0.0005 ? ` translate(${cx}px, ${cy}px) perspective(2600px) rotateY(${f(-16 * amt * dir, 3)}deg) rotateX(${f(5 * amt, 3)}deg) translate(${-cx}px, ${-cy}px)` : '';
    css(this.display, 'transform', `translate(${f(tx, 2)}px, ${f(ty + ent * 24, 2)}px) scale(${f(sc * (0.975 + 0.025 * Math.max(e, u)), 5)})${rot}`);
    css(this.glare, 'opacity', String(f(amt * 0.55, 4)));
    css(this.glare, 'background-position', `${f(50 + 60 * (u - 0.5) * dir, 2)}% 0`);
    css(this.display, 'border-radius', `${f(22 * (1 - u), 2)}px`);
    css(this.screen, 'border-radius', `${f(13 * (1 - u), 2)}px`);
    css(this.pole, 'opacity', String(f(1 - u)));
    const chrome = e * (1 - u);
    css(this.brand, 'opacity', String(f(chrome)));
    css(this.floor, 'opacity', '0');
    this.chap.update(t, chrome);
    this.cast?.update(t, this.layout, this.target);
    this.touch.update(t, this.locate);
  }
}

// ───────── ROG Phone 5s device (20.4:9, symmetric micro-bezels, no punch-hole) ─────────
export class PhoneDevice {
  constructor(screenH) {
    this.app = new AppScene();
    this.k = screenH / 934;
    const sw = 412 * this.k;
    this.dims = { sw, sh: screenH, bw: sw + 20, bh: screenH + 48 };
    css(this.app.el, 'transform', `scale(${f(this.k, 5)})`);
    this.screen = h('div', { class: 'ph-screen' }, this.app.el);
    this.el = h('div', { class: 'phone' },
      h('div', { class: 'ph-bezel top' }, h('i', { class: 'slit' }), h('i', { class: 'cam' })),
      this.screen,
      h('div', { class: 'ph-bezel bot' }, h('i', { class: 'slit' })),
      h('i', { class: 'ph-key k1' }), h('i', { class: 'ph-key k2' }));
    css(this.el, 'width', `${f(this.dims.bw, 2)}px`);
    css(this.el, 'height', `${f(this.dims.bh, 2)}px`);
    css(this.screen, 'width', `${f(sw, 2)}px`);
    css(this.screen, 'height', `${f(screenH, 2)}px`);
  }
}

export class CloseupView {
  constructor({ cast = true } = {}) {
    this.W = 1920; this.H = 1080;
    this.dev = new PhoneDevice(960);
    this.app = this.dev.app;
    const { bw, bh } = this.dev.dims;
    css(this.dev.el, 'left', `${f(960 - bw / 2, 2)}px`);
    css(this.dev.el, 'top', `${f((1080 - bh) / 2, 2)}px`);
    this.chap = new Chapter('pill');
    this.cast = null; // insert shot: no people at phone scale
    this.touch = new Touch('app', 0.9);
    this.el = h('div', { class: 'view closeup' }, h('div', { class: 'cu-amb' }, h('i'), h('i')), h('div', { class: 'st-floor' }), this.dev.el, this.chap.el, ...(this.cast ? [this.cast.el] : []), this.touch.el);
  }
  locate = (key) => relRect(this.app.k[key], this.el);
  target = (key) => center(this.locate(typeof key === 'string' ? key : key.app));
  render(t, s) {
    this.app.update(s);
    this.chap.update(t, 1);
    this.touch.update(t, this.locate);
  }
}

// ───────── Vertical App (Version A) — full-bleed, or framed on transparency ─────────
// ───────── 16:9 web interface alone (Version B) — iPad landscape live, or 無人物純介面 renders ─────────
export class UiWebView {
  constructor({ touch = true, framed = false } = {}) {
    this.W = 1280; this.H = 720;
    this.web = new WebScene();
    this.scene = this.web;
    this.el = h('div', { class: `view uiweb${framed ? ' framed' : ''}` }, this.web.el);
    this.touch = touch ? new Touch('web', 0.8) : null;
    if (this.touch) this.el.append(this.touch.el);
  }
  setHeight(H) { this.H = H; css(this.el, 'height', `${H}px`); css(this.web.el, 'height', `${H}px`); }
  locate = (key) => relRect(this.web.k[key], this.el);
  render(t, s) {
    this.web.update(s);
    this.touch?.update(t, this.locate);
  }
}

export class PhoneView {
  constructor({ framed = false, live = false, touch = true } = {}) {
    this.framed = framed;
    if (framed) {
      this.W = 412; this.H = 934;
      this.dev = new PhoneDevice(934 - 48 - 24);
      this.app = this.dev.app;
      css(this.dev.el, 'left', `${f((412 - this.dev.dims.bw) / 2, 2)}px`);
      css(this.dev.el, 'top', `${f((934 - this.dev.dims.bh) / 2, 2)}px`);
      this.el = h('div', { class: 'view phonev framed' }, this.dev.el);
    } else {
      this.W = 412; this.H = 934;
      this.app = new AppScene();
      this.el = h('div', { class: 'view phonev' }, this.app.el);
    }
    this.scene = this.app;
    this.touch = touch ? new Touch('app', 0.62) : null;
    if (this.touch) this.el.append(this.touch.el);
  }
  setHeight(H) { this.H = H; css(this.el, 'height', `${H}px`); }
  locate = (key) => relRect(this.app.k[key], this.el);
  render(t, s) {
    this.app.update(s);
    this.touch?.update(t, this.locate);
  }
}

// ───────── 混剪: stage with phone close-ups cut in ─────────
export const closeupWeight = (t) => {
  let w = 0;
  for (const [a, b] of CLOSEUPS) w = Math.max(w, easeInOut((t - a) / 0.35) * (1 - easeInOut((t - b) / 0.35)));
  return w;
};
export class MixView {
  constructor() {
    this.W = 1920; this.H = 1080;
    this.stage = new StageView({ cast: false });
    this.cu = new CloseupView({ cast: false });
    // One cast for the whole film, drawn above both pictures: it re-spaces between the display and the phone.
    this.cast = new Cast('both');
    this.el = h('div', { class: 'view mix' }, this.stage.el, this.cu.el, this.cast.el);
  }
  render(t, s) {
    const w = closeupWeight(t);
    const cw = castWeight(t, opts.cast);
    if (w < 0.999) this.stage.render(t, s, 1 - cw);
    css(this.stage.el, 'visibility', w >= 0.999 ? 'hidden' : 'inherit');
    css(this.cu.el, 'visibility', w <= 0.001 ? 'hidden' : 'inherit');
    // Camera push-in as a 3D move: the wide shot tilts away while the phone swings in and lands flat (2D).
    const ew = easeInOut(w);
    css(this.stage.el, 'transform', w > 0.001 && w < 0.999 ? `perspective(3000px) rotateY(${f(14 * ew, 3)}deg) scale(${f(1 + 0.12 * ew, 4)})` : 'none');
    if (w > 0.001) {
      this.cu.render(t, s);
      css(this.cu.el, 'opacity', String(f(clamp(w * 1.6), 4)));
      css(this.cu.el, 'transform', w < 0.999 ? `perspective(2600px) rotateY(${f(-24 * (1 - ew), 3)}deg) scale(${f(0.9 + 0.1 * ew, 4)})` : 'none');
    }
    const target = (key) => (w < 0.5 ? this.stage.target(key) : null);
    // people leave the frame while the camera is pushed in on the phone, and return with the wide shot
    this.cast.update(t, this.stage.layout, target, cw * (1 - easeInOut(w)));
  }
}

export function makeView(name, opts = {}) {
  if (name === 'stage') return new StageView();
  if (name === 'closeup') return new CloseupView();
  if (name === 'phone' || name === 'app') return new PhoneView(opts);
  if (name === 'web') return new UiWebView(opts);
  return new MixView();
}

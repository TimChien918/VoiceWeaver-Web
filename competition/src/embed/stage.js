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
const envelope = (t) => springStep(t - 0.1, { response: 1.1 }) * (1 - smooth((t - 70.9) / 1.0));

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
    css(this.el, 'visibility', 'visible');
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
      css(el, 'visibility', o < 0.003 ? 'hidden' : 'visible');
    });
    CHAPTERS.slice(1, -1).forEach((c, i) => {
      const o = win(t, c.t0, c.t1, { response: 0.7 });
      const done = smooth((t - c.t1) / 0.6) * (t < 66 ? 1 : 1 - smooth((t - 70.6) / 0.8));
      css(this.dots[i], 'width', `${f(14 + 30 * o, 2)}px`);
      css(this.dots[i].firstChild, 'opacity', String(f(Math.max(o, done * 0.45))));
    });
  }
}

// ───────── Silhouette cast ─────────
class Cast {
  // slots: [{x, mirror}] indexed by `who`; feet on y = floor
  constructor(view, slots, floor, scale) {
    this.view = view; this.floor = floor; this.scale = scale;
    this.figs = slots.map((sl, i) => {
      const fig = new Figure(sl.mirror, scale);
      css(fig.el, 'left', `${f(sl.x - 170 * scale, 2)}px`);
      css(fig.el, 'top', `${f(floor - 532 * scale, 2)}px`);
      return { fig, ...sl, acts: actionsFor(i, view) };
    });
    this.el = h('div', { class: 'cast' }, ...this.figs.map((x) => x.fig.el));
  }
  update(t, locate) {
    const cw = castWeight(t, opts.cast);
    css(this.el, 'visibility', cw < 0.003 ? 'hidden' : 'visible');
    if (cw < 0.003) return;
    this.figs.forEach((x, i) => {
      const hip = { x: x.x, y: this.floor - 232 * this.scale };
      const so = shoulderOffset(x.mirror, this.scale);
      const sh = { x: hip.x + so.x, y: hip.y + so.y };
      x.fig.pose(solvePose(t, i, x.acts, () => sh, (key) => center(locate(key)), x.mirror));
      // gentle entrance: each one rises in turn
      // gentle entrance: each one rises in turn; walks off-floor (fades + sinks) for pure-picture segments
      const e = cw * springStep(t - 0.15 - i * 0.14, { response: 1.0 }) * (1 - smooth((t - 70.7 - i * 0.05) / 0.9));
      css(x.fig.el, 'opacity', String(f(e)));
      css(x.fig.el, 'transform', `translateY(${f((1 - e) * 34, 2)}px)`);
    });
  }
}

// ───────── 16:9 stage: web lite on a display ─────────
export class StageView {
  constructor() {
    this.W = 1920; this.H = 1080;
    this.web = new WebScene();
    this.screen = h('div', { class: 'st-screen' }, this.web.el);
    this.display = h('div', { class: 'st-display' }, this.screen, h('div', { class: 'st-chin' }));
    this.brand = h('div', { class: 'st-brand', html: icon('logo', 34) + '<span>VoiceWeaver</span>' });
    this.chap = new Chapter('big');
    // `who` 0/1 on the left (0 nearest the screen), 2/3 on the right, mirrored to face it.
    this.cast = new Cast('web', [{ x: 296, mirror: false }, { x: 140, mirror: false }, { x: 1624, mirror: true }, { x: 1780, mirror: true }], 1046, 0.86);
    this.touch = new Touch('web', 1);
    this.el = h('div', { class: 'view stage' }, h('div', { class: 'st-floor' }), this.brand, this.display, this.chap.el, this.cast.el, this.touch.el);
  }
  locate = (key) => relRect(this.web.k[key], this.el);
  render(t, s) {
    this.web.update(s);
    const e = envelope(t);
    css(this.display, 'opacity', String(f(e)));
    css(this.display, 'transform', `translateY(${f((1 - e) * 24, 2)}px) scale(${f(0.975 + 0.025 * e, 4)})`);
    css(this.brand, 'opacity', String(f(e)));
    this.chap.update(t, e);
    this.cast.update(t, this.locate);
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
  constructor() {
    this.W = 1920; this.H = 1080;
    this.dev = new PhoneDevice(960);
    this.app = this.dev.app;
    const { bw, bh } = this.dev.dims;
    css(this.dev.el, 'left', `${f(960 - bw / 2, 2)}px`);
    css(this.dev.el, 'top', `${f((1080 - bh) / 2, 2)}px`);
    this.chap = new Chapter('pill');
    this.cast = new Cast('app', [{ x: 600, mirror: false }, { x: 436, mirror: false }, { x: 1320, mirror: true }, { x: 1484, mirror: true }], 1046, 0.86);
    this.touch = new Touch('app', 0.9);
    this.el = h('div', { class: 'view closeup' }, h('div', { class: 'cu-amb' }, h('i'), h('i')), h('div', { class: 'st-floor' }), this.dev.el, this.chap.el, this.cast.el, this.touch.el);
  }
  locate = (key) => relRect(this.app.k[key], this.el);
  render(t, s) {
    this.app.update(s);
    this.chap.update(t, 1);
    this.cast.update(t, this.locate);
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
    this.stage = new StageView();
    this.cu = new CloseupView();
    this.el = h('div', { class: 'view mix' }, this.stage.el, this.cu.el);
  }
  render(t, s) {
    const w = closeupWeight(t);
    if (w < 0.999) this.stage.render(t, s);
    css(this.stage.el, 'visibility', w >= 0.999 ? 'hidden' : 'visible');
    css(this.cu.el, 'visibility', w <= 0.001 ? 'hidden' : 'visible');
    if (w > 0.001) {
      this.cu.render(t, s);
      css(this.cu.el, 'opacity', String(f(w, 4)));
      css(this.cu.el, 'transform', `scale(${f(1.035 - 0.035 * w, 4)})`);
    }
  }
}

export function makeView(name, opts = {}) {
  if (name === 'stage') return new StageView();
  if (name === 'closeup') return new CloseupView();
  if (name === 'phone' || name === 'app') return new PhoneView(opts);
  if (name === 'web') return new UiWebView(opts);
  return new MixView();
}

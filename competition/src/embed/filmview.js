// FilmView: plays film.js — the demo view (mix 16:9 or phone 20.4:9) interleaved with full-bleed scenes,
// joined by the teal/amber thread wipe (or the 3D "land" crossfade around the opening and closing).
import { h, css, f } from './dom.js';
import { clamp, smooth, easeInOut } from './spring.js';
import { stateAt } from './timeline.js';
import { applyRoot } from './stage.js';
import { SHOTS, XF, FILM_DUR, shotAt, demoTime, transitionOf } from './film.js';
import { SCENES } from './scenes/index.js';

export class FilmView {
  constructor(inner, { portrait = false, b3d = '', fps = 60, only = '' } = {}) {
    this.inner = inner;
    this.only = only; // render a single scene on a transparent background (ProRes 4444 layer)
    this.W = inner.W; this.H = inner.H;
    this.portrait = portrait;
    const D = portrait ? [1080, 2448] : [1920, 1080];
    this.k = this.W / D[0];
    this.innerWrap = h('div', { class: 'film-inner' }, inner.el);
    this.scenes = {};
    this.wraps = {};
    for (const [id, C] of Object.entries(SCENES)) {
      const sc = new C({ portrait, b3d, fps });
      const host = h('div', { class: `scn-host ${portrait ? 'port' : 'land'}` }, sc.el);
      css(host, 'transform', `scale(${f(this.k, 6)})`);
      const wrap = h('div', { class: 'film-inner film-scene', 'data-scene': id }, host);
      css(wrap, 'width', `${this.W}px`); css(wrap, 'height', `${this.H}px`); css(wrap, 'overflow', 'hidden');
      this.scenes[id] = sc; this.wraps[id] = wrap;
    }
    const NS = 'http://www.w3.org/2000/svg';
    this.weave = h('svg', { svg: true, class: 'film-weave', viewBox: `0 0 ${this.W} ${this.H}` });
    this.threads = [0, 1, 2, 3, 4, 5].map((i) => { const p = document.createElementNS(NS, 'path'); this.weave.append(p); return p; });
    this.el = h('div', { class: 'view film' }, this.innerWrap, ...Object.values(this.wraps), this.weave);
    css(this.el, 'width', `${this.W}px`); css(this.el, 'height', `${this.H}px`);
  }
  get stage() { return this.inner.stage; }
  setHeight(hh) { this.inner.setHeight?.(hh); }

  // Promise that resolves when every visible scene has decoded what it needs (e.g. Blender frames)
  settle() { return Promise.all(Object.values(this.scenes).map((sc) => sc.settle?.()).filter(Boolean)); }

  wrapOf(i) { const s = SHOTS[i]; return s.scene ? this.wraps[s.scene] : this.innerWrap; }

  render(T) {
    T = clamp(T, 0, FILM_DUR - 1e-6);
    if (this.only) return this.renderOnly(T);
    const { i, lt } = shotAt(T);
    const cur = SHOTS[i];
    let a = i, b = null, p = 0, kind = null;
    if (i > 0 && lt < XF / 2 && transitionOf(i)) { a = i - 1; b = i; p = (lt + XF / 2) / XF; kind = transitionOf(i); }
    else if (i < SHOTS.length - 1 && T > cur.t1 - XF / 2 && transitionOf(i + 1)) { a = i; b = i + 1; p = (T - (cur.t1 - XF / 2)) / XF; kind = transitionOf(i + 1); }
    const shown = b == null ? [a] : [a, b];
    const dominant = b == null || p < 0.5 ? a : b;

    const dT = demoTime(T);
    const s = stateAt(dT);
    const root = { ...s };
    const ctx = { portrait: this.portrait, T };
    for (const idx of shown) {
      const sh = SHOTS[idx];
      if (!sh.scene) continue;
      const slt = clamp(T - sh.t0, 0, sh.dur - 1e-6);
      const ov = this.scenes[sh.scene].render(slt, ctx);
      if (idx === dominant && ov) Object.assign(root, ov);
    }
    applyRoot(root, 1);
    const demoOn = shown.some((idx) => SHOTS[idx].demo);
    if (demoOn) this.inner.render(dT, s);

    // visibility + stacking: the incoming shot sits on top and is revealed by the wipe
    for (const [id, w] of Object.entries(this.wraps)) css(w, 'visibility', shown.some((x) => SHOTS[x].scene === id) ? 'inherit' : 'hidden');
    css(this.innerWrap, 'visibility', demoOn ? 'inherit' : 'hidden');
    const all = [this.innerWrap, ...Object.values(this.wraps)];
    for (const w of all) { css(w, 'clipPath', 'none'); css(w, 'opacity', '1'); css(w, 'zIndex', '1'); }
    css(this.weave, 'visibility', 'hidden');
    if (b != null) {
      const wa = this.wrapOf(a), wb = this.wrapOf(b);
      if (wa === wb) { /* same layer on both sides (not used) */ }
      css(wb, 'zIndex', '2');
      if (kind === 'land') css(wb, 'opacity', String(f(smooth(p), 4)));
      else this.wipe(wb, easeInOut(p), p);
    }
  }

  renderOnly(T) {
    const sh = SHOTS.find((x) => x.scene === this.only);
    const root = { ...stateAt(demoTime(T)) };
    const ov = this.scenes[this.only].render(clamp(T - sh.t0, 0, sh.dur - 1e-6), { portrait: this.portrait, T });
    if (ov) Object.assign(root, ov);
    applyRoot(root, 1);
    for (const [id, w] of Object.entries(this.wraps)) css(w, 'visibility', id === this.only ? 'inherit' : 'hidden');
    css(this.innerWrap, 'visibility', 'hidden');
    css(this.weave, 'visibility', 'hidden');
  }

  // Diagonal wipe left → right; two teal and two amber threads weave along the moving edge.
  wipe(el, e, p) {
    const W = this.W, H = this.H, slant = H * 0.36, pad = Math.max(W, H) * 0.06;
    const x = -pad + e * (W + slant + pad * 2);       // e=0: fully outgoing · e=1: the slanted edge has cleared the frame           // edge x at the top
    css(el, 'clipPath', `polygon(-10px -10px, ${f(x, 2)}px -10px, ${f(x - slant, 2)}px ${H + 10}px, -10px ${H + 10}px)`);
    css(this.weave, 'visibility', 'inherit');
    const sw = Math.max(W, H) / 1920;
    const cols = ['var(--accent)', 'var(--gold)', 'var(--accent)', 'var(--gold)', 'var(--accent)', 'var(--gold)'];
    this.threads.forEach((path, j) => {
      const off = (j - 2.5) * 9 * sw, ph = j * 1.3 + p * 9;
      let d = '';
      for (let k = 0; k <= 24; k++) {
        const v = k / 24, yy = -20 + v * (H + 40);
        const xx = x - slant * v + off + Math.sin(v * 7 + ph) * 14 * sw;
        d += `${k ? 'L' : 'M'}${f(xx, 1)} ${f(yy, 1)}`;
      }
      path.setAttribute('d', d);
      path.setAttribute('stroke', cols[j]);
      path.setAttribute('stroke-width', String(f((j % 2 ? 5 : 7) * sw, 2)));
      path.setAttribute('opacity', String(f(Math.sin(Math.PI * clamp(p)) * 0.95, 3)));
    });
  }
}

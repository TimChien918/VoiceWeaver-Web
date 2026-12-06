// 片頭 Opening (20 s) — DIRECTOR.md §1.
// 0–3 hook: broken words on black ("想說的話，說不出口"). 3–9 teal/amber threads weave the fragments into one
// sentence while a sprout grows (signature shot). 9–12 the VoiceWeaver 語織者 logo. 12–20 Blender 3D devices
// fly and land flat on the display (frames from ?b3d=…/opening/NNNNN.webp), crossfading into the 2D stage.
import './opening.css';
import { h, css, f, clamp, smooth, easeInOut, rise, win, ramp, seeded } from './common.js';
import { Weave, Sprout } from './brand.js';
import markUrl from '../assets/mark.webp';

const SENT = '我想先喝點水，然後休息一下。';
const FRAGS = [{ w: '水', x: 0.27, y: 0.36 }, { w: '休息', x: 0.62, y: 0.3 }, { w: '現在', x: 0.47, y: 0.62 }];
const B3D_AT = 12, B3D_LEN = 8;

export default class OpeningScene {
  static id = 'opening';
  static dur = 21.2;
  constructor({ portrait, b3d = '', fps = 60 }) {
    this.portrait = portrait; this.b3d = b3d; this.fps = fps;
    const W = (this.W = portrait ? 1080 : 1920), H = (this.H = portrait ? 2448 : 1080);
    this.cy = portrait ? H * 0.46 : H * 0.52;
    this.frags = FRAGS.map((fr) => h('div', { class: 'op-frag' }, ...[...fr.w].map((c) => h('span', { text: c })), h('i', { text: '…' })));
    this.broken = h('svg', { svg: true, class: 'op-broken', viewBox: `0 0 ${W} 40`, width: W, height: 40 });
    this.brokenPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this.broken.append(this.brokenPath);
    this.hook = h('p', { class: 'op-hook', text: '想說的話，說不出口。' });
    this.weave = new Weave({ w: W, h: H, n: 6, cls: 'op-weave' });
    this.chars = [...SENT].map((c) => h('span', { text: c }));
    this.sent = h('p', { class: 'op-sent' }, ...this.chars);
    this.sprout = new Sprout(portrait ? 260 : 230);
    this.mark = h('img', { class: 'op-mark', src: markUrl, alt: '' });
    this.word = h('div', { class: 'op-word' }, h('b', { text: 'VoiceWeaver' }), h('span', { text: '語織者' }));
    this.logo = h('div', { class: 'op-logo' }, this.mark, this.word);
    this.dev = h('img', { class: 'op-b3d', alt: '' });
    this.slab = h('div', { class: 'op-slab glass' }, h('img', { src: markUrl, alt: '' }));   // fallback 3D device (no Blender frames)
    this.el = h('div', { class: `scn scn-opening ${portrait ? 'port' : ''}` },
      this.weave.svg, this.broken, ...this.frags, this.hook, this.sent, this.sprout.svg, this.logo, this.slab, this.dev);
    this.pending = null; this.lastSrc = '';
  }

  render(lt) {
    const { W, H, cy, portrait } = this;
    // ── 0–3 hook ──
    const gone = smooth((lt - 4.2) / 1.2);
    this.frags.forEach((el, i) => {
      const fr = FRAGS[i];
      const k = rise(lt, 0.25 + i * 0.55, { response: 0.6 });
      // pulled toward the centre line by the threads (3.6–5.2)
      const pull = easeInOut((lt - 3.4 - i * 0.15) / 1.8);
      const x0 = fr.x * W, y0 = (portrait ? 0.3 + fr.y * 0.4 : fr.y) * H;
      const x = x0 + (W / 2 - x0) * pull, y = y0 + (cy - y0) * pull;
      css(el, 'transform', `translate(${f(x, 1)}px, ${f(y, 1)}px) translate(-50%, -50%) scale(${f(1 - 0.35 * pull, 3)})`);
      css(el, 'opacity', String(f(k * (1 - gone), 3)));
      [...el.children].forEach((c, j) => {
        // a speech that stalls: letters tremble a little and drop out briefly (deterministic)
        const tr = (1 - pull) * k;
        const jx = Math.sin(lt * 13 + j * 2 + i) * 2.2 * tr, jy = Math.cos(lt * 11 + j + i * 3) * 1.6 * tr;
        const blink = seeded(Math.floor(lt * 7) + j * 13 + i * 31) > 0.86 && lt < 3.4 ? 0.35 : 1;
        css(c, 'transform', `translate(${f(jx, 2)}px, ${f(jy, 2)}px)`);
        css(c, 'opacity', String(blink));
      });
    });
    // broken (interrupted) voice line under the words
    {
      const k = (0.55 + 0.45 * rise(lt, 0.4)) * (1 - smooth((lt - 3.0) / 0.8));
      let d = '';
      for (let x = 0; x <= W; x += 12) {
        const seg = Math.floor(x / 150);
        const on = seeded(seg, 3) > 0.42;
        const amp = on ? 10 * Math.sin(x * 0.09 + lt * 6) * Math.sin((x % 150) / 150 * Math.PI) : 0;
        d += `${x ? (on ? 'L' : 'M') : 'M'}${x} ${f(20 + amp, 1)}`;
      }
      this.brokenPath.setAttribute('d', d);
      css(this.broken, 'opacity', String(f(k * 0.8, 3)));
      css(this.broken, 'transform', `translateY(${f(cy - 20, 1)}px)`);
    }
    const hk = win(lt, 1.0, 3.3, { response: 0.7 });
    css(this.hook, 'opacity', String(f(hk, 3)));
    css(this.hook, 'transform', `translateY(${f((1 - hk) * 18, 2)}px)`);

    // ── 3–10 weave ──
    const draw = easeInOut((lt - 2.9) / 2.2);
    const gather = easeInOut((lt - 8.4) / 1.6);
    const fadeW = 1 - smooth((lt - 9.6) / 1.0);
    this.weave.render({ t: lt, draw, cy, amp: portrait ? 120 : 110, gather, x0: W * 0.04, x1: W * 0.96, width: portrait ? 9 : 7, alpha: fadeW, fromRight: [1, 3, 5] });
    // sentence forms along the weave
    this.chars.forEach((c, i) => {
      const k = rise(lt, 5.0 + i * 0.16, { response: 0.55 });
      css(c, 'opacity', String(f(k * (1 - smooth((lt - 9.2) / 0.8)), 3)));
      css(c, 'transform', `translateY(${f((1 - k) * 22, 2)}px)`);
    });
    css(this.sent, 'transform', `translateY(${f(cy + (portrait ? 190 : 150), 1)}px)`);
    // sprout grows out of the crossing
    const sk = clamp((lt - 6.4) / 2.6);
    this.sprout.render(sk * (1 - 0), lt);
    css(this.sprout.svg, 'transform', `translate(${f(W / 2 - this.sprout.size / 2, 1)}px, ${f(cy - this.sprout.size * 1.02 + 8, 1)}px) scale(${f(1 - 0.3 * smooth((lt - 9.2) / 0.8), 3)})`);
    css(this.sprout.svg, 'opacity', String(f((sk > 0 ? 1 : 0) * (1 - smooth((lt - 9.3) / 0.6)), 3)));

    // ── 9.3–12.8 logo ──
    const lk = rise(lt, 9.4, { response: 0.9 });
    const wk = rise(lt, 10.0, { response: 0.8 });
    const lo = 1 - smooth((lt - 12.0) / 0.8);
    css(this.logo, 'opacity', String(f(lk * lo, 3)));
    css(this.logo, 'transform', `translate(-50%, -50%) translateY(${f((1 - lk) * 30 - 40 * smooth((lt - 12.0) / 0.8), 2)}px) scale(${f(0.92 + 0.08 * lk, 4)})`);
    css(this.word, 'opacity', String(f(wk, 3)));
    css(this.word, 'letter-spacing', `${f(0.02 + 0.18 * (1 - wk), 3)}em`);

    // ── 12–20 3D devices ──
    const dk = smooth((lt - 11.6) / 0.8);
    if (this.b3d && !portrait) {
      const n = clamp(Math.round((lt - B3D_AT) * this.fps), 0, B3D_LEN * this.fps - 1);
      const src = `${this.b3d}/opening/${String(n).padStart(5, '0')}.webp`;
      if (lt >= B3D_AT - 0.5 && src !== this.lastSrc) { this.lastSrc = src; this.dev.src = src; this.pending = this.dev.decode().catch(() => {}); }
      css(this.dev, 'opacity', String(f(dk, 3)));
      css(this.dev, 'visibility', lt >= B3D_AT - 0.5 ? 'inherit' : 'hidden');
      css(this.slab, 'visibility', 'hidden');
    } else {
      // CSS 3D fallback: a glass device swings in and lands flat, growing to fill the frame (phone: full screen)
      css(this.dev, 'visibility', 'hidden');
      const u = easeInOut((lt - 12) / 7.6);
      const sw = portrait ? W : 960, sh = portrait ? H : 540;
      const s0 = 0.34, s = s0 + (1 - s0) * u;
      css(this.slab, 'visibility', lt >= 11.6 ? 'inherit' : 'hidden');
      css(this.slab, 'opacity', String(f(dk, 3)));
      css(this.slab, 'width', `${sw}px`); css(this.slab, 'height', `${sh}px`);
      const cx = W / 2 - sw / 2, cyy = portrait ? 0 : 270 - 0;
      css(this.slab, 'transform', `translate(${f(cx, 1)}px, ${f(cyy + (1 - u) * 60, 1)}px) perspective(2400px) rotateY(${f(-38 * (1 - u), 2)}deg) rotateX(${f(10 * (1 - u), 2)}deg) scale(${f(s, 4)})`);
    }
    // dark hook → light product world (the UI is light)
    return { dk: 1 - smooth((lt - 10.2) / 1.6) };
  }
  settle() { return this.pending; }
  sounds() {
    return [
      { t: 0.25, kind: 'tick' }, { t: 0.8, kind: 'tick' }, { t: 1.35, kind: 'tick' },
      { t: 3.0, kind: 'swoosh' }, { t: 5.0, kind: 'step' }, { t: 7.2, kind: 'step' },
      { t: 9.5, kind: 'chime' }, { t: 12.2, kind: 'swoosh' }, { t: 18.6, kind: 'success' },
    ];
  }
}

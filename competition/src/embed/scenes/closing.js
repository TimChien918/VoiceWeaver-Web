// 片尾 Closing — DIRECTOR.md §1. The 2D stage lands back into 3D (Blender reverse, ?b3d=…/closing/NNNNN.webp)
// and drifts away; the opening's threads and sprout return (bookend); tagline; both logos; metrics card; fade out.
import './opening.css';
import './closing.css';
import { h, css, f, clamp, smooth, easeInOut, rise, win, icon } from './common.js';
import { Weave, Sprout } from './brand.js';
import markUrl from '../assets/mark.webp';
import appIconUrl from '../assets/appicon.webp';

const B3D_LEN = 6.5;
const TAG = '讓說不出口的話，被好好聽見。';
const METRICS = [
  { ic: 'chat', big: '3', unit: '句', label: '候選句確認' },
  { ic: 'pin', big: 'GPS', unit: '＋影像', label: '情境感知' },
  { ic: 'hand', big: '48', unit: 'px', label: '觸控目標' },
  { ic: 'speaker', big: '400–2k', unit: 'Hz', label: '中頻微觸感音效' },
  { ic: 'eye', big: '色盲', unit: '／低視力', label: '雙重編碼' },
];

export default class ClosingScene {
  static id = 'closing';
  static dur = 27.2;
  constructor({ portrait, b3d = '', fps = 60 }) {
    this.portrait = portrait; this.b3d = b3d; this.fps = fps;
    const W = (this.W = portrait ? 1080 : 1920), H = (this.H = portrait ? 2448 : 1080);
    this.cy = portrait ? H * 0.38 : H * 0.42;
    this.dev = h('img', { class: 'op-b3d', alt: '' });
    this.weave = new Weave({ w: W, h: H, n: 6, cls: 'cl-weave' });
    this.sprout = new Sprout(portrait ? 240 : 200);
    this.tagChars = [...TAG].map((c) => h('span', { text: c }));
    this.tag = h('p', { class: 'cl-tag' }, ...this.tagChars);
    this.appIcon = h('img', { class: 'cl-appicon', src: appIconUrl, alt: '' });
    this.mark = h('img', { class: 'cl-mark', src: markUrl, alt: '' });
    this.logos = h('div', { class: 'cl-logos' },
      h('div', { class: 'cl-l1' }, this.appIcon, h('em', { text: 'App' })),
      h('i', { class: 'cl-div' }),
      h('div', { class: 'cl-l2' }, this.mark, h('div', { class: 'cl-word' }, h('b', { text: 'VoiceWeaver' }), h('span', { text: '語織者' }))));
    this.metrics = METRICS.map((m) => h('div', { class: 'cl-metric glass' },
      h('span', { class: 'cl-m-ic', html: icon(m.ic, 34) }), h('b', { class: 'mono' }, m.big, h('small', { text: m.unit })), h('em', { text: m.label })));
    this.card = h('div', { class: 'cl-card' }, ...this.metrics);
    this.black = h('div', { class: 'cl-black' });
    this.el = h('div', { class: `scn scn-closing ${portrait ? 'port' : ''}` }, this.weave.svg, this.sprout.svg, this.tag, this.logos, this.card, this.dev, this.black);
    this.pending = null; this.lastSrc = '';
  }

  render(lt) {
    const { W, H, cy, portrait } = this;
    // ── 0–7.5 3D: the display leaves flat 2D and drifts back into space with the phone ──
    const devOut = 1 - smooth((lt - 6.0) / 1.4);
    if (this.b3d && !portrait) {
      const n = clamp(Math.round(lt * this.fps), 0, B3D_LEN * this.fps - 1);
      const src = `${this.b3d}/closing/${String(n).padStart(5, '0')}.webp`;
      if (lt < 7.6 && src !== this.lastSrc) { this.lastSrc = src; this.dev.src = src; this.pending = this.dev.decode().catch(() => {}); }
      css(this.dev, 'visibility', lt < 7.6 ? 'inherit' : 'hidden');
      css(this.dev, 'opacity', String(f(devOut, 3)));
    } else css(this.dev, 'visibility', 'hidden');

    // ── 5–13 threads return (bookend) + sprout ──
    const draw = easeInOut((lt - 5.2) / 2.4);
    const gather = easeInOut((lt - 11.0) / 2.0) * 0.7;
    const wOut = 1 - smooth((lt - 14.4) / 1.4);
    this.weave.render({ t: lt + 3, draw, cy, amp: portrait ? 110 : 96, gather, x0: W * 0.05, x1: W * 0.95, width: portrait ? 8 : 6, alpha: wOut });
    const sk = clamp((lt - 8.0) / 2.6);
    this.sprout.render(sk, lt);
    css(this.sprout.svg, 'transform', `translate(${f(W / 2 - this.sprout.size / 2, 1)}px, ${f(cy - this.sprout.size * 1.02 + 6, 1)}px)`);
    css(this.sprout.svg, 'opacity', String(f((sk > 0 ? 1 : 0) * wOut, 3)));

    // ── 10.5–15.6 tagline ──
    this.tagChars.forEach((c, i) => {
      const k = rise(lt, 10.6 + i * 0.09, { response: 0.6 });
      css(c, 'opacity', String(f(k, 3)));
      css(c, 'transform', `translateY(${f((1 - k) * 20, 2)}px)`);
    });
    const tagUp = easeInOut((lt - 14.6) / 1.4);
    css(this.tag, 'transform', `translateY(${f(cy + (portrait ? 150 : 110) - tagUp * (portrait ? 620 : 370), 1)}px) scale(${f(1 - 0.28 * tagUp, 4)})`);

    // ── 15–27 dual logo + metrics card ──
    const lk = rise(lt, 15.3, { response: 0.9 });
    css(this.logos, 'opacity', String(f(lk, 3)));
    css(this.logos, 'transform', `translate(-50%, 0) translateY(${f((1 - lk) * 30, 2)}px)`);
    this.metrics.forEach((m, i) => {
      const k = rise(lt, 17.0 + i * 0.22, { response: 0.7 });
      css(m, 'opacity', String(f(k, 3)));
      css(m, 'transform', `translateY(${f((1 - k) * 28, 2)}px)`);
    });
    // soft fade to black at the very end
    const out = smooth((lt - 24.4) / 2.4);
    css(this.black, 'opacity', String(f(out, 4)));
    return { dk: 0 };
  }
  settle() { return this.pending; }
  sounds() {
    return [{ t: 0.4, kind: 'swoosh' }, { t: 5.3, kind: 'swoosh' }, { t: 10.6, kind: 'step' }, { t: 15.3, kind: 'chime' }, { t: 17.0, kind: 'tick' }, { t: 17.44, kind: 'tick' }, { t: 17.88, kind: 'tick' }];
  }
}

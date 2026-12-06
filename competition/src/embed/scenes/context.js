// 情境感知 (28 s): GPS/POI map + camera recognition → context chips → three candidate sentences.
import './context.css';
import { h, css, cls, f, icon, rise, win, ramp, lerp, enter, TapRing, header, clamp, smooth, easeInOut } from './common.js';

const svgIc = (paths, size = 24, sw = 1.9) => `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const IC = {
  hospital: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
  store: '<path d="M5.5 8.5h13l-1 11h-11Z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  park: '<path d="M12 3.5 6.5 11h3L6 16h12l-3.5-5h3Z"/><path d="M12 16v4.5"/>',
  pill: '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.6 8.6l4.8 6.8"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  locate: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
};
const ic = (n, s, sw) => (IC[n] ? svgIc(IC[n], s, sw) : icon(n, s, sw));

// Map world (viewBox 800×680): pin + nearby places
const PIN = { x: 410, y: 360 };
const POI = [
  { id: 'hospital', label: '醫院', d: '650 m', x: 610, y: 150, at: 2.0 },
  { id: 'store', label: '超商', d: '90 m', x: 220, y: 210, at: 2.5 },
  { id: 'park', label: '公園', d: '就在這裡', x: 250, y: 500, at: 3.0 },
  { id: 'pill', label: '藥局', d: '240 m', x: 620, y: 520, at: 3.5 },
];
const CTX = [
  { ic: 'pin', k: '地點', v: '社區公園' },
  { ic: 'cup', k: '物品', v: '水杯' },
  { ic: 'clock', k: '時間', v: '下午 3:10' },
];
const CANDS = ['我口渴了，想喝杯水。', '公園這裡有飲水機嗎？', '我們先休息，喝點水再走。'];

// Times (local seconds)
const T_PIN = 0.9, T_PARK = 5.0, T_SHUT = 7.5, T_SCAN = [8.0, 9.8], T_BOX = 10.0, T_LABEL = 10.5, T_SUG = 11.2;
const T_OUT = 12.6, T_CHIP = [13.4, 13.9, 14.4], T_MERGE = 15.3, T_CAND = [16.4, 16.7, 17.0], T_PICK = 20.0, T_SPEAK = 21.4, T_DONE = 25.4;

const LAYOUT = {
  land: {
    map: { x: 110, y: 190, w: 820, h: 800 }, cam: { x: 990, y: 190, w: 820, h: 800 },
    chips: [{ x: 960 - 640, y: 220 }, { x: 960 - 200, y: 220 }, { x: 960 + 240, y: 220 }], chipW: 400,
    merge: { x: 960, y: 372 }, cand: { x: 460, w: 1000, y0: 450, h: 120, gap: 28 }, speak: { x: 960, y: 930 },
  },
  port: {
    map: { x: 70, y: 300, w: 940, h: 900 }, cam: { x: 70, y: 1270, w: 940, h: 900 },
    chips: [{ x: 160, y: 420 }, { x: 160, y: 556 }, { x: 160, y: 692 }], chipW: 760,
    merge: { x: 540, y: 910 }, cand: { x: 70, w: 940, y0: 1040, h: 220, gap: 44 }, speak: { x: 540, y: 1900 },
  },
};

export default class ContextScene {
  static id = 'context';
  static dur = 28;
  constructor({ portrait }) {
    this.portrait = portrait;
    const L = (this.L = LAYOUT[portrait ? 'port' : 'land']);
    this.amb = h('div', { class: 'cx-amb' }, h('i'), h('i'), h('i'));
    this.head = header('pin', '情境感知');

    // ── Map card ──
    const m = L.map;
    this.map = h('div', { class: 'cx-card cx-map glass' });
    this.place(this.map, m);
    this.mapTitle = h('div', { class: 'cx-title' }, h('span', { class: 'cx-t-ic', html: icon('pin', 30) }), h('b', { text: '目前位置' }), h('em', { text: '社區公園附近' }));
    this.locBtn = h('div', { class: 'cx-loc', html: ic('locate', 28) });
    const mw = m.w - 32, mh = m.h - 116;
    this.ms = Math.max(mw / 800, mh / 680); this.mox = 16 + (mw - 800 * this.ms) / 2; this.moy = 100 + (mh - 680 * this.ms) / 2;
    this.mapSvg = h('div', { class: 'cx-mapv', html: MAP_SVG });
    css(this.mapSvg, 'width', `${mw}px`); css(this.mapSvg, 'height', `${mh}px`);
    this.pin = h('div', { class: 'cx-pin' }, h('i'), h('i'), h('i'), h('b'));
    this.pois = POI.map((p) => {
      const el = h('div', { class: `cx-poi p-${p.id}` }, h('span', { class: 'cx-poi-ic', html: ic(p.id, 26) }), h('span', { class: 'cx-poi-l' }, h('b', { text: p.label }), h('em', { text: p.d })));
      return el;
    });
    this.map.append(this.mapTitle, this.locBtn, this.mapSvg, this.pin, ...this.pois);

    // ── Camera card ──
    const c = L.cam;
    this.cam = h('div', { class: 'cx-card cx-cam glass' });
    this.place(this.cam, c);
    this.camTitle = h('div', { class: 'cx-title' }, h('span', { class: 'cx-t-ic', html: icon('camera', 30) }), h('b', { text: '拍照辨識' }), h('em', { text: '看見什麼，就幫你想說什麼' }));
    this.vf = h('div', { class: 'cx-vf' });
    css(this.vf, 'width', `${c.w - 32}px`); css(this.vf, 'height', `${c.h - 116}px`);
    this.photo = h('div', { class: 'cx-photo', html: PHOTO_SVG });
    this.corners = h('div', { class: 'cx-corners' }, h('i'), h('i'), h('i'), h('i'));
    this.scan = h('div', { class: 'cx-scan' });
    this.box = h('div', { class: 'cx-box' });
    this.label = h('div', { class: 'cx-label' }, h('span', { html: icon('cup', 26) }), h('b', { text: '水杯' }), h('em', { text: '98%' }));
    this.flash = h('div', { class: 'cx-flash' });
    this.shutter = h('div', { class: 'cx-shutter' }, h('i'));
    this.sug = h('div', { class: 'cx-sug' }, h('span', { html: icon('sparkle', 28) }), h('em', { text: '建議' }), h('b', { text: '喝水' }));
    this.vf.append(this.photo, this.corners, this.scan, this.box, this.label, this.flash, this.shutter, this.sug);
    this.cam.append(this.camTitle, this.vf);

    // ── Compose: context chips → candidates ──
    this.chips = CTX.map((x) => h('div', { class: 'cx-chip glass' }, h('span', { class: 'cx-chip-ic', html: ic(x.ic, 30) }), h('em', { text: x.k }), h('b', { text: x.v })));
    this.chips.forEach((el) => css(el, 'width', `${L.chipW}px`));
    this.links = h('svg', { svg: true, class: 'cx-links', viewBox: portrait ? '0 0 1080 2448' : '0 0 1920 1080' });
    this.linkPaths = CTX.map(() => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); this.links.append(p); return p; });
    this.merge = h('div', { class: 'cx-merge', html: icon('sparkle', 44) });
    this.cands = CANDS.map((s, i) => h('div', { class: 'cx-cand glass' }, h('i', { class: 'cn', text: String(i + 1) }), h('span', { text: s }), h('b', { class: 'cx-ok', html: icon('check', 30, 2.6) })));
    this.cands.forEach((el, i) => { css(el, 'left', `${L.cand.x}px`); css(el, 'top', `${L.cand.y0 + i * (L.cand.h + L.cand.gap)}px`); css(el, 'width', `${L.cand.w}px`); css(el, 'height', `${L.cand.h}px`); });
    this.bars = [...Array(17)].map(() => h('i'));
    this.speak = h('div', { class: 'cx-speak' }, h('div', { class: 'primary-btn big cx-speak-btn', html: icon('speaker', 32) + '<span>朗讀</span>' }), h('div', { class: 'cx-wave' }, ...this.bars), h('div', { class: 'cx-done', html: icon('check', 28, 2.6) + '<span>已朗讀</span>' }));

    this.el = h('div', { class: 'scn scn-context' }, this.amb, this.map, this.cam, this.links, ...this.chips, this.merge, ...this.cands, this.speak, this.head);
    this.tap = new TapRing(this.el);
  }
  place(el, r) { css(el, 'left', `${r.x}px`); css(el, 'top', `${r.y}px`); css(el, 'width', `${r.w}px`); css(el, 'height', `${r.h}px`); }
  mapPt(x, y) { return { x: this.mox + x * this.ms, y: this.moy + y * this.ms }; }

  render(lt) {
    const L = this.L, P = this.portrait;
    [...this.amb.children].forEach((b, i) => css(b, 'transform', `translate(${f(Math.sin(lt * 0.2 + i * 2) * 50, 1)}px, ${f(Math.cos(lt * 0.16 + i) * 36, 1)}px)`));
    enter(this.head, rise(lt, 0.05));

    // ── Phase 1+2: map and camera cards, out at T_OUT ──
    const out = smooth((lt - T_OUT) / 0.9);
    const cardIn = (k0, j) => { const k = rise(lt, 0.15 + j * 0.12); return { o: k * (1 - out), y: (1 - k) * 40 - out * 50, s: 1 - out * 0.05 }; };
    [[this.map, 0], [this.cam, 1]].forEach(([el, j]) => {
      const c = cardIn(0, j);
      css(el, 'visibility', c.o < 0.002 ? 'hidden' : 'inherit');
      css(el, 'opacity', String(f(c.o, 3)));
      css(el, 'transform', `translateY(${f(c.y, 2)}px) scale(${f(c.s, 4)})`);
    });

    // pin drop + pulse
    const pp = this.mapPt(PIN.x, PIN.y);
    const drop = rise(lt, T_PIN - 0.4, { response: 0.55, damping: 0.72 });
    css(this.pin, 'transform', `translate(${f(pp.x, 1)}px, ${f(pp.y - (1 - drop) * 60, 1)}px)`);
    css(this.pin, 'opacity', String(f(clamp(drop * 3), 3)));
    const rings = [...this.pin.children].slice(0, 3);
    rings.forEach((r, i) => {
      const ph = ((lt - T_PIN + i * 0.7) / 2.1) % 1;
      const on = lt > T_PIN + 0.1;
      css(r, 'opacity', String(on && ph >= 0 ? f((1 - ph) * 0.55, 3) : 0));
      css(r, 'transform', `scale(${f(0.3 + ph * 2.2, 3)})`);
    });
    css(this.locBtn, 'opacity', String(f(rise(lt, 0.6), 3)));

    // POIs
    POI.forEach((p, i) => {
      const el = this.pois[i];
      const q = this.mapPt(p.x, p.y);
      const k = rise(lt, p.at, { response: 0.5, damping: 0.8 });
      css(el, 'opacity', String(f(clamp(k * 1.4), 3)));
      css(el, 'transform', `translate(${f(q.x, 1)}px, ${f(q.y, 1)}px) scale(${f(0.6 + 0.4 * k, 4)})`);
      cls(el, 'on', p.id === 'park' && lt >= T_PARK + 0.05);
    });

    // camera: shutter, flash, scan, box, label, suggestion
    const vw = L.cam.w - 32, vh = L.cam.h - 116;
    css(this.shutter, 'opacity', String(f(rise(lt, 0.8) * (1 - smooth((lt - T_SHUT - 0.4) / 0.5)), 3)));
    css(this.shutter.firstChild, 'transform', `scale(${f(1 - 0.14 * Math.exp(-(((lt - T_SHUT) / 0.09) ** 2)), 3)})`);
    css(this.flash, 'opacity', String(f(lt >= T_SHUT ? 0.75 * Math.exp(-(lt - T_SHUT) / 0.16) : 0, 3)));
    const sc = ramp(lt, T_SCAN[0], T_SCAN[1]);
    const scanOn = lt > T_SCAN[0] && lt < T_SCAN[1] + 0.35;
    css(this.scan, 'opacity', String(scanOn ? f(Math.min(1, sc * 6) * (1 - smooth((lt - T_SCAN[1]) / 0.35)), 3) : 0));
    css(this.scan, 'transform', `translateY(${f(easeInOut(sc) * vh, 1)}px)`);
    // cup bounding box (photo coords 800×680, slice) — cup at x 300..500, y 230..560
    const ps = Math.max(vw / 800, vh / 680), pox = (vw - 800 * ps) / 2, poy = (vh - 680 * ps) / 2;
    const bk = rise(lt, T_BOX, { response: 0.5, damping: 0.85 });
    const bx = pox + 290 * ps, by = poy + 220 * ps, bw = 220 * ps, bh = 350 * ps, grow = (1 - bk) * 60;
    css(this.box, 'left', `${f(bx - grow, 1)}px`); css(this.box, 'top', `${f(by - grow, 1)}px`);
    css(this.box, 'width', `${f(bw + grow * 2, 1)}px`); css(this.box, 'height', `${f(bh + grow * 2, 1)}px`);
    css(this.box, 'opacity', String(f(clamp(bk * 1.5), 3)));
    const lk = rise(lt, T_LABEL, { response: 0.5, damping: 0.8 });
    css(this.label, 'left', `${f(bx, 1)}px`); css(this.label, 'top', `${f(by - 70, 1)}px`);
    enter(this.label, lk, 14);
    enter(this.sug, rise(lt, T_SUG, { response: 0.55, damping: 0.82 }), 24);
    css(this.corners, 'opacity', String(f(rise(lt, 0.7) * (lt < T_BOX ? 1 : 1 - 0.6 * bk), 3)));

    // ── Phase 3: chips fly from their sources into a row, threads merge, candidates appear ──
    const srcs = [
      (() => { const q = this.mapPt(POI[2].x, POI[2].y); return { x: L.map.x + q.x - 40, y: L.map.y + q.y - 30 }; })(),
      { x: L.cam.x + 16 + bx, y: L.cam.y + 100 + by - 70 },
      { x: P ? 540 - L.chipW / 2 : 960 - L.chipW / 2, y: P ? 140 : 60 },
    ];
    this.chips.forEach((el, i) => {
      const k = rise(lt, T_CHIP[i], { response: 0.85, damping: 0.92 });
      const tg = L.chips[i];
      const x = lerp(srcs[i].x, tg.x, k), y = lerp(srcs[i].y, tg.y, k) - Math.sin(Math.PI * k) * 60;
      css(el, 'visibility', lt < T_CHIP[i] - 0.05 ? 'hidden' : 'inherit');
      css(el, 'opacity', String(f(clamp((lt - T_CHIP[i]) / 0.3), 3)));
      css(el, 'transform', `translate(${f(x, 1)}px, ${f(y, 1)}px) scale(${f(0.72 + 0.28 * k, 4)})`);
    });
    // threads: chip → merge spark → first candidate
    const mk = rise(lt, T_MERGE - 0.2, { response: 0.9 });
    const mg = L.merge;
    this.linkPaths.forEach((p, i) => {
      const tg = L.chips[i];
      const sx = tg.x + L.chipW / 2, sy = tg.y + (P ? 50 : 96);
      const d = P
        ? `M${sx} ${sy} C ${sx} ${f(lerp(sy, mg.y, 0.5), 1)}, ${mg.x} ${f(lerp(sy, mg.y, 0.4), 1)}, ${mg.x} ${mg.y - 30}`
        : `M${sx} ${sy} C ${sx} ${f(sy + 50, 1)}, ${mg.x} ${f(mg.y - 70, 1)}, ${mg.x} ${mg.y - 30}`;
      p.setAttribute('d', d);
      p.setAttribute('pathLength', '1');
      p.setAttribute('stroke-dasharray', `${f(mk, 4)} 1`);
      p.setAttribute('class', i === 1 ? 'gold' : 'teal');
      p.setAttribute('opacity', String(f(clamp(mk * 3) * (1 - 0.5 * smooth((lt - T_CAND[2]) / 1)), 3)));
    });
    const sk = rise(lt, T_MERGE, { response: 0.5, damping: 0.7 });
    css(this.merge, 'transform', `translate(${mg.x}px, ${mg.y}px) scale(${f(sk, 4)}) rotate(${f((1 - sk) * -90 + Math.sin(lt * 1.4) * 4 * sk, 2)}deg)`);
    css(this.merge, 'opacity', String(f(clamp(sk * 2), 3)));

    const pick = lt >= T_PICK + 0.05;
    this.cands.forEach((el, i) => {
      const k = rise(lt, T_CAND[i], { response: 0.65, damping: 0.86 });
      enter(el, k, 36, 0.04);
      cls(el, 'on', pick && i === 0);
      cls(el, 'dim', pick && i !== 0);
      const press = i === 0 ? Math.exp(-(((lt - T_PICK) / 0.12) ** 2)) : 0;
      if (k > 0.999) css(el, 'transform', `scale(${f(1 - 0.03 * press + (pick && i === 0 ? 0.015 * rise(lt, T_PICK, { response: 0.5 }) : 0), 4)})`);
    });

    // speak
    const spk = rise(lt, T_PICK + 0.4, { response: 0.6 });
    css(this.speak, 'transform', `translate(${L.speak.x}px, ${f(L.speak.y + (1 - spk) * 30, 1)}px)`);
    css(this.speak, 'opacity', String(f(spk, 3)));
    const talk = win(lt, T_SPEAK + 0.15, T_DONE - 0.3, { response: 0.4 });
    this.bars.forEach((b, i) => {
      const a = 0.18 + 0.82 * talk * (0.45 + 0.55 * Math.abs(Math.sin(lt * 7.3 + i * 0.9) * Math.cos(lt * 3.1 + i * 0.37)));
      css(b, 'transform', `scaleY(${f(a, 3)})`);
    });
    css(this.speak.children[1], 'opacity', String(f(0.35 + 0.65 * talk, 3)));
    const dk = rise(lt, T_DONE, { response: 0.5 });
    enter(this.speak.children[2], dk, 10);

    // taps
    const taps = [
      { at: T_PARK, p: (() => { const q = this.mapPt(POI[2].x, POI[2].y); return { x: L.map.x + q.x, y: L.map.y + q.y }; })() },
      { at: T_SHUT, p: { x: L.cam.x + 16 + vw / 2, y: L.cam.y + 100 + vh - 76 } },
      { at: T_PICK, p: { x: L.cand.x + L.cand.w * 0.55, y: L.cand.y0 + L.cand.h / 2 } },
      { at: T_SPEAK, p: { x: L.speak.x, y: L.speak.y + 46 } },
    ];
    const near = taps.reduce((a, b) => (Math.abs(lt - b.at) < Math.abs(lt - a.at) ? b : a));
    this.tap.render(lt, near.at, near.p.x, near.p.y);
  }

  sounds() {
    return [
      { t: T_PIN, kind: 'step' },
      ...POI.map((p) => ({ t: p.at, kind: 'tick' })),
      { t: T_PARK, kind: 'tap' }, { t: T_PARK + 0.04, kind: 'tick' },
      { t: T_SHUT, kind: 'tap' }, { t: T_SHUT + 0.05, kind: 'key' },
      { t: T_SCAN[0], kind: 'swoosh' }, { t: T_BOX, kind: 'tick' }, { t: T_LABEL, kind: 'step' }, { t: T_SUG, kind: 'tick' },
      { t: T_OUT, kind: 'swoosh' },
      ...T_CHIP.map((t) => ({ t: t + 0.6, kind: 'tick' })),
      { t: T_MERGE, kind: 'swoosh' },
      ...T_CAND.map((t) => ({ t, kind: 'step' })),
      { t: T_PICK, kind: 'tap' }, { t: T_PICK + 0.04, kind: 'tick' },
      { t: T_SPEAK, kind: 'tap' }, { t: T_SPEAK + 0.05, kind: 'speak' },
      { t: T_DONE, kind: 'success' },
    ];
  }
}

// Stylised vector map (no tiles, no brands): blocks, a park, a stream, roads.
const MAP_SVG = `<svg viewBox="0 0 800 680" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
<rect width="800" height="680" class="m-ground"/>
<path class="m-park" d="M90 400 Q 120 360 220 372 L 360 396 Q 380 470 350 600 L 110 610 Q 70 520 90 400Z"/>
<path class="m-water" d="M-20 640 C 120 600 200 660 330 630 S 560 560 820 600"/>
<g class="m-block">
<rect x="40" y="40" width="150" height="110" rx="14"/><rect x="230" y="40" width="130" height="110" rx="14"/>
<rect x="460" y="40" width="110" height="80" rx="14"/><rect x="620" y="60" width="150" height="150" rx="14"/>
<rect x="40" y="200" width="120" height="130" rx="14"/><rect x="460" y="170" width="110" height="120" rx="14"/>
<rect x="460" y="420" width="120" height="70" rx="14"/><rect x="640" y="270" width="130" height="120" rx="14"/>
<rect x="680" y="440" width="100" height="120" rx="14"/><rect x="230" y="200" width="70" height="120" rx="14"/>
</g>
<g class="m-road-edge"><path d="M-10 175 H 820"/><path d="M410 -10 V 690"/><path d="M-10 380 C 200 360 600 400 820 410"/><path d="M600 -10 C 590 200 640 420 600 690"/></g>
<g class="m-road"><path d="M-10 175 H 820"/><path d="M410 -10 V 690"/><path d="M-10 380 C 200 360 600 400 820 410"/><path d="M600 -10 C 590 200 640 420 600 690"/></g>
<g class="m-path"><path d="M150 560 C 200 500 260 470 330 430"/><path d="M130 450 C 200 460 260 520 300 590"/></g>
<g class="m-tree"><circle cx="150" cy="430" r="14"/><circle cx="185" cy="455" r="11"/><circle cx="300" cy="420" r="13"/><circle cx="320" cy="540" r="15"/><circle cx="160" cy="580" r="12"/><circle cx="280" cy="580" r="10"/></g>
</svg>`;

// Simple vector "photo": a glass of water on a wooden table by a window.
const PHOTO_SVG = `<svg viewBox="0 0 800 680" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
<defs>
<linearGradient id="cxWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9E3D8"/><stop offset="1" stop-color="#D9D1C3"/></linearGradient>
<linearGradient id="cxWin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CFE7EA"/><stop offset="1" stop-color="#EEF3EA"/></linearGradient>
<linearGradient id="cxTable" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9A27A"/><stop offset="1" stop-color="#A8805B"/></linearGradient>
<linearGradient id="cxWater" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7FC4C6" stop-opacity=".75"/><stop offset=".5" stop-color="#B6E2E0" stop-opacity=".55"/><stop offset="1" stop-color="#6FB4B8" stop-opacity=".75"/></linearGradient>
<linearGradient id="cxGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".55"/><stop offset=".25" stop-color="#FFFFFF" stop-opacity=".1"/><stop offset=".8" stop-color="#FFFFFF" stop-opacity=".05"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".45"/></linearGradient>
</defs>
<rect width="800" height="680" fill="url(#cxWall)"/>
<rect x="470" y="40" width="270" height="330" rx="10" fill="url(#cxWin)" stroke="#F6F2EA" stroke-width="14"/>
<path d="M605 40 V 370 M470 205 H 740" stroke="#F6F2EA" stroke-width="10"/>
<ellipse cx="600" cy="300" rx="70" ry="40" fill="#9CC7A4" opacity=".5"/>
<rect x="0" y="470" width="800" height="210" fill="url(#cxTable)"/>
<path d="M0 470 H 800" stroke="#B48D66" stroke-width="6"/>
<path d="M40 540 C 200 530 300 560 480 548 M120 610 C 300 600 520 630 760 612" stroke="#B38C65" stroke-width="3" fill="none" opacity=".6"/>
<ellipse cx="400" cy="548" rx="104" ry="18" fill="#7A5A3E" opacity=".35"/>
<path d="M315 250 L 485 250 L 466 545 Q 400 560 334 545 Z" fill="url(#cxGlass)" stroke="#FFFFFF" stroke-opacity=".8" stroke-width="4"/>
<path d="M322 345 Q 400 360 478 345 L 466 545 Q 400 560 334 545 Z" fill="url(#cxWater)"/>
<ellipse cx="400" cy="347" rx="78" ry="12" fill="#D9F1EF" opacity=".85"/>
<ellipse cx="400" cy="250" rx="85" ry="13" fill="none" stroke="#FFFFFF" stroke-width="4" opacity=".9"/>
<path d="M342 275 L 352 520" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round" opacity=".55"/>
<g transform="translate(130 360)"><rect x="0" y="40" width="96" height="80" rx="10" fill="#C77B5A"/><path d="M48 40 C 20 0 0 -10 10 -40 C 40 -20 50 0 48 40 Z" fill="#6E9F70"/><path d="M48 40 C 70 -10 100 -20 96 -50 C 70 -40 52 -10 48 40Z" fill="#7FB282"/></g>
<rect x="560" y="430" width="170" height="40" rx="6" fill="#5F7F8F"/><rect x="570" y="398" width="150" height="34" rx="6" fill="#D9A55B"/>
</svg>`;

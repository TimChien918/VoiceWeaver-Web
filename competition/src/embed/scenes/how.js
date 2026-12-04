// 運作原理 (28 s) — an isometric machine whose working is the pipeline (after wheresryan22/anatomy):
// input hoppers (碎詞 / 語音 / 圖卡) and context sensors (位置 / 相片 / 時間) feed a loom (重組, the language model
// weaving), three candidate cards slide out on a rail, the chosen one passes the check arch (確認) and reaches the
// speaker with a personal voiceprint badge. Every readout comes from the same timeline that moves the parts.
import { h, css, cls, f, icon, clamp, smooth, easeInOut, rise, enter, header } from './common.js';
import { P, box, slab, cyl, floorCircle, frontCircle, line, dot, frontM, topM, shift } from './lib/iso.js';
import { CANDS } from '../timeline.js';
import './how.css';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, html = '') => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); if (html) el.innerHTML = html; return el; };
const lerp = (a, b, k) => a + (b - a) * k;

// Stages (also drive the stepper and the readout)
const STAGES = [
  { id: 'in', label: '輸入', icon: 'chat', at: 2.3 },
  { id: 'ctx', label: '情境', icon: 'pin', at: 3.6 },
  { id: 'loom', label: '重組', icon: 'sparkle', at: 7.0 },
  { id: 'cand', label: '三句候選', icon: 'list', at: 12.6 },
  { id: 'ok', label: '確認', icon: 'check', at: 17.1 },
  { id: 'say', label: '聲紋朗讀', icon: 'speaker', at: 19.5 },
];
// Follow-cam focus points (world x, y) per beat
const FOCUS = [[0, 260, 220], [2.0, 230, 260], [6.6, 700, 260], [12.4, 1000, 300], [17.4, 1180, 300], [19.9, 1360, 290]];
const stageAt = (lt) => { let s = -1; STAGES.forEach((st, i) => { if (lt >= st.at) s = i; }); return s; };

// Tokens: [label, waypoints [[t, x, y, z]], tone]
const BELT_Y = 335, BACK_Y = 158;
const TOKENS = [
  ['詞', [[2.3, 115, 250, 80], [2.75, 115, BELT_Y, 16], [5.4, 560, BELT_Y, 16], [5.9, 640, BELT_Y, 22]]],
  ['聲', [[2.6, 235, 250, 78], [3.05, 235, BELT_Y, 16], [5.8, 560, BELT_Y, 16], [6.3, 640, BELT_Y, 22]]],
  ['圖', [[2.9, 335, 250, 30], [3.3, 335, BELT_Y, 16], [6.1, 560, BELT_Y, 16], [6.6, 640, BELT_Y, 22]]],
  ['位', [[3.7, 120, 80, 14], [4.1, 140, BACK_Y, 14], [6.2, 560, BACK_Y, 14], [6.7, 640, BACK_Y + 10, 22]]],
  ['照', [[4.2, 265, 120, 14], [4.55, 265, BACK_Y, 14], [6.5, 560, BACK_Y, 14], [7.0, 640, BACK_Y + 10, 22]]],
  ['時', [[4.7, 386, 110, 14], [5.05, 386, BACK_Y, 14], [6.8, 560, BACK_Y, 14], [7.3, 640, BACK_Y + 10, 22]]],
];
function along(wp, lt) {
  if (lt <= wp[0][0]) return { p: wp[0].slice(1), o: 0 };
  const last = wp[wp.length - 1];
  if (lt >= last[0]) return { p: last.slice(1), o: 0 };
  for (let i = 1; i < wp.length; i++) {
    const [t1] = wp[i], [t0] = wp[i - 1];
    if (lt <= t1) {
      const k = easeInOut((lt - t0) / (t1 - t0));
      const p = [1, 2, 3].map((j) => lerp(wp[i - 1][j], wp[i][j], k));
      const o = Math.min(clamp((lt - wp[0][0]) / 0.25), clamp((last[0] - lt) / 0.3));
      return { p, o };
    }
  }
  return { p: last.slice(1), o: 0 };
}

// Cards: slot centres on the rail; the chosen one (index 1) lifts over card 3 and passes the check arch.
const SLOT = [885, 1010, 1135], CARD_W = 104, CARD_H = 128, CARD_Y = 306, RAIL_Z = 12, GATE_X = 1300;
const CARD_AT = [12.8, 13.8, 14.8];
function cardPos(i, lt) {
  const t0 = CARD_AT[i];
  let x = lerp(840, SLOT[i], easeInOut((lt - t0) / 1.0)), z = RAIL_Z;
  const o = clamp((lt - t0) / 0.35);
  if (i === 1) {
    const up = easeInOut((lt - 17.6) / 0.5), over = easeInOut((lt - 18.1) / 0.55), down = easeInOut((lt - 18.65) / 0.35), slide = easeInOut((lt - 19.0) / 0.5);
    z += 168 * up * (1 - down);
    x = lerp(lerp(x, 1242, over), GATE_X, slide);
  }
  return { x, z, o };
}

export default class HowScene {
  static id = 'how';
  static dur = 28;
  constructor({ portrait }) {
    this.portrait = portrait;
    const W = portrait ? 1080 : 1920, H = portrait ? 2448 : 1080;
    this.head = header('sparkle', '運作原理');
    this.svg = svg('svg', { class: 'how-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    // Fit the machine into its region
    const corners = [];
    for (const x of [0, 1500]) { corners.push(P(x, 0, 215), P(x, 440, -52), P(x, 0, -52)); }
    const minX = Math.min(...corners.map((c) => c[0])), maxX = Math.max(...corners.map((c) => c[0]));
    const minY = Math.min(...corners.map((c) => c[1])), maxY = Math.max(...corners.map((c) => c[1]));
    const R = portrait ? { x: 40, y: 330, w: 1000, h: 1060 } : { x: 110, y: 150, w: 1700, h: 720 };
    const s = Math.min(R.w / (maxX - minX), R.h / (maxY - minY));
    this.fit = { s, ox: R.x + (R.w - (maxX - minX) * s) / 2 - minX * s, oy: R.y + (R.h - (maxY - minY) * s) / 2 - minY * s, cx: R.x + R.w / 2, cy: R.y + R.h / 2 };
    this.cam = svg('g', { class: 'how-cam' });
    this.mach = svg('g', { class: 'how-mach' });
    this.cam.append(this.mach);
    this.svg.append(this.cam);
    this.build();

    // Stepper (legend) + live readout
    this.chips = STAGES.map((st, i) => h('div', { class: 'how-chip' }, h('span', { class: 'hc-n', text: String(i + 1) }), h('span', { class: 'hc-ic', html: icon(st.icon, portrait ? 40 : 30) }), h('b', { text: st.label })));
    this.stepper = h('div', { class: 'how-steps' }, ...this.chips);
    this.readout = h('div', { class: 'how-read' });
    this.el = h('div', { class: `scn scn-how ${portrait ? 'port' : 'land'}` }, this.svg, this.head, this.stepper, this.readout);
  }

  // ───────── static geometry (built once) ─────────
  build() {
    const M = this.mach;
    const layer = (cl, html = '') => { const g = svg('g', { class: cl }, html); M.append(g); return g; };
    this.stations = [];
    const station = (html, i) => { const g = layer('how-st', html); g.dataset.i = i; this.stations.push(g); return g; };

    // Base plate on feet, bevel rim, corner screws, ruler ticks along the front, engraved label plates
    let base = '';
    for (const [x, y] of [[16, 16], [1444, 16], [16, 384], [1444, 384]]) base += box(x, y, -52, 40, 40, 16, 'lo');
    base += slab(0, 0, -36, 1500, 440, 36, 'base', 10);
    for (const [x, y] of [[18, 18], [1482, 18], [18, 422], [1482, 422]]) base += dot([x, y, 0], 2.4, 'screw');
    for (let x = 20; x <= 1480; x += 20) base += line([x, 440, -36], [x, 440, x % 100 === 0 ? -27 : -31], x % 100 === 0 ? 'tick maj' : 'tick');
    const plate = (x0, x1, label) => box(x0, 440, -31, x1 - x0, 3, 22, 'plate') + `<text class="eng" transform="${frontM((x0 + x1) / 2, 443, -24)}" text-anchor="middle">${label}</text>`;
    base += plate(130, 330, '輸入'), base += plate(620, 780, '重組'), base += plate(930, 1090, '三句候選'), base += plate(1240, 1340, '確認'), base += plate(1360, 1480, '聲紋朗讀');
    base += `<text class="eng top" transform="${topM(40, 24, 0)}">情境</text>`;
    station(base, 0);

    // Back row: context sensors (GPS pin, camera, clock) + back belt
    let back = '';
    back += cyl(120, 80, 0, 26, 8, 'lo') + cyl(120, 80, 8, 5, 86, '');
    back += box(220, 50, 0, 90, 60, 56, '') + box(252, 56, 56, 26, 18, 8, 'lo');
    back += frontCircle(265, 110, 28, 19, 'lens-ring') + frontCircle(265, 110, 28, 11, 'lens');
    back += box(380, 76, 0, 12, 12, 64, '') + frontCircle(386, 90, 96, 30, 'dial') ;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; back += line([386 + 25 * Math.cos(a), 90.5, 96 + 25 * Math.sin(a)], [386 + (i % 3 ? 28 : 21) * Math.cos(a), 90.5, 96 + (i % 3 ? 28 : 21) * Math.sin(a)], 'dtick'); }
    back += box(96, 140, 0, 468, 36, 14, 'belt');
    station(back, 1);
    // GPS pin head (screen-facing glyph) + ping rings + camera flash + clock hands (dynamic)
    const [px, py] = P(120, 80, 100);
    this.pin = layer('how-pin', `<path class="pin" transform="translate(${f(px - 18, 1)} ${f(py - 44, 1)}) scale(1.5)" d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle class="pin-dot" cx="${f(px, 1)}" cy="${f(py - 29, 1)}" r="4.2"/>`);
    this.pings = [0, 1, 2].map(() => layer('how-ping', floorCircle(120, 80, 0.5, 40, 'ping')));
    this.flash = layer('how-flash', dot([265, 65, 64], 7, 'flash'));
    this.hands = layer('how-hands', `<g transform="${frontM(386, 91, 96)}"><line class="hand-h" x1="0" y1="0" x2="0" y2="-15"/><line class="hand-m" x1="0" y1="0" x2="0" y2="-23"/><circle class="hand-c" r="2.6"/></g>`);
    this.handH = this.hands.querySelector('.hand-h');
    this.handM = this.hands.querySelector('.hand-m');
    this.backBelt = layer('how-belt', line([100, 158, 14], [560, 158, 14], 'belt-run'));

    // Front row: input hoppers + main belt
    let fin = '';
    fin += box(60, 210, 0, 110, 80, 80, '') + box(70, 220, 80, 90, 60, 4, 'lo');
    ['水', '休息', '現在'].forEach((w, i) => { fin += box(76 + i * 28, 228 + (i % 2) * 6, 84, 24, 22, 5, 'ac') + `<text class="chip-t" transform="${topM(88 + i * 28, 245 + (i % 2) * 6, 89)}" text-anchor="middle">${w}</text>`; });
    fin += cyl(235, 250, 0, 32, 10, 'lo') + cyl(235, 250, 10, 6, 34, '') + cyl(235, 250, 44, 24, 40, '');
    for (let i = 0; i < 5; i++) fin += floorCircle(235, 250, 84.5, 6 + i * 3.6, 'grille');
    for (let i = 0; i < 4; i++) fin += box(290 + i * 3, 210 - i * 2, i * 7, 90, 80, 6, i === 3 ? 'ac' : '');
    fin += `<g transform="${topM(312, 226, 28)} scale(1.9)" class="card-ic">${'<path d="M6 7.5h11l-1.3 11.2a1.5 1.5 0 0 1-1.5 1.3H8.8a1.5 1.5 0 0 1-1.5-1.3Z"/><path d="M6.6 12.5h9.8"/>'}</g>`;
    fin += box(40, 310, 0, 530, 50, 16, 'belt');
    for (const x of [40, 570]) fin += frontCircle(x, 361, 8, 8, 'roller');
    station(fin, 2);
    this.belt = layer('how-belt', line([44, BELT_Y, 16.2], [566, BELT_Y, 16.2], 'belt-run'));

    // Tokens (moving parts are drawn once at the origin and translated)
    this.tokens = TOKENS.map(([lab], i) => layer('how-tok', box(-15, -15, 0, 30, 30, 10, i < 3 ? 'ac' : 'paper') + `<text class="tok-t" transform="${topM(0, 4, 10)}" text-anchor="middle">${lab}</text>`));

    // Loom: bench, posts, rails, warp beam, warp threads, heddle (moving), shuttle (moving), cloth (growing)
    let loom = '';
    loom += slab(580, 110, 0, 240, 290, 22, '', 6);
    for (const [x, y] of [[590, 120], [794, 120]]) loom += box(x, y, 22, 16, 16, 170, '');
    loom += box(590, 120, 176, 220, 16, 16, '') + box(606, 126, 70, 188, 20, 20, 'lo');
    for (let i = 0; i < 16; i++) { const x = 616 + i * 11.2; loom += line([x, 146, 88], [x, 362, 80], i % 2 ? 'warp b' : 'warp a'); }
    this.loomBack = layer('how-st', loom); this.loomBack.dataset.i = 3; this.stations.push(this.loomBack);
    this.cloth = layer('how-cloth', `<polygon class="cloth" points=""/>`);
    this.clothPoly = this.cloth.querySelector('polygon');
    this.wefts = [];
    for (let i = 0; i < 30; i++) { const l = svg('line', { class: i % 2 ? 'weft b' : 'weft a' }); this.cloth.append(l); this.wefts.push(l); }
    this.heddle = layer('how-heddle', box(600, 244, 96, 200, 6, 6, 'lo') + box(600, 244, 150, 200, 6, 6, 'lo') + line([606, 247, 102], [606, 247, 150], 'hed') + line([794, 247, 102], [794, 247, 150], 'hed'));
    this.shuttle = layer('how-shuttle', box(0, 0, 0, 46, 14, 10, 'ac') + dot([23, 14, 5], 2.2, 'screw'));
    let loomF = '';
    for (const [x, y] of [[590, 374], [794, 374]]) loomF += box(x, y, 22, 16, 16, 170, '');
    loomF += box(590, 374, 176, 220, 16, 16, '') + box(590, 136, 176, 16, 238, 16, '') + box(794, 136, 176, 16, 238, 16, '');
    loomF += box(606, 358, 58, 188, 22, 26, 'ac');
    this.loomFront = layer('how-st', loomF); this.loomFront.dataset.i = 3; this.stations.push(this.loomFront);
    this.loomGlow = layer('how-glow', `<text class="loom-t" transform="${frontM(700, 380, 70)}" text-anchor="middle">LLM</text>`);

    // Rail + cards + check arch (back post → cards → front post + lintel) + speaker
    let rail = box(830, 290, 0, 520, 50, 12, '') + line([834, 302, 12.2], [1346, 302, 12.2], 'rail') + line([834, 318, 12.2], [1346, 318, 12.2], 'rail');
    rail += box(GATE_X - 14, 258, 0, 28, 22, 170, '') + dot([GATE_X, 258, 150], 2.2, 'screw');
    this.rail = layer('how-st', rail); this.rail.dataset.i = 4; this.stations.push(this.rail);
    this.cards = CANDS.map((c, i) => {
      const a = c.replace(/[。]$/, '').split('，');
      const g = layer(`how-card c${i}`, box(-CARD_W / 2, 0, 0, CARD_W, 8, CARD_H, 'card') +
        `<g transform="${frontM(-CARD_W / 2, 8, CARD_H)}"><text class="card-n" x="14" y="30">${i + 1}</text>${a.map((s, j) => `<text class="card-l" x="14" y="${62 + j * 22}">${s.length > 7 ? s.slice(0, 7) + '…' : s}</text>`).join('')}</g>`);
      return g;
    });
    this.gateF = layer('how-st', box(GATE_X - 14, 340, 0, 28, 22, 170, '') + box(GATE_X - 22, 254, 170, 44, 112, 22, '') + cyl(GATE_X, 310, 192, 12, 8, 'lo') + dot([GATE_X - 9, 362, 186], 2.2, 'screw') + dot([GATE_X + 9, 362, 186], 2.2, 'screw'));
    this.gateF.dataset.i = 5; this.stations.push(this.gateF);
    this.lamp = layer('how-lamp', cyl(GATE_X, 310, 200, 9, 6, 'ac') + `<g class="gchk" transform="${frontM(GATE_X - 12, 366.5, 189)} scale(.8)"><path d="M3 10.5l5.5 5.5L21 4" /></g>`);
    let spk = box(1368, 230, 0, 100, 120, 186, '') + frontCircle(1418, 350.5, 72, 34, 'woofer') + frontCircle(1418, 350.5, 72, 16, 'woofer-c') + frontCircle(1418, 350.5, 148, 12, 'woofer');
    spk += floorCircle(1418, 290, 186.5, 44, 'badge');
    this.spk = layer('how-st', spk); this.spk.dataset.i = 6; this.stations.push(this.spk);
    this.rings = [0, 1, 2].map(() => layer('how-ring', frontCircle(1418, 352, 72, 34, 'sring')));
    this.vp = layer('how-vp', `<g transform="${topM(1418, 290, 186.6)}"></g>`);
    this.vpG = this.vp.firstChild;
    this.vpBars = [...Array(28)].map((_, i) => { const l = svg('line', { class: i % 7 === 0 ? 'vpb k' : 'vpb' }); this.vpG.append(l); return l; });
  }

  render(lt) {
    // Camera: overview → follow the active station (push + pan) → back to the overview (orthographic, stays isometric)
    const { s, ox, oy, cx, cy } = this.fit;
    const zoomIn = this.portrait ? 2.05 : 1.16;
    let fx = FOCUS[0][1], fy = FOCUS[0][2], zw = 0;
    for (let i = 1; i < FOCUS.length; i++) {
      const k = easeInOut((lt - FOCUS[i][0]) / 1.3);
      fx = lerp(fx, FOCUS[i][1], k); fy = lerp(fy, FOCUS[i][2], k);
    }
    zw = easeInOut((lt - 1.6) / 1.4) * (1 - easeInOut((lt - 24.2) / 1.8));
    const S = s * lerp(1, zoomIn, zw) * (1 + 0.02 * smooth(lt / 28));
    const pf = P(fx, fy, 60);
    const txo = lerp(cx - (cx - ox) * (S / s), cx - pf[0] * S, zw), tyo = lerp(cy - (cy - oy) * (S / s), cy - pf[1] * S, zw);
    this.cam.setAttribute('transform', `translate(${f(txo, 2)} ${f(tyo, 2)}) scale(${f(S, 5)})`);
    enter(this.head, rise(lt, 0.05));

    // Stations drop in (staggered, like parts set down on the bench)
    this.stations.forEach((g) => {
      const i = +g.dataset.i, k = rise(lt, 0.1 + i * 0.22, { response: 0.75 });
      g.setAttribute('transform', `translate(0 ${f(-(1 - k) * 40, 2)})`);
      g.setAttribute('opacity', f(clamp(k * 1.4), 3));
    });
    const base = rise(lt, 0.1);
    for (const g of [this.belt, this.backBelt, this.pin, this.hands, this.loomGlow]) g.setAttribute('opacity', f(clamp(rise(lt, 0.6) * 1.2), 3));

    // Belts run while tokens travel
    const run = clamp((lt - 2.2) / 0.4) * (1 - clamp((lt - 7.6) / 0.6));
    const beltOff = -(lt * 60 * run + 0);
    this.belt.firstChild.setAttribute('stroke-dashoffset', f(beltOff, 1));
    this.backBelt.firstChild.setAttribute('stroke-dashoffset', f(beltOff, 1));

    // Sensors: GPS pings, camera flash, clock hands
    this.pings.forEach((g, i) => {
      const tau = lt - (3.6 + i * 0.35), k = clamp(tau / 1.4);
      g.setAttribute('opacity', f(tau > 0 && tau < 1.4 ? (1 - k) * 0.9 : 0, 3));
      const [qx, qy] = P(120, 80, 0.5); g.setAttribute('transform', `translate(${f(qx, 1)} ${f(qy, 1)}) scale(${f(0.3 + 1.2 * easeInOut(k), 3)}) translate(${f(-qx, 1)} ${f(-qy, 1)})`);
    });
    const fl = Math.exp(-(((lt - 4.2) / 0.12) ** 2));
    this.flash.setAttribute('opacity', f(0.25 + 0.75 * fl, 3));
    cls(this.flash, 'on', fl > 0.3);
    const tick = (lt - 4.6) > 0 ? easeInOut(clamp((lt - 4.6) / 0.8)) : 0;
    this.handM.setAttribute('transform', `rotate(${f(40 + tick * 120, 2)})`);
    this.handH.setAttribute('transform', `rotate(${f(-60 + tick * 10, 2)})`);

    // Tokens
    TOKENS.forEach(([, wp], i) => {
      const { p, o } = along(wp, lt);
      this.tokens[i].setAttribute('transform', shift(...p));
      this.tokens[i].setAttribute('opacity', f(o, 3));
    });

    // Loom: weaving between 7.0 and 12.8 (heddle lifts alternate sheds, shuttle passes, cloth advances)
    const wv = clamp((lt - 7.0) / 5.6), weaving = lt > 6.8 && lt < 12.9;
    const passes = 9, ph = wv * passes;
    const sx = 612 + (Math.floor(ph) % 2 ? 1 - (ph % 1) : ph % 1) * 150;
    this.shuttle.setAttribute('transform', shift(lerp(612, sx, smooth((lt - 6.9) / 0.4)), 262, 84));
    this.shuttle.setAttribute('opacity', f(clamp((lt - 6.6) / 0.3) * (1 - clamp((lt - 12.7) / 0.3)), 3));
    const lift = weaving ? Math.sin(ph * Math.PI) * 14 : 0;
    this.heddle.setAttribute('transform', shift(0, 0, lift));
    const L = 16 + 170 * easeInOut(wv);
    const c0 = P(616, 362 - L, 80), c1 = P(784, 362 - L, 80), c2 = P(784, 362, 80), c3 = P(616, 362, 80);
    this.clothPoly.setAttribute('points', [c0, c1, c2, c3].map((q) => `${f(q[0], 1)},${f(q[1], 1)}`).join(' '));
    this.cloth.setAttribute('opacity', f(clamp((lt - 6.9) / 0.4), 3));
    this.wefts.forEach((l, i) => {
      const y = 360 - i * 6;
      const on = y >= 362 - L;
      const a = P(616, y, 80.4), b = P(784, y, 80.4);
      l.setAttribute('x1', f(a[0], 1)); l.setAttribute('y1', f(a[1], 1)); l.setAttribute('x2', f(b[0], 1)); l.setAttribute('y2', f(b[1], 1));
      l.setAttribute('opacity', on ? '1' : '0');
    });
    const glow = clamp((lt - 6.9) / 0.4) * (1 - 0.6 * clamp((lt - 12.8) / 0.6));
    cls(this.loomGlow, 'on', glow > 0.5);
    this.loomGlow.setAttribute('opacity', f(0.35 + 0.65 * glow * (0.75 + 0.25 * Math.sin(lt * 5)), 3));

    // Cards (painter's order follows their x: a card sliding out passes behind the ones already on the rail)
    const cp = this.cards.map((g, i) => cardPos(i, lt));
    const order = [0, 1, 2].sort((p, q) => cp[p].x - cp[q].x || p - q);
    if (order.join() !== this._order) { this._order = order.join(); for (const i of order) this.mach.insertBefore(this.cards[i], this.gateF); }
    this.cards.forEach((g, i) => {
      const { x, z, o } = cp[i];
      g.setAttribute('transform', shift(x, CARD_Y, z));
      g.setAttribute('opacity', f(o, 3));
      cls(g, 'sel', i === 1 && lt >= 17.15);
      cls(g, 'dim', i !== 1 && lt >= 17.15);
    });
    // Check arch lamp
    const ok = clamp((lt - 19.4) / 0.35);
    cls(this.lamp, 'on', ok > 0.5);
    this.lamp.querySelector('.gchk').setAttribute('opacity', f(ok, 3));

    // Speaker: rings + voiceprint badge bars
    const say = clamp((lt - 19.8) / 0.4) * (1 - clamp((lt - 25.2) / 0.8));
    this.rings.forEach((g, i) => {
      const tau = ((lt - 19.8 - i * 0.45) % 1.35 + 1.35) % 1.35, k = tau / 1.35;
      const on = lt > 19.8 + i * 0.45 && say > 0.01;
      const [qx, qy] = P(1418, 352, 72);
      g.setAttribute('opacity', f(on ? (1 - k) * 0.85 * say : 0, 3));
      g.setAttribute('transform', `translate(${f(qx, 1)} ${f(qy, 1)}) scale(${f(1 + 1.6 * k, 3)}) translate(${f(-qx, 1)} ${f(-qy, 1)})`);
    });
    const vpOn = clamp((lt - 19.6) / 0.6);
    this.vpBars.forEach((l, i) => {
      const a = (i / 28) * Math.PI * 2;
      const base0 = 0.55 + 0.45 * Math.abs(Math.sin(i * 2.3) * Math.cos(i * 0.7));
      const live = say * 0.35 * Math.abs(Math.sin(lt * 6.2 + i * 1.1));
      const r0 = 14, r1 = r0 + 24 * vpOn * (base0 * 0.8 + live);
      l.setAttribute('x1', f(Math.cos(a) * r0, 2)); l.setAttribute('y1', f(Math.sin(a) * r0, 2));
      l.setAttribute('x2', f(Math.cos(a) * r1, 2)); l.setAttribute('y2', f(Math.sin(a) * r1, 2));
    });
    this.vp.setAttribute('opacity', f(0.25 + 0.75 * vpOn, 3));

    // Stepper + readout (driven by the same stage model)
    const st = stageAt(lt);
    this.chips.forEach((c, i) => { cls(c, 'on', i === st); cls(c, 'done', i < st); enter(c, rise(lt, 0.3 + i * 0.08), 14); });
    const chosen = lt >= 17.15;
    const sim = (0.9 + 0.07 * clamp((lt - 19.8) / 3)).toFixed(2);
    const r = [
      `輸入 ${Math.min(3, TOKENS.slice(0, 3).filter(([, wp]) => lt >= wp[0][0]).length)}`,
      `情境 ${TOKENS.slice(3).filter(([, wp]) => lt >= wp[0][0]).length}`,
      `候選 ${CARD_AT.filter((t) => lt >= t).length}`,
      chosen ? '確認 第 2 句' : '確認 —',
      lt >= 19.8 ? `聲紋相似度 ${sim}` : '聲紋 —',
    ];
    this.readout.textContent = r.join('   ·   ');
    enter(this.readout, rise(lt, 0.6), 10);
    void base;
  }

  sounds() {
    return [
      { t: 2.75, kind: 'tick' }, { t: 3.05, kind: 'tick' }, { t: 3.3, kind: 'tick' },
      { t: 3.6, kind: 'tap' }, { t: 4.2, kind: 'tick' }, { t: 4.7, kind: 'tick' },
      { t: 7.0, kind: 'swoosh' }, { t: 9.8, kind: 'detent' }, { t: 11.2, kind: 'detent' },
      { t: 13.0, kind: 'step' }, { t: 14.0, kind: 'step' }, { t: 15.0, kind: 'step' },
      { t: 17.15, kind: 'tick' }, { t: 19.45, kind: 'success' }, { t: 19.9, kind: 'speak' },
    ];
  }
}

// 危機求助 (20 s): press-and-hold SOS for 3 s (haptic ticks) → location + family notified → calling.
import './crisis.css';
import { h, css, cls, f, icon, rise, win, ramp, lerp, enter, header, clamp, smooth, easeInOut } from './common.js';

const svgIc = (paths, size = 24, sw = 1.9) => `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const CALL = '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z"/>';
const NURSE = '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>';

const T_PRESS = 1.4, HOLD = 3.0, T_SENT = T_PRESS + HOLD, T_MOVE = 4.7;
const TICKS = [0, 0.5, 1, 1.5, 2, 2.5].map((x) => T_PRESS + 0.1 + x);
const T_LOC = 5.4, T_LOC_OK = 6.4;
const CONTACTS = [
  { name: '照護者', sub: '王小姐', ic: 'person', at: 6.8, ok: 7.9 },
  { name: '女兒', sub: '手機', ic: 'heart', at: 7.1, ok: 8.8 },
  { name: '社區護理站', sub: '24 小時', ic: 'nurse', at: 7.4, ok: 9.7 },
];
const T_CALL = 11.0, T_DIAL = 11.6, T_CONNECT = 15.0;

const LAYOUT = {
  land: {
    sos0: { x: 960, y: 560, s: 1 }, sos1: { x: 520, y: 560, s: 0.9 }, D: 380,
    col: { x: 980, w: 820 }, loc: { y: 170, h: 230 }, c0: 430, ch: 110, cg: 16, call: { y: 840, h: 170 },
  },
  port: {
    sos0: { x: 540, y: 1180, s: 1.3 }, sos1: { x: 540, y: 720, s: 0.95 }, D: 380,
    col: { x: 70, w: 940 }, loc: { y: 1090, h: 260 }, c0: 1390, ch: 150, cg: 24, call: { y: 1910, h: 230 },
  },
};

export default class CrisisScene {
  static id = 'crisis';
  static dur = 20;
  constructor({ portrait }) {
    this.portrait = portrait;
    const L = (this.L = LAYOUT[portrait ? 'port' : 'land']);
    this.amb = h('div', { class: 'cr-amb' }, h('i'), h('i'));
    this.head = header('shield', '危機求助');

    // SOS control
    const R = L.D / 2 + 46;
    this.ring = h('svg', { svg: true, class: 'cr-ring', viewBox: `${-R - 10} ${-R - 10} ${2 * R + 20} ${2 * R + 20}`, width: 2 * R + 20, height: 2 * R + 20 });
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, a) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); this.ring.append(e); return e; };
    mk('circle', { class: 'cr-track', r: R - 10, cx: 0, cy: 0 });
    this.prog = mk('circle', { class: 'cr-prog', r: R - 10, cx: 0, cy: 0, pathLength: 1, transform: 'rotate(-90)' });
    this.waves = [0, 1, 2].map(() => h('i', { class: 'cr-wave' }));
    this.arcs = [-1, 1].map((sd) => h('div', { class: `cr-arcs ${sd < 0 ? 'l' : 'r'}`, html: `<svg viewBox="0 0 60 120" width="60" height="120"><path d="M${sd < 0 ? 44 : 16} 34 Q ${sd < 0 ? 30 : 30} 60 ${sd < 0 ? 44 : 16} 86"/><path d="M${sd < 0 ? 28 : 32} 18 Q ${sd < 0 ? 8 : 52} 60 ${sd < 0 ? 28 : 32} 102"/></svg>` }));
    this.btnLabel = h('b', { class: 'cr-l', text: '求救' });
    this.btnSub = h('em', { class: 'cr-sub', text: '長按 3 秒' });
    this.btnIc = h('span', { class: 'cr-ic', html: icon('shield', 92, 2) });
    this.btnOk = h('span', { class: 'cr-ic ok', html: icon('check', 96, 2.6) });
    this.btn = h('div', { class: 'cr-btn' }, this.btnIc, this.btnOk, this.btnLabel, this.btnSub);
    css(this.btn, 'width', `${L.D}px`); css(this.btn, 'height', `${L.D}px`);
    this.finger = h('div', { class: 'cr-finger' });
    this.sos = h('div', { class: 'cr-sos' }, ...this.waves, this.ring, ...this.arcs, this.btn, this.finger);
    this.hint = h('div', { class: 'cr-hint' }, h('span', { html: icon('hand', 30) }), h('b', { text: '長按 3 秒，避免誤觸' }));
    this.sent = h('div', { class: 'cr-sent' }, h('span', { html: icon('check', 30, 2.6) }), h('b', { text: '已送出求救' }));

    // Location card
    this.loc = h('div', { class: 'cr-card cr-loc glass' },
      h('div', { class: 'cr-mini', html: MINI_MAP }),
      h('div', { class: 'cr-loc-t' }, h('em', { text: '目前位置' }), h('b', { text: '社區公園・南門口' }), h('span', { class: 'cr-coord', text: '已分享即時位置' })),
      h('i', { class: 'cr-check', html: icon('check', 30, 2.8) }));
    this.place(this.loc, { x: L.col.x, y: L.loc.y, w: L.col.w, h: L.loc.h });

    // Contacts
    this.contacts = CONTACTS.map((c, i) => {
      const st = h('em', { class: 'cr-st', text: '傳送中…' });
      const el = h('div', { class: 'cr-card cr-contact glass' },
        h('span', { class: 'cr-ava', html: c.ic === 'nurse' ? svgIc(NURSE, 34) : icon(c.ic, 34) }),
        h('div', { class: 'cr-ct' }, h('b', { text: c.name }), h('span', { text: c.sub })),
        st, h('i', { class: 'cr-check', html: icon('check', 30, 2.8) }));
      el._st = st;
      this.place(el, { x: L.col.x, y: L.c0 + i * (L.ch + L.cg), w: L.col.w, h: L.ch });
      return el;
    });

    // Call card
    this.callRings = [0, 1].map(() => h('i'));
    this.callIc = h('span', { class: 'cr-call-ic' }, ...this.callRings, h('b', { html: svgIc(CALL, 40, 2) }));
    this.callStatus = h('em', { class: 'cr-cs', text: '撥號中…' });
    this.timer = h('span', { class: 'cr-timer', text: '00:00' });
    this.call = h('div', { class: 'cr-card cr-call glass' }, this.callIc, h('div', { class: 'cr-ct' }, h('b', { text: '撥號給 照護者' }), this.callStatus), this.timer);
    this.place(this.call, { x: L.col.x, y: L.call.y, w: L.col.w, h: L.call.h });

    this.el = h('div', { class: 'scn scn-crisis' }, this.amb, this.sos, this.hint, this.sent, this.loc, ...this.contacts, this.call, this.head);
  }
  place(el, r) { css(el, 'left', `${r.x}px`); css(el, 'top', `${r.y}px`); css(el, 'width', `${r.w}px`); css(el, 'height', `${r.h}px`); }

  render(lt) {
    const L = this.L;
    [...this.amb.children].forEach((b, i) => css(b, 'transform', `translate(${f(Math.sin(lt * 0.18 + i * 2.2) * 40, 1)}px, ${f(Math.cos(lt * 0.14 + i) * 30, 1)}px)`));
    enter(this.head, rise(lt, 0.05));

    // SOS position: centre → aside after it is sent
    const mv = rise(lt, T_MOVE, { response: 0.9 });
    const x = lerp(L.sos0.x, L.sos1.x, mv), y = lerp(L.sos0.y, L.sos1.y, mv), s = lerp(L.sos0.s, L.sos1.s, mv);
    const ink = rise(lt, 0.2, { response: 0.7 });
    css(this.sos, 'opacity', String(f(ink, 3)));
    css(this.sos, 'transform', `translate(${f(x, 1)}px, ${f(y + (1 - ink) * 30, 1)}px) scale(${f(s, 4)})`);

    // hold progress + press
    const hold = clamp((lt - T_PRESS) / HOLD);
    const holding = lt >= T_PRESS && lt < T_SENT + 0.15;
    const press = smooth((lt - T_PRESS + 0.15) / 0.2) * (1 - smooth((lt - T_SENT - 0.05) / 0.3));
    this.prog.setAttribute('stroke-dasharray', `${f(lt >= T_PRESS ? hold : 0, 4)} 1`);
    css(this.ring, 'opacity', String(f(0.35 + 0.65 * Math.max(press, lt >= T_SENT ? 1 : 0), 3)));
    // haptic: a short buzz each 0.5 s — button shakes slightly, ripples and side arcs flash
    let buzz = 0;
    for (const tk of TICKS) { const d = lt - tk; if (d >= 0 && d < 0.25) buzz = Math.max(buzz, 1 - d / 0.25); }
    const shake = buzz * Math.sin(lt * 140) * 3;
    css(this.btn, 'transform', `translate(${f(shake, 2)}px, 0) scale(${f(1 - 0.06 * press, 4)})`);
    this.waves.forEach((w, i) => {
      const tk = [...TICKS].reverse().find((t0) => lt >= t0 + i * 0.08);
      const d = tk == null ? 9 : lt - tk - i * 0.08;
      const k = clamp(d / 0.7);
      css(w, 'opacity', String(f(d < 0.7 && holding ? (1 - k) * 0.5 : 0, 3)));
      css(w, 'transform', `scale(${f(1 + 0.45 * easeInOut(k), 4)})`);
    });
    this.arcs.forEach((a) => css(a, 'opacity', String(f(buzz * 0.95, 3))));
    // label: 求救 → countdown 3·2·1 → sent ✓
    const sentK = rise(lt, T_SENT, { response: 0.5, damping: 0.8 });
    cls(this.btn, 'sent', lt >= T_SENT);
    const left = Math.ceil(HOLD - (lt - T_PRESS) - 1e-6);
    this.btnSub.textContent = lt >= T_PRESS && lt < T_SENT ? `${left}` : lt >= T_SENT ? '已送出' : '長按 3 秒';
    cls(this.btnSub, 'count', lt >= T_PRESS && lt < T_SENT);
    css(this.btnIc, 'opacity', String(f(1 - sentK, 3)));
    css(this.btnIc, 'transform', `scale(${f(1 - 0.4 * sentK, 3)})`);
    css(this.btnOk, 'opacity', String(f(sentK, 3)));
    css(this.btnOk, 'transform', `scale(${f(0.5 + 0.5 * sentK, 3)})`);
    // finger
    css(this.finger, 'opacity', String(f(press * 0.9, 3)));
    css(this.finger, 'transform', `translate(70px, 90px) scale(${f(1.15 - 0.15 * press, 3)})`);

    // hint under the button (before send), then "sent" pill
    const hintK = rise(lt, 0.5) * (1 - smooth((lt - T_SENT) / 0.4));
    const by = y + (L.D / 2) * s + (this.portrait ? 120 : 96);
    css(this.hint, 'transform', `translate(${f(x, 1)}px, ${f(by, 1)}px)`);
    css(this.hint, 'opacity', String(f(hintK, 3)));
    const sk = rise(lt, T_SENT + 0.25, { response: 0.55 });
    css(this.sent, 'transform', `translate(${f(x, 1)}px, ${f(by + (1 - sk) * 16, 1)}px)`);
    css(this.sent, 'opacity', String(f(sk, 3)));

    // location
    enter(this.loc, rise(lt, T_LOC, { response: 0.65, damping: 0.88 }), 40, 0.03);
    cls(this.loc, 'ok', lt >= T_LOC_OK);
    // contacts
    CONTACTS.forEach((c, i) => {
      const el = this.contacts[i];
      enter(el, rise(lt, c.at, { response: 0.6, damping: 0.88 }), 36, 0.03);
      const ok = lt >= c.ok;
      cls(el, 'ok', ok);
      el._st.textContent = ok ? '已通知' : '傳送中…';
      // sending shimmer
      css(el._st, 'opacity', String(f(ok ? 1 : 0.55 + 0.45 * Math.abs(Math.sin((lt - c.at) * 3)), 3)));
    });
    // call
    enter(this.call, rise(lt, T_CALL, { response: 0.7, damping: 0.86 }), 40, 0.03);
    const conn = lt >= T_CONNECT;
    cls(this.call, 'live', conn);
    this.callStatus.textContent = conn ? '已接通' : '撥號中…';
    const sec = conn ? Math.floor(lt - T_CONNECT) : 0;
    this.timer.textContent = `00:${String(sec).padStart(2, '0')}`;
    css(this.timer, 'opacity', String(f(lt >= T_DIAL ? (conn ? 1 : 0.45) : 0, 3)));
    this.callRings.forEach((r, i) => {
      const ph = ((lt - T_DIAL + i * 0.6) / 1.2) % 1;
      const on = lt >= T_DIAL && !conn;
      css(r, 'opacity', String(on && ph >= 0 ? f((1 - ph) * 0.6, 3) : 0));
      css(r, 'transform', `scale(${f(1 + ph * 0.9, 3)})`);
    });
  }

  sounds() {
    return [
      { t: T_PRESS, kind: 'tap' },
      ...TICKS.map((t) => ({ t, kind: 'detent' })),
      { t: T_SENT, kind: 'step' },
      { t: T_MOVE, kind: 'swoosh' },
      { t: T_LOC_OK, kind: 'tick' },
      ...CONTACTS.map((c) => ({ t: c.ok, kind: 'tick' })),
      { t: T_CALL, kind: 'swoosh' },
      ...[0, 1, 2].map((i) => ({ t: T_DIAL + i * 1.2, kind: 'detent' })),
      { t: T_CONNECT, kind: 'success' },
    ];
  }
}

const MINI_MAP = `<svg viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
<rect width="200" height="160" class="mm-g"/><path class="mm-park" d="M20 90 Q 40 70 90 78 L 120 84 Q 126 120 116 150 L 26 152 Q 12 120 20 90Z"/>
<g class="mm-r"><path d="M-5 60 H 205"/><path d="M130 -5 V 165"/><path d="M-5 120 C 60 110 150 124 205 128"/></g>
<circle cx="80" cy="104" r="22" class="mm-halo"/><circle cx="80" cy="104" r="10" class="mm-dot"/></svg>`;

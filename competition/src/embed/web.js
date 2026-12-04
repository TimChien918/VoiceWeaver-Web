// Version B — VoiceWeaver 網頁精簡版: 16:9 desktop / iPad-landscape information architecture.
// Sidebar + Bento home + two-column pages. 1280×720 design canvas (scaled as a whole).
import { h, css, txt, cls, f } from './dom.js';
import { icon } from './icons.js';
import { MODES, THEMES, VISIONS, AAC, CANDS, REHAB, WEEK, FRAG, WEB_NAV } from './timeline.js';
import { springStep, clamp, smooth } from './spring.js';
import { tapsFor, microFx, applyFx } from './fx.js';
import { btn, showPage, stagger, Slider, Seg, Wave, Ring, Chart, materialTile } from './ui.js';

const NAV = [
  { id: 'home', label: '首頁', icon: 'home' }, { id: 'compose', label: '重組', icon: 'chat' }, { id: 'aac', label: '圖卡', icon: 'grid' },
  { id: 'rehab', label: '復健', icon: 'mic' }, { id: 'report', label: '報表', icon: 'chart' }, { id: 'settings', label: '設定', icon: 'gear' },
];
const TITLES = { home: '午安', compose: '重組', aac: '圖卡', rehab: '復健', report: '報表', settings: '設定' };
const navY = (n) => 84 + n * 58 + 18 * clamp(n - 4, 0, 1);
const SET_ROWS = [
  { id: 'prefs', label: '偏好', icon: 'sliders', sub: '主題・玻璃效果・視覺輔助' }, { id: 'llm', label: '文字供應商', icon: 'chat' },
  { id: 'tts', label: '語音供應商', icon: 'speaker' }, { id: 'a11y', label: '無障礙操作', icon: 'hand' },
  { id: 'care', label: '使用模式', icon: 'person' }, { id: 'sos', label: '緊急通報', icon: 'shield' },
];

export class WebScene {
  constructor() {
    this.taps = tapsFor('web');
    const k = (this.k = {});
    this.el = h('div', { class: 'web' });
    this.amb = h('div', { class: 'amb' }, h('i'), h('i'), h('i'));

    // Sidebar (glass)
    this.navPill = h('div', { class: 'nav-pill' });
    this.navItems = NAV.map((n, i) => (k[`nav-${n.id}`] = btn('nav-item', icon(n.icon, 26) + `<span>${n.label}</span>`)));
    this.navItems.forEach((el, i) => css(el, 'top', `${navY(i)}px`));
    this.side = h('aside', { class: 'side glass' },
      h('div', { class: 'brand', html: icon('logo', 28) + '<span>VoiceWeaver</span>' }),
      this.navPill, ...this.navItems, h('i', { class: 'side-hr' }),
      h('div', { class: 'side-foot', html: '<b class="ava">照</b><span>照護者</span>' }));
    this.titles = Object.entries(TITLES).map(([id, t]) => h('h1', { class: 'title', 'data-id': id, text: t }));
    k.sos = btn('sos glass', icon('shield', 22) + '<span>求救</span>');

    // ── 首頁: Bento ──
    const loom = h('div', { class: 'loom' },
      h('div', { class: 'loom-in' }, ...['水', '休息', '現在'].map((w) => h('span', { class: 'frag-chip', text: w }))),
      h('div', { class: 'loom-arrow', html: icon('sparkle', 30) }),
      h('p', { class: 'loom-out', text: CANDS[0] }));
    const feat = (key, ic, label, extra = []) => (k[key] = btn(`bento glass ${key}`, `<span class="b-ic">${icon(ic, 34)}</span><b>${label}</b>`, extra));
    this.miniChart = new Chart(300, 110);
    this.bento = [
      (k['home-hero'] = btn('bento glass hero', `<span class="b-ic">${icon('logo', 34)}</span><b>今天想說什麼？</b>`, [loom])),
      feat('home-compose', 'chat', '重組'), feat('home-aac', 'grid', '圖卡'), feat('home-rehab', 'mic', '復健'),
      feat('home-report', 'chart', '報表', [this.miniChart.el]), feat('home-settings', 'sliders', '外觀'),
    ];
    this.pageHome = h('section', { class: 'page p-home' }, ...this.bento);

    // ── 圖卡 AAC ──
    this.strip = h('div', { class: 'strip-chips' });
    this.chipEls = AAC.map((c) => h('span', { class: 'aac-chip', html: icon(c.icon, 26) + `<b>${c.w}</b>` }));
    this.aacWave = new Wave(11, 'w-strip');
    this.aacSaid = h('p', { class: 'said' });
    k['aac-clear'] = btn('icon-btn clear', icon('close', 22));
    k['aac-speak'] = btn('speak-btn big', icon('speaker', 30) + '<span>朗讀</span>');
    this.stripBox = h('div', { class: 'strip glass' }, h('div', { class: 'strip-l' }, this.strip, this.aacSaid, this.aacWave.el), k['aac-clear'], k['aac-speak']);
    this.aacCards = AAC.map((c, i) => (k[`aac-${i}`] = btn('aac-card glass', `<span class="ac-ic">${icon(c.icon, 64, 1.7)}</span><b>${c.w}</b>`)));
    this.pageAac = h('section', { class: 'page p-aac' }, this.stripBox, h('div', { class: 'aac-grid' }, ...this.aacCards));

    // ── 重組 Compose ──
    this.steps = ['輸入', '情境', '候選', '確認'].map((s, i) => h('li', {}, h('i', { text: String(i + 1) }), h('span', { text: s })));
    this.fragText = h('span', { class: 'q' });
    this.caret = h('i', { class: 'caret' });
    k.frag = btn('frag glass', '', [h('div', { class: 'frag-q' }, this.fragText, this.caret), h('span', { class: 'ph', text: '水 休息 現在' })]);
    const ctxBtn = (ic, l) => h('span', { class: 'ctx-btn', html: icon(ic, 22) + `<span>${l}</span>` });
    k['compose-btn'] = btn('primary-btn big', icon('sparkle', 28) + '<span>重組成自然句</span>');
    this.loadBar = h('i', { class: 'load-bar' });
    this.colL = h('div', { class: 'c-left' }, h('ol', { class: 'stepper' }, ...this.steps), k.frag,
      h('div', { class: 'ctx-row' }, ctxBtn('mic', '語音'), ctxBtn('pin', '地點'), ctxBtn('camera', '拍照')),
      h('div', { class: 'cbtn-wrap' }, k['compose-btn'], this.loadBar));
    this.candPill = h('div', { class: 'cand-pill' });
    this.cands = CANDS.map((c, i) => (k[`cand-${i}`] = btn('cand glass', `<i class="cn">${i + 1}</i><span>${c}</span>`)));
    k['speak-btn'] = btn('speak-btn wide', icon('speaker', 28) + '<span>朗讀</span>');
    k['confirm-yes'] = btn('primary-btn', icon('check', 24) + '<span>對，朗讀</span>');
    k['confirm-no'] = btn('ghost-btn', '<span>不對</span>');
    this.confirmTxt = h('p', { class: 'cf-text', text: CANDS[1] });
    this.cWave = new Wave(13, 'w-confirm');
    this.confirm = h('div', { class: 'confirm glass' }, h('h3', { text: '是這個意思嗎？' }), this.confirmTxt, this.cWave.el, h('div', { class: 'cf-row' }, k['confirm-yes'], k['confirm-no']));
    this.emptyC = h('div', { class: 'c-empty', html: icon('sparkle', 54, 1.4) });
    this.colR = h('div', { class: 'c-right' }, this.emptyC, h('div', { class: 'cands' }, this.candPill, ...this.cands), k['speak-btn'], this.confirm);
    this.pageCompose = h('section', { class: 'page p-compose' }, this.colL, this.colR);

    // ── 設定 Settings: index → 偏好 (push) ──
    this.setRows = SET_ROWS.map((r) => (k[`set-${r.id}`] = btn('set-row', `<span class="sr-ic">${icon(r.icon, 26)}</span><span class="sr-l"><b>${r.label}</b>${r.sub ? `<em>${r.sub}</em>` : ''}</span>${icon('chev', 22)}`)));
    this.setIndex = h('div', { class: 'set-index' },
      h('div', { class: 'acct glass', html: '<b class="ava big">照</b><span><b>照護者</b><em>已同步</em></span>' }),
      h('div', { class: 'set-list glass' }, ...this.setRows));
    k['set-back'] = btn('set-back', icon('back', 22) + '<span>設定</span>');
    this.themeSeg = new Seg(THEMES, (i) => `theme-${i}`, k, 'theme-seg');
    this.visionSeg = new Seg(VISIONS, (i) => `vision-${i}`, k, 'vision-seg');
    this.modeTiles = MODES.map((m, i) => materialTile(m, i, k));
    this.sa = new Slider('slider-a', 'drop', '透明度', k);
    this.sb = new Slider('slider-b', 'blur', '模糊度', k);
    // 透明度 / 模糊度 only exist for 毛玻璃: they fold away when 不用毛玻璃 is picked (as in the app)
    this.slInner = h('div', { class: 'sl-inner' }, this.sa.el, this.sb.el);
    this.slGroup = h('div', { class: 'sl-group' }, this.slInner);
    k['set-mute'] = btn('mute-row', icon('speaker', 24) + '<span>操作音效</span><i class="sw"><b></b></i>');
    this.preview = h('div', { class: 'glass-prev' }, h('div', { class: 'gp-card glass', html: icon('logo', 30) + '<b>VoiceWeaver</b><span>我想先喝點水</span>' }));
    this.setSub = h('div', { class: 'set-sub' }, k['set-back'],
      h('div', { class: 'sub-l' },
        h('div', { class: 'grp' }, h('label', { text: '介面主題' }), this.themeSeg.el),
        h('div', { class: 'grp' }, h('label', { text: '玻璃效果' }), h('div', { class: 'tiles two' }, ...this.modeTiles)),
        h('div', { class: 'grp' }, h('label', { text: '視覺輔助' }), this.visionSeg.el)),
      h('div', { class: 'sub-r glass' }, this.preview, this.slGroup, k['set-mute']));
    this.pageSettings = h('section', { class: 'page p-settings' }, this.setIndex, this.setSub);

    // ── 復健 Rehab ──
    this.rehabRows = REHAB.map((r, i) => (k[`rehab-${i}`] = btn('rehab-row glass', `<i class="rn">${i + 1}</i><span>${r}</span>${icon('chev', 20)}`)));
    this.rehabSay = h('p', { class: 'say-big' });
    this.micRings = [h('i'), h('i'), h('i')];
    k['rehab-mic'] = btn('mic-btn', icon('mic', 54, 1.8), [h('span', { class: 'mic-rings' }, ...this.micRings)]);
    this.recWave = new Wave(15, 'w-rec');
    this.ring = new Ring(176, 14);
    this.scoreOk = h('div', { class: 'score-ok', html: icon('check', 26, 2.6) });
    this.rehabStage = h('div', { class: 'rehab-stage glass' }, this.rehabSay, h('div', { class: 'rs-row' }, k['rehab-mic'], this.recWave.el), h('div', { class: 'rs-score' }, this.ring.el, this.scoreOk));
    this.pageRehab = h('section', { class: 'page p-rehab' }, h('div', { class: 'rehab-list' }, ...this.rehabRows), this.rehabStage);

    // ── 報表 Report ──
    this.stats = [h('div', { class: 'stat glass', html: `${icon('mic', 26)}<b class="mono">92</b><span>本週復健</span>` }), h('div', { class: 'stat glass', html: `${icon('chat', 26)}<b class="mono">127</b><span>說出的話</span>` })];
    this.chart = new Chart(640, 250);
    this.chartCard = h('div', { class: 'chart-card glass' }, this.chart.el);
    this.rows = [...WEEK].reverse().slice(0, 5).map((d, i) => (k[`row-${i}`] = btn('day-row', `<span class="d">${d.d}</span><span class="bar"><i style="width:${d.score}%"></i></span><b class="mono">${d.score}</b><span class="mono says">${d.says}</span>${icon('chev', 18)}`)));
    this.table = h('div', { class: 'day-table glass' }, h('div', { class: 'dt-head', html: `<span>${icon('chart', 18)}</span><span></span><span>${icon('mic', 18)}</span><span>${icon('chat', 18)}</span>` }), ...this.rows);
    this.pageReport = h('section', { class: 'page p-report' }, h('div', { class: 'stats' }, ...this.stats), this.chartCard, this.table);

    // Sheet (report day detail)
    k['sheet-close'] = btn('icon-btn glass close', icon('close', 22));
    this.sheetRing = new Ring(120, 11);
    this.sheet = h('aside', { class: 'sheet glass' }, k['sheet-close'],
      h('div', { class: 'sh-top' }, this.sheetRing.el, h('div', { html: '<h2>今天</h2><p>復健 3 次・說出 26 句</p>' })),
      h('ul', { class: 'said-list' }, ...['我想先喝點水，然後休息一下。', '我想要喝水。', '謝謝你來看我。', '今天天氣很好。'].map((s) => h('li', { html: icon('speaker', 20) + `<span>${s}</span>` }))));
    this.scrim = h('div', { class: 'scrim' });

    this.main = h('div', { class: 'main' }, this.pageHome, this.pageAac, this.pageCompose, this.pageSettings, this.pageRehab, this.pageReport);
    this.el.append(this.amb, this.side, ...this.titles, k.sos, this.main, this.scrim, this.sheet);
  }

  update(s) {
    const t = s.t, k = this.k, T = this.taps;
    const fx = (key) => applyFx(k[key], microFx(T, key, t));
    [...this.amb.children].forEach((b, i) => css(b, 'transform', `translate(${f(Math.sin(t * 0.21 + i * 2) * 40, 1)}px, ${f(Math.cos(t * 0.17 + i) * 30, 1)}px)`));

    // Sidebar shared pill
    css(this.navPill, 'transform', `translateY(${f(navY(s.webNav) - 84, 2)}px)`);
    NAV.forEach((n, i) => { cls(k[`nav-${n.id}`], 'on', s.tab === n.id); fx(`nav-${n.id}`); });
    this.titles.forEach((el) => { const o = el.dataset.id === s.tab ? springStep(s.tabSince, { response: 0.7 }) : 0; css(el, 'opacity', String(f(o))); css(el, 'transform', `translateY(${f((1 - o) * 12, 2)}px)`); });
    fx('sos');

    const pg = (el, id) => showPage(el, s.tab === id, s.tabSince);
    // Home
    if (pg(this.pageHome, 'home') > 0) {
      stagger(this.bento, s.tabSince, 0.06, 22);
      ['home-hero', 'home-compose', 'home-aac', 'home-rehab', 'home-report', 'home-settings'].forEach(fx);
      this.miniChart.update(clamp(s.tabSince / 1.6));
    }
    // AAC
    if (pg(this.pageAac, 'aac') > 0) {
      this.aacCards.forEach((_, i) => fx(`aac-${i}`));
      fx('aac-speak'); fx('aac-clear');
      const want = s.aacChips.map((c) => this.chipEls[c.i]);
      if (this.strip.childElementCount !== want.length || want.some((el, i) => this.strip.children[i] !== el)) this.strip.replaceChildren(...want);
      s.aacChips.forEach((c) => {
        const el = this.chipEls[c.i], k2 = springStep(c.since, { response: 0.55, damping: 0.78 });
        css(el, 'opacity', String(f(clamp(k2 * 1.5))));
        css(el, 'transform', `translateY(${f((1 - k2) * 70, 2)}px) scale(${f(0.6 + 0.4 * k2, 4)})`);
      });
      const said = s.aacSpoken >= 0 ? s.aacChips.map((c) => AAC[c.i].w).join('') + '。' : '';
      txt(this.aacSaid, said);
      const sk = s.aacSpoken >= 0 ? springStep(s.aacSpoken, { response: 0.6 }) : 0;
      css(this.aacSaid, 'opacity', String(f(sk)));
      css(this.strip, 'opacity', String(f(1 - sk)));
      this.aacWave.update(s.aacSpeak, t);
      cls(k['aac-speak'], 'speaking', s.aacSpeak > 0.3);
      cls(k['aac-speak'], 'dim', s.aacChips.length === 0);
    }
    // Compose
    if (pg(this.pageCompose, 'compose') > 0) {
      const stage = s.confirm > 0.5 ? 3 : s.candSince >= 0 ? 2 : s.frag ? 1 : 0;
      this.steps.forEach((li, i) => { cls(li, 'on', i === stage); cls(li, 'done', i < stage); });
      txt(this.fragText, s.frag);
      cls(k.frag, 'focus', s.fragFocus); cls(k.frag, 'filled', !!s.frag);
      css(this.caret, 'opacity', s.fragFocus && Math.sin(t * 2 * Math.PI * 1.1) > -0.2 ? '1' : '0');
      fx('frag'); fx('compose-btn'); fx('speak-btn'); fx('confirm-yes'); fx('confirm-no');
      cls(k['compose-btn'], 'loading', s.composeLoading >= 0);
      css(this.loadBar, 'transform', `scaleX(${f(s.composeLoading >= 0 ? smooth(s.composeLoading) : 0, 4)})`);
      css(this.loadBar, 'opacity', s.composeLoading >= 0 ? '1' : '0');
      css(this.emptyC, 'opacity', String(f(s.candSince >= 0 ? 1 - clamp(s.candSince * 3) : 1)));
      stagger(this.cands, s.candSince, 0.16, 26);
      this.cands.forEach((el, i) => { cls(el, 'on', s.candSel === i); fx(`cand-${i}`); });
      css(this.candPill, 'opacity', s.candSel >= 0 ? '1' : '0');
      css(this.candPill, 'transform', `translateY(${f(Math.max(0, s.candPill) * 104, 2)}px)`);
      const sv = s.candSince >= 0 ? springStep(s.candSince - 0.5, { response: 0.6 }) * (1 - s.confirm) : 0;
      css(k['speak-btn'], 'opacity', String(f(sv)));
      css(k['speak-btn'], 'visibility', sv < 0.01 ? 'hidden' : 'inherit');
      css(this.confirm, 'opacity', String(f(clamp(s.confirm * 1.3))));
      css(this.confirm, 'visibility', s.confirm < 0.01 ? 'hidden' : 'inherit');
      css(this.confirm, 'transform', `translateY(${f((1 - s.confirm) * 30, 2)}px) scale(${f(0.94 + 0.06 * s.confirm, 4)})`);
      if (s.candSel >= 0) txt(this.confirmTxt, CANDS[s.candSel]);
      this.cWave.update(s.composeSpeak, t);
    }
    // Settings
    if (pg(this.pageSettings, 'settings') > 0) {
      const p = s.sub;
      css(this.setIndex, 'transform', `translateX(${f(-p * 38, 2)}%)`);
      css(this.setIndex, 'opacity', String(f(1 - p)));
      css(this.setIndex, 'visibility', p > 0.995 ? 'hidden' : 'inherit');
      css(this.setSub, 'transform', `translateX(${f((1 - p) * 104, 2)}%)`);
      css(this.setSub, 'visibility', p < 0.005 ? 'hidden' : 'inherit');
      SET_ROWS.forEach((r) => fx(`set-${r.id}`));
      fx('set-back'); fx('set-mute');
      this.themeSeg.update(s.themePos, s.themePick, T, t);
      this.visionSeg.update(s.visPos ?? 0, s.visPick ?? 0, T, t);
      this.modeTiles.forEach((el, i) => { cls(el, 'on', s.mode === i); fx(`mode-${i}`); });
      this.sa.update(s.transp, false); this.sb.update(s.blur, false);
      const fold = Math.min(1, Math.max(0, s.modePill));
      if (!this.slH && this.slInner.offsetHeight) this.slH = this.slInner.offsetHeight;
      if (this.slH) css(this.slGroup, 'height', `${f(this.slH * (1 - fold), 2)}px`);
      css(this.slGroup, 'opacity', String(f(1 - fold)));
      css(this.slGroup, 'visibility', fold > 0.995 ? 'hidden' : 'inherit');
      cls(k['set-mute'], 'on', !s.muted);
    }
    // Rehab
    if (pg(this.pageRehab, 'rehab') > 0) {
      this.rehabRows.forEach((el, i) => { cls(el, 'on', s.rehabPick === i); fx(`rehab-${i}`); });
      const sel = s.rehabPick >= 0 ? springStep(s.rehabSince, { response: 0.6 }) : 0;
      txt(this.rehabSay, s.rehabPick >= 0 ? REHAB[s.rehabPick] : '');
      css(this.rehabSay, 'opacity', String(f(sel)));
      css(this.rehabStage, 'opacity', String(f(0.35 + 0.65 * sel)));
      fx('rehab-mic');
      cls(k['rehab-mic'], 'rec', s.rec >= 0);
      this.micRings.forEach((r, i) => {
        const u = s.rec >= 0 ? ((s.rec + i * 0.4) % 1.2) / 1.2 : 1;
        css(r, 'opacity', String(f((1 - u) * 0.8 * (s.rec >= 0 ? 1 : 0))));
        css(r, 'transform', `scale(${f(1 + u * 0.9, 4)})`);
      });
      this.recWave.update(s.recLevel, t);
      this.ring.update(s.score);
      const ok = s.scoreSince >= 0 ? springStep(s.scoreSince - 1.5, { response: 0.5, damping: 0.6 }) : 0;
      css(this.scoreOk, 'transform', `scale(${f(ok, 4)})`);
      css(this.ring.el.parentNode, 'opacity', String(f(s.scoreSince >= 0 ? clamp(s.scoreSince * 3) : 0.25)));
    }
    // Report
    if (pg(this.pageReport, 'report') > 0) {
      stagger([...this.stats, this.chartCard, this.table], s.tabSince, 0.08, 20);
      this.chart.update(s.chart);
      this.rows.forEach((el, i) => { cls(el, 'on', s.sheetOpen && s.sheetRow === i); fx(`row-${i}`); });
    }
    // Sheet
    const sp = s.sheet;
    css(this.sheet, 'transform', `translateX(${f((1 - sp) * 470, 2)}px)`);
    css(this.sheet, 'visibility', sp < 0.003 ? 'hidden' : 'inherit');
    css(this.scrim, 'opacity', String(f(clamp(sp))));
    css(this.scrim, 'visibility', sp < 0.003 ? 'hidden' : 'inherit');
    this.sheetRing.update(92 * clamp(sp));
    fx('sheet-close');
  }
}

// Version A — VoiceWeaver App 完整功能版. Baseline: ASUS ROG Phone 5s (20.4:9, no punch-hole) and iPad portrait.
// Fluid layout (flex + container units + clamp + safe-area insets + dvh) — one IA tuned for touch.
import { h, css, txt, cls, f } from './dom.js';
import { icon } from './icons.js';
import { MODES, THEMES, VISIONS, AAC, CANDS, REHAB, WEEK } from './timeline.js';
import { springStep, clamp, smooth } from './spring.js';
import { tapsFor, microFx, applyFx } from './fx.js';
import { btn, showPage, stagger, Slider, Seg, Wave, Ring, Chart, materialTile } from './ui.js';

const TABS = [
  { id: 'home', label: '首頁', icon: 'home' }, { id: 'compose', label: '重組', icon: 'chat' }, { id: 'rehab', label: '復健', icon: 'mic' },
  { id: 'aac', label: '圖卡', icon: 'grid' }, { id: 'report', label: '報表', icon: 'chart' },
];
const TITLES = { home: '午安', compose: '重組', aac: '圖卡', rehab: '復健', report: '報表', settings: '設定' };
const SET_ROWS = [
  { id: 'prefs', label: '偏好', icon: 'sliders', sub: '主題・玻璃效果・視覺輔助' }, { id: 'llm', label: '文字供應商', icon: 'chat' },
  { id: 'tts', label: '語音供應商', icon: 'speaker' }, { id: 'a11y', label: '無障礙操作', icon: 'hand' },
  { id: 'care', label: '使用模式', icon: 'person' }, { id: 'sos', label: '緊急通報', icon: 'shield' },
];

export class AppScene {
  constructor() {
    this.taps = tapsFor('app');
    const k = (this.k = {});
    this.el = h('div', { class: 'app' });
    this.amb = h('div', { class: 'amb' }, h('i'), h('i'), h('i'));
    const status = h('div', { class: 'status', html: '<span class="clock">09:41</span><span class="st-r"><i class="sig"></i><i class="wifi"></i><i class="bat"><b></b></i></span>' });
    this.titles = Object.entries(TITLES).map(([id, t]) => h('h1', { 'data-id': id, text: t }));
    k['tab-settings'] = btn('gear glass', icon('gear', 26));
    const head = h('header', { class: 'a-head' }, ...this.titles, k['tab-settings']);

    // 首頁
    k['home-hero'] = btn('a-hero glass', '', [h('div', { class: 'ah-in' }, ...['水', '休息', '現在'].map((w) => h('span', { class: 'frag-chip', text: w }))), h('div', { class: 'ah-arrow', html: icon('sparkle', 24) }), h('p', { text: CANDS[0] })]);
    this.feats = [['home-compose', 'chat', '重組'], ['home-aac', 'grid', '圖卡'], ['home-rehab', 'mic', '復健'], ['home-report', 'chart', '報表']].map(([key, ic, l]) => (k[key] = btn('a-feat glass', `<span class="b-ic">${icon(ic, 30)}</span><b>${l}</b>`)));
    this.pHome = h('section', { class: 'a-page' }, k['home-hero'], h('div', { class: 'a-feats' }, ...this.feats));

    // 圖卡
    this.strip = h('div', { class: 'strip-chips' });
    this.chipEls = AAC.map((c) => h('span', { class: 'aac-chip', html: icon(c.icon, 20) + `<b>${c.w}</b>` }));
    this.said = h('p', { class: 'said' });
    this.aacWave = new Wave(9, 'w-strip');
    k['aac-clear'] = btn('icon-btn clear', icon('close', 20));
    k['aac-speak'] = btn('speak-btn round', icon('speaker', 30));
    this.aacCards = AAC.map((c, i) => (k[`aac-${i}`] = btn('aac-card glass', `<span class="ac-ic">${icon(c.icon, 44, 1.8)}</span><b>${c.w}</b>`)));
    this.pAac = h('section', { class: 'a-page' }, h('div', { class: 'a-strip glass' }, h('div', { class: 'strip-l' }, this.strip, this.said, this.aacWave.el), k['aac-clear'], k['aac-speak']), h('div', { class: 'a-aac-grid' }, ...this.aacCards));

    // 重組
    this.steps = ['輸入', '情境', '候選', '確認'].map((s, i) => h('li', {}, h('i', { text: String(i + 1) }), h('span', { text: s })));
    this.fragText = h('span', { class: 'q' });
    this.caret = h('i', { class: 'caret' });
    k.frag = btn('frag glass', '', [h('div', { class: 'frag-q' }, this.fragText, this.caret), h('span', { class: 'ph', text: '水 休息 現在' })]);
    k['compose-btn'] = btn('primary-btn', icon('sparkle', 24) + '<span>重組</span>');
    this.loadBar = h('i', { class: 'load-bar' });
    this.cands = CANDS.map((c, i) => (k[`cand-${i}`] = btn('cand glass', `<i class="cn">${i + 1}</i><span>${c}</span>`)));
    k['speak-btn'] = btn('speak-btn wide', icon('speaker', 26) + '<span>朗讀</span>');
    k['confirm-yes'] = btn('primary-btn', icon('check', 22) + '<span>對，朗讀</span>');
    k['confirm-no'] = btn('ghost-btn', '<span>不對</span>');
    this.confirmTxt = h('p', { class: 'cf-text', text: CANDS[1] });
    this.cWave = new Wave(13, 'w-confirm');
    this.confirm = h('div', { class: 'a-confirm glass' }, h('h3', { text: '是這個意思嗎？' }), this.confirmTxt, this.cWave.el, h('div', { class: 'cf-row' }, k['confirm-yes'], k['confirm-no']));
    const ic = (i) => h('span', { class: 'ctx-ic', html: icon(i, 24) });
    this.pCompose = h('section', { class: 'a-page' }, h('ol', { class: 'stepper' }, ...this.steps), k.frag,
      h('div', { class: 'a-ctx' }, ic('mic'), ic('pin'), ic('camera'), h('div', { class: 'cb' }, k['compose-btn'], this.loadBar)),
      h('div', { class: 'a-cands' }, ...this.cands), k['speak-btn'], this.confirm);

    // 設定 (index → 偏好)
    this.setRows = SET_ROWS.map((r) => (k[`set-${r.id}`] = btn('set-row', `<span class="sr-ic">${icon(r.icon, 24)}</span><span class="sr-l"><b>${r.label}</b>${r.sub ? `<em>${r.sub}</em>` : ''}</span>${icon('chev', 20)}`)));
    this.setIndex = h('div', { class: 'a-set-index' }, h('div', { class: 'acct glass', html: '<b class="ava">照</b><span><b>照護者</b><em>已同步</em></span>' }), h('div', { class: 'set-list glass' }, ...this.setRows));
    k['set-back'] = btn('set-back', icon('back', 22) + '<span>設定</span>');
    this.themeSeg = new Seg(THEMES, (i) => `theme-${i}`, k, 'theme-seg');
    this.visionSeg = new Seg(VISIONS, (i) => `vision-${i}`, k, 'vision-seg');
    this.modeTiles = MODES.map((m, i) => materialTile(m, i, k));
    this.sa = new Slider('slider-a', 'drop', '透明度', k);
    this.sb = new Slider('slider-b', 'blur', '模糊度', k);
    // 透明度 / 模糊度 only exist for 毛玻璃: they fold away when 不用毛玻璃 is picked (as in the app)
    this.slInner = h('div', { class: 'sl-inner' }, this.sa.el, this.sb.el);
    this.slGroup = h('div', { class: 'sl-group' }, this.slInner);
    k['set-mute'] = btn('mute-row', icon('speaker', 22) + '<span>操作音效</span><i class="sw"><b></b></i>');
    this.setSub = h('div', { class: 'a-set-sub' }, k['set-back'], h('h2', { text: '偏好' }),
      h('div', { class: 'grp' }, h('label', { text: '介面主題' }), this.themeSeg.el),
      h('div', { class: 'grp' }, h('label', { text: '玻璃效果' }), h('div', { class: 'tiles two' }, ...this.modeTiles)),
        h('div', { class: 'grp' }, h('label', { text: '視覺輔助' }), this.visionSeg.el),
      h('div', { class: 'a-sliders glass' }, this.slGroup, k['set-mute']));
    this.pSettings = h('section', { class: 'a-page clip' }, this.setIndex, this.setSub);

    // 復健
    this.rehabRows = REHAB.map((r, i) => (k[`rehab-${i}`] = btn('rehab-row glass', `<i class="rn">${i + 1}</i><span>${r}</span>`)));
    this.rehabSay = h('p', { class: 'say-big' });
    this.micRings = [h('i'), h('i'), h('i')];
    k['rehab-mic'] = btn('mic-btn', icon('mic', 46, 1.8), [h('span', { class: 'mic-rings' }, ...this.micRings)]);
    this.recWave = new Wave(11, 'w-rec');
    this.ring = new Ring(136, 12);
    this.scoreOk = h('div', { class: 'score-ok', html: icon('check', 22, 2.6) });
    this.rehabStage = h('div', { class: 'a-rehab-stage glass' }, this.rehabSay, h('div', { class: 'rs-row' }, k['rehab-mic'], this.recWave.el), h('div', { class: 'rs-score' }, this.ring.el, this.scoreOk));
    this.pRehab = h('section', { class: 'a-page' }, h('div', { class: 'a-rehab-list' }, ...this.rehabRows), this.rehabStage);

    // 報表
    this.stats = [h('div', { class: 'stat glass', html: `${icon('mic', 22)}<b class="mono">92</b><span>本週復健</span>` }), h('div', { class: 'stat glass', html: `${icon('chat', 22)}<b class="mono">127</b><span>說出的話</span>` })];
    this.chart = new Chart(360, 170);
    this.chartCard = h('div', { class: 'chart-card glass' }, this.chart.el);
    this.rows = [...WEEK].reverse().slice(0, 4).map((d, i) => (k[`row-${i}`] = btn('day-row', `<span class="d">${d.d}</span><span class="bar"><i style="width:${d.score}%"></i></span><b class="mono">${d.score}</b>${icon('chev', 18)}`)));
    this.table = h('div', { class: 'day-table glass' }, ...this.rows);
    this.pReport = h('section', { class: 'a-page' }, h('div', { class: 'a-stats' }, ...this.stats), this.chartCard, this.table);

    this.content = h('div', { class: 'a-content' }, this.pHome, this.pAac, this.pCompose, this.pSettings, this.pRehab, this.pReport);

    // Tab bar (glass) with shared pill
    this.tabPill = h('div', { class: 'tab-pill' });
    const tabs = TABS.map((x) => (k[`tab-${x.id}`] = btn('tab', icon(x.icon, 28) + `<span>${x.label}</span>`)));
    this.tabbar = h('nav', { class: 'tabbar glass' }, this.tabPill, ...tabs);

    // Sheet
    k['sheet-close'] = btn('a-close glass', icon('close', 22));
    this.sheetRing = new Ring(110, 10);
    this.scrim = h('div', { class: 'a-scrim' });
    this.sheet = h('div', { class: 'a-sheet glass' }, k['sheet-close'],
      h('div', { class: 'sh-top' }, this.sheetRing.el, h('div', { html: '<h2>今天</h2><p>復健 3 次・說出 26 句</p>' })),
      h('ul', { class: 'said-list' }, ...['我想先喝點水，然後休息一下。', '我想要喝水。', '謝謝你來看我。', '今天天氣很好。'].map((s) => h('li', { html: icon('speaker', 20) + `<span>${s}</span>` }))));

    this.el.append(this.amb, status, head, this.content, this.tabbar, this.scrim, this.sheet);
  }

  update(s) {
    const t = s.t, k = this.k, T = this.taps;
    const fx = (key) => applyFx(k[key], microFx(T, key, t));
    [...this.amb.children].forEach((b, i) => css(b, 'transform', `translate(${f(Math.sin(t * 0.2 + i * 2) * 24, 1)}px, ${f(Math.cos(t * 0.16 + i) * 30, 1)}px)`));

    css(this.tabPill, '--x', String(f(s.appNav, 4)));
    css(this.tabPill, 'opacity', String(f(s.appPillOn)));
    TABS.forEach((x) => { cls(k[`tab-${x.id}`], 'on', s.tab === x.id); fx(`tab-${x.id}`); });
    cls(k['tab-settings'], 'on', s.tab === 'settings'); fx('tab-settings');
    this.titles.forEach((el) => { const o = el.dataset.id === s.tab ? springStep(s.tabSince, { response: 0.7 }) : 0; css(el, 'opacity', String(f(o))); css(el, 'transform', `translateY(${f((1 - o) * 12, 2)}px)`); });

    const pg = (el, id) => showPage(el, s.tab === id, s.tabSince);
    if (pg(this.pHome, 'home') > 0) { stagger([k['home-hero'], ...this.feats], s.tabSince, 0.06, 20); ['home-hero', 'home-compose', 'home-aac', 'home-rehab', 'home-report'].forEach(fx); }

    if (pg(this.pAac, 'aac') > 0) {
      this.aacCards.forEach((_, i) => fx(`aac-${i}`)); fx('aac-speak'); fx('aac-clear');
      const want = s.aacChips.map((c) => this.chipEls[c.i]);
      if (this.strip.childElementCount !== want.length || want.some((el, i) => this.strip.children[i] !== el)) this.strip.replaceChildren(...want);
      s.aacChips.forEach((c) => {
        const el = this.chipEls[c.i], k2 = springStep(c.since, { response: 0.55, damping: 0.78 });
        css(el, 'opacity', String(f(clamp(k2 * 1.5))));
        css(el, 'transform', `translateY(${f((1 - k2) * 80, 2)}px) scale(${f(0.6 + 0.4 * k2, 4)})`);
      });
      txt(this.said, s.aacSpoken >= 0 ? s.aacChips.map((c) => AAC[c.i].w).join('') + '。' : '');
      const sk = s.aacSpoken >= 0 ? springStep(s.aacSpoken, { response: 0.6 }) : 0;
      css(this.said, 'opacity', String(f(sk))); css(this.strip, 'opacity', String(f(1 - sk)));
      this.aacWave.update(s.aacSpeak, t);
      cls(k['aac-speak'], 'speaking', s.aacSpeak > 0.3); cls(k['aac-speak'], 'dim', s.aacChips.length === 0);
    }

    if (pg(this.pCompose, 'compose') > 0) {
      const stage = s.confirm > 0.5 ? 3 : s.candSince >= 0 ? 2 : s.frag ? 1 : 0;
      this.steps.forEach((li, i) => { cls(li, 'on', i === stage); cls(li, 'done', i < stage); });
      txt(this.fragText, s.frag); cls(k.frag, 'focus', s.fragFocus); cls(k.frag, 'filled', !!s.frag);
      css(this.caret, 'opacity', s.fragFocus && Math.sin(t * 2 * Math.PI * 1.1) > -0.2 ? '1' : '0');
      ['frag', 'compose-btn', 'speak-btn', 'confirm-yes', 'confirm-no'].forEach(fx);
      cls(k['compose-btn'], 'loading', s.composeLoading >= 0);
      css(this.loadBar, 'transform', `scaleX(${f(s.composeLoading >= 0 ? smooth(s.composeLoading) : 0, 4)})`);
      css(this.loadBar, 'opacity', s.composeLoading >= 0 ? '1' : '0');
      stagger(this.cands, s.candSince, 0.16, 24);
      this.cands.forEach((el, i) => { cls(el, 'on', s.candSel === i); fx(`cand-${i}`); });
      const sv = s.candSince >= 0 ? springStep(s.candSince - 0.5, { response: 0.6 }) : 0;
      css(k['speak-btn'], 'opacity', String(f(sv))); css(k['speak-btn'], 'visibility', sv < 0.01 ? 'hidden' : 'inherit');
      css(this.confirm, 'transform', `translateY(${f((1 - s.confirm) * 110, 2)}%)`);
      css(this.confirm, 'visibility', s.confirm < 0.005 ? 'hidden' : 'inherit');
      if (s.candSel >= 0) txt(this.confirmTxt, CANDS[s.candSel]);
      this.cWave.update(s.composeSpeak, t);
    }

    if (pg(this.pSettings, 'settings') > 0) {
      const p = s.sub;
      css(this.setIndex, 'transform', `translateX(${f(-p * 32, 2)}%)`); css(this.setIndex, 'opacity', String(f(1 - p * 0.9)));
      css(this.setIndex, 'visibility', p > 0.995 ? 'hidden' : 'inherit');
      css(this.setSub, 'transform', `translateX(${f((1 - p) * 104, 2)}%)`); css(this.setSub, 'visibility', p < 0.005 ? 'hidden' : 'inherit');
      SET_ROWS.forEach((r) => fx(`set-${r.id}`)); fx('set-back'); fx('set-mute');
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

    if (pg(this.pRehab, 'rehab') > 0) {
      this.rehabRows.forEach((el, i) => { cls(el, 'on', s.rehabPick === i); fx(`rehab-${i}`); });
      const sel = s.rehabPick >= 0 ? springStep(s.rehabSince, { response: 0.6 }) : 0;
      txt(this.rehabSay, s.rehabPick >= 0 ? REHAB[s.rehabPick] : '');
      css(this.rehabSay, 'opacity', String(f(sel))); css(this.rehabStage, 'opacity', String(f(0.4 + 0.6 * sel)));
      fx('rehab-mic'); cls(k['rehab-mic'], 'rec', s.rec >= 0);
      this.micRings.forEach((r, i) => { const u = s.rec >= 0 ? ((s.rec + i * 0.4) % 1.2) / 1.2 : 1; css(r, 'opacity', String(f((1 - u) * 0.8 * (s.rec >= 0 ? 1 : 0)))); css(r, 'transform', `scale(${f(1 + u * 0.9, 4)})`); });
      this.recWave.update(s.recLevel, t);
      this.ring.update(s.score);
      css(this.scoreOk, 'transform', `scale(${f(s.scoreSince >= 0 ? springStep(s.scoreSince - 1.5, { response: 0.5, damping: 0.6 }) : 0, 4)})`);
      css(this.ring.el.parentNode, 'opacity', String(f(s.scoreSince >= 0 ? clamp(s.scoreSince * 3) : 0.25)));
    }

    if (pg(this.pReport, 'report') > 0) {
      stagger([...this.stats, this.chartCard, this.table], s.tabSince, 0.08, 18);
      this.chart.update(s.chart);
      this.rows.forEach((el, i) => { cls(el, 'on', s.sheetOpen && s.sheetRow === i); fx(`row-${i}`); });
    }

    const sp = s.sheet;
    css(this.sheet, 'transform', `translateX(${f((1 - sp) * 106, 2)}%)`);
    css(this.sheet, 'visibility', sp < 0.003 ? 'hidden' : 'inherit');
    css(this.scrim, 'opacity', String(f(clamp(sp)))); css(this.scrim, 'visibility', sp < 0.003 ? 'hidden' : 'inherit');
    this.sheetRing.update(92 * clamp(sp)); fx('sheet-close');
  }
}

// Live player: auto-loops; a tap reveals minimal chrome (play/pause, scrubber, glass slider, sound).
// The chrome is ordinary UI with CSS transitions — it never appears in renders.
import { icon } from './icons.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Player {
  constructor({ render, dur, start = 0, audio, cast, surface }) {
    Object.assign(this, { render, dur, audio, cast });
    this.t = start; this.playing = true; this.last = null; this.scrubbing = false; this.wasPlaying = true;

    const bar = document.createElement('div');
    bar.className = 'player hide';
    bar.setAttribute('role', 'toolbar');
    bar.innerHTML = `
      <button class="pp" aria-label="暫停">${icon('pause', 24)}</button>
      <span class="time mono">0:00 / ${fmt(dur)}</span>
      <input class="scrub" type="range" min="0" max="${dur}" step="0.01" value="0" aria-label="時間軸">
      <button class="cast" aria-label="小人：依段落">${icon('person', 22)}<i class="cast-tag">A</i></button>
      <button class="snd" aria-label="開啟聲音">${icon('mute', 22)}</button>`;
    document.body.append(bar);
    this.bar = bar;
    this.pp = bar.querySelector('.pp');
    this.time = bar.querySelector('.time');
    this.scrub = bar.querySelector('.scrub');
    this.snd = bar.querySelector('.snd');
    this.castBtn = bar.querySelector('.cast');
    this.castBtn.addEventListener('click', () => {
      const order = ['auto', 'on', 'off'];
      cast.cast = order[(order.indexOf(cast.cast) + 1) % 3];
      this.paintCast(); this.poke(); if (!this.playing) render(this.t);
    });
    this.paintCast = () => {
      const m = cast.cast, label = { auto: '小人：依段落', on: '小人：全程', off: '小人：隱藏' }[m];
      this.castBtn.innerHTML = icon(m === 'off' ? 'personOff' : 'person', 22) + (m === 'auto' ? '<i class="cast-tag">A</i>' : '');
      this.castBtn.setAttribute('aria-label', label); this.castBtn.title = label;
    };
    this.paintCast();

    this.pp.addEventListener('click', () => this.toggle());
    this.snd.addEventListener('click', () => this.toggleSound());
    this.scrub.addEventListener('input', () => {
      if (!this.scrubbing) { this.scrubbing = true; this.wasPlaying = this.playing; this.playing = false; }
      this.t = Number(this.scrub.value); render(this.t); this.sync(); this.poke();
    });
    this.scrub.addEventListener('change', () => { this.scrubbing = false; this.playing = this.wasPlaying; this.last = null; this.sync(); });
    bar.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.poke(); });

    // Tap anywhere on the stage toggles the chrome.
    surface.addEventListener('pointerup', () => (this.bar.classList.contains('hide') ? this.show() : this.hide()));
    addEventListener('keydown', (e) => {
      if (e.key === ' ') { e.preventDefault(); this.toggle(); this.show(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { this.t = (this.t + (e.key === 'ArrowRight' ? 5 : -5) + dur) % dur; render(this.t); this.last = null; this.show(); }
      else if (e.key === 'Escape') this.hide();
    });

    this.fpsEl = null;
    const loop = (now) => {
      if (this.playing) {
        if (this.last != null) this.t = (this.t + Math.min(0.1, (now - this.last) / 1000)) % dur;
        this.last = now;
        render(this.t);
      } else this.last = null;
      audio.tick(this.t, this.playing);
      if (!this.scrubbing && !this.bar.classList.contains('hide')) this.sync();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  sync() {
    this.time.textContent = `${fmt(this.t)} / ${fmt(this.dur)}`;
    if (!this.scrubbing) this.scrub.value = String(this.t);
    this.pp.innerHTML = icon(this.playing ? 'pause' : 'play', 24);
    this.pp.setAttribute('aria-label', this.playing ? '暫停' : '播放');
  }
  toggle() { this.playing = !this.playing; this.last = null; this.sync(); this.poke(); }
  async toggleSound() {
    if (this.audio.on) this.audio.disable(); else await this.audio.enable();
    this.snd.innerHTML = icon(this.audio.on ? 'sound' : 'mute', 22);
    this.snd.setAttribute('aria-label', this.audio.on ? '關閉聲音' : '開啟聲音');
    this.poke();
  }
  show() { this.bar.classList.remove('hide'); this.sync(); this.poke(); }
  hide() { this.bar.classList.add('hide'); clearTimeout(this.timer); }
  poke() { clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.playing && !this.scrubbing) this.hide(); }, 3200); }
}

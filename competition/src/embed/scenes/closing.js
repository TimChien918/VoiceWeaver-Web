// Placeholder — replaced by the scene's real implementation (DIRECTOR.md §2).
import { h, header, rise, enter } from './common.js';
export default class ClosingScene {
  static id = 'closing';
  static dur = 26;
  constructor({ portrait }) {
    this.portrait = portrait;
    this.head = header('appicon', 'VoiceWeaver');
    this.el = h('div', { class: 'scn scn-closing' }, this.head);
  }
  render(lt) { enter(this.head, rise(lt, 0.1)); }
  sounds() { return []; }
}

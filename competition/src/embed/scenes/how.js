// Placeholder — replaced by the scene's real implementation (DIRECTOR.md §2).
import { h, header, rise, enter } from './common.js';
export default class HowScene {
  static id = 'how';
  static dur = 28;
  constructor({ portrait }) {
    this.portrait = portrait;
    this.head = header('sparkle', '運作原理');
    this.el = h('div', { class: 'scn scn-how' }, this.head);
  }
  render(lt) { enter(this.head, rise(lt, 0.1)); }
  sounds() { return []; }
}

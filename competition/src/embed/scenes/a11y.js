// Placeholder — replaced by the scene's real implementation (DIRECTOR.md §2).
import { h, header, rise, enter } from './common.js';
export default class A11yScene {
  static id = 'a11y';
  static dur = 26;
  constructor({ portrait }) {
    this.portrait = portrait;
    this.head = header('contrast', '無障礙');
    this.el = h('div', { class: 'scn scn-a11y' }, this.head);
  }
  render(lt) { enter(this.head, rise(lt, 0.1)); }
  sounds() { return []; }
}

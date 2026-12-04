// Placeholder — replaced by the scene's real implementation (DIRECTOR.md §2).
import { h, header, rise, enter } from './common.js';
export default class ContextScene {
  static id = 'context';
  static dur = 28;
  constructor({ portrait }) {
    this.portrait = portrait;
    this.head = header('pin', '情境感知');
    this.el = h('div', { class: 'scn scn-context' }, this.head);
  }
  render(lt) { enter(this.head, rise(lt, 0.1)); }
  sounds() { return []; }
}

// Placeholder — replaced by the scene's real implementation (DIRECTOR.md §2).
import { h, header, rise, enter } from './common.js';
export default class GazeScene {
  static id = 'gaze';
  static dur = 26;
  constructor({ portrait }) {
    this.portrait = portrait;
    this.head = header('eye', '眼動操作');
    this.el = h('div', { class: 'scn scn-gaze' }, this.head);
  }
  render(lt) { enter(this.head, rise(lt, 0.1)); }
  sounds() { return []; }
}

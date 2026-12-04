// Placeholder — replaced by the scene's real implementation (DIRECTOR.md §2).
import { h, header, rise, enter } from './common.js';
export default class AnalysisScene {
  static id = 'analysis';
  static dur = 44;
  constructor({ portrait }) {
    this.portrait = portrait;
    this.head = header('chart', '復健分析');
    this.el = h('div', { class: 'scn scn-analysis' }, this.head);
  }
  render(lt) { enter(this.head, rise(lt, 0.1)); }
  sounds() { return []; }
}

// Scene registry (DIRECTOR.md §2). Each module default-exports a class with static id / dur.
import './scenes.css';
import Opening from './opening.js';
import Context from './context.js';
import Gaze from './gaze.js';
import How from './how.js';
import A11y from './a11y.js';
import Analysis from './analysis.js';
import Crisis from './crisis.js';
import Closing from './closing.js';

export const SCENES = Object.fromEntries([Opening, Context, Gaze, How, A11y, Analysis, Crisis, Closing].map((C) => [C.id, C]));

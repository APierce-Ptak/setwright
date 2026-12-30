// The app's state: the open project, what is selected and shown, undo history, and saving. Changes
// go through commitChange() (undoable) or draw() (display only).

import { checkScene } from '../engine/check.js';
import { has } from '../engine/link.js';
import { ids, sample } from '../engine/sample.js';

// Redraw the screen after a change. Startup plugs in the real drawing function, so code that
// changes state can ask for a redraw without depending on the panels that do the drawing.
let redrawScreen = () => {};
export const setRedraw = fn => {
  redrawScreen = fn;
};
export const draw = () => redrawScreen();
// Browser storage keys. Changing one loses what users have stored under the old name.
export const STORAGE = {
  project: 'setbuilder.v2', // the open project, after every change
  beforeTests: 'setbuilder.prev', // the person's project while the test plays are open
  seenTests: 'setbuilder.tests', // the Score tab was shown once, on the first visit
  aiProvider: 'setstage.ai', // which AI service the desktop app reads scripts with
};

// Connections to the outside world. Each is null where it does not exist.
export const platform = {
  desktop: window.setstage ?? null, // the desktop app's bridge (desktop/preload.cjs)
  claudeAi: null, // claude.ai's AI service, when the page runs inside claude.ai
  fileSaver: null, // saves a file: the desktop app's dialog, or claude.ai's downloads
};
// Everything the screen remembers, in one place. Change it, then call commitChange() (an undoable
// change to the project) or draw() (a change to what is shown).
export const app = {
  project: sample(), // the open project; saved, exported and undone as a whole
  sceneIndex: 2,
  tab: 'script', // which panel tab is showing
  selectedPieceId: 0, // 0 when no piece is selected
  selectedPropId: 0,
  lightIndex: 0, // which light the Lights tab is editing
  editingLineId: 0, // the script line being edited, or 0
  buildScope: 'scene', // 'scene' or 'all': what the Build tab counts
  message: '', // the note shown after a change
  scriptStatus: '', // 'read' while a script is being read, else a message to show, or ''
  readProgress: '', // "Reading part 2 of 5" during a long read
  history: [], // undo history: the project as JSON after each change
  historyIndex: -1,
  camera: { az: 22, el: 13, dist: 430, t: [0, 48, -22] }, // angles in degrees, distance in inches
  viewOptions: { work: false, grid: false, man: true }, // work lights, floor grid, scale figure
  paletteName: 'Victorian',
  aiProvider: 'anthropic', // which AI service reads scripts in the desktop app
  aiKeySaved: false,
  nextChangeIsSaved: true, // report the next change as the saved state: after start, open or restore
};
export const currentScene = () => app.project.scenes[app.sceneIndex],
  selectedPiece = () => currentScene().pieces.find(p => p.id === app.selectedPieceId);
// Set checks for a scene, remembered until a piece or the stage changes (the sightline check is a
// few hundred thousand ray tests).
let checkCacheKey = '',
  checkCacheResult = [];
export const sceneChecks = (s = currentScene()) => {
  const k = JSON.stringify([s.pieces, s.text.map(l => l.id), app.project.stage]);
  if (k !== checkCacheKey) {
    checkCacheKey = k;
    checkCacheResult = checkScene(s, app.project.stage);
  }
  return checkCacheResult;
};
export const resetNextId = () => {
  ids.next =
    1 +
    Math.max(
      0,
      ...app.project.scenes.flatMap(s => [...s.pieces, ...(s.props || [])].map(p => p.id)),
    );
};
export const sceneProps = (s = currentScene()) => s.props || (s.props = []),
  selectedProp = () => sceneProps().find(q => q.id === app.selectedPropId);
export const saveState = () => {
  const j = JSON.stringify(app.project);
  try {
    localStorage.setItem(STORAGE.project, j);
  } catch {}
  platform.desktop?.changed(j, app.nextChangeIsSaved);
  app.nextChangeIsSaved = false;
};
export function commitChange(keep, msg = '') {
  app.message = msg;
  if (!keep) currentScene().approved = false;
  app.history = app.history.slice(0, app.historyIndex + 1);
  app.history.push(JSON.stringify(app.project));
  if (app.history.length > 60) app.history.shift();
  app.historyIndex = app.history.length - 1;
  saveState();
  draw();
}
export function goToHistory(n) {
  if (!app.history[n]) return;
  app.message = '';
  app.editingLineId = 0;
  app.historyIndex = n;
  app.project = JSON.parse(app.history[n]);
  app.sceneIndex = Math.min(app.sceneIndex, app.project.scenes.length - 1);
  if (!selectedPiece()) app.selectedPieceId = 0;
  saveState();
  draw();
}
export const scriptLineOf = p => currentScene().text.find(l => l.id === p.line);
export const isLinkBroken = p => !!p.word && (p.off || !has(scriptLineOf(p)?.t || '', p.word));
// What every export needs to know about the project besides its pieces.
export const exportContext = () => ({
  stage: app.project.stage,
  prices: app.project.prices,
  name: app.project.name,
});

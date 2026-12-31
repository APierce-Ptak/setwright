// The app's state: the open project, what is selected and shown, undo history, and saving.
// Change the project, then call commitChange() or commitKeepingApproval() (undoable, saved).
// Change only what is shown, then call draw().
import { checkScene } from '../engine/check.js';
import { hasWord } from '../engine/link.js';
import { pieceIds, sample } from '../engine/sample.js';
import { clean } from '../engine/project.js';

// Redraw the screen after a change. Startup plugs in the real drawing function, so code that
// changes state can ask for a redraw without depending on the panels that do the drawing.
let redrawScreen = () => {};
export const setRedraw = fn => {
  redrawScreen = fn;
};
export const draw = () => redrawScreen();
const MAX_UNDO = 60; // changes kept for undo

// Browser storage keys. Changing one loses what users have stored under the old name.
export const STORAGE = {
  project: 'setbuilder.v2', // the open project, after every change
  beforeTests: 'setbuilder.prev', // the person's project while the test plays are open
  seenTests: 'setbuilder.tests', // the Score tab was shown once, on the first visit
  aiProvider: 'setstage.ai', // which AI service the desktop app reads scripts with
  unreadable: 'setbuilder.unreadable', // a saved project that could not be read, kept aside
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
  project: clean(sample()), // the open project; saved, exported and undone as a whole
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
  claudeSignedIn: false, // signed in with Claude (desktop app), checked at start
  signingIn: false, // a sign-in is open in the person's browser
  // Report the next change as the saved state: after start, open or restore.
  nextChangeIsSaved: true,
};
export const currentScene = () => app.project.scenes[app.sceneIndex];
export const selectedPiece = () =>
  currentScene().pieces.find(piece => piece.id === app.selectedPieceId);
// Set checks for a scene, remembered until a piece or the stage changes (the sightline check is a
// few hundred thousand ray tests).
let checkCacheKey = '';
let checkCacheResult = [];
export function sceneChecks(scene = currentScene()) {
  const key = JSON.stringify([scene.pieces, scene.text.map(line => line.id), app.project.stage]);
  if (key !== checkCacheKey) {
    checkCacheKey = key;
    checkCacheResult = checkScene(scene, app.project.stage);
  }
  return checkCacheResult;
}
// After a project is opened or replaced: new pieces and props get ids above every id in it.
export const resetNextId = () => {
  pieceIds.next =
    1 +
    Math.max(
      0,
      ...app.project.scenes.flatMap(scene =>
        [...scene.pieces, ...(scene.props || [])].map(item => item.id),
      ),
    );
};
// The scene's props list, created empty if the scene has none yet.
export const sceneProps = (scene = currentScene()) => scene.props || (scene.props = []);
export const selectedProp = () => sceneProps().find(prop => prop.id === app.selectedPropId);
// Keep the project in browser storage, and tell the desktop app it changed (for the unsaved
// marker, the recovery copy and the close prompt).
let storageWarned = false;
export const saveState = () => {
  const json = JSON.stringify(app.project);
  try {
    localStorage.setItem(STORAGE.project, json);
  } catch {
    // In a browser this was the only copy, so say so, once. (The desktop app saves real files.)
    if (!platform.desktop && !storageWarned) {
      storageWarned = true;
      app.message =
        'This browser could not keep a copy of your work. Save the project file to keep it.';
    }
  }
  platform.desktop?.changed(json, app.nextChangeIsSaved);
  app.nextChangeIsSaved = false;
};
// Record a change to the project for undo, save it, and redraw. The scene's build approval is
// cleared, since what gets built may have changed. The message is shown with an Undo button.
export function commitChange(message = '') {
  commit(false, message);
}

// The same, for changes that do not alter what gets built (lights, props, ratings, prices, a fresh
// draft that is already reviewed): the scene stays approved.
export function commitKeepingApproval(message = '') {
  commit(true, message);
}

function commit(keepApproval, message) {
  app.message = message;
  if (!keepApproval) currentScene().approved = false;
  app.history = app.history.slice(0, app.historyIndex + 1);
  app.history.push(JSON.stringify(app.project));
  if (app.history.length > MAX_UNDO) app.history.shift();
  app.historyIndex = app.history.length - 1;
  saveState();
  draw();
}

// Undo or redo: go to entry n of the undo history.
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
// The script line a piece (or prop) is linked to, if any.
export const scriptLineOf = item => currentScene().text.find(line => line.id === item.line);
// The piece has a script word, but its line no longer says it (or it was flagged).
export const isLinkBroken = piece =>
  !!piece.word && (piece.off || !hasWord(scriptLineOf(piece)?.t || '', piece.word));
// What every export needs to know about the project besides its pieces.
export const exportContext = () => ({
  stage: app.project.stage,
  prices: app.project.prices,
  stock: app.project.stock,
  name: app.project.name,
});

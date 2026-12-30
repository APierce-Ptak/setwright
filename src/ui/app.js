// Startup: loads every part of the screen, connects the desktop app or claude.ai, restores the
// last project, and draws the first screen. Each part's own file says what it does.
import { clamp, num, ft, parseFt } from '../engine/units.js';
import { parts, TYPES } from '../engine/parts.js';
import { nouns } from '../engine/link.js';
import { clean } from '../engine/project.js';
import { score } from '../engine/benchmark.js';
import { TESTS } from '../engine/test-plays.js';
import { takeoff } from '../engine/takeoff.js';
import { pack, scriptText } from '../engine/exchange.js';
import { byId } from './dom.js';
import {
  app,
  commitChange,
  draw,
  exportContext,
  platform,
  resetNextId,
  setRedraw,
} from './state.js';
import { checkKey } from './reading.js';
import { openAny, openText, showMessage } from './files.js';
import { drawScreen, PANELS } from './panels.js';
// These two only register event handlers, so they are imported for that alone.
import './panel-events.js';
import './controls-3d.js';

const SAVED_PROJECT_KEY = 'setbuilder.v2'; // browser storage: the project, after every change
const SEEN_TESTS_KEY = 'setbuilder.tests'; // browser storage: the Score tab was shown once

byId('file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) openText(file.name, await file.text());
};

if (platform.desktop) connectDesktop();
window.claude?.hot?.snapshot?.(() => ({
  P: app.project,
  si: app.sceneIndex,
  tab: app.tab,
  view: app.camera,
}));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
connectClaudeAi();
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) exposeEngineForConsole();

// Restore the last project, or claude.ai's hot-reload snapshot (hotData), then draw.
function start(hotData) {
  setRedraw(drawScreen);
  try {
    const saved = hotData?.P || JSON.parse(localStorage.getItem(SAVED_PROJECT_KEY) || 'null');
    if (saved) {
      app.project = clean(saved);
      app.selectedPieceId = 0;
    }
  } catch {}
  if (!hotData) {
    // The first visit opens on the Score tab, once.
    try {
      if (!localStorage.getItem(SEEN_TESTS_KEY)) {
        app.tab = 'score';
        localStorage.setItem(SEEN_TESTS_KEY, '1');
      }
    } catch {}
  } else {
    app.sceneIndex = clamp(num(hotData.si, 0), 0, app.project.scenes.length - 1);
    if (PANELS[hotData.tab]) app.tab = hotData.tab;
    if (hotData.view) app.camera = hotData.view;
  }
  resetNextId();
  app.history = [JSON.stringify(app.project)];
  app.historyIndex = 0;
  draw();
  if (platform.desktop) {
    platform.desktop.changed(app.history[0], true);
    app.nextChangeIsSaved = false;
    platform.desktop.ready();
  }
}

// The desktop app: saving files, the AI service choice, and messages from its menu.
function connectDesktop() {
  const desktop = platform.desktop;
  platform.fileSaver = {
    async save({ filename, data }) {
      const bytes = new Uint8Array(await data.arrayBuffer());
      if ((await desktop.saveFile(filename, bytes)) === 'saved') showMessage('Saved.');
    },
  };
  checkKey();
  byId('panel').addEventListener('change', e => {
    if (e.target.id !== 'aiprov') return;
    app.aiProvider = e.target.value;
    try {
      localStorage.setItem('setstage.ai', app.aiProvider);
    } catch {}
    app.aiKeySaved = false;
    checkKey();
    draw();
  });
  desktop.onMenu((command, arg) => {
    if (command === 'progress') {
      app.readProgress =
        arg?.parts > 1
          ? `Reading part ${arg.part} of ${arg.parts}. Each part can take a minute or two.`
          : '';
      if (app.scriptStatus === 'read' && app.tab === 'script') draw();
    } else if (command === 'open') {
      openAny();
    } else if (command === 'restore') {
      restoreUnsavedWork(arg);
    }
  });
}

// After a crash, the desktop app offers the recovery copy; arg is its project JSON.
function restoreUnsavedWork(json) {
  try {
    app.project = clean(JSON.parse(json));
    resetNextId();
    app.sceneIndex = 0;
    app.selectedPieceId = 0;
    app.scriptStatus = '';
    commitChange(true, 'Unsaved work restored.');
  } catch {
    showMessage('The unsaved work could not be restored.');
  }
}

// Inside claude.ai: its AI service reads scripts, and its downloads save files.
function connectClaudeAi() {
  window.claude
    ?.use?.('sample')
    .then(service => {
      platform.claudeAi = service;
      if (app.tab === 'script') draw();
    })
    .catch(() => {});
  window.claude
    ?.use?.('downloads')
    .then(service => {
      platform.fileSaver = service;
      byId('shot').hidden = !service;
      draw();
    })
    .catch(() => {});
}

// In the local browser preview only: window.__t gives the browser console the engine, for
// trying things by hand. Nothing in the app uses it.
function exposeEngineForConsole() {
  window.__t = {
    score,
    takeoff,
    parts,
    TYPES,
    TESTS,
    nouns,
    view: app.camera,
    pack: s => pack(s, exportContext()),
    scriptText,
    parseFt,
    ft,
    P: () => app.project,
  };
}

// Startup: loads every part of the screen, connects the desktop app or claude.ai, restores the
// last project, and draws the first screen. Each part's own file says what it does.
import { clamp, numberOr, feetAndInches, parseFeetAndInches } from '../engine/units.js';
import { parts, TYPES } from '../engine/parts.js';
import { pieceWords } from '../engine/link.js';
import { clean } from '../engine/project.js';
import { score } from '../engine/benchmark.js';
import { TESTS } from '../engine/test-plays.js';
import { takeoff } from '../engine/takeoff.js';
import { productionPackage } from '../engine/exchange.js';
import { scriptText } from '../engine/script.js';
import { byId } from './dom.js';
import {
  app,
  draw,
  exportContext,
  platform,
  resetNextId,
  setRedraw,
  STORAGE,
  commitKeepingApproval,
} from './state.js';
import { checkKey } from './reading.js';
import { checkSignIn } from './claude-signin.js';
import { openAny, openText, showMessage } from './files.js';
import { drawScreen, PANELS } from './panels.js';
// These two only register event handlers, so they are imported for that alone.
import './panel-events.js';
import './controls-3d.js';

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
  restoreSavedProject(hotData);
  if (!hotData) {
    // The first visit opens on the Score tab, once.
    try {
      if (!localStorage.getItem(STORAGE.seenTests)) {
        app.tab = 'score';
        localStorage.setItem(STORAGE.seenTests, '1');
      }
    } catch {
      // Storage switched off: the Score tab just opens first again next time.
    }
  } else {
    app.sceneIndex = clamp(numberOr(hotData.si, 0), 0, app.project.scenes.length - 1);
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

// The last project, from claude.ai's hot-reload snapshot or browser storage. One that cannot be
// read is kept aside under STORAGE.unreadable (the next change would overwrite it) and reported;
// the sample opens instead.
function restoreSavedProject(hotData) {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE.project);
  } catch {
    // Storage switched off: nothing was saved, so the sample is right.
  }
  try {
    const saved = hotData?.P || JSON.parse(raw || 'null');
    if (saved) {
      app.project = clean(saved);
      app.selectedPieceId = 0;
    }
  } catch {
    try {
      localStorage.setItem(STORAGE.unreadable, raw);
    } catch {
      // Could not keep a copy either; the message still says what happened.
    }
    app.message =
      'Your last project could not be read, so the sample is open. A copy of it was kept in ' +
      'browser storage.';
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
  checkSignIn();
  byId('panel').addEventListener('change', e => {
    if (e.target.id !== 'aiprov') return;
    app.aiProvider = e.target.value;
    try {
      localStorage.setItem(STORAGE.aiProvider, app.aiProvider);
    } catch {
      // Not remembered for next time; this session still uses the choice.
    }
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
    } else if (command === 'notice') {
      app.message = String(arg).slice(0, 300);
      draw();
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
    commitKeepingApproval('Unsaved work restored.');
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
    .catch(() => {}); // not inside claude.ai, or it said no: reading is shown as unavailable
  window.claude
    ?.use?.('downloads')
    .then(service => {
      platform.fileSaver = service;
      byId('shot').hidden = !service;
      draw();
    })
    .catch(() => {}); // as above: saving says it is unavailable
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
    nouns: pieceWords,
    view: app.camera,
    pack: s => productionPackage(s, exportContext()),
    scriptText,
    parseFt: parseFeetAndInches,
    ft: feetAndInches,
    P: () => app.project,
  };
}

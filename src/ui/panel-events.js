// What clicks, edits and keys in the side panel do, plus the tabs, the scene list, and undo and
// redo. The panels' HTML (the *-panel.js files) names these with data- attributes:
//   data-a     a button's action, in PANEL_ACTIONS
//   data-p     a field of the selected piece        data-l   a field of the selected light
//   data-find  select a piece by id                 data-li  select a light by index
//   data-c     paint chip (main paint)              data-g   gel chip (light color)
//   data-go    open a test scene by index           data-r   one video rating, by question
//   data-st    stage width (0) or depth (1)         data-k   a price, by item key
// A field with an id but no data- attribute is handled in FIELD_CHANGES.
import { RATING_QUESTIONS, testScene } from '../engine/benchmark.js';
import { TESTS } from '../engine/test-plays.js';
import { productionPackage, buildCsv } from '../engine/exchange.js';
import { hasWord, changeType, pieceWords } from '../engine/link.js';
import { TYPES } from '../engine/parts.js';
import { clean, cleanCrew, cleanStockEntry } from '../engine/project.js';
import { stockEntry } from '../engine/stock.js';
import {
  lightingMood,
  makePiece,
  pieceIds,
  makeLight,
  sample,
  NEW_PIECE_PAINT,
} from '../engine/sample.js';
import { buildOnce, shiftCsv } from '../engine/shift.js';
import {
  esc,
  validColor,
  parseFeetAndInches,
  parseDollars,
  clamp,
  feetAndInches,
} from '../engine/units.js';
import { scrollPanelToTop, byId, showDialog } from './dom.js';
import { reviseScene, revisionSummary } from '../engine/revise.js';
import { findPieces } from '../engine/find-pieces.js';
import { tapeOutCsv } from '../engine/tape-out.js';
import { scriptLines } from '../engine/script.js';
import { costDrivers } from './build-panel.js';
import { showStockFits } from './stock-box.js';
import { openAny, printPdf, saveDesk, saveOrDownload, fileName } from './files.js';
import { percent, when } from './html.js';
import { readScript, stopReading } from './reading.js';
import { askScript, editLine } from './script-links.js';
import {
  app,
  draw,
  goToHistory,
  selectedPiece,
  commitChange,
  saveState,
  currentScene,
  scriptLineOf,
  resetNextId,
  platform,
  exportContext,
  STORAGE,
  commitKeepingApproval,
} from './state.js';
import { scene3d } from './view-3d.js';

// Pieces drawn as walls; painting one to match paints them all. (Pattern kept exactly as it was.)
const WALL_LIKE = /flat|door|window|arch$/;
const MAX_HEIGHT_OFF_FLOOR = 120; // inches
const STAGE_LIMITS = { width: [120, 720], depth: [96, 480] }; // inches
const COPY_OFFSET = 12; // a duplicate lands this far right and downstage, in inches

// ---------- tabs, scenes, undo ----------

document.querySelector('nav').onclick = e => {
  const tab = e.target.dataset.t;
  if (!tab) return;
  app.tab = tab;
  app.message = '';
  app.editingLineId = 0;
  draw();
  scrollPanelToTop();
};

byId('scene').onchange = e => {
  app.message = '';
  app.editingLineId = 0;
  app.sceneIndex = +e.target.value;
  app.selectedPieceId = 0;
  app.lightIndex = 0;
  draw();
  scrollPanelToTop();
};

byId('undo').onclick = () => goToHistory(app.historyIndex - 1);
byId('redo').onclick = () => goToHistory(app.historyIndex + 1);

// Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac), except while typing, where they undo the typing.
addEventListener('keydown', e => {
  const typing = /^(text|)$/.test(e.target.type ?? 'x') || e.target.tagName === 'TEXTAREA';
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) {
    e.preventDefault();
    goToHistory(app.historyIndex + (e.shiftKey ? 1 : -1));
  }
});

// ---------- the selected piece's fields ----------

// Set one field of the selected piece from what was typed or picked. Sizes are kept within the
// piece type's limits, positions on the stage. While a slider moves (live), only the 3D view
// updates; the change is committed when the slider is let go.
function setPieceField(key, value, live) {
  const piece = selectedPiece();
  if (!piece) return;
  if (key === 'c1' || key === 'c2') piece[key] = validColor(value, piece[key]);
  else if (key === 'detail') piece.detail = value ? 'wainscot' : 'plain';
  else if (key === 'owned') piece.owned = value;
  else if (key === 'rot') piece.rot = +value;
  else {
    const inches = parseFeetAndInches(value);
    if (Number.isFinite(inches)) piece[key] = clampPieceField(piece, key, inches);
  }
  if (live) scene3d();
  else commitChange();
}

function clampPieceField(piece, key, inches) {
  const [, , smallest, largest] = TYPES[piece.type];
  const size = { w: 0, h: 1, d: 2 }[key];
  if (size !== undefined) return clamp(inches, smallest[size], largest[size]);
  if (key === 'y') return clamp(inches, 0, MAX_HEIGHT_OFF_FLOOR);
  const half = app.project.stage[key === 'x' ? 0 : 1] / 2;
  return clamp(inches, -half, half);
}

// ---------- typing and sliding (input) ----------

byId('panel').addEventListener('input', e => {
  const input = e.target;
  const { p: pieceKey, l: lightKey } = input.dataset;
  if (input.id === 'draft') {
    app.project.draft = input.value;
    saveState();
    return;
  }
  if (input.type !== 'color' && input.type !== 'range') return;
  if (pieceKey) {
    setPieceField(pieceKey, input.value, true);
    if (pieceKey === 'rot') byId('rv').textContent = input.value + '°';
  } else if (lightKey) {
    currentScene().l[app.lightIndex][lightKey] = lightKey === 'c' ? input.value : +input.value;
    scene3d();
    showSliderValue(input, lightKey);
  } else if (input.id === 'amb') {
    currentScene().amb = +input.value;
    scene3d();
    showSliderValue(input, 'i');
  }
});

// The number beside a slider, while it moves: brightness (i) as a percent, beam (b) in degrees,
// anything else in feet and inches.
function showSliderValue(slider, key) {
  const label = slider.parentNode.querySelector('span');
  if (!label) return;
  label.textContent =
    key === 'i'
      ? percent(slider.value)
      : key === 'b'
        ? slider.value + '°'
        : feetAndInches(+slider.value);
}

// ---------- finished edits (change) ----------

byId('panel').addEventListener('change', e => {
  const input = e.target;
  const data = input.dataset;
  const scene = currentScene();
  if (data.p) setPieceField(data.p, input.type === 'checkbox' ? input.checked : input.value);
  else if (data.l) setLightField(scene, data.l, input);
  else if (data.r) setRating(scene, +data.r, +input.value || 0);
  else if (data.st) setStageSize(+data.st, parseFeetAndInches(input.value));
  else if (data.k) setPrice(data.k, parseFloat(input.value));
  else if (data.sk) setStockField(data.sk, input.value);
  else if (Object.hasOwn(FIELD_CHANGES, input.id)) FIELD_CHANGES[input.id](input, scene);
});

function setLightField(scene, key, input) {
  const value = key === 'on' ? input.checked : key === 'c' ? input.value : +input.value;
  scene.l[app.lightIndex][key] = value;
  // Lighting is not part of the build, so it keeps the scene's approval.
  commitKeepingApproval();
}

function setRating(scene, question, rating) {
  scene.rate = RATING_QUESTIONS.map((_, i) => (i === question ? rating : scene.rate[i] || 0));
  commitKeepingApproval();
}

function setStageSize(dimension, inches) {
  const [smallest, largest] = dimension ? STAGE_LIMITS.depth : STAGE_LIMITS.width;
  if (inches) app.project.stage[dimension] = clamp(inches, smallest, largest);
  commitChange();
}

function setPrice(itemKey, dollars) {
  if (dollars >= 0) app.project.prices[itemKey] = dollars;
  commitKeepingApproval();
}

// One field of a stock entry, from data-sk 'index:field'. Sizes are in feet and inches; the entry
// goes back through the same checks as an opened file. Stock changes the cost, not the set, so
// approval stays.
function setStockField(indexAndField, text) {
  const [index, field] = indexAndField.split(':');
  const entry = app.project.stock[+index];
  if (!entry || !['width', 'height', 'depth', 'count'].includes(field)) return;
  const value = field === 'count' ? parseFloat(text) : parseFeetAndInches(text);
  if (value >= 0) app.project.stock[+index] = cleanStockEntry({ ...entry, [field]: value });
  commitKeepingApproval();
}

const FIELD_CHANGES = {
  // Crew for scene changes; it changes the time estimates, not the set.
  crew(input) {
    app.project.crew = cleanCrew(input.value);
    commitKeepingApproval();
  },

  // The whole show's budget; none means no comparison.
  budget(input) {
    app.project.budget = parseDollars(input.value);
    commitKeepingApproval();
  },

  // Room glow: the slider already moved it; commit when let go.
  amb(input, scene) {
    commitKeepingApproval();
  },

  // Start the scene's lights from a named look.
  mood(input, scene) {
    if (!input.value) return;
    Object.assign(scene, lightingMood(input.value));
    app.lightIndex = 0;
    commitKeepingApproval();
  },

  pal(input) {
    app.paletteName = input.value;
    draw();
  },

  scope(input) {
    app.buildScope = input.value;
    draw();
  },

  // Change the selected piece's type. If the script names it, ask about the script first.
  chg(input, scene) {
    const piece = selectedPiece();
    const type = input.value;
    if (piece.word && scene.text.some(line => hasWord(line.t, piece.word)))
      return askScript(piece, type);
    changeType(piece, type);
    piece.name = TYPES[type][0];
    commitChange();
  },

  // Link the piece to another line, and find its word there if the line names one for its type.
  lk(input) {
    const piece = selectedPiece();
    piece.line = +input.value;
    piece.off = false;
    piece.word = pieceWords(scriptLineOf(piece)?.t || '').find(n => n.t === piece.type)?.w || '';
    piece.src = piece.word ? 'script' : 'idea';
    commitChange();
  },

  // Set the piece's script word by hand. It must be in the linked line.
  lw(input) {
    const piece = selectedPiece();
    const word = input.value.trim();
    if (word && !hasWord(scriptLineOf(piece)?.t || '', word)) {
      app.message = `“${word}” is not in that line.`;
      return draw();
    }
    piece.word = word;
    piece.off = false;
    piece.src = word ? 'script' : 'idea';
    commitChange();
  },

  // Add a piece of the chosen type at center stage. It is the designer's idea, not the script's.
  addp(input, scene) {
    const type = input.value;
    if (!type) return;
    const piece = makePiece(type, TYPES[type][0], 0, 30, 0, ...NEW_PIECE_PAINT, 'idea', '');
    scene.pieces.push(piece);
    app.selectedPieceId = piece.id;
    commitChange();
    scrollPanelToTop();
  },
};

// ---------- buttons (click) ----------

byId('panel').addEventListener('click', async e => {
  const button = e.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  const scene = currentScene();
  if (data.find) {
    app.selectedPieceId = +data.find;
    app.tab = 'set';
    draw();
    scrollPanelToTop();
  } else if (data.c) setPieceField('c1', data.c);
  else if (data.g) {
    scene.l[app.lightIndex].c = data.g;
    commitKeepingApproval();
  } else if (data.li) {
    app.lightIndex = +data.li;
    draw();
  }
  if (data.go) return openTestScene(+data.go);
  // Own keys only, so a name like toString can never reach a built-in.
  if (Object.hasOwn(PANEL_ACTIONS, data.a)) PANEL_ACTIONS[data.a](scene, selectedPiece(), button);
});

function openTestScene(index) {
  app.sceneIndex = index;
  app.selectedPieceId = 0;
  app.lightIndex = 0;
  app.editingLineId = 0;
  if (app.scriptStatus !== 'read') app.scriptStatus = '';
  draw();
}

// The build list as CSV, for this scene or all scenes together (shared pieces counted once).
function buildListCsv() {
  const scenes = app.buildScope === 'all' ? buildOnce(app.project.scenes).scenes : [currentScene()];
  return buildCsv(scenes, app.project.prices, app.project.stock);
}

// Each takes (scene, selected piece, button).
const PANEL_ACTIONS = {
  // The Undo button in the message after a change.
  undo() {
    goToHistory(app.historyIndex - 1);
  },

  // ----- the test plays (Score tab) -----

  // Open the three test plays. The person's project is kept in browser storage until Back.
  tests() {
    try {
      localStorage.setItem(STORAGE.beforeTests, JSON.stringify(app.project));
    } catch {
      app.message =
        'Your project could not be put aside, so the test plays were not opened. Save the ' +
        'project file first.';
      return draw();
    }
    app.project = clean({
      name: 'Test plays',
      stage: [360, 240],
      // The shop's prices, stock and crew carry over to the test plays.
      prices: app.project.prices,
      stock: app.project.stock,
      workforce: app.project.workforce,
      scenes: Object.keys(TESTS).map(testScene),
    });
    resetNextId();
    app.sceneIndex = 0;
    app.selectedPieceId = 0;
    app.lightIndex = 0;
    commitKeepingApproval();
  },

  back() {
    try {
      app.project = clean(JSON.parse(localStorage.getItem(STORAGE.beforeTests)));
      localStorage.removeItem(STORAGE.beforeTests);
    } catch {
      return;
    }
    resetNextId();
    app.sceneIndex = 0;
    app.selectedPieceId = 0;
    commitKeepingApproval();
  },

  live(scene) {
    readScript(scene.test);
  },

  // ----- the script (Script tab) -----

  edit(scene, piece, button) {
    app.editingLineId = +button.dataset.id;
    draw();
    byId('le')?.focus();
  },

  cancelEdit() {
    app.editingLineId = 0;
    draw();
  },

  // Compare a pasted revision with the scene, show a summary, and apply it only if asked.
  async revise(scene) {
    const pasted = byId('revision')?.value || '';
    const rows = scriptLines(pasted);
    if (!rows.length) return;
    const { scene: revised, report } = reviseScene(scene, rows);
    const summary = revisionSummary(report.counts);
    if (!summary) {
      app.message = 'The revision matches the current script.';
      return draw();
    }
    const list = items => items.map(item => `<li>${esc(item)}</li>`).join('');
    const body =
      `<p>Lines: ${summary}, ${report.counts.kept} unchanged.</p>` +
      when(report.messages.length, `<ul>${list(report.messages)}</ul>`) +
      when(
        report.flagged.length,
        `<p>No word to follow, so flagged "Check script": ${esc(report.flagged.join(', '))}.</p>`,
      );
    const answer = await showDialog('Apply this revision?', body, [
      ['apply', 'Apply'],
      ['cancel', 'Cancel'],
    ]);
    if (answer !== 'apply') return draw();
    app.project.scenes[app.sceneIndex] = revised;
    app.selectedPieceId = 0;
    commitChange(`Script revised: ${summary}.`);
  },

  saveLine(scene) {
    const line = scene.text.find(l => l.id === app.editingLineId);
    if (line) editLine(line, byId('le').value);
  },

  open() {
    openAny();
  },

  read() {
    readScript();
  },

  stop() {
    stopReading();
  },

  // Keep the pasted script, and go back to the sample project.
  reset() {
    const draft = app.project.draft;
    app.project = clean(sample());
    app.project.draft = draft;
    resetNextId();
    app.sceneIndex = 0;
    app.selectedPieceId = 0;
    commitChange();
  },

  // ----- the selected piece (Set tab) -----

  // Pieces the scene's script names that the scene does not have yet, placed and linked. One
  // change, so one Undo takes them all away.
  findpieces(scene) {
    const found = findPieces(scene, app.project.stage);
    if (!found.length) {
      app.message = "This scene's script names no set pieces the scene does not have.";
      return draw();
    }
    scene.pieces.push(...found);
    app.selectedPieceId = 0;
    commitChange(`Found ${found.length} set piece${found.length === 1 ? '' : 's'} in the script.`);
  },

  goline(scene, piece) {
    app.tab = 'script';
    app.editingLineId = 0;
    draw();
    byId('L' + piece.line)?.scrollIntoView({ block: 'center' });
  },

  // The script no longer matches the piece: offer to change the script to match.
  fix(scene, piece) {
    askScript(piece, piece.type);
  },

  none() {
    app.selectedPieceId = 0;
    draw();
    scrollPanelToTop();
  },

  // Paint every piece of the same type (or every wall) to match this one.
  same(scene, piece) {
    const matches = other =>
      other.type === piece.type || (WALL_LIKE.test(other.type) && WALL_LIKE.test(piece.type));
    for (const other of scene.pieces.filter(matches)) {
      other.c1 = piece.c1;
      other.c2 = piece.c2;
    }
    commitChange();
  },

  copy(scene, piece) {
    const copy = {
      ...piece,
      id: pieceIds.next++,
      name: (piece.name + ' copy').slice(0, 60),
      x: piece.x + COPY_OFFSET,
      z: piece.z + COPY_OFFSET,
    };
    scene.pieces.push(copy);
    app.selectedPieceId = copy.id;
    commitChange();
  },

  // Removing a piece the script names asks about the script first.
  del(scene, piece) {
    if (piece.word && scene.text.some(line => hasWord(line.t, piece.word)))
      return askScript(piece, '');
    scene.pieces = scene.pieces.filter(p => p !== piece);
    app.selectedPieceId = 0;
    commitChange();
    scrollPanelToTop();
  },

  // ----- lights (Lights tab). Lighting keeps the scene's build approval. -----

  addl(scene) {
    scene.l.push(makeLight('Light ' + (scene.l.length + 1), '#ffffff', 0.7, 35, 0, 210, 180, 0, 0));
    app.lightIndex = scene.l.length - 1;
    commitKeepingApproval();
  },

  dell(scene) {
    scene.l.splice(app.lightIndex, 1);
    app.lightIndex = 0;
    commitKeepingApproval();
  },

  // ----- the build (Build tab) -----

  ok(scene) {
    scene.approved = !scene.approved;
    commitKeepingApproval();
  },

  csv() {
    saveOrDownload(fileName('csv'), buildListCsv(), 'text/csv');
  },

  // New stock starts at a common size: 4 x 8 ft flats, or 8 x 4 ft platform decks.
  addstock(scene, piece, button) {
    const kind = button.dataset.kind === 'platform' ? 'platform' : 'flat';
    const size = kind === 'flat' ? { height: 96 } : { depth: 48 };
    app.project.stock.push(
      cleanStockEntry({ kind, width: kind === 'flat' ? 48 : 96, ...size, count: 1 }),
    );
    commitKeepingApproval();
  },

  // "We own these": a stock size this build uses, as many as it needs.
  ownsize(scene, piece, button) {
    app.project.stock.push(cleanStockEntry(stockEntry(button.dataset.key, +button.dataset.count)));
    commitKeepingApproval();
  },

  // Resize a wall, and its copies in later scenes, to fit stock. The offer is worked out again
  // here, not read from the button.
  fitstock(scene, piece, button) {
    const offer = showStockFits().find(fit => fit.id === +button.dataset.id);
    if (!offer) return;
    const walls = app.project.scenes.flatMap(s => s.pieces).filter(p => offer.ids.includes(p.id));
    for (const wall of walls) Object.assign(wall, { w: offer.w, h: offer.h });
    commitChange(`${offer.name} resized to fit stock.`);
  },

  rmstock(scene, piece, button) {
    app.project.stock.splice(+button.dataset.i, 1);
    commitKeepingApproval();
  },

  drivers() {
    byId('drivers').innerHTML = costDrivers();
  },

  // Tab-separated, without quotes, so it pastes into a spreadsheet's cells.
  async copycsv() {
    const message = byId('msg');
    try {
      await navigator.clipboard.writeText(buildListCsv().replace(/","/g, '"\t"').replace(/"/g, ''));
      message.textContent = 'Copied. Paste it into a spreadsheet.';
    } catch {
      message.textContent = 'The browser blocked copying.';
    }
  },

  // With a byte order mark, so spreadsheets read the arrows and accents correctly.
  shiftcsv() {
    saveOrDownload(
      fileName('csv', 'shift plot'),
      '\ufeff' + shiftCsv(app.project.scenes),
      'text/csv',
    );
  },

  tapeout() {
    const csv = '\ufeff' + tapeOutCsv(app.project.scenes, app.project.stage);
    saveOrDownload(fileName('csv', 'tape-out'), csv, 'text/csv');
  },

  pack(scene) {
    saveOrDownload(fileName('zip'), productionPackage(scene, exportContext()));
  },

  planpdf() {
    printPdf('plans', 'Ground plans');
  },

  sheetpdf() {
    printPdf('sheets', 'Build sheets');
  },

  // ----- project files and the AI key -----

  save() {
    if (platform.desktop) return saveDesk(false);
    saveOrDownload(fileName('json'), JSON.stringify(app.project, null, 1), 'application/json');
  },

  // The key goes to the desktop app's main process, which encrypts it. The page never sees it
  // again.
  async savekey() {
    const key = byId('aikey').value.trim();
    if (!key) return;
    try {
      await platform.desktop.keys.set(app.aiProvider, key);
      app.aiKeySaved = true;
      app.scriptStatus = '';
    } catch {
      app.scriptStatus = 'The key could not be stored securely on this computer.';
    }
    draw();
  },

  async dropkey() {
    try {
      await platform.desktop.keys.clear(app.aiProvider);
      app.aiKeySaved = false;
      app.scriptStatus = '';
    } catch {
      app.scriptStatus = 'The key could not be removed. Try again.';
    }
    draw();
  },
};

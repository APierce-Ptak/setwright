// The Set tab: the pieces on stage, the set check, the selected piece's editor (script link, paint,
// size, position), adding pieces, and the stage size.
import { TYPES } from '../engine/parts.js';
import { esc, feetAndInches } from '../engine/units.js';
import { typeOptions } from './dom.js';
import { when, each, flag, options } from './html.js';
import {
  app,
  currentScene,
  isLinkBroken,
  sceneChecks,
  scriptLineOf,
  selectedPiece,
} from './state.js';

// Period paint palettes offered as color chips.
const PALETTES = {
  Victorian: ['#46624f', '#7c2531', '#2f3b5c', '#c9a24a', '#e2d8c0', '#6e4526'],
  '1920s–30s': ['#1f4a4a', '#d7b46a', '#b9c7b5', '#2a2a2e', '#e9dcc6', '#9b4a3c'],
  '1940s–50s': ['#9cc3b5', '#e7b8a8', '#f0e3b0', '#5f7f95', '#a33b32', '#f4efe4'],
  '1970s': ['#b5651d', '#8a8b3c', '#d9a441', '#6b4a35', '#efe2c4', '#a34a28'],
  Modern: ['#f4f4f2', '#c9cbc9', '#6d7376', '#2c2e30', '#7a9183', '#b8a48c'],
};
// Pieces drawn as a wall, which have no depth to set. (The pattern is kept exactly as it was.)
const WALL_LIKE = /flat|door|window|arch$/;
// Pieces that can have paneling or upholstery.
const HAS_DETAIL = /flat|door|window|bench|arch$/;

export function setPanel() {
  const scene = currentScene();
  const piece = selectedPiece();
  return (
    (piece
      ? pieceEditor(scene, piece)
      : `<h2>Pieces on stage</h2>
        <p class="s">Select a piece here or in the 3D view. Drag a selected piece to move it.</p>
        ${checkList(scene)}`) +
    `<button data-a="findpieces">Find set pieces in the script</button>
    <label>Add a piece<select id="addp"><option value="">Choose what to add</option>${each(
      Object.entries(TYPES),
      ([type, [label]]) => `<option value="${type}">${label}</option>`,
    )}</select></label>
    <div class="list">${each(scene.pieces, pieceRow)}</div>
    ${stageSize()}`
  );
}

// A piece in the list, with its paint color and how it links to the script.
function pieceRow(piece) {
  const broken = isLinkBroken(piece);
  const link = broken
    ? 'Check script'
    : piece.word
      ? 'Script'
      : piece.line
        ? 'Suggested'
        : 'No link';
  return `<button data-find="${piece.id}" aria-current="${piece.id === app.selectedPieceId}">
    <span class="sw" style="background:${piece.c1}"></span><span>${esc(piece.name)}</span>
    <small class="${broken ? 'warn' : ''}">${link}</small></button>`;
}

function pieceEditor(scene, piece) {
  const sizeField = (key, label) =>
    `<label>${label}<input id="f-${key}" data-p="${key}" ` +
    `value="${esc(feetAndInches(piece[key]))}"></label>`;
  const shownTurn = piece.rot > 180 ? piece.rot - 360 : piece.rot;
  return `<div class="row"><h2>${esc(piece.name)}</h2>
    <button class="x" data-a="none">Done</button></div>
  ${pieceIssues(piece)}
  ${scriptLinkBox(piece)}
  <label>Change this piece to<select id="chg">${typeOptions(piece.type)}</select></label>
  ${scriptLinkFields(scene, piece)}
  ${paintControls(piece)}
  <div class="g3">${sizeField('w', 'Width')}${sizeField('h', 'Height')}${when(
    !WALL_LIKE.test(piece.type),
    sizeField('d', 'Depth'),
  )}</div>
  <div class="g3">${sizeField('x', 'From center')}${sizeField('z', 'To audience')}${sizeField(
    'y',
    'Off floor',
  )}</div>
  <label>Turn <span id="rv">${Math.round(piece.rot)}°</span><input type="range" id="rot"
    data-p="rot" min="-180" max="180" step="5" value="${shownTurn}"></label>
  ${when(HAS_DETAIL.test(piece.type), detailCheckbox(piece))}
  <label class="ck"><input type="checkbox" id="own" data-p="owned"${flag(
    'checked',
    piece.owned,
  )}>Already in stock, leave off the build list</label>
  <div class="row"><button data-a="copy">Duplicate</button>
    <button data-a="del">Remove</button></div>`;
}

// The set checker's findings about this piece.
function pieceIssues(piece) {
  return each(
    sceneChecks().filter(check => check.ids.includes(piece.id)),
    check =>
      `<p class="why"><b class="${check.fix ? 'warn' : ''}">${check.fix ? 'Fix' : 'Check'}:</b>
        ${esc(check.text)}</p>`,
  );
}

// The script line this piece comes from, why it was drafted, and whether the script still agrees.
function scriptLinkBox(piece) {
  const line = scriptLineOf(piece);
  const broken = isLinkBroken(piece);
  return `<div class="why">${
    line
      ? `<b>${piece.word ? 'In the script' : 'Suggested from'}:</b> “${esc(line.t)}”`
      : '<b>Not linked to the script yet.</b>'
  }${when(piece.why, `<br>${esc(piece.why)}`)}${when(
    broken,
    `<br><b class="warn">The script still says “${esc(piece.word)}”.</b>`,
  )}
    <div class="row" style="margin-top:8px">${when(
      line,
      '<button data-a="goline">Go to line</button>',
    )}${when(broken, '<button class="go" data-a="fix">Update script</button>')}</div></div>`;
}

// Choosing the script line and word by hand.
function scriptLinkFields(scene, piece) {
  const lines = scene.text.map(line => [line.id, line.t.slice(0, 90)]);
  return `<details><summary>Script link</summary>
    <label>Line<select id="lk"><option value="0">None</option>${options(lines, piece.line)}</select>
    </label>
    <label>Word for this piece in that line<input id="lw" value="${esc(piece.word)}"></label>
  </details>`;
}

function paintControls(piece) {
  const mainLabel =
    piece.type === 'platform' || piece.type === 'steps' ? 'Top paint' : 'Main paint';
  const trimLabel = piece.type === 'chair' || piece.type === 'bench' ? 'Seat color' : 'Trim paint';
  return `<div class="row">
    <label>${mainLabel}<input type="color" id="c1" data-p="c1" value="${piece.c1}"></label>
    <label>${trimLabel}<input type="color" id="c2" data-p="c2" value="${piece.c2}"></label></div>
  <div class="row"><label>Main code<input id="h1" data-p="c1" value="${piece.c1}"></label>
    <label>Trim code<input id="h2" data-p="c2" value="${piece.c2}"></label></div>
  <label>Period palette<select id="pal">${options(Object.keys(PALETTES), app.paletteName)}</select>
  </label>
  <div class="chips">${each(
    PALETTES[app.paletteName],
    color =>
      `<button style="background:${color}" data-c="${color}" aria-label="Use ${color} as main paint"
        title="${color}"></button>`,
  )}</div>
  <button data-a="same">Paint all ${esc(TYPES[piece.type][0].toLowerCase())} pieces to
    match</button>`;
}

function detailCheckbox(piece) {
  return `<label class="ck"><input type="checkbox" id="det" data-p="detail"${flag(
    'checked',
    piece.detail === 'wainscot',
  )}>${piece.type === 'bench' ? 'Upholstered' : 'Wood paneling and cornice'}</label>`;
}

function stageSize() {
  const [width, depth] = app.project.stage;
  return `<h3>Stage size</h3><div class="row">
    <label>Width<input id="sw" data-st="0" value="${esc(feetAndInches(width))}"></label>
    <label>Depth<input id="sd" data-st="1" value="${esc(feetAndInches(depth))}"></label></div>`;
}

// The set check for the scene: each problem selects the piece it is about.
function checkList(scene) {
  const checks = sceneChecks(scene);
  if (!checks.length)
    return `<p class="why"><b>Set check:</b> nothing overlaps, every entrance is clear, everything
      fits on the stage, the audience can see the entrances and the pieces the script names, and
      every piece links to the script.</p>`;
  return `<h3>Set check: ${checks.length} to look at</h3><div class="list">${each(
    checks,
    check =>
      `<button data-find="${check.ids[0]}"><span class="${check.fix ? 'warn' : ''}">${
        check.fix ? 'Fix' : 'Check'
      }</span><span>${esc(check.text)}</span></button>`,
  )}</div>
  <p class="s">Sightlines are a guide: twenty seats across a raked house, eye height fixed, no
    balcony and no heads in front. The tool does not check structural strength.</p>`;
}

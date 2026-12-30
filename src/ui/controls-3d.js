// Mouse, touch and keys in the 3D view: orbit, pan, zoom, select and drag pieces, the camera
// preset and option buttons, and the screenshot button.
import { clamp } from '../engine/units.js';
import { scrollPanelToTop, byId } from './dom.js';
import { saveOrDownload, fileName } from './files.js';
import { app, selectedPiece, draw, commitChange } from './state.js';
import {
  cameraBasis,
  fieldOfView,
  canvas,
  requestRender,
  pick,
  pointerOnPlane,
  pointerRay,
  scene3d,
  gl,
  renderNow,
} from './view-3d.js';

const SNAP = 3; // inches: dragged and nudged pieces land on a 3 in grid
const CLICK_SLOP = 5; // pixels a pointer may move and still count as a click
const ELEVATION_LIMITS = [-2, 90]; // degrees: from just below level to straight down
const DISTANCE_LIMITS = [50, 1200]; // inches
const PAN_LIMIT = 500; // inches the camera's target may move from center
// Camera presets: [azimuth, elevation, distance] for a 30 x 20 ft stage; scaled to the stage.
const VIEW_PRESETS = {
  house: [0, 6, 470],
  three: [22, 13, 430],
  plan: [0, 90, 520],
  side: [90, 8, 470],
  back: [200, 16, 470],
};

// Pointers down on the view, by id: their last position. Two at once is a pinch.
const activePointers = new Map();
let drag = null; // while dragging a piece: the height it moves at, and the grab offset
let moved = 0; // pixels the pointer has moved since it went down
let pinchSpan = 0; // distance between two fingers at the last move
let pressedHit = null; // what was under the pointer when it went down

// ---------- camera ----------

// Slide the camera sideways and up or down by a distance in screen pixels.
function pan(dx, dy) {
  const { b: axes } = cameraBasis();
  const inchesPerPixel = (app.camera.dist * 2 * Math.tan(fieldOfView() / 2)) / canvas.clientHeight;
  app.camera.t = app.camera.t.map((v, i) =>
    clamp(
      v - axes.x[i] * dx * inchesPerPixel + axes.y[i] * dy * inchesPerPixel,
      -PAN_LIMIT,
      PAN_LIMIT,
    ),
  );
  requestRender();
}

// Move the camera nearer (factor below 1) or farther.
function zoom(factor) {
  app.camera.dist = clamp(app.camera.dist * factor, ...DISTANCE_LIMITS);
  requestRender();
}

function orbit(degreesAround, degreesUp) {
  app.camera.az += degreesAround;
  app.camera.el = clamp(app.camera.el + degreesUp, ...ELEVATION_LIMITS);
  requestRender();
}

// Snap a piece's position to the grid and keep its center on the stage.
function placePiece(piece, x, z) {
  const [width, depth] = app.project.stage;
  piece.x = clamp(x, -width / 2, width / 2);
  piece.z = clamp(z, -depth / 2, depth / 2);
}
const snap = inches => Math.round(inches / SNAP) * SNAP;

// ---------- pointer ----------

// Pressing on the selected piece starts a drag (unless Shift is held or the view is edge-on to
// the floor); pressing elsewhere will orbit or pan as it moves.
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, [e.clientX, e.clientY]);
  canvas.focus({ preventScroll: true });
  if (activePointers.size > 1) {
    drag = null;
    pinchSpan = 0;
    moved = 99; // a second finger means this is not a click
    return;
  }
  moved = 0;
  const hit = pick(e);
  pressedHit = hit;
  const piece = selectedPiece();
  if (hit && piece && hit.id === app.selectedPieceId && !e.shiftKey && e.button === 0) {
    const grabbed = pointerOnPlane(e, hit.y);
    if (grabbed && Math.abs(pointerRay(e).d[1]) > 0.03)
      drag = { y: hit.y, dx: piece.x - grabbed[0], dz: piece.z - grabbed[1] };
  }
});

canvas.addEventListener('pointermove', e => {
  const last = activePointers.get(e.pointerId);
  if (!last) {
    // Hovering: show the move cursor over the selected piece.
    const hit = pick(e);
    canvas.classList.toggle('mv', !!hit && hit.id === app.selectedPieceId);
    return;
  }
  const dx = e.clientX - last[0];
  const dy = e.clientY - last[1];
  if (activePointers.size === 2) return pinchAndPan(e, dx, dy);
  moved += Math.abs(dx) + Math.abs(dy);
  activePointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (moved < CLICK_SLOP) return;
  if (drag) dragPiece(e);
  else if (e.shiftKey || e.buttons & 6)
    pan(dx, dy); // Shift, or the right or middle button
  else orbit(-dx * 0.35, dy * 0.3);
});

// Two fingers: spreading zooms in, moving together pans.
function pinchAndPan(e, dx, dy) {
  const other = [...activePointers].find(([id]) => id !== e.pointerId)[1];
  const span = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
  if (pinchSpan) zoom(pinchSpan / span);
  pinchSpan = span;
  pan(dx / 2, dy / 2);
  activePointers.set(e.pointerId, [e.clientX, e.clientY]);
}

function dragPiece(e) {
  const onFloor = pointerOnPlane(e, drag.y);
  const piece = selectedPiece();
  if (!onFloor || !piece) return;
  placePiece(piece, snap(onFloor[0] + drag.dx), snap(onFloor[1] + drag.dz));
  scene3d();
}

// A click selects what was under the pointer (or nothing). A finished drag is saved for undo.
function onPointerUp(e) {
  if (!activePointers.delete(e.pointerId)) return;
  pinchSpan = 0;
  if (moved < CLICK_SLOP && e.type === 'pointerup') {
    app.selectedPieceId = pressedHit?.id || 0;
    app.tab = 'set';
    draw();
    scrollPanelToTop();
  } else if (drag && moved >= CLICK_SLOP) commitChange();
  drag = null;
}
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerUp);
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0014));
  },
  { passive: false },
);

// ---------- keys ----------

// Arrow keys nudge the selected piece one grid step, or turn the camera if nothing is selected.
// + and - zoom.
canvas.addEventListener('keydown', e => {
  const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
    e.key
  ];
  const piece = selectedPiece();
  if (arrow) {
    e.preventDefault();
    if (piece) {
      placePiece(piece, piece.x + arrow[0] * SNAP, piece.z + arrow[1] * SNAP);
      commitChange();
    } else orbit(arrow[0] * 6, -arrow[1] * 4);
  } else if (e.key === '+' || e.key === '=') zoom(0.85);
  else if (e.key === '-') zoom(1.18);
});

// ---------- buttons over the view ----------

byId('views').onclick = e => {
  const button = e.target.closest('button');
  if (!button) return;
  const preset = button.dataset.v;
  if (Object.hasOwn(VIEW_PRESETS, preset)) {
    [app.camera.az, app.camera.el, app.camera.dist] = VIEW_PRESETS[preset];
    app.camera.dist *= Math.max(app.project.stage[0] / 360, app.project.stage[1] / 240);
    app.camera.t = app.camera.el === 90 ? [0, 0, 0] : [0, 48, -22];
    requestRender();
  } else if (button.dataset.z) zoom(+button.dataset.z);
  else if (Object.hasOwn(app.viewOptions, button.id)) {
    app.viewOptions[button.id] = !app.viewOptions[button.id];
    button.setAttribute('aria-pressed', app.viewOptions[button.id]);
    scene3d();
  }
};

// Save the view as a picture, without the selection tint.
byId('shot').onclick = () => {
  if (!gl) return;
  const selected = app.selectedPieceId;
  app.selectedPieceId = 0;
  scene3d();
  renderNow();
  canvas.toBlob(png => {
    app.selectedPieceId = selected;
    scene3d();
    saveOrDownload(fileName('png'), png);
  }, 'image/png');
};

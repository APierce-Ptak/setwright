// Mouse, touch and keys in the 3D view: orbit, pan, zoom, select and drag pieces, view presets and
// the screenshot button.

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

const activePointers = new Map();
let drag = null,
  moved = 0,
  pinch = 0,
  pressedHit = null;
const pan = (dx, dy) => {
  const { b } = cameraBasis(),
    k = (app.camera.dist * 2 * Math.tan(fieldOfView() / 2)) / canvas.clientHeight;
  app.camera.t = app.camera.t.map((v, i) =>
    clamp(v - b.x[i] * dx * k + b.y[i] * dy * k, -500, 500),
  );
  requestRender();
};
const zoom = f => {
  app.camera.dist = clamp(app.camera.dist * f, 50, 1200);
  requestRender();
};
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, [e.clientX, e.clientY]);
  canvas.focus({ preventScroll: true });
  if (activePointers.size > 1) {
    drag = null;
    pinch = 0;
    moved = 99;
    return;
  }
  moved = 0;
  const h = pick(e);
  pressedHit = h;
  const p = selectedPiece();
  if (h && p && h.id === app.selectedPieceId && !e.shiftKey && e.button === 0) {
    let q = pointerOnPlane(e, h.y);
    if (q && Math.abs(pointerRay(e).d[1]) > 0.03) drag = { y: h.y, dx: p.x - q[0], dz: p.z - q[1] };
  }
});
canvas.addEventListener('pointermove', e => {
  const l = activePointers.get(e.pointerId);
  if (!l) {
    const h = pick(e);
    canvas.classList.toggle('mv', !!h && h.id === app.selectedPieceId);
    return;
  }
  const dx = e.clientX - l[0],
    dy = e.clientY - l[1];
  if (activePointers.size === 2) {
    const o = [...activePointers].find(([k]) => k !== e.pointerId)[1],
      n = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
    if (pinch) zoom(pinch / n);
    pinch = n;
    pan(dx / 2, dy / 2);
    activePointers.set(e.pointerId, [e.clientX, e.clientY]);
    return;
  }
  moved += Math.abs(dx) + Math.abs(dy);
  activePointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (moved < 5) return;
  if (drag) {
    const q = pointerOnPlane(e, drag.y),
      p = selectedPiece();
    if (q && p) {
      p.x = clamp(
        Math.round((q[0] + drag.dx) / 3) * 3,
        -app.project.stage[0] / 2,
        app.project.stage[0] / 2,
      );
      p.z = clamp(
        Math.round((q[1] + drag.dz) / 3) * 3,
        -app.project.stage[1] / 2,
        app.project.stage[1] / 2,
      );
      scene3d();
    }
  } else if (e.shiftKey || e.buttons & 6) pan(dx, dy);
  else {
    app.camera.az -= dx * 0.35;
    app.camera.el = clamp(app.camera.el + dy * 0.3, -2, 90);
    requestRender();
  }
});
const onPointerUp = e => {
  if (!activePointers.delete(e.pointerId)) return;
  pinch = 0;
  if (moved < 5 && e.type === 'pointerup') {
    app.selectedPieceId = pressedHit?.id || 0;
    app.tab = 'set';
    draw();
    scrollPanelToTop();
  } else if (drag && moved >= 5) commitChange();
  drag = null;
};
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
canvas.addEventListener('keydown', e => {
  const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key],
    p = selectedPiece();
  if (k) {
    e.preventDefault();
    if (p) {
      p.x = clamp(p.x + k[0] * 3, -app.project.stage[0] / 2, app.project.stage[0] / 2);
      p.z = clamp(p.z + k[1] * 3, -app.project.stage[1] / 2, app.project.stage[1] / 2);
      commitChange();
    } else {
      app.camera.az += k[0] * 6;
      app.camera.el = clamp(app.camera.el - k[1] * 4, -2, 90);
      requestRender();
    }
  } else if (e.key === '+' || e.key === '=') zoom(0.85);
  else if (e.key === '-') zoom(1.18);
});
const VIEW_PRESETS = {
  house: [0, 6, 470],
  three: [22, 13, 430],
  plan: [0, 90, 520],
  side: [90, 8, 470],
  back: [200, 16, 470],
};
byId('views').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const v = VIEW_PRESETS[b.dataset.v];
  if (v) {
    [app.camera.az, app.camera.el, app.camera.dist] = v;
    app.camera.dist *= Math.max(app.project.stage[0] / 360, app.project.stage[1] / 240);
    app.camera.t = v[1] === 90 ? [0, 0, 0] : [0, 48, -22];
    requestRender();
  } else if (b.dataset.z) zoom(+b.dataset.z);
  else if (b.id in app.viewOptions) {
    app.viewOptions[b.id] = !app.viewOptions[b.id];
    b.setAttribute('aria-pressed', app.viewOptions[b.id]);
    scene3d();
  }
};
byId('shot').onclick = () => {
  if (!gl) return;
  const k = app.selectedPieceId;
  app.selectedPieceId = 0;
  scene3d();
  renderNow();
  canvas.toBlob(b => {
    app.selectedPieceId = k;
    scene3d();
    saveOrDownload(fileName('png'), b);
  }, 'image/png');
};

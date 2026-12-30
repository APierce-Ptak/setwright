// The side panel: which tabs there are, and drawScreen(), which redraws the panel, the scene list
// and the 3D view from the app state. Each tab's HTML is in its own file.
import { esc } from '../engine/units.js';
import { buildPanel } from './build-panel.js';
import { byId } from './dom.js';
import { each } from './html.js';
import { lightsPanel } from './lights-panel.js';
import { propsPanel } from './props-tab.js';
import { scorePanel } from './score-panel.js';
import { scriptPanel } from './script-panel.js';
import { setPanel } from './set-panel.js';
import { app } from './state.js';
import { scene3d } from './view-3d.js';

// Tab name (as in the nav buttons' data-t) to the function that draws it.
export const PANELS = {
  props: propsPanel,
  script: scriptPanel,
  set: setPanel,
  light: lightsPanel,
  score: scorePanel,
  build: buildPanel,
};

export function drawScreen() {
  byId('scene').innerHTML = each(
    app.project.scenes,
    (scene, i) =>
      `<option value="${i}" ${i === app.sceneIndex ? 'selected' : ''}>${esc(scene.title)}</option>`,
  );
  document
    .querySelectorAll('[data-t]')
    .forEach(tab => tab.setAttribute('aria-selected', tab.dataset.t === app.tab));
  byId('undo').disabled = app.historyIndex < 1;
  byId('redo').disabled = app.historyIndex >= app.history.length - 1;

  // Redrawing replaces the panel's HTML; keep its scroll position and the focused field.
  const panel = byId('panel');
  const scrolled = panel.scrollTop;
  const focusedId = document.activeElement?.id;
  const message = app.message
    ? `<div class="why row" role="status"><span>${esc(app.message)}</span>
        <button class="x" data-a="undo">Undo</button></div>`
    : '';
  panel.innerHTML = message + PANELS[app.tab]();
  panel.scrollTop = scrolled;
  if (focusedId && panel.contains(byId(focusedId))) byId(focusedId).focus({ preventScroll: true });
  scene3d();
}

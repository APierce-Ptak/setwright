// The Lights tab: a starting look, the room glow, the scene's lights, and the selected light's
// color, brightness, beam, position and aim.
import { LIGHTING_MOODS } from '../engine/sample.js';
import { esc, feetAndInches } from '../engine/units.js';
import { each, flag, options, percent } from './html.js';
import { app, currentScene } from './state.js';

// Gel colors offered as chips.
const GELS = [
  ['Warm white', '#ffe6c2'],
  ['Straw', '#ffd08a'],
  ['Amber', '#ffa040'],
  ['Rose', '#ff9fb0'],
  ['Red', '#ff3b30'],
  ['Steel blue', '#a9c4ff'],
  ['Deep blue', '#4a6bff'],
  ['Green', '#5fd38a'],
];
const MAX_LIGHTS = 6; // one shadow map each in the 3D view

export function lightsPanel() {
  const scene = currentScene();
  app.lightIndex = Math.min(app.lightIndex, scene.l.length - 1);
  const light = scene.l[app.lightIndex];
  const slider = (key, label, min, max, step, format) =>
    `<label>${label} <span>${format(light[key])}</span><input type="range" id="l-${key}"
      data-l="${key}" min="${min}" max="${max}" step="${step}" value="${light[key]}"></label>`;
  return `<h2>Lights</h2>
  <label>Start from a look<select id="mood"><option value="">Choose a look</option>${options(
    Object.keys(LIGHTING_MOODS),
  )}</select></label>
  <label>Room glow <span>${percent(scene.amb)}</span><input type="range" id="amb" min="0" max="1"
    step=".02" value="${scene.amb}"></label>
  <div class="list">${each(scene.l, lightRow)}</div>
  <div class="row"><button data-a="addl"${flag('disabled', scene.l.length >= MAX_LIGHTS)}>Add
    light</button><button data-a="dell"${flag('disabled', scene.l.length < 2)}>Remove
    light</button></div>
  <h3>${esc(light.n)}</h3><div class="row">
    <label class="ck"><input type="checkbox" id="lon" data-l="on"${flag('checked', light.on)}
      >On</label><label>Color<input type="color" id="lc" data-l="c" value="${light.c}"></label>
  </div>
  <div class="chips">${each(
    GELS,
    ([name, color]) =>
      `<button style="background:${color}" data-g="${color}" aria-label="${name}"
        title="${name}"></button>`,
  )}</div>
  ${slider('i', 'Brightness', 0, 2, 0.05, percent)}
  ${slider('b', 'Beam angle', 10, 90, 1, degrees => degrees + '°')}
  <h3>Where it hangs</h3>${slider('x', 'Left to right', -300, 300, 6, feetAndInches)}${slider(
    'y',
    'Height',
    24,
    320,
    6,
    feetAndInches,
  )}${slider('z', 'Back to audience', -300, 300, 6, feetAndInches)}
  <h3>Where it points</h3>${slider('tx', 'Left to right', -200, 200, 6, feetAndInches)}${slider(
    'tz',
    'Back to audience',
    -160,
    160,
    6,
    feetAndInches,
  )}`;
}

function lightRow(light, index) {
  return `<button data-li="${index}" aria-current="${index === app.lightIndex}">
    <span class="sw" style="background:${light.c}"></span><span>${esc(light.n)}</span>
    <small>${light.on ? percent(light.i) : 'Off'}</small></button>`;
}

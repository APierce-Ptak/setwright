// The Script tab's "Try a demo": Macbeth, shipped with the app, so someone new can watch a set
// come alive without finding a script. A scene or the whole play goes into the script box and is
// read at once when the app can read scripts; the set drafted without AI opens as a project.
// Buttons use data-da (demo action).
import { byId, showDialog } from './dom.js';
import { openText } from './files.js';
import { canReadScripts, readScript } from './reading.js';
import { flag, when } from './html.js';
import { app, draw, platform } from './state.js';

const SCRIPT_FILE = 'demos/macbeth-script.json';
const PROJECT_FILE = 'demos/macbeth.setwright.json';
const BANQUET = 'Act 3, scene 4';

// Open while the script box is empty, so someone new sees it straight away. The whole play is
// offered in the desktop app only: in a browser a read holds about 25 pages.
export function demoPicker() {
  return `<details${flag('open', !app.project.draft.trim())}><summary>Try a demo: Macbeth</summary>
    <p class="s">Shakespeare's Macbeth, ready to go. Reading with Claude drafts a set for each
      scene. ${
        platform.desktop
          ? 'The banquet scene is quick; the whole play takes several minutes and costs more.'
          : 'The banquet scene takes about a minute.'
      }</p>
    <div class="row"><button data-da="banquet">The banquet scene</button>${when(
      platform.desktop,
      '<button data-da="play">The whole play</button>',
    )}</div>
    <button data-da="drafted">Open it already drafted, without AI (free)</button>
  </details>`;
}

// The demo script as { name, text, scenes: [{ title, text }] }.
async function loadScript() {
  const response = await fetch(SCRIPT_FILE);
  if (!response.ok) throw Error('demo missing');
  return response.json();
}

// Put the script in the box, and read it now if the app can.
async function readDemo(pickText) {
  try {
    app.project.draft = pickText(await loadScript());
  } catch {
    app.message = 'The demo could not be opened. Reinstall Setwright to restore it.';
    return draw();
  }
  app.scriptStatus = '';
  if (canReadScripts()) return readScript();
  app.message = 'Macbeth is in the script box. Sign in with Claude below, then press Draft sets.';
  draw();
  byId('draft')?.scrollIntoView({ block: 'center' });
}

const DEMO_ACTIONS = {
  banquet: () => readDemo(play => play.scenes.find(scene => scene.title.startsWith(BANQUET)).text),
  play: () => readDemo(play => play.text),

  // The drafted project replaces the set that is open, so ask first.
  async drafted() {
    const answer = await showDialog(
      'Open the Macbeth demo?',
      '<p>It replaces the set you have open. Save your work first if you want to keep it.</p>',
      [
        ['open', 'Open Macbeth'],
        ['cancel', 'Cancel'],
      ],
    );
    if (answer !== 'open') return draw();
    try {
      const response = await fetch(PROJECT_FILE);
      if (!response.ok) throw Error('demo missing');
      await openText('macbeth.setwright.json', await response.text());
    } catch {
      app.message = 'The demo could not be opened. Reinstall Setwright to restore it.';
      draw();
    }
  },
};

byId('panel').addEventListener('click', e => {
  const name = e.target.closest('button')?.dataset.da;
  // Own keys only, so a name like toString can never reach a built-in.
  if (Object.hasOwn(DEMO_ACTIONS, name)) DEMO_ACTIONS[name]();
});

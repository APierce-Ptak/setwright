// The Props tab: hand props, each linked to the script line that calls for it. Props are never
// built, so they stay off the cut list. The tab's buttons use data-pa (prop action), its fields
// data-pp (prop property), and a prop in any list data-prop (its id).
import { hasWord, wordPattern, capitalize, findWord } from '../engine/link.js';
import { propBroken, findProps, propsCsv, propWords, PROP_WORDS } from '../engine/props.js';
import { breakdownCsv } from '../engine/breakdown.js';
import { propsTrackingCsv } from '../engine/props-tracking.js';
import { pieceIds } from '../engine/sample.js';
import { esc } from '../engine/units.js';
import { byId, scrollPanelToTop, showDialog } from './dom.js';
import { fileName, printPdf, saveOrDownload } from './files.js';
import { when, each, flag, options } from './html.js';
import { fixArticle } from './script-links.js';
import {
  currentScene,
  sceneProps,
  selectedProp,
  app,
  draw,
  commitKeepingApproval,
  platform,
} from './state.js';

// Longest text kept for each field a person types.
const MAX_LENGTH = { notes: 300, preset: 120 };
const MAX_LENGTH_OTHER = 60;
const MAX_LINE_LENGTH = 800;

// ---------- the tab ----------

export function propsPanel() {
  const scene = currentScene();
  const props = sceneProps(scene);
  const prop = selectedProp();
  return `${prop ? propEditor(scene, prop) : propsIntro()}
  <div class="row"><button data-pa="find">Find props in the script</button>
    <button data-pa="add">Add a prop</button></div>
  <div class="list">${each(props, prop => propRow(scene, prop))}</div>${when(
    !props.length,
    '<p class="s">No props in this scene yet.</p>',
  )}
  <h3>Props list</h3><p class="s">Every scene: each prop, who uses it, its script line and where it
    starts.</p><button data-pa="csv">Save props list for a spreadsheet</button>
  <h3>Scene breakdown</h3><p class="s">Every scene: its lines, who is in it, its set pieces and
    props.</p><button data-pa="breakdown">Save scene breakdown for a spreadsheet</button>
  <h3>Props tracking</h3><p class="s">Each prop from scene to scene: new or carried over, where it
    starts, and when to strike or reset it.</p>
  <button data-pa="tracking">Save props tracking for a spreadsheet</button>${when(
    platform.desktop,
    `<h3>Props tables</h3><p class="s">A sheet for each backstage table, stage left and stage
    right, read from each prop's preset (SL, SR), with props preset on stage and props not placed
    yet.</p><button data-pa="propstable">Save props tables (PDF, 11 × 17)</button>`,
  )}`;
}

function propsIntro() {
  return `<h2>Props</h2><p class="s">Things the actors carry or use, each linked to the line that
    calls for it. In the script they have a dotted underline.</p>`;
}

function propRow(scene, prop) {
  const status = propBroken(prop, scene.text)
    ? '<small class="warn">Check script</small>'
    : `<small>${prop.word ? 'Script' : 'Suggested'}</small>`;
  return `<button data-prop="${prop.id}" aria-current="${prop.id === app.selectedPropId}">
    <span>${esc(prop.name)}</span><small>${esc(prop.who)}</small>${status}</button>`;
}

function propEditor(scene, prop) {
  const field = (key, label, placeholder = '') =>
    `<label>${label}<input data-pp="${key}" value="${esc(prop[key])}"
      placeholder="${esc(placeholder)}"></label>`;
  const lines = scene.text.map(line => [line.id, line.t.slice(0, 90)]);
  return `<div class="row"><h2>${esc(prop.name)}</h2>
    <button class="x" data-pa="done">Done</button></div>
  ${propScriptLink(scene, prop)}
  ${field('name', 'Name')}${field('who', 'Used by', 'Character')}${field(
    'preset',
    'Starts at',
    'On the writing desk, stage left',
  )}
  <label>Notes<textarea data-pp="notes" rows="3">${esc(prop.notes)}</textarea></label>
  <label class="ck"><input type="checkbox" data-pp="owned"${flag('checked', prop.owned)}
    >Already in stock</label>
  <details><summary>Script link</summary>
    <label>Line<select data-pp="line"><option value="0">None</option>${options(lines, prop.line)}
    </select></label>${field('word', 'Word for this prop in that line')}</details>
  <div class="row"><button data-pa="del">Remove prop</button></div>`;
}

// Where the prop comes from in the script, other lines that name it, and whether the script
// still says its word.
function propScriptLink(scene, prop) {
  const line = scene.text.find(l => l.id === prop.line);
  const also = prop.also ?? [];
  return `<div class="why">${
    line
      ? `<b>${prop.word ? 'In the script' : 'Suggested from'}:</b> “${esc(line.t)}”`
      : '<b>Not linked to the script yet.</b>'
  }${when(also.length, `<br>Also in line${also.length > 1 ? 's' : ''} ${also.join(', ')}.`)}${when(
    prop.why,
    `<br>${esc(prop.why)}`,
  )}${when(
    propBroken(prop, scene.text),
    `<br><b class="warn">The script no longer says “${esc(prop.word)}”.</b>`,
  )}
    ${when(
      line,
      `<div class="row" style="margin-top:8px"><button data-pa="goline">Go to line</button>
      </div>`,
    )}</div>`;
}

// ---------- buttons ----------

byId('panel').addEventListener('click', async e => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.prop) return selectProp(+button.dataset.prop);
  const name = button.dataset.pa;
  // Own keys only, so a name like toString can never reach a built-in.
  if (Object.hasOwn(PROP_ACTIONS, name)) await PROP_ACTIONS[name](currentScene(), selectedProp());
});

function selectProp(id) {
  app.selectedPropId = id;
  app.tab = 'props';
  draw();
  scrollPanelToTop();
}

const PROP_ACTIONS = {
  done() {
    app.selectedPropId = 0;
    draw();
    scrollPanelToTop();
  },

  goline(scene, prop) {
    app.tab = 'script';
    app.editingLineId = 0;
    draw();
    byId('L' + prop.line)?.scrollIntoView({ block: 'center' });
  },

  // Props the offline word list finds in the scene's script, skipping ones already listed.
  find(scene) {
    const found = findProps(scene.text, sceneProps(scene));
    for (const prop of found) {
      prop.id = pieceIds.next++;
      sceneProps(scene).push(prop);
    }
    commitKeepingApproval(
      found.length
        ? `Found ${found.length} prop${found.length > 1 ? 's' : ''} in the script.`
        : 'No new props found in this scene’s script.',
    );
  },

  add(scene) {
    const prop = {
      id: pieceIds.next++,
      name: 'New prop',
      line: 0,
      word: '',
      also: [],
      who: '',
      preset: '',
      notes: '',
      owned: false,
      src: 'idea',
      why: '',
      off: false,
    };
    sceneProps(scene).push(prop);
    app.selectedPropId = prop.id;
    commitKeepingApproval();
    scrollPanelToTop();
  },

  // Removing a prop the script still names asks first. The script itself never changes here.
  async del(scene, prop) {
    const stillNamed = prop.word && scene.text.some(line => hasWord(line.t, prop.word));
    if (stillNamed) {
      const answer = await showDialog(
        'The script still mentions this',
        `<p>You're removing the prop <b>${esc(prop.name)}</b>, but the script says
          “${esc(prop.word)}”. The script will not change.</p>`,
        [
          ['del', 'Remove the prop'],
          ['cancel', 'Cancel'],
        ],
      );
      if (answer !== 'del') return draw();
    }
    scene.props = sceneProps(scene).filter(p => p !== prop);
    app.selectedPropId = 0;
    commitKeepingApproval();
  },

  breakdown() {
    const csv = '\ufeff' + breakdownCsv(app.project.scenes);
    saveOrDownload(fileName('csv', 'scene breakdown'), csv, 'text/csv');
  },

  tracking() {
    const csv = '\ufeff' + propsTrackingCsv(app.project.scenes);
    saveOrDownload(fileName('csv', 'props tracking'), csv, 'text/csv');
  },

  csv() {
    saveOrDownload(fileName('csv', 'props list'), propsCsv(app.project.scenes), 'text/csv');
  },

  // Desktop only: the main process cleans the project and draws the tables itself.
  propstable() {
    printPdf('propstable', 'Props tables');
  },
};

// ---------- fields ----------

byId('panel').addEventListener('change', async e => {
  const input = e.target;
  const key = input.dataset.pp;
  const prop = selectedProp();
  if (!key || !prop) return;
  const scene = currentScene();
  const value = input.type === 'checkbox' ? input.checked : input.value.trim();
  const line = scene.text.find(l => l.id === prop.line);
  if (key === 'line') return linkToLine(scene, prop, +value);
  if (key === 'word') return setScriptWord(prop, line, value);
  if (
    key === 'name' &&
    value &&
    prop.word &&
    !hasWord(value, prop.word) &&
    line &&
    hasWord(line.t, prop.word)
  )
    if ((await offerScriptRename(prop, line, value)) === 'cancel') return draw();
  const limit = MAX_LENGTH[key] ?? MAX_LENGTH_OTHER;
  prop[key] = key === 'owned' ? !!value : String(value).slice(0, limit);
  commitKeepingApproval();
});

// Link the prop to another line, and find its word there if the line names it.
function linkToLine(scene, prop, lineId) {
  prop.line = lineId;
  const line = scene.text.find(l => l.id === lineId);
  const name = prop.name.toLowerCase();
  prop.word = line ? propWords(line.t).find(w => PROP_WORDS[w.w] === name)?.w || '' : '';
  prop.off = false;
  prop.src = prop.word ? 'script' : 'idea';
  commitKeepingApproval();
}

// Set the script word by hand. It must be in the linked line.
function setScriptWord(prop, line, word) {
  if (word && !hasWord(line?.t || '', word)) {
    app.message = `“${word}” is not in that line.`;
    return draw();
  }
  prop.word = word;
  prop.off = false;
  prop.src = word ? 'script' : 'idea';
  commitKeepingApproval();
}

// Renaming a prop away from its script word: offer to change the script too. Always asks first,
// and shows the new line, editable, before anything changes. Returns the person's choice.
async function offerScriptRename(prop, line, newName) {
  const word = newName.toLowerCase();
  const keepCase = (match, before, old) =>
    before + (old[0] === old[0].toUpperCase() ? capitalize(word) : word);
  const proposed = fixArticle(
    line.t.replace(new RegExp(wordPattern(prop.word).source, 'iu'), keepCase),
    word,
  );
  const choice = await showDialog(
    'Change the script too?',
    `<p>You renamed the prop to <b>${esc(newName)}</b>. The script says “${esc(prop.word)}”.</p>
    <label>Was: ${esc(line.t)}<textarea id="pln" rows="2">${esc(proposed)}</textarea></label>`,
    [
      ['both', 'Change prop and script'],
      ['prop', 'Change prop only'],
      ['cancel', 'Cancel'],
    ],
  );
  if (!choice || choice === 'cancel') return 'cancel';
  if (choice === 'both') {
    const edited = byId('pln').value.trim().slice(0, MAX_LINE_LENGTH);
    if (edited) {
      line.t = edited;
      prop.word = hasWord(edited, word) ? edited.substr(findWord(edited, word), word.length) : '';
      prop.src = prop.word ? 'script' : 'idea';
    }
  }
  return choice;
}

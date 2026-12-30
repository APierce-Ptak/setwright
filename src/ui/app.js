import { D, esc, clamp, num, hex, lin, frac, ft, parseFt } from '../engine/units.js';
import { MAT, matName, parts, TYPES } from '../engine/parts.js';
import { VOC, rx, at, has, nouns, cap, swap, become } from '../engine/link.js';
import { ids, mk, L, MOOD, mood, sample } from '../engine/sample.js';
import { clean, ingest } from '../engine/project.js';
import { TESTS, testScene, score, RATE } from '../engine/benchmark.js';
import { takeoff } from '../engine/takeoff.js';
import { V, csv, IO, pack, scriptText } from '../engine/exchange.js';
import { draftPrompt } from '../engine/prompt.js';
import { checkScene } from '../engine/check.js';
import { repairScene } from '../engine/repair.js';
import { buildOnce, shifts, shiftCsv } from '../engine/shift.js';
import { findProps, propBroken, propsCsv, propWords, PROP_VOC } from '../engine/props.js';
const byId = i => document.getElementById(i),
  exportContext = () => ({
    stage: app.project.stage,
    prices: app.project.prices,
    name: app.project.name,
  });
const scriptLineOf = p => currentScene().text.find(l => l.id === p.line);
const isLinkBroken = p => !!p.word && (p.off || !has(scriptLineOf(p)?.t || '', p.word));
// the script changed: carry it to the set
function editLine(l, t) {
  const s = currentScene(),
    old = l.t;
  t = t.trim().slice(0, 800);
  app.editingLineId = 0;
  if (t === old) return draw();
  const link = s.pieces.filter(p => p.line === l.id && p.word),
    words = [...new Set(link.map(p => p.word))],
    said = [],
    lost = [];
  if (!t) {
    s.text = s.text.filter(q => q !== l);
    s.pieces.forEach(p => {
      if (p.line === l.id && !p.word) p.line = 0;
    });
    const pm = propsAfter(s, l, old, '');
    commitChange(false, pm);
    if (link.length) askLost(link, true);
    return;
  }
  l.t = t;
  const used = new Set();
  for (const w of words) {
    const g = link.filter(p => p.word === w);
    if (has(t, w)) {
      g.forEach(p => (p.off = false));
      continue;
    }
    const i = at(old, w),
      c = nouns(t)
        .filter(q => !has(old, q.w) && !used.has(q.w))
        .sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i))[0];
    if (c) {
      used.add(c.w);
      g.forEach(p => become(p, c.w, c.t));
      const left = s.text.filter(q => has(q.t, w)).length;
      said.push(
        `The script now says “${c.w}”, so the ${w} on stage changed to match.${left ? ` ${left} other line${left > 1 ? 's' : ''} still say${left > 1 ? '' : 's'} “${w}”.` : ''}`,
      );
      app.selectedPieceId = g[0].id;
    } else lost.push(...g);
  }
  said.push(propsAfter(s, l, old, t));
  commitChange(false, said.filter(Boolean).join(' '));
  if (lost.length) askLost(lost);
}
// "a envelope" becomes "an envelope", and the other way round, keeping a capital A.
const fixArticle = (t, w) =>
  t.replace(
    new RegExp('\\b(an?) (?=' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b)', 'gi'),
    (m, a) => {
      const n = /^[aeiou]/i.test(w) ? 'an' : 'a';
      return (a[0] === 'A' ? cap(n) : n) + ' ';
    },
  );
// The script changed: carry it to the props on that line. Returns a message for the user, or ''.
function propsAfter(s, l, old, t) {
  const out = [];
  for (const p of sceneProps(s).filter(p => p.line === l.id)) {
    if (!t) {
      p.line = 0;
      p.word = '';
      out.push(`The line for the prop ${p.name} was deleted. It is now unlinked.`);
      continue;
    }
    if (!p.word || has(t, p.word)) {
      p.off = false;
      continue;
    }
    const i = at(old, p.word),
      c = propWords(t)
        .filter(q => !has(old, q.w))
        .sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i))[0];
    if (c) {
      const w = t.substr(c.i, c.w.length);
      out.push(`The script now says “${w}”, so the prop ${p.name} is now ${cap(w.toLowerCase())}.`);
      p.word = w;
      p.name = cap(w.toLowerCase());
    } else
      out.push(
        `The script no longer says “${p.word}”, so the prop ${p.name} is flagged on the Props tab.`,
      );
  }
  return out.join(' ');
}
const showDialog = (h, b, btns) =>
  new Promise(res => {
    const d = byId('dlg');
    d.innerHTML = `<h2 id="dh">${h}</h2>${b}<div class="btns">${btns.map(([v, t], i) => `<button value="${v}" class="${i ? '' : 'go'}">${t}</button>`).join('')}</div>`;
    d.returnValue = '';
    d.querySelector('.btns').onclick = e => {
      if (e.target.value) d.close(e.target.value);
    };
    d.onclose = () => res(d.returnValue);
    d.showModal();
  });
const typeOptions = t =>
  Object.entries(TYPES)
    .map(([k, v]) => `<option value="${k}" ${k === t ? 'selected' : ''}>${esc(v[0])}</option>`)
    .join('');
async function askLost(g, gone) {
  const p = g[0],
    s = currentScene(),
    w = p.word;
  const v = await showDialog(
    gone ? 'That line put a piece on stage' : `The script no longer says “${esc(w)}”`,
    `<p>${g.map(q => esc(q.name)).join(', ')} ${g.length > 1 ? 'were' : 'was'} linked to it. What should happen on stage?</p>${gone ? '' : `<label>Change it to<select id="lostT">${typeOptions(p.type)}</select></label>`}`,
    [
      ...(gone ? [] : [['chg', 'Change the piece']]),
      ['keep', 'Keep it as is'],
      ['del', 'Remove from the set'],
    ],
  );
  if (v === 'del') {
    s.pieces = s.pieces.filter(q => !g.includes(q));
    app.selectedPieceId = 0;
    commitChange();
  } else if (v === 'chg') {
    const t = byId('lostT').value;
    g.forEach(q => {
      swap(q, t);
      q.name = TYPES[t][0];
      q.word = '';
      q.off = false;
    });
    app.selectedPieceId = p.id;
    commitChange();
  } else if (v === 'keep') {
    g.forEach(q => {
      q.word = '';
      q.src = 'idea';
      q.why = q.why || 'Kept by the designer after the script changed.';
      if (gone) q.line = 0;
    });
    commitChange();
  } else draw();
}
// the set changed: offer to carry it to the script
async function askScript(p, type) {
  const s = currentScene(),
    w = p.word,
    del = !type,
    nw = type ? Object.keys(VOC).find(k => VOC[k] === type) : '';
  const ls = s.text.filter(l => has(l.t, w)),
    also = s.pieces.filter(q => q !== p && q.word === w && ls.some(l => l.id === q.line)),
    keepCase = m =>
      m === m.toUpperCase() ? nw.toUpperCase() : m[0] === m[0].toUpperCase() ? cap(nw) : nw;
  const next = t =>
    del
      ? t
      : t
          .replace(new RegExp(rx(w).source, 'giu'), (m, a, b) => a + keepCase(b))
          .replace(
            new RegExp('\\b(an?) (?=' + nw + '\\b)', 'gi'),
            (m, a) =>
              (/^[aeiou]/i.test(nw) ? 'an' : 'a')[a[0] === 'A' ? 'replace' : 'toString'](
                /^a/,
                'A',
              ) + ' ',
          );
  const v = await showDialog(
    del ? 'The script still mentions this' : 'Change the matching script too?',
    `<p>${del ? `You're removing <b>${esc(p.name)}</b>, but the script says “${esc(w)}”. Edit the wording if it should go.` : `You're changing <b>${esc(p.name)}</b> to <b>${esc(TYPES[type][0].toLowerCase())}</b>. The script says “${esc(w)}”.`}</p>${ls.map((l, i) => `<label>${del ? 'Script line' : `Was: ${esc(l.t)}`}<textarea id="ln${i}" rows="2">${esc(next(l.t))}</textarea></label>`).join('')}${also.length && !del ? `<p class="s">Also linked to this wording: ${also.map(q => esc(q.name)).join(', ')}. ${also.length > 1 ? 'They' : 'It'} will change too if you update the script.</p>` : ''}`,
    del
      ? [
          ['both', 'Remove and save script'],
          ['set', 'Remove from set only'],
          ['', 'Cancel'],
        ].map(x => (x[0] ? x : ['cancel', 'Cancel']))
      : [
          ['both', 'Change set and script'],
          ['set', 'Change set only'],
          ['cancel', 'Cancel'],
        ],
  );
  if (v !== 'both' && v !== 'set') return draw();
  if (del) {
    s.pieces = s.pieces.filter(q => q !== p);
    app.selectedPieceId = 0;
  } else if (v === 'set') {
    swap(p, type);
    p.name = TYPES[type][0];
    p.off = true;
    return commitChange(
      false,
      `Set changed. The script still says “${w}”, so this piece is flagged.`,
    );
  }
  ls.forEach((l, i) => {
    const t = byId('ln' + i)
      .value.trim()
      .slice(0, 800);
    if (t) l.t = t;
  });
  if (!del)
    for (const q of [p, ...also]) {
      const t = scriptLineOf(q)?.t || '',
        n = has(t, nw) ? nw : nouns(t).find(x => x.t === type)?.w;
      if (n) become(q, n, type);
      else if (q === p) {
        swap(q, type);
        q.name = TYPES[type][0];
        if (has(t, w)) q.off = true;
        else {
          q.word = '';
          q.off = false;
        }
      }
    }
  commitChange(false, del ? 'Piece removed and script saved.' : 'Set and script now match.');
}

// Everything the screen remembers, in one place. Change it, then call commitChange() (an undoable
// change to the project) or draw() (a change to what is shown).
const app = {
  project: sample(), // the open project; saved, exported and undone as a whole
  sceneIndex: 2,
  tab: 'script', // which panel tab is showing
  selectedPieceId: 0, // 0 when no piece is selected
  selectedPropId: 0,
  lightIndex: 0, // which light the Lights tab is editing
  editingLineId: 0, // the script line being edited, or 0
  buildScope: 'scene', // 'scene' or 'all': what the Build tab counts
  message: '', // the note shown after a change
  scriptStatus: '', // 'read' while a script is being read, else a message to show, or ''
  readProgress: '', // "Reading part 2 of 5" during a long read
  history: [], // undo history: the project as JSON after each change
  historyIndex: -1,
  camera: { az: 22, el: 13, dist: 430, t: [0, 48, -22] }, // angles in degrees, distance in inches
  viewOptions: { work: false, grid: false, man: true }, // work lights, floor grid, scale figure
  paletteName: 'Victorian',
  aiProvider: 'anthropic', // which AI service reads scripts in the desktop app
  aiKeySaved: false,
  nextChangeIsSaved: true, // report the next change as the saved state: after start, open or restore
};
const currentScene = () => app.project.scenes[app.sceneIndex],
  selectedPiece = () => currentScene().pieces.find(p => p.id === app.selectedPieceId);
// Set checks for a scene, remembered until a piece or the stage changes (the sightline check is a few hundred thousand ray tests).
let checkCacheKey = '',
  checkCacheResult = [];
const sceneChecks = (s = currentScene()) => {
  const k = JSON.stringify([s.pieces, s.text.map(l => l.id), app.project.stage]);
  if (k !== checkCacheKey) {
    checkCacheKey = k;
    checkCacheResult = checkScene(s, app.project.stage);
  }
  return checkCacheResult;
};
const resetNextId = () => {
  ids.next =
    1 +
    Math.max(
      0,
      ...app.project.scenes.flatMap(s => [...s.pieces, ...(s.props || [])].map(p => p.id)),
    );
};
const sceneProps = (s = currentScene()) => s.props || (s.props = []),
  selectedProp = () => sceneProps().find(q => q.id === app.selectedPropId);
// Connections to the outside world. Each is null where it does not exist.
const platform = {
  desktop: window.setstage ?? null, // the desktop app's bridge (desktop/preload.cjs)
  claudeAi: null, // claude.ai's AI service, when the page runs inside claude.ai
  fileSaver: null, // saves a file: the desktop app's dialog, or claude.ai's downloads
};
const saveState = () => {
  const j = JSON.stringify(app.project);
  try {
    localStorage.setItem('setbuilder.v2', j);
  } catch {}
  platform.desktop?.changed(j, app.nextChangeIsSaved);
  app.nextChangeIsSaved = false;
};
function commitChange(keep, msg = '') {
  app.message = msg;
  if (!keep) currentScene().approved = false;
  app.history = app.history.slice(0, app.historyIndex + 1);
  app.history.push(JSON.stringify(app.project));
  if (app.history.length > 60) app.history.shift();
  app.historyIndex = app.history.length - 1;
  saveState();
  draw();
}
function goToHistory(n) {
  if (!app.history[n]) return;
  app.message = '';
  app.editingLineId = 0;
  app.historyIndex = n;
  app.project = JSON.parse(app.history[n]);
  app.sceneIndex = Math.min(app.sceneIndex, app.project.scenes.length - 1);
  if (!selectedPiece()) app.selectedPieceId = 0;
  saveState();
  draw();
}

// ---------- panel ----------
const PAL = {
  Victorian: ['#46624f', '#7c2531', '#2f3b5c', '#c9a24a', '#e2d8c0', '#6e4526'],
  '1920s–30s': ['#1f4a4a', '#d7b46a', '#b9c7b5', '#2a2a2e', '#e9dcc6', '#9b4a3c'],
  '1940s–50s': ['#9cc3b5', '#e7b8a8', '#f0e3b0', '#5f7f95', '#a33b32', '#f4efe4'],
  '1970s': ['#b5651d', '#8a8b3c', '#d9a441', '#6b4a35', '#efe2c4', '#a34a28'],
  Modern: ['#f4f4f2', '#c9cbc9', '#6d7376', '#2c2e30', '#7a9183', '#b8a48c'],
};
const GEL = [
  ['Warm white', '#ffe6c2'],
  ['Straw', '#ffd08a'],
  ['Amber', '#ffa040'],
  ['Rose', '#ff9fb0'],
  ['Red', '#ff3b30'],
  ['Steel blue', '#a9c4ff'],
  ['Deep blue', '#4a6bff'],
  ['Green', '#5fd38a'],
];
const money = v => '$' + Math.round(v).toLocaleString('en-US');
const PANELS = {
  script() {
    const s = currentScene();
    const seg = l => {
      let out = '',
        t = l.t,
        ps = [
          ...s.pieces
            .filter(p => p.line === l.id && p.word && has(t, p.word))
            .map(p => ({ p, i: at(t, p.word), w: p.word })),
          ...sceneProps(s)
            .filter(r => r.line === l.id && r.word && has(t, r.word))
            .map(r => ({ r, i: at(t, r.word), w: r.word })),
        ].sort((a, b) => a.i - b.i),
        c = 0;
      for (const { p, r, i, w } of ps) {
        if (i < c) continue;
        out +=
          esc(t.slice(c, i)) +
          (p
            ? `<button class="lk ${isLinkBroken(p) ? 'bad' : ''}" data-find="${p.id}">`
            : `<button class="lk pr" data-prop="${r.id}" title="Prop">`) +
          esc(t.substr(i, w.length)) +
          '</button>';
        c = i + w.length;
      }
      return out + esc(t.slice(c));
    };
    return `<h2>${esc(s.title)}</h2>${
      s.text.length
        ? `<p class="s">Underlined words are pieces on stage; dotted ones are props. Edit a line and the set follows.${app.project.name === 'The Last Letter' ? ' Sample script written for this demo.' : s.test ? ' Set directions and key lines from the Project Gutenberg text.' : ''}</p><div class="scr">${s.text
            .map(l => {
              const also = s.pieces.filter(p => p.line === l.id && (!p.word || !has(l.t, p.word)));
              return app.editingLineId === l.id
                ? `<div class="ed"><textarea id="le" rows="3" aria-label="Edit script line">${esc(l.t)}</textarea><div class="row"><button class="go" data-a="saveLine">Save line</button><button data-a="cancelEdit">Cancel</button></div></div>`
                : `<div class="ln" id="L${l.id}"><p>${seg(l)}${also.length ? `<br><small>Suggested from this: ${also.map(p => `<button class="lk" data-find="${p.id}">${esc(p.name)}</button>`).join(', ')}</small>` : ''}</p><button data-a="edit" data-id="${l.id}" aria-label="Edit line: ${esc(l.t)}">Edit</button></div>`;
            })
            .join('')}</div>`
        : ''
    }
  <h3>Read another script</h3><p class="s">Paste a scene or a whole play. ${platform.desktop ? esc(AI_NAME[app.aiProvider]) : 'Claude'} drafts a set for each scene, follows any set description, and fills the gaps to suit the story and period.</p>
  <button data-a="open">Open a script file: ${platform.desktop ? 'PDF, ' : ''}Final Draft, Fountain or text</button>
  <textarea id="draft" aria-label="Script text" placeholder="INT. KITCHEN, 1958. MORNING.">${esc(app.project.draft)}</textarea>
  ${app.scriptStatus === 'read' ? `<button data-a="stop">Stop reading</button><p role="status">${esc(app.readProgress || 'Reading the script. This can take a minute.')}</p>` : `<button class="go" data-a="read" ${platform.claudeAi || (platform.desktop && app.aiKeySaved) ? '' : 'disabled'}>Draft sets from this script</button>`}
  ${app.scriptStatus && app.scriptStatus !== 'read' ? `<p role="alert">${esc(app.scriptStatus)}</p>` : ''}${platform.claudeAi || platform.desktop ? '' : `<p class="s">Script reading is not available in this copy yet. It works in the desktop app and the version on claude.ai.</p>`}
  ${
    platform.desktop
      ? `<details ${app.aiKeySaved ? '' : 'open'}><summary>AI service: ${app.aiKeySaved ? esc(AI_NAME[app.aiProvider]) + ', key saved' : 'add a key to read scripts'}</summary>
   <label>Service<select id="aiprov">${Object.entries(AI_NAME)
     .map(
       ([k, n]) => `<option value="${k}" ${k === app.aiProvider ? 'selected' : ''}>${n}</option>`,
     )
     .join('')}</select></label>
   <label>API key<input id="aikey" type="password" autocomplete="off" spellcheck="false" placeholder="${app.aiKeySaved ? 'Saved. Paste a new key to replace it.' : 'Paste your API key'}"></label>
   <div class="row"><button data-a="savekey">Save key</button>${app.aiKeySaved ? '<button data-a="dropkey">Remove key</button>' : ''}</div>
   <p class="s">The key is encrypted by your computer and never leaves it except to reach ${esc(AI_NAME[app.aiProvider])}. While a script is read, its text goes to ${esc(AI_NAME[app.aiProvider])} and the cost is billed to your account.</p></details>`
      : ''
  }
  <div class="row">${platform.fileSaver ? '<button data-a="save">Save project file</button>' : ''}<button data-a="open">Open project file</button></div><button data-a="reset">Go back to the sample</button>`;
  },
  set() {
    const s = currentScene(),
      p = selectedPiece(),
      row = q =>
        `<button data-find="${q.id}" aria-current="${q.id === app.selectedPieceId}"><span class="sw" style="background:${q.c1}"></span><span>${esc(q.name)}</span><small class="${isLinkBroken(q) ? 'warn' : ''}">${isLinkBroken(q) ? 'Check script' : q.word ? 'Script' : q.line ? 'Suggested' : 'No link'}</small></button>`;
    const dim = (k, l) =>
      `<label>${l}<input id="f-${k}" data-p="${k}" value="${esc(ft(p[k]))}"></label>`;
    return (
      (p
        ? `<div class="row"><h2>${esc(p.name)}</h2><button class="x" data-a="none">Done</button></div>
  ${sceneChecks()
    .filter(c => c.ids.includes(p.id))
    .map(
      c =>
        `<p class="why"><b class="${c.fix ? 'warn' : ''}">${c.fix ? 'Fix' : 'Check'}:</b> ${esc(c.text)}</p>`,
    )
    .join('')}
  <div class="why">${scriptLineOf(p) ? `<b>${p.word ? 'In the script' : 'Suggested from'}:</b> “${esc(scriptLineOf(p).t)}”` : '<b>Not linked to the script yet.</b>'}${p.why ? `<br>${esc(p.why)}` : ''}${isLinkBroken(p) ? `<br><b class="warn">The script still says “${esc(p.word)}”.</b>` : ''}
   <div class="row" style="margin-top:8px">${scriptLineOf(p) ? '<button data-a="goline">Go to line</button>' : ''}${isLinkBroken(p) ? '<button class="go" data-a="fix">Update script</button>' : ''}</div></div>
  <label>Change this piece to<select id="chg">${typeOptions(p.type)}</select></label>
  <details><summary>Script link</summary><label>Line<select id="lk"><option value="0">None</option>${s.text.map(l => `<option value="${l.id}" ${l.id === p.line ? 'selected' : ''}>${esc(l.t.slice(0, 90))}</option>`).join('')}</select></label><label>Word for this piece in that line<input id="lw" value="${esc(p.word)}"></label></details>
  <div class="row"><label>${p.type === 'platform' || p.type === 'steps' ? 'Top paint' : 'Main paint'}<input type="color" id="c1" data-p="c1" value="${p.c1}"></label><label>${p.type === 'chair' || p.type === 'bench' ? 'Seat color' : 'Trim paint'}<input type="color" id="c2" data-p="c2" value="${p.c2}"></label></div>
  <div class="row"><label>Main code<input id="h1" data-p="c1" value="${p.c1}"></label><label>Trim code<input id="h2" data-p="c2" value="${p.c2}"></label></div>
  <label>Period palette<select id="pal">${Object.keys(PAL)
    .map(k => `<option ${k === app.paletteName ? 'selected' : ''}>${k}</option>`)
    .join('')}</select></label>
  <div class="chips">${PAL[app.paletteName].map(c => `<button style="background:${c}" data-c="${c}" aria-label="Use ${c} as main paint" title="${c}"></button>`).join('')}</div>
  <button data-a="same">Paint all ${esc(TYPES[p.type][0].toLowerCase())} pieces to match</button>
  <div class="g3">${dim('w', 'Width')}${dim('h', 'Height')}${/flat|door|window|arch$/.test(p.type) ? '' : dim('d', 'Depth')}</div>
  <div class="g3">${dim('x', 'From center')}${dim('z', 'To audience')}${dim('y', 'Off floor')}</div>
  <label>Turn <span id="rv">${Math.round(p.rot)}°</span><input type="range" id="rot" data-p="rot" min="-180" max="180" step="5" value="${p.rot > 180 ? p.rot - 360 : p.rot}"></label>
  ${/flat|door|window|bench|arch$/.test(p.type) ? `<label class="ck"><input type="checkbox" id="det" data-p="detail" ${p.detail === 'wainscot' ? 'checked' : ''}>${p.type === 'bench' ? 'Upholstered' : 'Wood paneling and cornice'}</label>` : ''}
  <label class="ck"><input type="checkbox" id="own" data-p="owned" ${p.owned ? 'checked' : ''}>Already in stock, leave off the build list</label>
  <div class="row"><button data-a="copy">Duplicate</button><button data-a="del">Remove</button></div>`
        : `<h2>Pieces on stage</h2><p class="s">Select a piece here or in the 3D view. Drag a selected piece to move it.</p>${checkList(s)}`) +
      `<label>Add a piece<select id="addp"><option value="">Choose what to add</option>${Object.entries(
        TYPES,
      )
        .map(([k, v]) => `<option value="${k}">${v[0]}</option>`)
        .join('')}</select></label>
  <div class="list">${s.pieces.map(row).join('')}</div>
  <h3>Stage size</h3><div class="row"><label>Width<input id="sw" data-st="0" value="${esc(ft(app.project.stage[0]))}"></label><label>Depth<input id="sd" data-st="1" value="${esc(ft(app.project.stage[1]))}"></label></div>`
    );
  },
  light() {
    const s = currentScene(),
      l = s.l[(app.lightIndex = Math.min(app.lightIndex, s.l.length - 1))],
      r = (k, n, a, b, st, f) =>
        `<label>${n} <span>${f(l[k])}</span><input type="range" id="l-${k}" data-l="${k}" min="${a}" max="${b}" step="${st}" value="${l[k]}"></label>`,
      pc = v => Math.round(v * 100) + '%',
      F = v => ft(v);
    return `<h2>Lights</h2><label>Start from a look<select id="mood"><option value="">Choose a look</option>${Object.keys(
      MOOD,
    )
      .map(k => `<option>${k}</option>`)
      .join('')}</select></label>
  <label>Room glow <span>${pc(s.amb)}</span><input type="range" id="amb" min="0" max="1" step=".02" value="${s.amb}"></label>
  <div class="list">${s.l.map((q, i) => `<button data-li="${i}" aria-current="${i === app.lightIndex}"><span class="sw" style="background:${q.c}"></span><span>${esc(q.n)}</span><small>${q.on ? pc(q.i) : 'Off'}</small></button>`).join('')}</div>
  <div class="row"><button data-a="addl" ${s.l.length > 5 ? 'disabled' : ''}>Add light</button><button data-a="dell" ${s.l.length < 2 ? 'disabled' : ''}>Remove light</button></div>
  <h3>${esc(l.n)}</h3><div class="row"><label class="ck"><input type="checkbox" id="lon" data-l="on" ${l.on ? 'checked' : ''}>On</label><label>Color<input type="color" id="lc" data-l="c" value="${l.c}"></label></div>
  <div class="chips">${GEL.map(([n, c]) => `<button style="background:${c}" data-g="${c}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
  ${r('i', 'Brightness', 0, 2, 0.05, pc)}${r('b', 'Beam angle', 10, 90, 1, v => v + '°')}
  <h3>Where it hangs</h3>${r('x', 'Left to right', -300, 300, 6, F)}${r('y', 'Height', 24, 320, 6, F)}${r('z', 'Back to audience', -300, 300, 6, F)}<h3>Where it points</h3>${r('tx', 'Left to right', -200, 200, 6, F)}${r('tz', 'Back to audience', -160, 160, 6, F)}`;
  },
  score() {
    const s = currentScene(),
      ts = app.project.scenes.filter(x => x.test);
    let prev = null;
    try {
      prev = localStorage.getItem('setbuilder.prev');
    } catch {}
    if (!ts.length)
      return `<h2>Test against real plays</h2><p>Three public domain scenes, each with an answer key taken from the script: one with lots of set detail, one with some, and one with very little.</p><button class="go" data-a="tests">Open the three test plays</button><p class="s">Your current project is kept. You can return to it from this tab.</p>`;
    const nm = {
        found: 'Script items on stage',
        placed: 'In the right place',
        linked: 'Linked to the script',
        design: 'Works as a stage set',
      },
      T = TESTS[s.test],
      q = T && score(s, app.project.stage),
      ln = l => s.text.find(x => x.id === l)?.t || '';
    return `<h2>Scorecard</h2><div class="list">${ts
      .map(x => {
        const k = score(x, app.project.stage);
        return `<button data-go="${app.project.scenes.indexOf(x)}" aria-current="${x === s}"><b style="font-size:26px;width:58px;text-align:right">${k.all}</b><span>${esc(TESTS[x.test].title.split(/, Act|:/)[0])}<br><small>${TESTS[x.test].detail}${x.live ? ', drafted live' : ', first draft'}</small></span></button>`;
      })
      .join('')}</div>
  ${
    q
      ? `<h3>${esc(s.title)}</h3><div class="bars">${Object.entries(q.g)
          .map(
            ([k, [a, b]]) =>
              `<div><span>${nm[k]}</span><b>${a} of ${b}</b><i><u style="width:${(a / b) * 100}%"></u></i></div>`,
          )
          .join(
            '',
          )}</div><p class="s">The score out of 100 is the average of these four. ${q.old < q.key.length ? `With the first version's pieces, only ${q.old} of ${q.key.length} items could have been built.` : ''}</p>
  <button class="go" data-a="live" ${platform.claudeAi && app.scriptStatus !== 'read' ? '' : 'disabled'}>${app.scriptStatus === 'read' ? 'Drafting this scene' : 'Draft this scene again with Claude'}</button>${app.scriptStatus === 'read' ? '<button data-a="stop">Stop</button>' : ''}${app.scriptStatus && app.scriptStatus !== 'read' ? `<p role="alert">${esc(app.scriptStatus)}</p>` : ''}<p class="s">Claude gets only the script lines, not the answer key. This is the fairest test. Undo brings back the current set.</p>
  <h3>What the script asks for</h3><table><tbody>${q.key.map(k => `<tr><td>${esc(k.n)}<br><small>“${esc(ln(k.l).length > 70 ? ln(k.l).slice(0, 68) + '…' : ln(k.l))}”</small></td><td class="n ${k.placed ? '' : 'warn'}">${k.placed ? 'Yes' : k.found ? 'Wrong place' : 'Missing'}</td></tr>`).join('')}</tbody></table>
  <h3>Does it work as a set?</h3><table><tbody>${q.design.map(k => `<tr><td>${k.n}${k.ok ? '' : `<br><small>${k.b.slice(0, 4).map(esc).join('; ')}</small>`}</td><td class="n ${k.ok ? '' : 'warn'}">${k.ok ? 'Yes' : 'No'}</td></tr>`).join('')}</tbody></table>
  <h3>Compare with the video</h3><p><a href="${T.video.url}" target="_blank" rel="noopener">${esc(T.video.what)}</a></p>${T.video.notes.map(([t, u, n]) => `<p class="why">${esc(t)} <a href="${u}" target="_blank" rel="noopener">${esc(n)}</a></p>`).join('')}
  <p class="s">Watch it, then rate how close this set comes. 5 means just as effective, even if the design is different.</p><div class="rate">${RATE.map((n, i) => `<label>${n}<select id="rt${i}" data-r="${i}"><option value="0">Not rated</option>${[1, 2, 3, 4, 5].map(v => `<option ${s.rate[i] === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}</div>${s.rate.some(Boolean) ? `<p><b>Your video rating: ${(s.rate.filter(Boolean).reduce((a, b) => a + b, 0) / s.rate.filter(Boolean).length).toFixed(1)} of 5</b></p>` : ''}`
      : '<p>Select a test play above.</p>'
  }
  ${prev ? '<button data-a="back">Return to my project</button>' : ''}`;
  },
  build() {
    const s = currentScene(),
      once = app.buildScope === 'all' ? buildOnce(app.project.scenes) : null,
      t = takeoff(once ? once.scenes : [s], app.project.prices),
      ok = app.buildScope === 'all' ? app.project.scenes.every(x => x.approved) : s.approved;
    return `<div class="row"><h2>${ok ? 'Approved for build' : 'Draft build list'}</h2>${app.buildScope === 'scene' ? `<button class="x ${ok ? '' : 'go'}" data-a="ok">${ok ? 'Reopen' : 'Approve set'}</button>` : ''}</div>
  <label>Show<select id="scope"><option value="scene">This scene</option><option value="all" ${app.buildScope === 'all' ? 'selected' : ''}>All scenes together</option></select></label>
  <p><span class="big" id="tot">${money(t.total)}</span><br><span class="s">Placeholder prices, before tax and labor. Type your supplier's price in any row.</span></p>
  ${once?.reused ? `<p class="why"><b>Counted once:</b> ${once.reused} piece${once.reused > 1 ? 's appear' : ' appears'} again in a later scene and ${once.reused > 1 ? 'are' : 'is'} not built twice. A piece counts as the same when its type and size match and its name or paint matches.</p>` : ''}
  ${t.warn.length ? `<p class="why"><b>Have a technical director check:</b> ${t.warn.map(esc).join(', ')}. These carry people or stand tall. This tool does not verify strength.</p>` : ''}
  <h3>To buy</h3><table><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Each, $</th><th class="n">Total</th></tr></thead><tbody>${t.items.map((i, n) => `<tr><td>${i.c ? `<span class="sw" style="background:${i.c};display:inline-block;width:14px;height:14px;vertical-align:-2px"></span> ` : ''}${esc(i.n)}</td><td class="n">${i.q}</td><td class="n"><input id="pr${n}" inputmode="decimal" aria-label="Price of ${esc(i.n)}" data-k="${esc(i.k)}" value="${+i.p.toFixed(2)}"></td><td class="n">${money(i.q * i.p)}</td></tr>`).join('')}</tbody></table>
  <p class="s">Paint covers ${Math.round(t.area)} sq ft, two coats. Screws, glue and braces are estimates.</p>
  <div class="row">${platform.fileSaver ? '<button class="go" data-a="csv">Download as CSV</button>' : ''}<button data-a="copycsv">Copy build list</button></div><p class="s" id="msg" role="status"></p>
  ${once && app.project.scenes.length > 1 ? sceneChanges() : ''}
  <h3>Hand off to other tools</h3><p class="s">One .zip for this scene, with a file for each department.</p><table><tbody>${IO.filter(
    x => x.who,
  )
    .map(x => `<tr><td><b>${x.file}</b><br><small>${x.what}</small></td><td>${x.who}</td></tr>`)
    .join(
      '',
    )}</tbody></table>${platform.fileSaver ? '<button class="go" data-a="pack">Download production package</button>' : ''}${platform.desktop ? '<button data-a="planpdf">Save ground plans for every scene (PDF, 11 × 17)</button><button data-a="sheetpdf">Save build sheets for every piece (PDF, 11 × 17)</button>' : ''}
  <h3>Plywood layouts</h3><p class="s">Each block is a 4 × 8 ft sheet, with ⅛ in saw cuts allowed.</p>${t.lay.map(([m, b]) => `<div><b>${MAT[m]}</b>, ${b.length} sheet${b.length > 1 ? 's' : ''}</div><div class="sheets">${b.map(x => `<svg viewBox="-.5 -.5 97 49" role="img" aria-label="Sheet with ${x.c.length} parts"><rect width="96" height="48" fill="none" stroke="currentColor" stroke-width=".5"/>${x.c.map(([X, Y, a, c]) => `<rect x="${X}" y="${Y}" width="${a}" height="${c}" fill="#d9b382" stroke="#4a3319" stroke-width=".5"/>${a > 16 && c > 6 ? `<text x="${X + a / 2}" y="${Y + c / 2 + 1.6}" font-size="4.6" text-anchor="middle" fill="#2a1c0c">${frac(a)}×${frac(c)}</text>` : ''}`).join('')}</svg>`).join('')}</div>`).join('')}
  <h3>Cut list</h3>${[...new Set(t.cuts.map(c => c.s + '|' + c.p))]
    .map(k => {
      const c = t.cuts.filter(c => c.s + '|' + c.p === k);
      return `<table><thead><tr><th colspan="3">${esc(c[0].p)}${app.buildScope === 'all' ? ` <small>${esc(c[0].s)}</small>` : ''}</th></tr></thead><tbody>${c.map(c => `<tr><td style="width:36px">${c.q}</td><td>${esc(c.n)}<br><small>${esc(matName(c.m))}</small></td><td class="n">${c.size.map(v => frac(v) + '"').join(' × ')}</td></tr>`).join('')}</tbody></table>`;
    })
    .join('')}`;
  },
};
let readAbort = null;
// Stop a script read or repair in progress. The current set is kept.
const stopReading = () => readAbort?.abort();
// Desktop script reading: which AI service, whether its key is saved, and progress through a long script.
const AI_NAME = { anthropic: 'Claude', openai: 'ChatGPT' };
try {
  const v = localStorage.getItem('setstage.ai');
  if (AI_NAME[v]) app.aiProvider = v;
} catch {}
const checkKey = () =>
  platform.desktop?.keys
    .has(app.aiProvider)
    .then(v => {
      app.aiKeySaved = v;
      if (app.tab === 'script') draw();
    })
    .catch(() => {});
// ---------- Props tab: hand props, each linked to the script line that calls for it ----------
PANELS.props = function () {
  const s = currentScene(),
    ps = sceneProps(s),
    p = selectedProp(),
    line = p && s.text.find(l => l.id === p.line),
    bad = p && propBroken(p, s.text);
  const status = q =>
    propBroken(q, s.text)
      ? '<small class="warn">Check script</small>'
      : `<small>${q.word ? 'Script' : 'Suggested'}</small>`;
  const row = q =>
    `<button data-prop="${q.id}" aria-current="${q.id === app.selectedPropId}"><span>${esc(q.name)}</span><small>${esc(q.who)}</small>${status(q)}</button>`;
  const f = (k, l, ph = '') =>
    `<label>${l}<input data-pp="${k}" value="${esc(p[k])}" placeholder="${esc(ph)}"></label>`;
  return (
    (p
      ? `<div class="row"><h2>${esc(p.name)}</h2><button class="x" data-pa="done">Done</button></div>
  <div class="why">${line ? `<b>${p.word ? 'In the script' : 'Suggested from'}:</b> “${esc(line.t)}”` : '<b>Not linked to the script yet.</b>'}${p.also?.length ? `<br>Also in line${p.also.length > 1 ? 's' : ''} ${p.also.join(', ')}.` : ''}${p.why ? `<br>${esc(p.why)}` : ''}${bad ? `<br><b class="warn">The script no longer says “${esc(p.word)}”.</b>` : ''}
   ${line ? '<div class="row" style="margin-top:8px"><button data-pa="goline">Go to line</button></div>' : ''}</div>
  ${f('name', 'Name')}${f('who', 'Used by', 'Character')}${f('preset', 'Starts at', 'On the writing desk, stage left')}
  <label>Notes<textarea data-pp="notes" rows="3">${esc(p.notes)}</textarea></label>
  <label class="ck"><input type="checkbox" data-pp="owned" ${p.owned ? 'checked' : ''}>Already in stock</label>
  <details><summary>Script link</summary><label>Line<select data-pp="line"><option value="0">None</option>${s.text.map(l => `<option value="${l.id}" ${l.id === p.line ? 'selected' : ''}>${esc(l.t.slice(0, 90))}</option>`).join('')}</select></label>${f('word', 'Word for this prop in that line')}</details>
  <div class="row"><button data-pa="del">Remove prop</button></div>`
      : `<h2>Props</h2><p class="s">Things the actors carry or use, each linked to the line that calls for it. In the script they have a dotted underline.</p>`) +
    `<div class="row"><button data-pa="find">Find props in the script</button><button data-pa="add">Add a prop</button></div>
  <div class="list">${ps.map(row).join('')}</div>${ps.length ? '' : '<p class="s">No props in this scene yet.</p>'}
  <h3>Props list</h3><p class="s">Every scene: each prop, who uses it, its script line and where it starts.</p><button data-pa="csv">Save props list for a spreadsheet</button>`
  );
};
byId('panel').addEventListener('click', async e => {
  const t = e.target.closest('button');
  if (!t) return;
  const d = t.dataset,
    s = currentScene();
  if (d.prop) {
    app.selectedPropId = +d.prop;
    app.tab = 'props';
    draw();
    scrollPanelToTop();
    return;
  }
  if (!d.pa) return;
  const p = selectedProp();
  if (d.pa === 'done') {
    app.selectedPropId = 0;
    draw();
    scrollPanelToTop();
  } else if (d.pa === 'goline') {
    app.tab = 'script';
    app.editingLineId = 0;
    draw();
    byId('L' + p.line)?.scrollIntoView({ block: 'center' });
  } else if (d.pa === 'find') {
    const n = findProps(s.text, sceneProps(s));
    n.forEach(q => {
      q.id = ids.next++;
      sceneProps(s).push(q);
    });
    commitChange(
      true,
      n.length
        ? `Found ${n.length} prop${n.length > 1 ? 's' : ''} in the script.`
        : 'No new props found in this scene’s script.',
    );
  } else if (d.pa === 'add') {
    const q = {
      id: ids.next++,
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
    sceneProps(s).push(q);
    app.selectedPropId = q.id;
    commitChange(true);
    scrollPanelToTop();
  } else if (d.pa === 'del') {
    if (
      p.word &&
      s.text.some(l => has(l.t, p.word)) &&
      (await showDialog(
        'The script still mentions this',
        `<p>You're removing the prop <b>${esc(p.name)}</b>, but the script says “${esc(p.word)}”. The script will not change.</p>`,
        [
          ['del', 'Remove the prop'],
          ['cancel', 'Cancel'],
        ],
      )) !== 'del'
    )
      return draw();
    s.props = sceneProps(s).filter(q => q !== p);
    app.selectedPropId = 0;
    commitChange(true);
  } else if (d.pa === 'csv')
    saveOrDownload(
      (app.project.name.replace(/[^\p{L}\d _-]/gu, '').trim() || 'Set') + ' props list.csv',
      propsCsv(app.project.scenes),
      'text/csv',
    );
});
byId('panel').addEventListener('change', async e => {
  const t = e.target,
    k = t.dataset.pp,
    p = selectedProp();
  if (!k || !p) return;
  const s = currentScene(),
    v = t.type === 'checkbox' ? t.checked : t.value.trim();
  if (k === 'line') {
    p.line = +v;
    const l = s.text.find(x => x.id === p.line);
    p.word = l ? propWords(l.t).find(q => PROP_VOC[q.w] === p.name.toLowerCase())?.w || '' : '';
    p.off = false;
    p.src = p.word ? 'script' : 'idea';
    return commitChange(true);
  }
  if (k === 'word') {
    const l = s.text.find(x => x.id === p.line);
    if (!v || has(l?.t || '', v)) {
      p.word = v;
      p.off = false;
      p.src = v ? 'script' : 'idea';
      return commitChange(true);
    }
    app.message = `“${v}” is not in that line.`;
    return draw();
  }
  if (k === 'name' && v && p.word && !has(v, p.word)) {
    const l = s.text.find(x => x.id === p.line);
    // Renaming a prop away from its script word: offer to change the script too. Always ask first.
    if (l && has(l.t, p.word)) {
      const nw = v.toLowerCase(),
        next = fixArticle(
          l.t.replace(
            new RegExp(rx(p.word).source, 'iu'),
            (m, a, b) => a + (b[0] === b[0].toUpperCase() ? cap(nw) : nw),
          ),
          nw,
        );
      const c = await showDialog(
        'Change the script too?',
        `<p>You renamed the prop to <b>${esc(v)}</b>. The script says “${esc(p.word)}”.</p><label>Was: ${esc(l.t)}<textarea id="pln" rows="2">${esc(next)}</textarea></label>`,
        [
          ['both', 'Change prop and script'],
          ['prop', 'Change prop only'],
          ['cancel', 'Cancel'],
        ],
      );
      if (c === 'cancel' || !c) return draw();
      if (c === 'both') {
        const nt = byId('pln').value.trim().slice(0, 800);
        if (nt) {
          l.t = nt;
          p.word = has(nt, nw) ? nt.substr(at(nt, nw), nw.length) : '';
          p.src = p.word ? 'script' : 'idea';
        }
      }
    }
  }
  p[k] = k === 'owned' ? !!v : String(v).slice(0, k === 'notes' ? 300 : k === 'preset' ? 120 : 60);
  commitChange(true);
});
function draw() {
  byId('scene').innerHTML = app.project.scenes
    .map(
      (s, i) =>
        `<option value="${i}" ${i === app.sceneIndex ? 'selected' : ''}>${esc(s.title)}</option>`,
    )
    .join('');
  document
    .querySelectorAll('[data-t]')
    .forEach(b => b.setAttribute('aria-selected', b.dataset.t === app.tab));
  byId('undo').disabled = app.historyIndex < 1;
  byId('redo').disabled = app.historyIndex >= app.history.length - 1;
  const el = byId('panel'),
    y = el.scrollTop,
    f = document.activeElement?.id;
  el.innerHTML =
    (app.message
      ? `<div class="why row" role="status"><span>${esc(app.message)}</span><button class="x" data-a="undo">Undo</button></div>`
      : '') + PANELS[app.tab]();
  el.scrollTop = y;
  if (f && el.contains(byId(f))) byId(f).focus({ preventScroll: true });
  scene3d();
}
const scrollPanelToTop = () => {
  byId('panel').scrollTop = 0;
};

// ---------- panel events ----------
document.querySelector('nav').onclick = e => {
  const t = e.target.dataset.t;
  if (t) {
    app.tab = t;
    app.message = '';
    app.editingLineId = 0;
    draw();
    scrollPanelToTop();
  }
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
const setPieceField = (k, v, live) => {
  const p = selectedPiece();
  if (!p) return;
  const [, , a, b] = TYPES[p.type],
    i = { w: 0, h: 1, d: 2 }[k];
  if (k === 'c1' || k === 'c2') p[k] = hex(v, p[k]);
  else if (k === 'detail') p.detail = v ? 'wainscot' : 'plain';
  else if (k === 'owned') p.owned = v;
  else if (k === 'rot') p.rot = +v;
  else {
    const n = parseFt(v);
    if (Number.isFinite(n))
      p[k] =
        i !== undefined
          ? clamp(n, a[i], b[i])
          : k === 'y'
            ? clamp(n, 0, 120)
            : clamp(
                n,
                -app.project.stage[k === 'x' ? 0 : 1] / 2,
                app.project.stage[k === 'x' ? 0 : 1] / 2,
              );
  }
  live ? scene3d() : commitChange();
};
byId('panel').addEventListener('input', e => {
  const t = e.target,
    d = t.dataset;
  if (t.id === 'draft') {
    app.project.draft = t.value;
    saveState();
    return;
  }
  if (t.type !== 'color' && t.type !== 'range') return;
  if (d.p) {
    setPieceField(d.p, t.value, true);
    if (d.p === 'rot') byId('rv').textContent = t.value + '°';
  } else if (d.l) {
    currentScene().l[app.lightIndex][d.l] = d.l === 'c' ? t.value : +t.value;
    scene3d();
    showSliderValue(t, d.l);
  } else if (t.id === 'amb') {
    currentScene().amb = +t.value;
    scene3d();
    showSliderValue(t, 'i');
  }
});
const showSliderValue = (t, k) => {
  const s = t.parentNode.querySelector('span');
  if (s)
    s.textContent =
      k === 'i' ? Math.round(t.value * 100) + '%' : k === 'b' ? t.value + '°' : ft(+t.value);
};
byId('panel').addEventListener('change', e => {
  const t = e.target,
    d = t.dataset;
  if (d.p) setPieceField(d.p, t.type === 'checkbox' ? t.checked : t.value);
  else if (d.l) {
    currentScene().l[app.lightIndex][d.l] =
      d.l === 'on' ? t.checked : d.l === 'c' ? t.value : +t.value;
    commitChange(currentScene().approved);
  } else if (t.id === 'amb') commitChange(currentScene().approved);
  else if (t.id === 'mood' && t.value) {
    Object.assign(currentScene(), mood(t.value));
    app.lightIndex = 0;
    commitChange(currentScene().approved);
  } else if (t.id === 'pal') {
    app.paletteName = t.value;
    draw();
  } else if (t.id === 'scope') {
    app.buildScope = t.value;
    draw();
  } else if (d.r) {
    const s = currentScene();
    s.rate = RATE.map((_, i) => (i === +d.r ? +t.value || 0 : s.rate[i] || 0));
    commitChange(true);
  } else if (t.id === 'chg') {
    const p = selectedPiece();
    if (p.word && currentScene().text.some(l => has(l.t, p.word))) askScript(p, t.value);
    else {
      swap(p, t.value);
      p.name = TYPES[t.value][0];
      commitChange();
    }
  } else if (t.id === 'lk') {
    const p = selectedPiece();
    p.line = +t.value;
    p.off = false;
    p.word = nouns(scriptLineOf(p)?.t || '').find(n => n.t === p.type)?.w || '';
    p.src = p.word ? 'script' : 'idea';
    commitChange();
  } else if (t.id === 'lw') {
    const p = selectedPiece(),
      w = t.value.trim();
    if (!w || has(scriptLineOf(p)?.t || '', w)) {
      p.word = w;
      p.off = false;
      p.src = w ? 'script' : 'idea';
      commitChange();
    } else {
      app.message = `“${w}” is not in that line.`;
      draw();
    }
  } else if (t.id === 'addp' && t.value) {
    const p = mk(t.value, TYPES[t.value][0], 0, 30, 0, '#8a8378', '#4a443c', 'idea', '');
    currentScene().pieces.push(p);
    app.selectedPieceId = p.id;
    commitChange();
    scrollPanelToTop();
  } else if (d.st) {
    const n = parseFt(t.value);
    if (n) app.project.stage[+d.st] = clamp(n, +d.st ? 96 : 120, +d.st ? 480 : 720);
    commitChange();
  } else if (d.k) {
    const n = parseFloat(t.value);
    if (n >= 0) app.project.prices[d.k] = n;
    commitChange(true);
  }
});
byId('panel').addEventListener('click', async e => {
  const t = e.target.closest('button');
  if (!t) return;
  const d = t.dataset,
    s = currentScene();
  if (d.find) {
    app.selectedPieceId = +d.find;
    app.tab = 'set';
    draw();
    scrollPanelToTop();
  } else if (d.c) setPieceField('c1', d.c);
  else if (d.g) {
    s.l[app.lightIndex].c = d.g;
    commitChange(s.approved);
  } else if (d.li) {
    app.lightIndex = +d.li;
    draw();
  }
  if (d.go) {
    app.sceneIndex = +d.go;
    app.selectedPieceId = 0;
    app.lightIndex = 0;
    app.editingLineId = 0;
    app.scriptStatus = app.scriptStatus === 'read' ? app.scriptStatus : '';
    draw();
    return;
  }
  const p = selectedPiece(),
    A = {
      tests() {
        try {
          localStorage.setItem('setbuilder.prev', JSON.stringify(app.project));
        } catch {}
        app.project = clean({
          name: 'Test plays',
          stage: [360, 240],
          prices: app.project.prices,
          scenes: Object.keys(TESTS).map(testScene),
        });
        resetNextId();
        app.sceneIndex = 0;
        app.selectedPieceId = 0;
        app.lightIndex = 0;
        commitChange(true);
      },
      back() {
        try {
          app.project = clean(JSON.parse(localStorage.getItem('setbuilder.prev')));
          localStorage.removeItem('setbuilder.prev');
        } catch {
          return;
        }
        resetNextId();
        app.sceneIndex = 0;
        app.selectedPieceId = 0;
        commitChange(true);
      },
      live() {
        readScript(s.test);
      },
      undo() {
        goToHistory(app.historyIndex - 1);
      },
      edit() {
        app.editingLineId = +d.id;
        draw();
        byId('le')?.focus();
      },
      cancelEdit() {
        app.editingLineId = 0;
        draw();
      },
      saveLine() {
        const l = s.text.find(l => l.id === app.editingLineId);
        if (l) editLine(l, byId('le').value);
      },
      goline() {
        app.tab = 'script';
        app.editingLineId = 0;
        draw();
        byId('L' + p.line)?.scrollIntoView({ block: 'center' });
      },
      fix() {
        askScript(p, p.type);
      },
      none() {
        app.selectedPieceId = 0;
        draw();
        scrollPanelToTop();
      },
      same() {
        s.pieces.forEach(q => {
          if (
            q.type === p.type ||
            (/flat|door|window|arch$/.test(q.type) && /flat|door|window|arch$/.test(p.type))
          ) {
            q.c1 = p.c1;
            q.c2 = p.c2;
          }
        });
        commitChange();
      },
      copy() {
        const q = {
          ...p,
          id: ids.next++,
          name: (p.name + ' copy').slice(0, 60),
          x: p.x + 12,
          z: p.z + 12,
        };
        s.pieces.push(q);
        app.selectedPieceId = q.id;
        commitChange();
      },
      del() {
        if (p.word && s.text.some(l => has(l.t, p.word))) return askScript(p, '');
        s.pieces = s.pieces.filter(q => q !== p);
        app.selectedPieceId = 0;
        commitChange();
        scrollPanelToTop();
      },
      addl() {
        s.l.push(L('Light ' + (s.l.length + 1), '#ffffff', 0.7, 35, 0, 210, 180, 0, 0));
        app.lightIndex = s.l.length - 1;
        commitChange(s.approved);
      },
      dell() {
        s.l.splice(app.lightIndex, 1);
        app.lightIndex = 0;
        commitChange(s.approved);
      },
      ok() {
        s.approved = !s.approved;
        commitChange(true);
      },
      reset() {
        const k = app.project.draft;
        app.project = sample();
        app.project.draft = k;
        resetNextId();
        app.sceneIndex = 0;
        app.selectedPieceId = 0;
        commitChange();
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
      async planpdf() {
        printPdf('plans', 'Ground plans');
      },
      async sheetpdf() {
        printPdf('sheets', 'Build sheets');
      },
      async savekey() {
        const k = byId('aikey').value.trim();
        if (!k) return;
        try {
          await platform.desktop.keys.set(app.aiProvider, k);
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
        } catch {}
        app.aiKeySaved = false;
        draw();
      },
      save() {
        if (platform.desktop) return saveDesk(false);
        saveOrDownload(fileName('json'), JSON.stringify(app.project, null, 1), 'application/json');
      },
      pack() {
        saveOrDownload(fileName('zip'), pack(currentScene(), exportContext()));
      },
      csv() {
        saveOrDownload(
          fileName('csv'),
          csv(
            app.buildScope === 'all' ? buildOnce(app.project.scenes).scenes : [currentScene()],
            app.project.prices,
          ),
          'text/csv',
        );
      },
      shiftcsv() {
        saveOrDownload(
          (app.project.name.replace(/[^\p{L}\d _-]/gu, '').trim() || 'Set') + ' shift plot.csv',
          '\ufeff' + shiftCsv(app.project.scenes),
          'text/csv',
        );
      },
      async copycsv() {
        try {
          await navigator.clipboard.writeText(
            csv(
              app.buildScope === 'all' ? buildOnce(app.project.scenes).scenes : [currentScene()],
              app.project.prices,
            )
              .replace(/","/g, '"\t"')
              .replace(/"/g, ''),
          );
          byId('msg').textContent = 'Copied. Paste it into a spreadsheet.';
        } catch {
          byId('msg').textContent = 'The browser blocked copying.';
        }
      },
    };
  if (d.a) A[d.a]();
});
// Scene changes for the Build tab: one block per change, strikes first, positions in stage directions.
function sceneChanges() {
  return `<h3>Scene changes</h3><p class="s">What the crew strikes, sets and moves between scenes. Stage left and right are the actor's, facing the audience; distances are from center.</p>
  ${shifts(app.project.scenes)
    .map(
      c => `<details><summary>${esc(c.from)} → ${esc(c.to)}: ${c.moves.length ? `${c.moves.length} change${c.moves.length > 1 ? 's' : ''}` : 'no changes'}${c.stays ? `, ${c.stays} stay${c.stays > 1 ? '' : 's'} put` : ''}</summary>
   <table><tbody>${c.moves.map(m => `<tr><td><b>${m.do}</b></td><td>${esc(m.piece)}</td><td><small>${esc(m.do === 'Strike' ? m.from : m.do === 'Set' ? m.to : `${m.from} → ${m.to}`)}</small></td></tr>`).join('')}</tbody></table></details>`,
    )
    .join('')}
  ${platform.fileSaver ? '<button data-a="shiftcsv">Save shift plot for a spreadsheet</button>' : ''}`;
}
async function printPdf(kind, what) {
  try {
    const r = await platform.desktop.printPdf(kind, app.project);
    if (r === 'saved') showMessage(what + ' saved.');
    else if (r === 'error') showMessage(what + ' could not be made.');
  } catch {
    showMessage(what + ' were not saved.');
  }
}
// The Set check list: each problem selects the piece it is about.
function checkList(s) {
  const c = sceneChecks(s);
  if (!c.length)
    return `<p class="why"><b>Set check:</b> nothing overlaps, every entrance is clear, everything fits on the stage, the audience can see the entrances and the pieces the script names, and every piece links to the script.</p>`;
  return `<h3>Set check: ${c.length} to look at</h3><div class="list">${c.map(x => `<button data-find="${x.ids[0]}"><span class="${x.fix ? 'warn' : ''}">${x.fix ? 'Fix' : 'Check'}</span><span>${esc(x.text)}</span></button>`).join('')}</div>
  <p class="s">Sightlines are a guide: twenty seats across a raked house, eye height fixed, no balcony and no heads in front. The tool does not check structural strength.</p>`;
}
const fileName = x =>
  (app.project.name.replace(/[^\p{L}\d _-]/gu, '').trim() || 'Set') +
  (x === 'csv'
    ? ' build list'
    : x === 'zip'
      ? ' production package'
      : x === 'png'
        ? ' stage view'
        : ' project') +
  '.' +
  x;
const showMessage = t => {
  byId('tag').textContent = t;
  setTimeout(() => showPieceTag(), 4000);
};
async function saveOrDownload(filename, data, type) {
  if (!platform.fileSaver) return showMessage('Saving files is not available in this copy yet.');
  try {
    await platform.fileSaver.save({
      filename,
      data: data instanceof Blob ? data : new Blob([data], { type }),
    });
  } catch (e) {
    showMessage('The file was not saved.');
  }
}
byId('file').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) openText(f.name, await f.text());
};
// A script goes into the draft box. A project replaces the set, and in the desktop app becomes the file Save writes to.
async function openText(name, text, fromDesk) {
  if (!/\.json$/i.test(name)) {
    try {
      app.project.draft = scriptText(name, text).slice(0, 250000);
      app.scriptStatus = '';
      app.tab = 'script';
      saveState();
      draw();
      byId('draft').scrollIntoView({ block: 'center' });
    } catch {
      app.scriptStatus = 'That script file could not be read.';
      draw();
    }
    return;
  }
  try {
    app.project = clean(JSON.parse(text));
    resetNextId();
    app.sceneIndex = 0;
    app.selectedPieceId = 0;
    app.scriptStatus = '';
    if (fromDesk) {
      await platform.desktop.adopt();
      app.nextChangeIsSaved = true;
    }
    commitChange(true);
  } catch {
    app.scriptStatus = 'That file is not a set builder project.';
    draw();
  }
}
async function openAny() {
  if (!platform.desktop) return byId('file').click();
  try {
    const f = await platform.desktop.openFile();
    if (!f) return;
    if (f.error) {
      app.scriptStatus =
        f.error === 'no_text'
          ? 'That PDF has no text to read. It may be a scanned image; try the script as a text or Final Draft file.'
          : f.error === 'too_large'
            ? 'That file is too large.'
            : 'That PDF could not be read.';
      app.tab = 'script';
      return draw();
    }
    openText(f.name, f.text, true);
  } catch {
    app.scriptStatus = 'That file could not be opened.';
    draw();
  }
}
async function saveDesk(as) {
  try {
    if ((await platform.desktop.saveProject(as)) === 'saved') showMessage('Saved.');
  } catch {
    showMessage('The project was not saved.');
  }
}
if (platform.desktop) {
  platform.fileSaver = {
    async save({ filename, data }) {
      if (
        (await platform.desktop.saveFile(filename, new Uint8Array(await data.arrayBuffer()))) ===
        'saved'
      )
        showMessage('Saved.');
    },
  };
  checkKey();
  byId('panel').addEventListener('change', e => {
    if (e.target.id === 'aiprov') {
      app.aiProvider = e.target.value;
      try {
        localStorage.setItem('setstage.ai', app.aiProvider);
      } catch {}
      app.aiKeySaved = false;
      checkKey();
      draw();
    }
  });
  platform.desktop.onMenu((cmd, arg) => {
    if (cmd === 'progress') {
      app.readProgress =
        arg?.parts > 1
          ? `Reading part ${arg.part} of ${arg.parts}. Each part can take a minute or two.`
          : '';
      if (app.scriptStatus === 'read' && app.tab === 'script') draw();
    } else if (cmd === 'open') openAny();
    else if (cmd === 'restore') {
      try {
        app.project = clean(JSON.parse(arg));
        resetNextId();
        app.sceneIndex = 0;
        app.selectedPieceId = 0;
        app.scriptStatus = '';
        commitChange(true, 'Unsaved work restored.');
      } catch {
        showMessage('The unsaved work could not be restored.');
      }
    }
  });
}
async function readScript(test) {
  const text = test ? TESTS[test].rows.join('\n') : app.project.draft.trim(),
    back = currentScene();
  if ((!platform.claudeAi && !(platform.desktop && app.aiKeySaved)) || app.scriptStatus === 'read')
    return;
  if (text.length < 20) {
    app.scriptStatus = 'Paste a scene first.';
    return draw();
  }
  if (text.length > (platform.desktop ? 250000 : 40000)) {
    app.scriptStatus = platform.desktop
      ? 'That script is longer than a full-length play. Read it an act at a time.'
      : 'That script is long. Paste up to about 25 pages at a time.';
    return draw();
  }
  const rows = text
    .split(/\r?\n/)
    .map(t => t.trim())
    .filter(Boolean);
  app.scriptStatus = 'read';
  app.readProgress = '';
  draw();
  readAbort = new AbortController();
  try {
    const j = platform.desktop
      ? await deskDraft(rows)
      : await platform.claudeAi.json(draftPrompt(rows, app.project.stage), {
          signal: readAbort.signal,
          modelTier: 'complex',
        });
    ingest(j, rows);
    const n = clean({
      ...j,
      stage: app.project.stage,
      draft: app.project.draft,
      prices: app.project.prices,
    });
    if (!n.scenes.some(s => s.pieces.length)) throw Error('empty');
    if (test) {
      const i = app.project.scenes.indexOf(back);
      if (i < 0) throw Error('gone');
      const all = [...app.project.scenes];
      all[i] = { ...n.scenes[0], title: back.title, test, live: true, rate: [] };
      app.project = clean({ ...app.project, scenes: all });
      app.selectedPieceId = 0;
      app.lightIndex = 0;
      app.scriptStatus = '';
      resetNextId();
      commitChange(true, 'New draft scored.');
    } else {
      const fixed = platform.desktop ? await repairAll(n) : 0;
      app.project = n;
      resetNextId();
      app.sceneIndex = 0;
      app.selectedPieceId = 0;
      app.scriptStatus = '';
      app.tab = 'script';
      const k = app.project.scenes.reduce(
        (t, s) => t + checkScene(s, app.project.stage).filter(c => c.fix).length,
        0,
      );
      commitChange(
        true,
        (fixed
          ? `Drafted, and ${fixed} problem${fixed > 1 ? 's' : ''} fixed automatically. `
          : 'Drafted. ') +
          (k ? `The Set tab lists ${k} still to fix.` : 'The set check found nothing left to fix.'),
      );
    }
  } catch (e) {
    const who = platform.desktop ? AI_NAME[app.aiProvider] : 'Claude';
    app.scriptStatus =
      readAbort.signal.aborted || e?.code === 'canceled'
        ? 'Stopped. Your current set is unchanged.'
        : (READ_ERR[e?.code]?.(who) ??
          'That script could not be turned into a set. Try one scene at a time.');
    draw();
  }
}
// Plain messages for the error codes from desktop/ai.mjs and claude.ai.
const READ_ERR = {
  no_key: w => `Add your ${w} API key first.`,
  bad_key: w => `${w} did not accept the key. Check it under AI service.`,
  rate_limited: w => `${w} is busy or a usage limit was reached. Try again in a minute.`,
  busy: w => `${w} is overloaded right now. Try again in a minute.`,
  network: w => `Could not reach ${w}. Check the internet connection.`,
  refused: w => `${w} declined to read this script.`,
  too_long: () =>
    'That part of the script was too long to answer in one go. Try fewer scenes at a time.',
  bad_request: w => `${w} turned the request down. Check that your account has credit.`,
  not_granted: w => `${w} needs your permission to read the script.`,
};
// After a desktop draft: ask the AI to repair each scene the checker flags, keeping a repair only if it helps.
// Stop cancels everything. Any other failure keeps the draft as drafted. Returns how many must-fix problems went away.
async function repairAll(n) {
  let fixed = 0;
  const must = s => checkScene(s, app.project.stage).filter(c => c.fix).length;
  for (let i = 0; i < n.scenes.length; i++) {
    const s = n.scenes[i],
      b = must(s);
    if (!b) continue;
    app.readProgress = `Fixing ${b} problem${b > 1 ? 's' : ''} in scene ${i + 1} of ${n.scenes.length}.`;
    if (app.tab === 'script') draw();
    try {
      const r = await repairScene(s, app.project.stage, async sc => {
        const a = await platform.desktop.repair(app.aiProvider, sc, app.project.stage);
        if (!a.ok) throw Object.assign(Error(a.code), { code: a.code });
        return a.json;
      });
      n.scenes[i] = r.scene;
      fixed += b - must(r.scene);
    } catch (e) {
      if (readAbort.signal.aborted || e.code === 'canceled') throw e;
      break;
    }
  }
  return fixed;
}
// The desktop app reads the script in its main process, which holds the key. Stop cancels the request there.
async function deskDraft(rows) {
  readAbort.signal.addEventListener('abort', () => platform.desktop.cancelDraft());
  const r = await platform.desktop.draft(app.aiProvider, rows, app.project.stage);
  if (!r.ok) throw Object.assign(Error(r.code), { code: r.code });
  return r.json;
}

// ---------- 3D: every part is a box, drawn in one instanced call, with a shadow map per light ----------
const canvas = byId('cv'),
  gl = canvas.getContext('webgl2', { antialias: true });
let boxCount = 0,
  boxData = new Float32Array(0),
  boxes = [],
  frameRequest = 0,
  gpu = null;
const multiplyMatrices = (a, b) => {
  const o = [];
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o.push(
        a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3],
      );
  return o;
};
const perspective = (f, a, n, r) => {
  const t = 1 / Math.tan(f / 2);
  return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, (2 * r * n) / (n - r), 0];
};
const cameraAxes = (e, t, up = [0, 1, 0]) => {
  const z = V.norm(V.sub(e, t)),
    x = V.norm(V.cross(up, z));
  return { x, y: V.cross(z, x), z };
};
const lookAt = (e, b) => [
  b.x[0],
  b.y[0],
  b.z[0],
  0,
  b.x[1],
  b.y[1],
  b.z[1],
  0,
  b.x[2],
  b.y[2],
  b.z[2],
  0,
  -V.dot(b.x, e),
  -V.dot(b.y, e),
  -V.dot(b.z, e),
  1,
];
const VERTEX_SHADER = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 c;layout(location=3)in vec3 s;layout(location=4)in float r;layout(location=5)in vec4 k;
uniform mat4 M;out vec3 W,Nn,Q,Ln;flat out vec3 Sz;flat out vec4 K;
vec3 ro(vec3 v){float a=cos(r),b=sin(r);return vec3(a*v.x+b*v.z,v.y,-b*v.x+a*v.z);}
void main(){Q=p*s;W=ro(Q)+c;Nn=ro(n);Ln=n;Sz=s;K=k;gl_Position=M*vec4(W,1);}`;
const FRAGMENT_SHADER = `#version 300 es
precision highp float;precision highp sampler2DArrayShadow;
in vec3 W,Nn,Q,Ln;flat in vec3 Sz;flat in vec4 K;out vec4 o;
uniform vec3 lp[6],ld[6],lc[6];uniform float lb[6];uniform mat4 lm[6];uniform int ln;uniform vec3 amb;uniform float grid;uniform sampler2DArrayShadow sh;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float fl=mod(K.a,10.);bool on=K.a>9.5;vec3 a=K.rgb;vec3 an=abs(Ln);vec2 u,s;
 if(an.x>.5){u=Q.zy;s=Sz.zy;}else if(an.y>.5){u=Q.xz;s=Sz.xz;}else{u=Q.xy;s=Sz.xy;}
 if(fl>2.5){o=vec4(pow(a,vec3(1./2.2)),1);if(on)o.rgb=mix(o.rgb,vec3(1,.25,.35),.3);return;}
 vec2 g=s.x>s.y?u:u.yx;
 if(fl>.5&&fl<1.5)a*=.82+.3*no(vec2(g.x*.06,g.y*2.4)+floor(W.x*.02));
 else if(fl>1.5){float b=floor(W.x/5.5);a*=.8+.35*h(vec2(b,3.))+.18*no(vec2(W.x*1.3,W.z*.05));float e=abs(fract(W.x/5.5)-.5);a*=1.-.5*smoothstep(.47,.5,e)*(1.-smoothstep(.1,.5,fwidth(W.x/5.5)));
  if(grid>.5&&an.y>.5){vec2 q=W.xz/12.;vec2 d=abs(fract(q-.5)-.5)/fwidth(q),d4=abs(fract(q/4.-.5)-.5)/fwidth(q/4.);a=mix(a,vec3(.55),.35*(1.-min(min(d.x,d.y),1.)));a=mix(a,vec3(.9),.6*(1.-min(min(d4.x,d4.y),1.)));}}
 else a*=.96+.08*no(u*.35);
 vec3 N=normalize(Nn);vec3 L=amb*(.72+.28*N.y+.1*N.z);
 for(int i=0;i<ln;i++){vec3 d=lp[i]-W;vec3 l=normalize(d);float nl=dot(N,l);if(nl<=0.)continue;float ca=dot(-l,ld[i]);float co=smoothstep(lb[i],mix(lb[i],1.,.3),ca);if(co<=0.)continue;
  vec4 q=lm[i]*vec4(W+N*.9,1);vec3 c=q.xyz/q.w*.5+.5;float v=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)v+=texture(sh,vec4(c.xy+vec2(x,y)/1100.,float(i),c.z-.0004));
  L+=lc[i]*nl*co*v/9.;}
 a*=L;vec2 e2=(s*.5-abs(u))/max(fwidth(u),vec2(1e-4));float e=1.-smoothstep(0.,1.4,min(e2.x,e2.y));if(fl<.2||(fl>.5&&fl<1.5))a*=1.-.28*e;
 vec3 r=pow(min(a,vec3(1)),vec3(1./2.2));if(on)r=mix(r,vec3(1,.25,.35),fl>.2&&fl<.5?.22:max(.1,e*.9));o=vec4(r,1);}`;
if (!gl) byId('nogl').style.display = 'grid';
else {
  const pr = f => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    return p;
  };
  const main = pr(FRAGMENT_SHADER),
    dep = pr('#version 300 es\nprecision lowp float;void main(){}'),
    va = gl.createVertexArray(),
    cube = [];
  for (let a = 0; a < 3; a++)
    for (const s of [-1, 1]) {
      const u = (a + 1) % 3,
        v = (a + 2) % 3,
        q = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ];
      if (s < 0) q.reverse();
      for (const [x, y] of q) {
        const p = [0, 0, 0],
          n = [0, 0, 0];
        p[a] = s / 2;
        p[u] = x / 2;
        p[v] = y / 2;
        n[a] = s;
        cube.push(...p, ...n);
      }
    }
  gl.bindVertexArray(va);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW);
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  [
    [2, 3, 0],
    [3, 3, 12],
    [4, 1, 24],
    [5, 4, 28],
  ].forEach(([i, n, o]) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o);
    gl.vertexAttribDivisor(i, 1);
  });
  const SZ = 1536,
    tx = gl.createTexture(),
    fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tx);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, SZ, SZ, 6);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
  ])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
  gpu = { main, dep, ib, tx, fb, SZ, u: (p, n) => gl.getUniformLocation(p, n) };
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
}
let sceneDirty = true;
function scene3d() {
  // rebuild the boxes
  const o = [];
  boxes = [];
  const put = (x, y, z, a, b, c, r, col, fl, id) => {
    o.push(x, y, z, a, b, c, r, ...col, fl);
    if (id) boxes.push({ x, y, z, a, b, c, r, id });
  };
  const [W, Dp] = app.project.stage;
  put(0, -4, 0, W, 8, Dp, 0, lin('#5a4a3c'), 2);
  put(0, -14, 0, 2400, 8, 2400, 0, lin('#2b2a2a'), 0);
  for (const p of currentScene().pieces) {
    const r = p.rot * D,
      c = Math.cos(r),
      s = Math.sin(r),
      f = p.id === app.selectedPieceId ? 10 : 0;
    for (const q of parts(p)) {
      if (q.hide) continue;
      const raw = q.c === 0,
        col = raw ? '#cda878' : q.c === 1 ? p.c1 : q.c === 2 ? p.c2 : q.c;
      const at = (y, sy, cl) =>
        put(
          p.x + c * q.x + s * q.z,
          p.y + y,
          p.z - s * q.x + c * q.z,
          q.sx,
          sy,
          q.sz,
          r,
          lin(cl),
          (q.glow ? 3 : q.leaf ? 0.3 : raw ? 1 : 0) + f,
          p.id,
        );
      const lo = q.y - q.sy / 2;
      if (q.split && lo < q.split && lo + q.sy > q.split) {
        at((lo + q.split) / 2, q.split - lo, p.c2);
        at((q.split + lo + q.sy) / 2, lo + q.sy - q.split, col);
      } else at(q.y, q.sy, q.split && lo < q.split ? p.c2 : col);
    }
  }
  if (app.viewOptions.man) {
    const x = W / 2 - 34,
      z = Dp / 2 - 34,
      k = lin('#9a9a9a');
    for (const s of [-1, 1]) {
      put(x + s * 4, 16, z, 6, 32, 6, 0, k, 0);
      put(x + s * 10.5, 42, z, 3.5, 24, 4, 0, k, 0);
    }
    put(x, 44, z, 17, 24, 8, 0, k, 0);
    put(x, 58, z, 4, 4, 4, 0, k, 0);
    put(x, 64, z, 6.5, 8.5, 7, 0, k, 0);
  }
  if (app.tab === 'light')
    currentScene().l.forEach((l, i) =>
      put(
        l.x,
        l.y,
        l.z,
        9,
        9,
        9,
        0.6,
        l.on ? lin(l.c) : [0.1, 0.1, 0.1],
        i === app.lightIndex ? 13 : 3,
      ),
    );
  boxData = new Float32Array(o);
  boxCount = o.length / 11;
  sceneDirty = true;
  showPieceTag();
  requestRender();
}
function showPieceTag() {
  const p = selectedPiece();
  byId('tag').textContent = p
    ? `${p.name}: ${ft(p.w)} wide, ${ft(p.h)} high${p.word && scriptLineOf(p) ? `. Script: “${scriptLineOf(p).t}”` : ''}`
    : 'Drag to orbit. Scroll or pinch to zoom. Shift-drag or two fingers to pan.';
}
const cameraEye = () => {
  const a = app.camera.az * D,
    e = app.camera.el * D,
    c = Math.cos(e);
  return [
    app.camera.t[0] + app.camera.dist * Math.sin(a) * c,
    app.camera.t[1] + app.camera.dist * Math.sin(e),
    app.camera.t[2] + app.camera.dist * Math.cos(a) * c,
  ];
};
const cameraBasis = () => {
    const e = cameraEye(),
      a = app.camera.az * D;
    return {
      e,
      b: cameraAxes(
        e,
        app.camera.t,
        app.camera.el > 89 ? [-Math.sin(a), 0, -Math.cos(a)] : [0, 1, 0],
      ),
    };
  },
  FOV = 38 * D;
const requestRender = () => {
  frameRequest ||= requestAnimationFrame(render);
};
function render() {
  frameRequest = 0;
  if (!gl) return;
  const w = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)),
    h = Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2));
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const work = app.viewOptions.work,
    ls = work
      ? [L('w', '#ffffff', 0.5, 80, -120, 260, 260, 0, -30)]
      : currentScene().l.filter(l => l.on);
  const mats = ls.map(l => {
    const e = [l.x, l.y, l.z],
      b = cameraAxes(e, [l.tx, l.ty, l.tz + 0.01]);
    return {
      e,
      d: b.z.map(v => -v),
      m: multiplyMatrices(perspective(Math.min(l.b * 1.08 + 2, 120) * D, 1, 20, 900), lookAt(e, b)),
    };
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.ib);
  if (sceneDirty) {
    gl.bufferData(gl.ARRAY_BUFFER, boxData, gl.DYNAMIC_DRAW);
    gl.useProgram(gpu.dep);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.fb);
    gl.viewport(0, 0, gpu.SZ, gpu.SZ);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    mats.forEach((q, i) => {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gpu.tx, 0, i);
      gl.drawBuffers([gl.NONE]);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(gpu.u(gpu.dep, 'M'), false, q.m);
      const n = boxCount - (app.tab === 'light' ? currentScene().l.length : 0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    sceneDirty = false;
  }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0.1, 0.098, 0.098, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(gpu.main);
  const { e, b } = cameraBasis(),
    u = n => gpu.u(gpu.main, n);
  gl.uniformMatrix4fv(
    u('M'),
    false,
    multiplyMatrices(perspective(fieldOfView(), w / h, 8, 4000), lookAt(e, b)),
  );
  gl.uniform1i(u('ln'), ls.length);
  gl.uniform1f(u('grid'), app.viewOptions.grid ? 1 : 0);
  const am = work ? 0.62 : currentScene().amb;
  gl.uniform3f(u('amb'), am, am, am);
  if (ls.length) {
    gl.uniform3fv(
      u('lp'),
      mats.flatMap(m => m.e),
    );
    gl.uniform3fv(
      u('ld'),
      mats.flatMap(m => m.d),
    );
    gl.uniform3fv(
      u('lc'),
      ls.flatMap(l => lin(l.c).map(v => v * l.i * 1.5)),
    );
    gl.uniform1fv(
      u('lb'),
      ls.map(l => Math.cos((l.b / 2) * D)),
    );
    gl.uniformMatrix4fv(
      u('lm'),
      false,
      mats.flatMap(m => m.m),
    );
  }
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, boxCount);
}
const fieldOfView = () => {
  const a = canvas.clientWidth / canvas.clientHeight;
  return a > 1.15 ? FOV : 2 * Math.atan((Math.tan(FOV / 2) * 1.15) / a);
}; // keep the full width in view on narrow screens
new ResizeObserver(requestRender).observe(canvas);
canvas.addEventListener('webglcontextlost', () => {
  byId('nogl').style.display = 'grid';
});

// ---------- 3D controls ----------
function pointerRay(ev) {
  const r = canvas.getBoundingClientRect(),
    { e, b } = cameraBasis(),
    t = Math.tan(fieldOfView() / 2),
    x = ((((ev.clientX - r.left) / r.width) * 2 - 1) * t * r.width) / r.height,
    y = (1 - ((ev.clientY - r.top) / r.height) * 2) * t;
  return { e, d: V.norm([0, 1, 2].map(i => b.x[i] * x + b.y[i] * y - b.z[i])) };
}
function pick(ev) {
  const { e, d } = pointerRay(ev);
  let best = null;
  for (const q of boxes) {
    const c = Math.cos(q.r),
      s = Math.sin(q.r),
      X = e[0] - q.x,
      Z = e[2] - q.z,
      o = [c * X - s * Z, e[1] - q.y, s * X + c * Z],
      v = [c * d[0] - s * d[2], d[1], s * d[0] + c * d[2]],
      k = [q.a / 2, q.b / 2, q.c / 2];
    let a = 0,
      b = 1e9;
    for (let i = 0; i < 3; i++) {
      const p = (-k[i] - o[i]) / (v[i] || 1e-9),
        r = (k[i] - o[i]) / (v[i] || 1e-9);
      a = Math.max(a, Math.min(p, r));
      b = Math.min(b, Math.max(p, r));
    }
    if (a <= b && (!best || a < best.t)) best = { t: a, id: q.id, y: e[1] + d[1] * a };
  }
  return best;
}
const pointerOnPlane = (ev, y) => {
  const { e, d } = pointerRay(ev),
    t = (y - e[1]) / d[1];
  return t > 0 && t < 3000 ? [e[0] + d[0] * t, e[2] + d[2] * t] : null;
};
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
addEventListener('keydown', e => {
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === 'z' &&
    !/^(text|)$/.test(e.target.type ?? 'x') &&
    e.target.tagName !== 'TEXTAREA'
  ) {
    e.preventDefault();
    goToHistory(app.historyIndex + (e.shiftKey ? 1 : -1));
  }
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
  cancelAnimationFrame(frameRequest);
  render();
  canvas.toBlob(b => {
    app.selectedPieceId = k;
    scene3d();
    saveOrDownload(fileName('png'), b);
  }, 'image/png');
};

// ---------- start ----------
function start(d) {
  try {
    const j = d?.P || JSON.parse(localStorage.getItem('setbuilder.v2') || 'null');
    if (j) {
      app.project = clean(j);
      app.selectedPieceId = 0;
    }
  } catch {}
  if (!d) {
    try {
      if (!localStorage.getItem('setbuilder.tests')) {
        app.tab = 'score';
        localStorage.setItem('setbuilder.tests', '1');
      }
    } catch {}
  }
  if (d) {
    app.sceneIndex = clamp(num(d.si, 0), 0, app.project.scenes.length - 1);
    if (PANELS[d.tab]) app.tab = d.tab;
    if (d.view) app.camera = d.view;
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
window.claude?.hot?.snapshot?.(() => ({
  P: app.project,
  si: app.sceneIndex,
  tab: app.tab,
  view: app.camera,
}));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
window.claude
  ?.use?.('sample')
  .then(s => {
    platform.claudeAi = s;
    if (app.tab === 'script') draw();
  })
  .catch(() => {});
window.claude
  ?.use?.('downloads')
  .then(s => {
    platform.fileSaver = s;
    byId('shot').hidden = !s;
    draw();
  })
  .catch(() => {});
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname))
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

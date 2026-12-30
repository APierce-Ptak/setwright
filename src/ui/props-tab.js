// The Props tab: hand props, each linked to the script line that calls for it. Props are never
// built, so they stay off the cut list.

import { has, rx, cap, at } from '../engine/link.js';
import { propBroken, findProps, propsCsv, propWords, PROP_VOC } from '../engine/props.js';
import { ids } from '../engine/sample.js';
import { esc } from '../engine/units.js';
import { byId, scrollPanelToTop, showDialog } from './dom.js';
import { saveOrDownload } from './files.js';
import { fixArticle } from './script-links.js';
import { currentScene, sceneProps, selectedProp, app, draw, commitChange } from './state.js';

// ---------- Props tab: hand props, each linked to the script line that calls for it ----------
// The tab itself: the selected prop, or the list of props in this scene.
export function propsPanel() {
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
}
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

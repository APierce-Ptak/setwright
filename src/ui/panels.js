// The side panel: the HTML for each tab, drawn from the app state by drawScreen().

import { propsPanel } from './props-tab.js';
import { score, RATE } from '../engine/benchmark.js';
import { TESTS } from '../engine/test-plays.js';
import { IO } from '../engine/exchange.js';
import { has, at } from '../engine/link.js';
import { TYPES, MAT, matName } from '../engine/parts.js';
import { MOOD } from '../engine/sample.js';
import { buildOnce, shifts } from '../engine/shift.js';
import { takeoff } from '../engine/takeoff.js';
import { esc, ft, frac } from '../engine/units.js';
import { byId, typeOptions } from './dom.js';
import { AI_NAME } from './reading.js';
import {
  currentScene,
  sceneProps,
  isLinkBroken,
  app,
  platform,
  selectedPiece,
  sceneChecks,
  scriptLineOf,
} from './state.js';
import { scene3d } from './view-3d.js';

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
export const PANELS = {
  props: propsPanel,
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
// Redraw the side panel, the scene list and the 3D view from the app state.
export function drawScreen() {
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
// Scene changes for the Build tab: one block per change, strikes first, positions in stage
// directions.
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
// The Set check list: each problem selects the piece it is about.
function checkList(s) {
  const c = sceneChecks(s);
  if (!c.length)
    return `<p class="why"><b>Set check:</b> nothing overlaps, every entrance is clear, everything fits on the stage, the audience can see the entrances and the pieces the script names, and every piece links to the script.</p>`;
  return `<h3>Set check: ${c.length} to look at</h3><div class="list">${c.map(x => `<button data-find="${x.ids[0]}"><span class="${x.fix ? 'warn' : ''}">${x.fix ? 'Fix' : 'Check'}</span><span>${esc(x.text)}</span></button>`).join('')}</div>
  <p class="s">Sightlines are a guide: twenty seats across a raked house, eye height fixed, no balcony and no heads in front. The tool does not check structural strength.</p>`;
}

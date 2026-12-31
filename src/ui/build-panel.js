// The Build tab: approval, the total, what to buy with editable prices, scene changes, files for
// other tools, plywood layouts and the cut list. All numbers come from takeoff(); none are typed
// here.
import { budgetStatus, costByPiece, showCost } from '../engine/budget.js';
import { PACKAGE_FILES } from '../engine/exchange.js';
import { MATERIALS, materialName } from '../engine/parts.js';
import { buildOnce, shifts } from '../engine/shift.js';
import { takeoff } from '../engine/takeoff.js';
import { esc, formatFraction } from '../engine/units.js';
import { when, each, flag, money, duration } from './html.js';
import { changeTiming } from '../engine/shift-timing.js';
import { shopHours } from '../engine/shop-hours.js';
import { app, currentScene, platform } from './state.js';
import { stockBox } from './stock-box.js';

// A small color square before a paint in the To buy list.
const SWATCH_STYLE = 'display:inline-block;width:14px;height:14px;vertical-align:-2px';

// The scenes the Build tab counts: this scene, or all scenes with a piece used again in a later
// scene counted once.
export function scenesToBuild() {
  if (app.buildScope !== 'all') return { scenes: [currentScene()], once: null };
  const once = buildOnce(app.project.scenes);
  return { scenes: once.scenes, once };
}

export function buildPanel() {
  const scene = currentScene();
  const allScenes = app.buildScope === 'all';
  const { scenes, once } = scenesToBuild();
  const list = takeoff(scenes, app.project.prices, app.project.stock);
  const approved = allScenes ? app.project.scenes.every(s => s.approved) : scene.approved;
  return `<div class="row"><h2>${approved ? 'Approved for build' : 'Draft build list'}</h2>${when(
    !allScenes,
    `<button class="x ${approved ? '' : 'go'}" data-a="ok">${
      approved ? 'Reopen' : 'Approve set'
    }</button>`,
  )}</div>
  <label>Show<select id="scope"><option value="scene">This scene</option><option
    value="all"${flag('selected', allScenes)}>All scenes together</option></select></label>
  <p><span class="big" id="tot">${money(list.total)}</span><br><span class="s">Placeholder
    prices, before tax and labor. Type your supplier's price in any row.</span></p>
  ${shopTime(scenes)}
  ${budgetBox()}
  ${stockBox(list, scenes)}
  ${when(once?.reused, countedOnceNote(once?.reused))}
  ${when(list.warn.length, technicalDirectorNote(list.warn))}
  ${toBuy(list)}
  <p class="s">Paint covers ${Math.round(list.area)} sq ft, two coats. Screws, glue and braces are
    estimates.</p>
  <div class="row">${when(
    platform.fileSaver,
    '<button class="go" data-a="csv">Download as CSV</button>',
  )}<button data-a="copycsv">Copy build list</button></div>
  <p class="s" id="msg" role="status"></p>
  ${when(once && app.project.scenes.length > 1, sceneChanges())}
  ${handOff()}
  ${plywoodLayouts(list.lay)}
  ${cutList(list.cuts, allScenes)}`;
}

// Shop hours for the build list shown, rounded: estimates are no finer than half an hour. With a
// labor rate, what that labor costs.
function shopTime(scenes) {
  const hours = shopHours(scenes, app.project.stock);
  const rate = app.project.laborRate;
  const round = value => (value >= 10 ? Math.round(value) : Math.round(value * 2) / 2);
  const days = hours.total / 8;
  return `<p class="s">Shop time: about ${round(hours.total)} hours (cutting ${round(
    hours.cutting,
  )}, assembly ${round(hours.assembly)}, painting ${round(hours.painting)})${when(
    days >= 1,
    `, about ${round(days)} working days for one person`,
  )}. A rough estimate from the build list.${when(
    rate,
    ` Labor: about ${money(hours.total * rate)}.`,
  )}</p><label>Labor rate, $ per hour<input id="laborrate" inputmode="decimal" size="6"
    value="${rate || ''}" placeholder="none"></label>`;
}

// The whole show's budget, how far over or under the show's cost (materials, plus labor when a
// rate is given) it is, and a button that finds what drives the cost.
function budgetBox() {
  const { budget, prices, stock, laborRate } = app.project;
  const cost = showCost(buildOnce(app.project.scenes).scenes, prices, stock, laborRate);
  const status = budgetStatus(cost.total, budget);
  const verdict = !status
    ? ''
    : status.over > 0
      ? `<b>${money(status.over)} over</b> budget`
      : `${money(-status.over)} under budget`;
  const breakdown = laborRate
    ? `${money(cost.materials)} materials + ${money(cost.labor)} labor = `
    : '';
  return `<label>Budget for the whole show, $<input id="budget" inputmode="decimal"
    value="${budget || ''}" placeholder="none"></label>${when(
      status,
      `<p class="${status?.over > 0 ? 'why' : 's'}">Whole show: ${breakdown}${money(cost.total)},
      ${verdict}. With placeholder prices${
        laborRate ? ' and estimated hours' : ''
      } this is a rough guide.</p>`,
    )}<button data-a="drivers">Show what drives the cost</button><div id="drivers"></div>`;
}

// The pieces that add the most to the build list shown, and what plain walls would save. Worked
// out on request: it runs the take-off again once per piece, too slow for every redraw.
export function costDrivers() {
  const rows = costByPiece(scenesToBuild().scenes, app.project.prices, app.project.stock).filter(
    row => row.cost > 0,
  );
  if (!rows.length) return '<p class="s">Nothing here is built, so nothing adds cost.</p>';
  const paneled = rows.filter(row => row.plainSaves > 0);
  const plainTotal = paneled.reduce((sum, row) => sum + row.plainSaves, 0);
  return `<table><thead><tr><th>Piece</th><th>Scene</th><th class="n">Adds</th></tr></thead>
    <tbody>${each(
      rows.slice(0, 5),
      row => `<tr><td>${esc(row.name)}</td><td><small>${esc(row.scene)}</small></td>
        <td class="n">${money(row.cost)}</td></tr>`,
    )}</tbody></table><p class="s">Each amount is how much the total drops without that piece.
    They do not add up to the total, because pieces share plywood sheets and lumber.</p>${when(
      paneled.length,
      `<p class="why"><b>Savings idea:</b> plain walls instead of paneling would save about
      ${money(plainTotal)} on ${paneled.map(row => esc(row.name)).join(', ')}.</p>`,
    )}`;
}

function countedOnceNote(reused) {
  const many = reused > 1;
  return `<p class="why"><b>Counted once:</b> ${reused} piece${many ? 's appear' : ' appears'}
    again in a later scene and ${many ? 'are' : 'is'} not built twice. A piece counts as the same
    when its type and size match and its name or paint matches.</p>`;
}

// Never claim the tool checks strength (CLAUDE.md).
function technicalDirectorNote(pieces) {
  return `<p class="why"><b>Have a technical director check:</b> ${pieces.map(esc).join(', ')}.
    These carry people or stand tall. This tool does not verify strength.</p>`;
}

// What to buy, one row per item, with the price editable. Prices are placeholders until edited.
function toBuy(list) {
  const swatch = color => `<span class="sw" style="background:${color};${SWATCH_STYLE}"></span> `;
  return `<h3>To buy</h3><table><thead><tr><th>Item</th><th class="n">Qty</th>
    <th class="n">Each, $</th><th class="n">Total</th></tr></thead><tbody>${each(
      list.items,
      (item, n) => `<tr><td>${when(item.c, swatch(item.c))}${esc(item.n)}</td>
        <td class="n">${item.q}</td>
        <td class="n"><input id="pr${n}" inputmode="decimal" aria-label="Price of ${esc(item.n)}"
          data-k="${esc(item.k)}" value="${+item.p.toFixed(2)}"></td>
        <td class="n">${money(item.q * item.p)}</td></tr>`,
    )}</tbody></table>`;
}

// Scene changes, with all scenes together: one block per change, strikes first, positions in
// stage directions.
function sceneChanges() {
  const count = (n, word, words) => `${n} ${n > 1 ? words : word}`;
  const where = move =>
    move.do === 'Strike' ? move.from : move.do === 'Set' ? move.to : `${move.from} → ${move.to}`;
  const crew = app.project.crew;
  return `<h3>Scene changes</h3><p class="s">What the crew strikes, sets and moves between scenes.
    Stage left and right are the actor's, facing the audience; distances are from center.</p>
  <label>Crew for scene changes<input id="crew" inputmode="numeric" size="3" value="${crew}">
    </label><p class="s">Times are rough estimates from each piece's size, not measured.
    Rehearse the change to know.</p>
  ${each(
    shifts(app.project.scenes),
    change => `<details><summary>${esc(change.from)} → ${esc(change.to)}: ${
      change.moves.length ? count(change.moves.length, 'change', 'changes') : 'no changes'
    }${when(change.stays, `, ${count(change.stays, 'stays', 'stay')} put`)}${timing(
      changeTiming(change, crew),
    )}</summary>
    <table><tbody>${each(
      change.moves,
      move => `<tr><td><b>${move.do}</b></td><td>${esc(move.piece)}</td>
        <td><small>${esc(where(move))}</small></td></tr>`,
    )}</tbody></table></details>`,
  )}
  ${when(
    platform.fileSaver,
    '<button data-a="shiftcsv">Save shift plot for a spreadsheet</button>',
  )}`;
}

// ', about 55 s', and a warning when a piece needs more people than the crew has.
function timing({ seconds, crewNeeded, shortHanded }) {
  if (!seconds) return '';
  return `, about ${duration(seconds)}${when(shortHanded, ` <b>(needs ${crewNeeded} crew)</b>`)}`;
}

// The files in the production package, who each is for, and the buttons that save them.
function handOff() {
  return `<h3>Hand off to other tools</h3><p class="s">One .zip for this scene, with a file for each
    department.</p><table><tbody>${each(
      PACKAGE_FILES.filter(file => file.who),
      file => `<tr><td><b>${file.file}</b><br><small>${file.what}</small></td>
        <td>${file.who}</td></tr>`,
    )}</tbody></table>${when(
      platform.fileSaver,
      '<button class="go" data-a="pack">Download production package</button>',
    )}${when(
      platform.fileSaver,
      '<button data-a="tapeout">Save rehearsal tape-out for every scene</button>',
    )}${when(
      platform.desktop,
      `<button data-a="planpdf">Save ground plans for every scene (PDF, 11 × 17)</button><button
      data-a="sheetpdf">Save build sheets for every piece (PDF, 11 × 17)</button>`,
    )}`;
}

// Each 4 x 8 ft sheet of plywood as a small drawing, with every part's size where it fits.
function plywoodLayouts(layouts) {
  const part = ([x, y, width, height]) =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#d9b382" stroke="#4a3319"
      stroke-width=".5"/>${when(
        width > 16 && height > 6,
        `<text x="${x + width / 2}" y="${y + height / 2 + 1.6}" font-size="4.6" text-anchor="middle"
        fill="#2a1c0c">${formatFraction(width)}×${formatFraction(height)}</text>`,
      )}`;
  const sheet = s => `<svg viewBox="-.5 -.5 97 49" role="img"
    aria-label="Sheet with ${s.c.length} parts"><rect width="96" height="48" fill="none"
      stroke="currentColor" stroke-width=".5"/>${each(s.c, part)}</svg>`;
  return `<h3>Plywood layouts</h3><p class="s">Each block is a 4 × 8 ft sheet, with ⅛ in saw cuts
    allowed.</p>${each(
      layouts,
      ([material, sheets]) =>
        `<div><b>${MATERIALS[material]}</b>, ${sheets.length} sheet${
          sheets.length > 1 ? 's' : ''
        }</div><div class="sheets">${each(sheets, sheet)}</div>`,
    )}`;
}

// The cut list: one table per piece (and per scene, with all scenes together).
function cutList(cuts, allScenes) {
  const groupOf = cut => cut.s + '|' + cut.p;
  const groups = [...new Set(cuts.map(groupOf))].map(key => cuts.filter(c => groupOf(c) === key));
  const row = cut => `<tr><td style="width:36px">${cut.q}</td><td>${esc(cut.n)}<br>
    <small>${esc(materialName(cut.m))}</small></td>
    <td class="n">${cut.size.map(v => formatFraction(v) + '"').join(' × ')}</td></tr>`;
  return `<h3>Cut list</h3>${each(
    groups,
    group =>
      `<table><thead><tr><th colspan="3">${esc(group[0].p)}${when(
        allScenes,
        ` <small>${esc(group[0].s)}</small>`,
      )}</th></tr></thead><tbody>${each(group, row)}</tbody></table>`,
  )}`;
}

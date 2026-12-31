// Props tables: the sheets stage managers tape to the backstage tables, one stage left and one
// stage right, showing where each prop is laid out before the show. Read from the props
// tracking rows, so a prop carried on from the scene before needs no second spot, and a prop
// that comes back after skipping scenes is preset again. A printable page for the whole show.
// Every text may come from a script or an AI, so all of it is escaped. No DOM.
import { propsTracking } from './props-tracking.js';
import { esc } from './units.js';

// Which list each preset side goes on. Carried props have no side and are left out.
const LIST_FOR_SIDE = {
  'Stage left': 'left',
  'Stage right': 'right',
  'On stage': 'onStage',
  'Not placed': 'notPlaced',
};

// The props on each table, in scene order: { left, right, onStage, notPlaced } of tracking rows.
export function propsTable(scenes) {
  const table = { left: [], right: [], onStage: [], notPlaced: [] };
  for (const row of propsTracking(scenes)) if (row.side) table[LIST_FOR_SIDE[row.side]].push(row);
  return table;
}

// One table's rows: the prop, the scene it is preset for, who uses it and the preset as typed.
function tableSection(heading, rows) {
  const body = rows.length
    ? `<table><thead><tr><th>Prop</th><th>Scene</th><th>Used by</th><th>Preset</th>
</tr></thead><tbody>${rows
        .map(
          row =>
            `<tr><td><b>${esc(row.prop)}</b></td><td>${esc(row.scene)}</td>` +
            `<td>${esc(row.who)}</td><td>${esc(row.startsAt)}</td></tr>`,
        )
        .join('\n')}</tbody></table>`
    : '<p class="none">Nothing here.</p>';
  return `<section><h2>${esc(heading)}</h2>${body}</section>`;
}

// An 11 x 17 landscape page: the two side tables next to each other, as they stand
// backstage, then props preset on stage and props with no preset. No scripts, loads nothing.
export function propsTableHtml(project) {
  const table = propsTable(project.scenes);
  const title = `${project.name} props tables`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(title)}</title><style>
@page{size:17in 11in;margin:.5in}
body{font:11pt Arial,Helvetica,sans-serif;margin:0}
h1{font-size:18pt;margin:0 0 4pt}
h2{font-size:13pt;border-bottom:2px solid #000;margin:14pt 0 4pt}
.sides{display:flex;gap:.4in}.sides section{flex:1}
table{width:100%;border-collapse:collapse}
th,td{border:1px solid #888;padding:4pt 6pt;text-align:left;vertical-align:top}
th{background:#eee}tr{break-inside:avoid}
.note,.none{color:#555}
</style></head><body>
<h1>${esc(title)}</h1>
<p class="note">The side comes from each prop's preset: SL or stage left goes on the stage left
table, SR or stage right on the stage right table. A prop carried on from the scene before is
already out and is not listed again.</p>
<div class="sides">${tableSection('Stage left table', table.left)}
${tableSection('Stage right table', table.right)}</div>
${tableSection('Preset on stage', table.onStage)}
${tableSection('No preset yet', table.notPlaced)}
<p class="note">Drawn with Setwright</p>
</body></html>`;
}

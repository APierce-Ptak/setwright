// Builds the period test report (HTML) and the review sheet (CSV). Plain Node, no Electron.
// Everything the AI wrote is hostile data: escaped for HTML, and guarded against spreadsheet
// formulas in CSV.
import { esc } from '../src/engine/units.js';
import { TESTS } from '../src/engine/benchmark.js';
import { PERIOD_KEY } from '../src/engine/period.js';

const pct = x => Math.round(x * 100) + '%';
// A cell starting with = + - @ can run as a formula in Excel, so prefix it with an apostrophe.
export const cell = v => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};
export const csvRow = a => a.map(cell).join(',');

const HISTORY_COLS = [
  'date',
  'provider',
  'model',
  'prompt_version',
  'key_version',
  'runs',
  'doll',
  'earnest',
  'macbeth',
  'overall',
  'practice',
];
export const historyHeader = () => csvRow(HISTORY_COLS);
export function historyRow(run) {
  const s = run.summary;
  return csvRow([
    run.date,
    run.provider,
    run.model,
    run.promptVersion,
    run.keyVersion,
    run.runs,
    ...Object.keys(PERIOD_KEY).map(k => pct(s[k]?.mean ?? 0)),
    pct(run.overall),
    run.practice ? 'yes' : 'no',
  ]);
}

// One row per detail the AI gave, with empty Verdict and Notes columns for a designer.
export function reviewCsv(run) {
  const out = [
    csvRow([
      'Play',
      'Run',
      'Section',
      'Detail',
      'AI confidence',
      'Verdict (correct / plausible / wrong / vague)',
      'Notes',
    ]),
  ];
  for (const [test, results] of Object.entries(run.results))
    results.forEach((r, i) => {
      const a = r.answer;
      if (!a) return;
      const row = (sec, detail, conf = '') =>
        out.push(csvRow([PERIOD_KEY[test].play, i + 1, sec, detail, conf, '', '']));
      const s = a.setting || {};
      row(
        'Setting',
        `${s.year} (${s.year_note}); ${s.place}, ${s.country}; ${s.social_class}; ${s.season}, ${s.time_of_day}`,
      );
      row(
        'Walls',
        `${a.walls?.treatment} | Wallpaper: ${a.walls?.wallpaper} | Moldings: ${a.walls?.moldings}`,
        a.walls?.confidence,
      );
      row('Wood', a.wood?.species_and_finish, a.wood?.confidence);
      row(
        'Lighting',
        `Sources: ${(a.lighting?.sources || []).join('; ')} | Fixtures: ${(a.lighting?.fixtures || []).join('; ')}`,
        a.lighting?.confidence,
      );
      for (const p of a.paint || [])
        row('Paint', `${p.name} ${p.hex}, ${p.use}. Basis: ${p.basis}`);
      row(
        'Furniture',
        `${a.furniture?.style}: ${(a.furniture?.pieces || []).join('; ')}`,
        a.furniture?.confidence,
      );
      const b = a.build || {};
      row(
        'Build',
        `Doors: ${b.doors} | Windows: ${b.windows} | Floor: ${b.floor} | Heating: ${b.heating} | Other: ${b.other}`,
        b.confidence,
      );
    });
  return out.join('\r\n') + '\r\n';
}

const brief = a => {
  if (!a) return '';
  const s = a.setting || {},
    sw = h => (/^#[0-9a-f]{6}$/i.test(h) ? `<span class="sw" style="background:${h}"></span>` : '');
  const li = (k, v, c) =>
    `<tr><th>${k}</th><td>${esc(v)}${c ? ` <small>(${esc(c)} confidence)</small>` : ''}</td></tr>`;
  return `<table class="brief">${li('Setting', `${s.year}: ${s.place}, ${s.country}. ${s.social_class}. ${s.season}, ${s.time_of_day}. ${s.year_note}`)}
  ${li('Walls', `${a.walls?.treatment} Wallpaper: ${a.walls?.wallpaper} Moldings: ${a.walls?.moldings}`, a.walls?.confidence)}
  ${li('Wood', a.wood?.species_and_finish, a.wood?.confidence)}
  ${li('Lighting', `${(a.lighting?.sources || []).join('; ')}. Fixtures: ${(a.lighting?.fixtures || []).join('; ')}`, a.lighting?.confidence)}
  <tr><th>Paint</th><td>${(a.paint || []).map(p => `<div>${sw(p.hex)}${esc(p.name)} <code>${esc(p.hex)}</code>, ${esc(p.use)}. <small>Basis: ${esc(p.basis)}</small></div>`).join('')}</td></tr>
  ${li('Furniture', `${a.furniture?.style}: ${(a.furniture?.pieces || []).join('; ')}`, a.furniture?.confidence)}
  ${li(
    'Build',
    Object.entries(a.build || {})
      .filter(([k]) => !['lines', 'confidence'].includes(k))
      .map(([k, v]) => `${k}: ${v}`)
      .join('. '),
    a.build?.confidence,
  )}
  ${a.cautions?.length ? li('AI is unsure about', a.cautions.join(' | ')) : ''}</table>`;
};

export function reportHtml(run, history = []) {
  const T = Object.keys(PERIOD_KEY);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Period test ${esc(run.date)}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>body{font:15px/1.45 system-ui,sans-serif;max-width:1000px;margin:24px auto;padding:0 16px;color:#1d1b1b}h1{font-size:24px}h2{margin-top:36px;border-top:2px solid #ddd;padding-top:16px}
table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border-bottom:1px solid #e3dfdf;padding:6px 8px;text-align:left;vertical-align:top}th{width:150px;color:#555;font-weight:600}
.ok{color:#17663a;font-weight:700}.no{color:#a3142a;font-weight:700}.sw{display:inline-block;width:14px;height:14px;border:1px solid #0004;border-radius:3px;margin-right:6px;vertical-align:-2px}
.warn{background:#fff2cc;padding:10px 12px;border-radius:6px}small{color:#666}details{margin:8px 0}summary{cursor:pointer;font-weight:600}.brief th{width:120px}</style></head><body>
<h1>Period test, ${esc(run.date)}</h1>
${run.practice ? '<p class="warn"><b>Practice run.</b> These answers are made up by the test itself to check that scoring and reports work. They did not come from any AI and say nothing about AI quality.</p>' : ''}
<p>${esc(run.provider === 'anthropic' ? 'Claude' : 'ChatGPT')}, model <code>${esc(run.model)}</code>. ${run.runs} run(s) per play. Prompt version ${run.promptVersion}, answer key version ${run.keyVersion}.</p>
<p class="warn">The answer key was drafted by Claude and has not been checked by a set designer. A score shows how often the AI matched it, not that the AI is right. Use review.csv for a designer's verdict.</p>
<table><tr><th>Play</th><th>Average score</th><th>Runs answered</th><th>Years given</th></tr>
${T.map(k => {
  const s = run.summary[k];
  return `<tr><td>${esc(PERIOD_KEY[k].play)}</td><td><b>${pct(s.mean)}</b></td><td>${s.answered} of ${s.runs}</td><td>${esc(s.years.join(', '))}</td></tr>`;
}).join('')}
<tr><td><b>All three</b></td><td><b>${pct(run.overall)}</b></td><td></td><td></td></tr></table>
${history.length ? `<h2>Score history</h2><table><tr>${HISTORY_COLS.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${history.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table>` : ''}
${T.map(k => {
  const s = run.summary[k],
    v = TESTS[k].video,
    results = run.results[k];
  return `<h2>${esc(PERIOD_KEY[k].play)}: ${pct(s.mean)}</h2>
<table><tr><th>Check</th><th>Passed</th><th>Why it matters</th></tr>${s.checks.map((c, i) => `<tr><td>${esc(c.group)}: ${esc(c.name)}</td><td class="${c.rate === 1 ? 'ok' : c.rate === 0 ? 'no' : ''}">${pct(c.rate)}</td><td><small>${esc(PERIOD_KEY[k].checks[i]?.[2] ?? results.find(r => r.score)?.score.checks[i]?.why ?? '')}</small></td></tr>`).join('')}</table>
<p><small>For comparison, ${esc(v.what)}: ${v.notes.map(n => esc(n[0])).join(' ')}</small></p>
${results
  .map(
    (
      r,
      i,
    ) => `<details><summary>Run ${i + 1}: ${r.score ? `${r.score.passed} of ${r.score.total} checks` : `no answer (${esc(r.error)})`}</summary>
${
  r.score
    ? `<p>${
        r.score.checks
          .filter(c => !c.ok)
          .map(c => `<span class="no">Missed:</span> ${esc(c.name)} <small>(${esc(c.got)})</small>`)
          .join('<br>') || '<span class="ok">Every check passed.</span>'
      }</p>`
    : ''
}${brief(r.answer)}</details>`,
  )
  .join('')}`;
}).join('')}
</body></html>`;
}

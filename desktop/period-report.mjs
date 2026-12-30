// Builds the period test report (HTML) and the review sheet (CSV). Plain Node, no Electron.
// Everything the AI wrote is hostile data: escaped for HTML, and guarded against spreadsheet
// formulas in CSV.
import { csvCell, esc } from '../src/engine/units.js';
import { TESTS } from '../src/engine/benchmark.js';
import { PERIOD_KEY } from '../src/engine/period.js';

const percent = fraction => Math.round(fraction * 100) + '%';
// Kept under its old name for callers.
export const cell = csvCell;
export const csvRow = values => values.map(csvCell).join(',');

const HISTORY_COLUMNS = [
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
export const historyHeader = () => csvRow(HISTORY_COLUMNS);
export function historyRow(run) {
  const summary = run.summary;
  return csvRow([
    run.date,
    run.provider,
    run.model,
    run.promptVersion,
    run.keyVersion,
    run.runs,
    ...Object.keys(PERIOD_KEY).map(play => percent(summary[play]?.mean ?? 0)),
    percent(run.overall),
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
    results.forEach((result, i) => {
      const answer = result.answer;
      if (!answer) return;
      const row = (section, detail, confidence = '') =>
        out.push(csvRow([PERIOD_KEY[test].play, i + 1, section, detail, confidence, '', '']));
      const { walls, wood, lighting, furniture } = answer;
      const setting = answer.setting || {};
      const build = answer.build || {};
      row(
        'Setting',
        `${setting.year} (${setting.year_note}); ${setting.place}, ${setting.country}; ` +
          `${setting.social_class}; ${setting.season}, ${setting.time_of_day}`,
      );
      row(
        'Walls',
        `${walls?.treatment} | Wallpaper: ${walls?.wallpaper} | Moldings: ${walls?.moldings}`,
        walls?.confidence,
      );
      row('Wood', wood?.species_and_finish, wood?.confidence);
      row(
        'Lighting',
        `Sources: ${(lighting?.sources || []).join('; ')} | ` +
          `Fixtures: ${(lighting?.fixtures || []).join('; ')}`,
        lighting?.confidence,
      );
      for (const paint of answer.paint || [])
        row('Paint', `${paint.name} ${paint.hex}, ${paint.use}. Basis: ${paint.basis}`);
      row(
        'Furniture',
        `${furniture?.style}: ${(furniture?.pieces || []).join('; ')}`,
        furniture?.confidence,
      );
      row(
        'Build',
        `Doors: ${build.doors} | Windows: ${build.windows} | Floor: ${build.floor} | ` +
          `Heating: ${build.heating} | Other: ${build.other}`,
        build.confidence,
      );
    });
  return out.join('\r\n') + '\r\n';
}

const STYLE =
  'body{font:15px/1.45 system-ui,sans-serif;max-width:1000px;margin:24px auto;padding:0 16px;' +
  'color:#1d1b1b}h1{font-size:24px}' +
  'h2{margin-top:36px;border-top:2px solid #ddd;padding-top:16px}\n' +
  'table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border-bottom:1px solid #e3dfdf;' +
  'padding:6px 8px;text-align:left;vertical-align:top}' +
  'th{width:150px;color:#555;font-weight:600}\n' +
  '.ok{color:#17663a;font-weight:700}.no{color:#a3142a;font-weight:700}.sw{display:inline-block;' +
  'width:14px;height:14px;border:1px solid #0004;border-radius:3px;margin-right:6px;' +
  'vertical-align:-2px}\n' +
  '.warn{background:#fff2cc;padding:10px 12px;border-radius:6px}small{color:#666}' +
  'details{margin:8px 0}summary{cursor:pointer;font-weight:600}.brief th{width:120px}';
const PRACTICE_NOTE =
  '<p class="warn"><b>Practice run.</b> These answers are made up by the test itself to check ' +
  'that scoring and reports work. They did not come from any AI and say nothing about AI ' +
  'quality.</p>';
const KEY_NOTE =
  '<p class="warn">The answer key was drafted by Claude and has not been checked by a set ' +
  'designer. A score shows how often the AI matched it, not that the AI is right. Use ' +
  "review.csv for a designer's verdict.</p>";

// The whole report: summary, history, then each play's checks and every run's brief.
export function reportHtml(run, history = []) {
  const plays = Object.keys(PERIOD_KEY);
  const service = run.provider === 'anthropic' ? 'Claude' : 'ChatGPT';
  return (
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Period test ${esc(
      run.date,
    )}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>${STYLE}</style></head><body>
<h1>Period test, ${esc(run.date)}</h1>
${run.practice ? PRACTICE_NOTE : ''}
<p>${esc(service)}, model <code>${esc(run.model)}</code>. ${run.runs} run(s) per play. Prompt ` +
    `version ${run.promptVersion}, answer key version ${run.keyVersion}.</p>
${KEY_NOTE}
${summaryTable(run, plays)}
${historyTable(history)}
${plays.map(play => playSection(play, run)).join('')}
</body></html>`
  );
}

function summaryTable(run, plays) {
  const rows = plays
    .map(play => {
      const summary = run.summary[play];
      return (
        `<tr><td>${esc(PERIOD_KEY[play].play)}</td><td><b>${percent(summary.mean)}</b></td>` +
        `<td>${summary.answered} of ${summary.runs}</td><td>${esc(summary.years.join(', '))}</td>` +
        '</tr>'
      );
    })
    .join('');
  const header =
    '<tr><th>Play</th><th>Average score</th><th>Runs answered</th><th>Years given</th></tr>';
  const total = `<tr><td><b>All three</b></td><td><b>${percent(run.overall)}</b></td>`;
  return `<table>${header}
${rows}
${total}<td></td><td></td></tr></table>`;
}

function historyTable(history) {
  if (!history.length) return '';
  const header = HISTORY_COLUMNS.map(column => `<th>${esc(column)}</th>`).join('');
  const rows = history
    .map(values => `<tr>${values.map(value => `<td>${esc(value)}</td>`).join('')}</tr>`)
    .join('');
  return `<h2>Score history</h2><table><tr>${header}</tr>${rows}</table>`;
}

// One play: how often each check passed and why it matters, the production to compare, and each
// run's brief.
function playSection(play, run) {
  const summary = run.summary[play];
  const video = TESTS[play].video;
  const results = run.results[play];
  const passClass = rate => (rate === 1 ? 'ok' : rate === 0 ? 'no' : '');
  const why = i =>
    PERIOD_KEY[play].checks[i]?.[2] ?? results.find(r => r.score)?.score.checks[i]?.why ?? '';
  const checks = summary.checks
    .map(
      (check, i) =>
        `<tr><td>${esc(check.group)}: ${esc(check.name)}</td>` +
        `<td class="${passClass(check.rate)}">${percent(check.rate)}</td>` +
        `<td><small>${esc(why(i))}</small></td></tr>`,
    )
    .join('');
  const compare = `${esc(video.what)}: ${video.notes.map(note => esc(note[0])).join(' ')}`;
  return `<h2>${esc(PERIOD_KEY[play].play)}: ${percent(summary.mean)}</h2>
<table><tr><th>Check</th><th>Passed</th><th>Why it matters</th></tr>${checks}</table>
<p><small>For comparison, ${compare}</small></p>
${results.map(runDetails).join('')}`;
}

// One run, folded: its result, the checks it missed, and the brief it gave.
function runDetails(result, i) {
  const heading = result.score
    ? `${result.score.passed} of ${result.score.total} checks`
    : `no answer (${esc(result.error)})`;
  const missed = result.score
    ? `<p>${
        result.score.checks
          .filter(check => !check.ok)
          .map(
            check =>
              `<span class="no">Missed:</span> ${esc(check.name)} ` +
              `<small>(${esc(check.got)})</small>`,
          )
          .join('<br>') || '<span class="ok">Every check passed.</span>'
      }</p>`
    : '';
  return `<details><summary>Run ${i + 1}: ${heading}</summary>
${missed}${brief(result.answer)}</details>`;
}

// The brief as a table, every value escaped.
function brief(answer) {
  if (!answer) return '';
  const setting = answer.setting || {};
  const { walls, wood, lighting, furniture } = answer;
  const swatch = hex =>
    /^#[0-9a-f]{6}$/i.test(hex) ? `<span class="sw" style="background:${hex}"></span>` : '';
  const row = (label, value, confidence) =>
    `<tr><th>${label}</th><td>${esc(value)}${
      confidence ? ` <small>(${esc(confidence)} confidence)</small>` : ''
    }</td></tr>`;
  const paints = (answer.paint || [])
    .map(
      paint =>
        `<div>${swatch(paint.hex)}${esc(paint.name)} <code>${esc(paint.hex)}</code>, ` +
        `${esc(paint.use)}. <small>Basis: ${esc(paint.basis)}</small></div>`,
    )
    .join('');
  const build = Object.entries(answer.build || {})
    .filter(([key]) => !['lines', 'confidence'].includes(key))
    .map(([key, value]) => `${key}: ${value}`)
    .join('. ');
  return `<table class="brief">${row(
    'Setting',
    `${setting.year}: ${setting.place}, ${setting.country}. ${setting.social_class}. ` +
      `${setting.season}, ${setting.time_of_day}. ${setting.year_note}`,
  )}
  ${row(
    'Walls',
    `${walls?.treatment} Wallpaper: ${walls?.wallpaper} Moldings: ${walls?.moldings}`,
    walls?.confidence,
  )}
  ${row('Wood', wood?.species_and_finish, wood?.confidence)}
  ${row(
    'Lighting',
    `${(lighting?.sources || []).join('; ')}. Fixtures: ${(lighting?.fixtures || []).join('; ')}`,
    lighting?.confidence,
  )}
  <tr><th>Paint</th><td>${paints}</td></tr>
  ${row(
    'Furniture',
    `${furniture?.style}: ${(furniture?.pieces || []).join('; ')}`,
    furniture?.confidence,
  )}
  ${row('Build', build, answer.build?.confidence)}
  ${answer.cautions?.length ? row('AI is unsure about', answer.cautions.join(' | ')) : ''}</table>`;
}

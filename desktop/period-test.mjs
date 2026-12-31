// Period test runner.  npm run period-test -- [--runs 3] [--provider anthropic|openai] [--practice]
// Runs in Electron so it can use the API key saved in the Setwright app (encrypted, never printed).
// Asks the AI for a period brief of each test play, scores it against PERIOD_KEY, and writes
// bench/period/<date>/report.html, review.csv and results.json, plus a line in
// bench/period/history.csv.
// --practice uses made-up answers instead of an AI, to check the pipeline for free. It is not added
// to the history.
import { app } from 'electron';
import { mkdir, writeFile, readFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as keys from './keys.mjs';
import { askJSON, MODELS } from './ai.mjs';
import { TESTS } from '../src/engine/benchmark.js';
import {
  periodPrompt,
  periodSchema,
  scorePeriod,
  summarize,
  PERIOD_KEY,
  PERIOD_PROMPT_VERSION,
  PERIOD_KEY_VERSION,
} from '../src/engine/period.js';
import { reportHtml, reviewCsv, historyHeader, historyRow } from './period-report.mjs';

// Use the app's own settings folder, so the key saved in the app works here.
app.setPath('userData', join(app.getPath('appData'), 'Setstage'));
const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? def : process.argv[i + 1];
};
const runs = Math.min(Math.max(parseInt(arg('runs', '3')) || 3, 1), 10),
  provider = arg('provider', 'anthropic'),
  practice = process.argv.includes('--practice');
const ROOT = join(import.meta.dirname, '..', 'bench', 'period'),
  say = t => console.log(t);

// Made-up answers for --practice. Deliberately half right, so the report shows passes and misses.
const fake = test => ({
  setting: {
    year: test === 'macbeth' ? 1606 : 1885,
    year_note: 'Practice answer.',
    place: 'A house',
    country: test === 'doll' ? 'Norway' : 'England',
    social_class: 'Middle class',
    season: 'Winter',
    time_of_day: 'Evening',
    lines: [1, 2],
  },
  walls: {
    treatment: 'Painted plaster with a dado rail',
    wallpaper: 'Period-appropriate floral paper',
    moldings: 'Simple cornice',
    lines: [1],
    confidence: 'medium',
  },
  wood: { species_and_finish: 'Mahogany, French polished', lines: [], confidence: 'medium' },
  lighting: {
    sources: ['Paraffin lamps', 'Electric light in the hall'],
    fixtures: ['Brass table lamp'],
    lines: [],
    confidence: 'low',
  },
  paint: [
    { name: 'Sage green', hex: '#8fa39b', use: 'walls', basis: 'Practice value' },
    { name: 'Cream', hex: '#ece6d8', use: 'trim', basis: 'Practice value, no source' },
  ],
  furniture: {
    style: 'Victorian',
    pieces: ['Armchairs', 'Round table'],
    lines: [5],
    confidence: 'medium',
  },
  build: {
    doors: 'Four-panel doors',
    windows: 'Sash windows',
    floor: 'Pine boards',
    heating: 'Fireplace',
    other: '',
    lines: [99],
    confidence: 'medium',
  },
  cautions: ['This is a practice answer.'],
});

async function main() {
  if (!['anthropic', 'openai'].includes(provider))
    throw Error('--provider must be anthropic or openai');
  let apiKey = null;
  if (!practice) {
    apiKey =
      (await keys.read(provider).catch(() => null)) ||
      process.env[provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY'] ||
      null;
    if (!apiKey)
      throw Error(
        `No ${provider === 'anthropic' ? 'Claude' : 'ChatGPT'} key found. ` +
          'Save one in the app: Script tab, "AI service".',
      );
  }
  const results = {},
    schema = periodSchema();
  for (const test of Object.keys(PERIOD_KEY)) {
    results[test] = [];
    for (let i = 1; i <= runs; i++) {
      process.stdout.write(`${PERIOD_KEY[test].play}, run ${i} of ${runs}... `);
      try {
        const answer = practice
          ? fake(test)
          : await askJSON({
              provider,
              auth: { apiKey },
              schema,
              name: 'period_brief',
              prompt: periodPrompt(PERIOD_KEY[test].play, TESTS[test].rows),
            });
        const score = scorePeriod(answer, test);
        results[test].push({ answer, score });
        say(`${score.passed} of ${score.total}`);
      } catch (e) {
        results[test].push({ error: e.code || e.message });
        say(`no answer (${e.code || e.message})`);
      }
    }
  }
  const summary = Object.fromEntries(Object.entries(results).map(([k, r]) => [k, summarize(r)]));
  const means = Object.values(summary).map(s => s.mean),
    date = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const run = {
    date,
    provider,
    model: practice ? 'practice' : MODELS[provider],
    promptVersion: PERIOD_PROMPT_VERSION,
    keyVersion: PERIOD_KEY_VERSION,
    runs,
    practice,
    results,
    summary,
    overall: means.reduce((a, b) => a + b, 0) / means.length,
  };
  const dir = join(ROOT, date.replace(/[: ]/g, '-') + '-' + (practice ? 'practice' : provider));
  await mkdir(dir, { recursive: true });
  const hist = join(ROOT, 'history.csv');
  let old = '';
  try {
    old = await readFile(hist, 'utf8');
  } catch {
    // No history yet: this run starts it.
  }
  // Practice runs are never added to the history, so made-up scores never sit beside real ones.
  if (!practice) {
    if (!old) await writeFile(hist, historyHeader() + '\r\n');
    await appendFile(hist, historyRow(run) + '\r\n');
  }
  const history = (practice ? old : await readFile(hist, 'utf8'))
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map(l => l.split('","').map(c => c.replace(/^"|"$/g, '').replace(/^'/, '')));
  await writeFile(join(dir, 'results.json'), JSON.stringify(run, null, 1));
  await writeFile(join(dir, 'review.csv'), '\ufeff' + reviewCsv(run));
  await writeFile(join(dir, 'report.html'), reportHtml(run, history));
  say(
    `\nOverall ${Math.round(run.overall * 100)}%. ` +
      Object.entries(summary)
        .map(([k, s]) => `${PERIOD_KEY[k].play} ${Math.round(s.mean * 100)}%`)
        .join(', '),
  );
  say(`Report: ${join(dir, 'report.html')}`);
}
app
  .whenReady()
  .then(main)
  .then(
    () => app.exit(0),
    e => {
      console.error('\n' + e.message);
      app.exit(1);
    },
  );

// Stress-test the offline half of script reading on full-length scripts: reading the file,
// splitting it into parts for the AI, finding props, the size and rough cost of each AI request,
// and how fast the set checks, take-off, plans and build sheets run on a show of many scenes.
// It does not call any AI; real drafts need an API key and are tested separately.
//
// Usage:
//   node tools/script-stress.mjs <script file> [<script file> ...]
//
// Project Gutenberg's license text around a play is removed first, since nobody pastes it in.
// Cost uses Claude Opus 5.6 list prices (input $4, output $20 per million tokens) and about four
// characters per token: an estimate, not a quote.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const files = process.argv.slice(2);
if (!files.length) fail('Usage: node tools/script-stress.mjs <script file>...');
const engine = name =>
  import(pathToFileURL(path.join(import.meta.dirname, '..', 'src', 'engine', name + '.js')).href);
const { scriptText, HEADING } = await engine('script');
const { draftPrompt, splitScript } = await engine('prompt');
const { findProps } = await engine('props');
const { pieceWords } = await engine('link');
const { clean } = await engine('project');
const { sample } = await engine('sample');
const { checkScene } = await engine('check');
const { takeoff } = await engine('takeoff');
const { planHtml } = await engine('plan');
const { sheetsHtml } = await engine('sheets');
const { buildOnce } = await engine('shift');

const DESKTOP_LIMIT = 250000; // characters, as in src/ui/reading.js
const PRICE_IN = 4 / 1e6; // dollars per input token
const PRICE_OUT = 20 / 1e6;
const CHARS_PER_TOKEN = 4;
const OUTPUT_TOKENS_PER_PART = [3000, 8000]; // a guess at a drafted part's answer: low, high
const STAGE = [360, 240];

for (const file of files) report(file);
showStress();

function report(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const text = scriptText(path.basename(file), withoutGutenbergWrapper(raw));
  const rows = text
    .split(/\r?\n/)
    .map(row => row.trim())
    .filter(Boolean);
  console.log(
    `\n=== ${path.basename(file)}: ` +
      `${text.length.toLocaleString()} characters, ${rows.length} lines`,
  );
  if (text.length > DESKTOP_LIMIT)
    console.log(
      `  Over the desktop limit of ${DESKTOP_LIMIT.toLocaleString()} characters: ` +
        'the app asks for it an act at a time.',
    );
  const headings = rows.filter(row => HEADING.test(row));
  console.log(
    `  Scene headings recognized: ${headings.length} ` +
      `(first: ${JSON.stringify(headings.slice(0, 3))})`,
  );

  let started = performance.now();
  const parts = splitScript(rows);
  const splitMs = performance.now() - started;
  const continuous = parts.every(
    (part, i) => i === 0 || part.start === parts[i - 1].start + parts[i - 1].rows.length,
  );
  const total = parts.reduce((sum, part) => sum + part.rows.length, 0);
  const atHeading = parts.filter((part, i) => i === 0 || HEADING.test(part.rows[0])).length;
  console.log(
    `  Split into ${parts.length} parts in ${splitMs.toFixed(1)} ms; ` +
      `line numbers continuous: ${continuous}; every line kept: ${total === rows.length}; ` +
      `parts starting at a scene heading: ${atHeading} of ${parts.length}`,
  );
  let inputTokens = 0;
  for (const part of parts) {
    const prompt = draftPrompt(part.rows, STAGE, part.start);
    inputTokens += Math.ceil(prompt.length / CHARS_PER_TOKEN);
  }
  const [lowOut, highOut] = OUTPUT_TOKENS_PER_PART.map(n => n * parts.length);
  const low = inputTokens * PRICE_IN + lowOut * PRICE_OUT;
  const high = inputTokens * PRICE_IN + highOut * PRICE_OUT;
  console.log(
    `  AI requests: ${parts.length}, about ${inputTokens.toLocaleString()} input tokens; ` +
      `estimated cost $${low.toFixed(2)} to $${high.toFixed(2)} (before repairs)`,
  );

  const lines = rows.map((t, i) => ({ id: i + 1, t }));
  started = performance.now();
  const props = findProps(lines, []);
  const propsMs = performance.now() - started;
  const named = props.map(prop => prop.name);
  console.log(
    `  Props found offline: ${props.length} in ${propsMs.toFixed(0)} ms: ` +
      named.slice(0, 25).join(', ') +
      (named.length > 25 ? ', …' : ''),
  );
  const withSpeaker = props.filter(prop => prop.who).length;
  console.log(`  Props with a likely handler: ${withSpeaker} of ${props.length}`);
  started = performance.now();
  const pieces = new Map();
  for (const row of rows)
    for (const hit of pieceWords(row)) pieces.set(hit.t, (pieces.get(hit.t) || 0) + 1);
  const wordsMs = performance.now() - started;
  const top = [...pieces].sort((a, b) => b[1] - a[1]).slice(0, 12);
  console.log(
    `  Set-piece words (${wordsMs.toFixed(0)} ms): ` +
      top.map(([type, count]) => `${type} ${count}`).join(', '),
  );
}

// A show the size of a full-length play: 20 scenes of the sample's pieces, to time the checks,
// take-off, plans and build sheets.
function showStress() {
  const base = clean(sample());
  const scenes = Array.from({ length: 20 }, (_, i) => ({
    ...base.scenes[i % base.scenes.length],
    title: `Scene ${i + 1}`,
  }));
  const project = clean({ ...base, scenes });
  const pieces = project.scenes.reduce((sum, scene) => sum + scene.pieces.length, 0);
  console.log(`\n=== A show of ${project.scenes.length} scenes, ${pieces} pieces`);
  const time = (label, work) => {
    const started = performance.now();
    const result = work();
    console.log(
      `  ${label}: ${(performance.now() - started).toFixed(0)} ms${result ? ` (${result})` : ''}`,
    );
  };
  time('Set check, every scene (includes sightlines)', () => {
    const problems = project.scenes.reduce(
      (sum, scene) => sum + checkScene(scene, project.stage).length,
      0,
    );
    return `${problems} findings`;
  });
  time('Take-off, all scenes, shared pieces counted once', () => {
    const list = takeoff(buildOnce(project.scenes).scenes, project.prices);
    const total = Math.round(list.total).toLocaleString();
    return `${list.cuts.length} cut lines, $${total} placeholder total`;
  });
  time('Ground plans for every scene', () => `${(planHtml(project).length / 1024).toFixed(0)} KB`);
  time(
    'Build sheets for every piece',
    () => `${(sheetsHtml(project).length / 1024).toFixed(0)} KB`,
  );
}

// The play without Project Gutenberg's header and license.
function withoutGutenbergWrapper(text) {
  const start = text.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
  const end = text.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
  if (start < 0 || end < 0) return text;
  return text.slice(text.indexOf('\n', start) + 1, end);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

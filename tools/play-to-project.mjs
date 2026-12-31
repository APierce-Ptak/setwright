// Turn a plain-text play, such as a Project Gutenberg file, into a Setwright project without the
// AI: one scene per SCENE heading, with the set pieces and props its script names (the same
// offline finders as the Set and Props tabs), checked by clean() like any opened file.
//   node tools/play-to-project.mjs <play.txt> <project.json> --name "Macbeth" \
//     [--scripts <out.json>]
// --scripts also writes the play's text as a demo for the app: { name, text, scenes: [{ title,
// text }] }, the whole play and each scene, for the Script tab's "Try a demo"
import { readFileSync, writeFileSync } from 'node:fs';
import { findPieces } from '../src/engine/find-pieces.js';
import { clean } from '../src/engine/project.js';
import { findProps } from '../src/engine/props.js';
import { scriptLines } from '../src/engine/script.js';

const STAGE = [360, 240]; // inches, the app's default stage
const SCENE_HEADING = /^SCENE\s+([IVXL]+|\d+)\b[.:]?\s*(.*)$/i;
const ACT_HEADING = /^ACT\s+([IVXL]+|\d+)\b/i;

const [inputPath, outputPath] = process.argv.slice(2);
const nameAt = process.argv.indexOf('--name');
const name = nameAt > 0 ? process.argv[nameAt + 1] : 'Untitled play';
if (!inputPath || !outputPath) {
  console.error('Usage: node tools/play-to-project.mjs <play.txt> <project.json> --name "Title"');
  process.exit(1);
}

const lines = scriptLines(gutenbergBody(readFileSync(inputPath, 'utf8')));
const scenes = splitIntoScenes(lines);
if (!scenes.length) {
  console.error('No SCENE headings found, so the play could not be split into scenes.');
  process.exit(1);
}
for (const scene of scenes) {
  scene.pieces = findPieces(scene, STAGE);
  scene.props = findProps(scene.text);
}
const project = clean({ name, stage: STAGE, scenes });
const scriptsAt = process.argv.indexOf('--scripts');
if (scriptsAt > 0) writeDemoScripts(process.argv[scriptsAt + 1], scenes);
checkNothingLost(scenes, project);
writeFileSync(outputPath, JSON.stringify(project, null, 1));
const count = key => project.scenes.reduce((sum, scene) => sum + scene[key].length, 0);
console.log(
  `${project.scenes.length} scenes, ${count('text')} lines, ${count('pieces')} set pieces, ` +
    `${count('props')} props -> ${outputPath}`,
);

// The play's text for reading with the AI: the whole play (from the first scene) and each scene.
function writeDemoScripts(path, playScenes) {
  const textOf = scene => scene.text.map(line => line.t).join('\n\n');
  const demo = {
    name,
    text: playScenes.map(textOf).join('\n\n'),
    scenes: playScenes.map(scene => ({ title: scene.title, text: textOf(scene) })),
  };
  writeFileSync(path, JSON.stringify(demo));
}

// The play without Project Gutenberg's front and back matter, when it has them.
function gutenbergBody(text) {
  const start = text.search(/^\*\*\* START OF .*\*\*\*$/m);
  const end = text.search(/^\*\*\* END OF .*\*\*\*$/m);
  if (start < 0 || end < 0) return text;
  return text.slice(text.indexOf('\n', start) + 1, end);
}

// Scenes from the lines: each SCENE heading starts one, titled with its act, number and place.
// Lines before the first heading (title page, cast list, contents) are left out, and so are the
// ACT headings themselves.
function splitIntoScenes(allLines) {
  const result = [];
  let act = '';
  for (const line of allLines) {
    const actMatch = ACT_HEADING.exec(line);
    if (actMatch && line.length < 20) {
      act = number(actMatch[1]);
      continue;
    }
    const sceneMatch = SCENE_HEADING.exec(line);
    // Capital SCENE only: a contents page lists "Scene I." in small letters.
    if (sceneMatch && /^SCENE\b/.test(line)) {
      const place = sceneMatch[2].replace(/\.$/, '');
      const title = `${act ? `Act ${act}, scene` : 'Scene'} ${number(sceneMatch[1])}: ${place}`;
      result.push({ title, text: [], pieces: [], props: [] });
    }
    const scene = result.at(-1);
    if (scene) scene.text.push({ id: scene.text.length + 1, t: line });
  }
  return result;
}

// '4' from 'IV' or '4'.
function number(numeral) {
  if (/^\d+$/.test(numeral)) return numeral;
  const values = { I: 1, V: 5, X: 10, L: 50 };
  const digits = [...numeral.toUpperCase()].map(letter => values[letter]);
  return String(
    digits.reduce((sum, value, i) => sum + (value < (digits[i + 1] || 0) ? -value : value), 0),
  );
}

// Stop if clean() cut anything: every line, whole, in every scene.
function checkNothingLost(before, after) {
  if (after.scenes.length !== before.length) throw Error('Some scenes were dropped.');
  before.forEach((scene, i) => {
    const kept = after.scenes[i].text.map(line => line.t).join('\n');
    if (kept !== scene.text.map(line => line.t).join('\n'))
      throw Error(`Lines were cut in ${scene.title}.`);
  });
}

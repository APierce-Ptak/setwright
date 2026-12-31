// The project model. Every project, saved, opened or written by an AI, passes through clean(),
// which treats it as hostile: every value is turned into the expected type, kept within limits,
// and text is cut to length. Unknown fields are dropped. No DOM.
import { clamp, numberOr, validColor } from './units.js';
import { TYPES } from './parts.js';
import { hasWord } from './link.js';
import { LIGHTING_MOODS, lightingMood } from './sample.js';
import { TESTS } from './test-plays.js';
import { cleanProps } from './props.js';
import { cleanWorkforce } from './workforce.js';
import { LONGEST_LINE } from './script.js';

const LIMITS = {
  scenes: 40,
  piecesPerScene: 60,
  linesPerScene: 1500,
  lightsPerScene: 6,
  draft: 250000, // characters of pasted script
  stageWidth: [120, 720], // inches
  stageDepth: [96, 480],
  heightOffFloor: 120,
  crew: [1, 40],
  stockEntries: 50,
  stockCount: 999,
  // A stock unit's sizes in inches: hard flats are at most 4 ft wide, platform decks 8 x 4 ft.
  stockFlat: { width: [6, 48], height: [6, 192] },
  stockPlatform: { width: [12, 96], depth: [12, 48] },
};
const DEFAULT_MOOD = 'Harsh daylight';

// A safe project from anything: a saved file, an opened file, or an AI's answer. Throws if it has
// no scenes. Pieces and props get fresh ids from 1.
export function clean(project) {
  if (!project || !Array.isArray(project.scenes) || !project.scenes.length)
    throw Error('no scenes');
  const given = Array.isArray(project.stage) ? project.stage : [];
  const stage = [
    clamp(numberOr(given[0], 360), ...LIMITS.stageWidth),
    clamp(numberOr(given[1], 240), ...LIMITS.stageDepth),
  ];
  let nextId = 1;
  const newId = () => nextId++;
  return {
    name: String(project.name || 'Untitled').slice(0, 80),
    stage,
    draft: String(project.draft || '').slice(0, LIMITS.draft),
    // The person's prices by item key, never negative.
    prices: Object.fromEntries(
      Object.entries(project.prices || {}).map(([key, value]) => [
        key,
        Math.max(0, numberOr(value, 0)),
      ]),
    ),
    stock: (Array.isArray(project.stock) ? project.stock : [])
      .filter(entry => entry && (entry.kind === 'flat' || entry.kind === 'platform'))
      .slice(0, LIMITS.stockEntries)
      .map(cleanStockEntry),
    // People who shift scenery between scenes.
    crew: cleanCrew(project.crew),
    // Who builds the set, their pay and speed. Older projects kept one labor rate instead.
    workforce: cleanWorkforce(project.workforce, numberOr(project.laborRate, 0)),
    // The whole show's budget in dollars; 0 means none was set.
    budget: Math.max(0, numberOr(project.budget, 0)),
    scenes: project.scenes
      .slice(0, LIMITS.scenes)
      .map((scene, index) => cleanScene(scene, index, stage, newId)),
  };
}

// A crew size: a whole number of people within limits, 4 when not given.
export const cleanCrew = crew => clamp(Math.round(numberOr(crew, 4)), ...LIMITS.crew);

// A stock entry: its kind, its size within that kind's limits, and a whole count.
export function cleanStockEntry(entry) {
  const [sizeName, limits] =
    entry.kind === 'flat' ? ['height', LIMITS.stockFlat] : ['depth', LIMITS.stockPlatform];
  const size = name => clamp(numberOr(entry[name], limits[name][1]), ...limits[name]);
  return {
    kind: entry.kind === 'flat' ? 'flat' : 'platform',
    width: size('width'),
    [sizeName]: size(sizeName),
    count: clamp(Math.round(numberOr(entry.count, 0)), 0, LIMITS.stockCount),
  };
}

function cleanScene(scene, index, stage, newId) {
  const mood = lightingMood(LIGHTING_MOODS[scene.mood] ? scene.mood : DEFAULT_MOOD);
  const lights = Array.isArray(scene.l) && scene.l.length ? scene.l : mood.l;
  return {
    title: String(scene.title || 'Scene ' + (index + 1)).slice(0, 120),
    approved: !!scene.approved,
    test: Object.hasOwn(TESTS, scene.test ?? '') ? scene.test : '',
    live: !!scene.live,
    rate: Array.isArray(scene.rate)
      ? scene.rate.slice(0, 5).map(rating => clamp(numberOr(rating, 0), 0, 5))
      : [],
    amb: clamp(numberOr(scene.amb, mood.amb), 0, 1),
    l: lights.slice(0, LIMITS.lightsPerScene).map(cleanLight),
    text: (Array.isArray(scene.text) ? scene.text : [])
      .slice(0, LIMITS.linesPerScene)
      .map((line, i) => ({
        id: numberOr(line?.id, i + 1),
        t: String(line?.t ?? line).slice(0, LONGEST_LINE),
      })),
    pieces: (Array.isArray(scene.pieces) ? scene.pieces : [])
      .filter(piece => piece && Object.hasOwn(TYPES, piece.type))
      .slice(0, LIMITS.piecesPerScene)
      .map(piece => cleanPiece(piece, stage, newId)),
    props: cleanProps(scene.props, newId),
  };
}

// A spotlight, within the theater's reach: positions and aim in inches from center stage.
function cleanLight(light) {
  return {
    n: String(light.n || 'Light').slice(0, 40),
    c: validColor(light.c, '#ffffff'),
    i: clamp(numberOr(light.i, 0.6), 0, 2),
    b: clamp(numberOr(light.b, 40), 10, 90),
    x: clamp(numberOr(light.x, 0), -400, 400),
    y: clamp(numberOr(light.y, 200), 24, 320),
    z: clamp(numberOr(light.z, 200), -400, 400),
    tx: clamp(numberOr(light.tx, 0), -300, 300),
    ty: 30,
    tz: clamp(numberOr(light.tz, 0), -300, 300),
    on: light.on !== false,
  };
}

// A piece of a known type, on the stage, sized within its type's limits.
function cleanPiece(piece, stage, newId) {
  const [label, defaultSize, smallest, largest] = TYPES[piece.type];
  // Width, height or depth (axis 0, 1 or 2): the given size within limits, else the default.
  const fit = (value, axis) =>
    clamp(numberOr(value, defaultSize[axis]), smallest[axis], largest[axis]);
  return {
    id: newId(),
    type: piece.type,
    name: String(piece.name || label).slice(0, 60),
    x: clamp(numberOr(piece.x, 0), -stage[0] / 2, stage[0] / 2),
    z: clamp(numberOr(piece.z, 0), -stage[1] / 2, stage[1] / 2),
    y: clamp(numberOr(piece.y, 0), 0, LIMITS.heightOffFloor),
    rot: numberOr(piece.rot, 0) % 360,
    w: fit(piece.w, 0),
    h: fit(piece.h, 1),
    d: fit(piece.d, 2),
    c1: validColor(piece.c1, '#8a8378'),
    c2: validColor(piece.c2, '#4a443c'),
    detail: piece.detail === 'wainscot' ? 'wainscot' : 'plain',
    src: piece.src === 'script' ? 'script' : 'idea',
    why: String(piece.why || '').slice(0, 300),
    line: numberOr(piece.line, 0),
    word: String(piece.word || '').slice(0, 40),
    off: !!piece.off,
    owned: !!piece.owned,
  };
}

// An AI's draft names script lines by number. Give each scene its lines (from-to) as text, and keep
// each piece's and prop's link only if its line is in the scene and its word is in that line.
export const ingest = (drafted, rows) => {
  for (const scene of drafted.scenes || []) {
    const from = clamp(numberOr(scene.from, 1) | 0, 1, rows.length);
    const to = clamp(numberOr(scene.to, rows.length) | 0, from, rows.length);
    scene.text = rows.slice(from - 1, to).map((text, i) => ({ id: from + i, t: text }));
    const props = Array.isArray(scene.props) ? scene.props : [];
    for (const item of [...(scene.pieces || []), ...props]) {
      if (!item || typeof item !== 'object') continue;
      const line = scene.text.find(l => l.id === +item.line);
      item.line = line ? line.id : from;
      item.word = line && hasWord(line.t, String(item.word || '')) ? String(item.word) : '';
      item.src = item.word ? 'script' : 'idea';
    }
  }
  return drafted;
};

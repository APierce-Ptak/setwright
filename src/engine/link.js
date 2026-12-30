// Links between script words and set pieces: which words name which piece types, finding them
// in a line, and a piece following a new word. No DOM.
import { clamp } from './units.js';
import { TYPES } from './parts.js';
// Script word to piece type. An underscore in a word stands for a space.
export const SCRIPT_WORDS = {};
for (const [t, w] of Object.entries({
  bush: 'bushes bush shrubs shrub shrubbery hedges hedge thicket',
  tree: 'tree trees willow treetop yew yew-tree',
  roses: 'roses rose rosebush',
  piano: 'piano pianoforte',
  stove: 'stove range',
  armchair:
    'armchair armchairs arm-chair arm-chairs easy_chair easy_chairs basket_chair basket_chairs',
  rocker: 'rocker rocking-chair rocking_chair',
  throne: 'throne thrones',
  stool: 'stool stools',
  roundtable: 'round_table',
  picture: 'engravings engraving picture pictures portrait painting',
  cabinet: 'cabinet dresser hutch',
  arch: 'archway arch gate gates',
  fence: 'fence fences railing railings',
  table: 'table tables desk nightstand workbench',
  chair: 'chair chairs seat',
  bench: 'bench benches settee settle sofa couch pew loveseat',
  bookcase: 'bookcase bookshelf shelf shelves cupboard wardrobe book-case',
  fireplace: 'fireplace hearth grate mantel',
  counter: 'counter bar',
  crate: 'crate crates trunk barrel chest suitcase boulder rock',
  column: 'column columns pillar pillars',
  platform: 'platform dais balcony porch',
  steps: 'steps stairs staircase stoop',
  lamp: 'lamp lamps lantern',
  door: 'door doors doorway',
  window: 'window windows',
  rug: 'rug carpet carpeted',
  bed: 'bed cot',
  flat: 'wall walls',
}))
  for (const x of w.split(' ')) SCRIPT_WORDS[x.replace('_', ' ')] = t;
// A pattern for word as a whole word, in any case: "chair" matches "Chair," but not "armchair".
// Group 1 is what comes before the word; group 2 is the word as written. A letter and apostrophe
// just before (murd'ring, o'er) mean the word is the end of a longer one.
export const wordPattern = word => {
  // Built once per word: finding props tests every word against every line of a script.
  if (!patterns.has(word)) patterns.set(word, buildPattern(word));
  return patterns.get(word);
};
const patterns = new Map();
const buildPattern = word =>
  new RegExp(
    "(^|[^\\p{L}\\p{N}])(?<![\\p{L}\\p{N}]['’])(" +
      word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
      ')(?![\\p{L}\\p{N}])',
    'iu',
  );

// Where word starts in text as a whole word, or -1.
export const findWord = (text, word) => {
  const match = word && wordPattern(word).exec(text);
  return match ? match.index + match[1].length : -1;
};
export const hasWord = (text, word) => findWord(text, word) >= 0;

// The words in text that name a piece: [{ w: the word, i: where it starts, t: the piece type }].
// The longest match wins: "rocking-chair" is a rocker, not a chair.
export const pieceWords = text =>
  longestMatches(
    Object.keys(SCRIPT_WORDS)
      .map(word => ({ w: word, i: findWord(text, word), t: SCRIPT_WORDS[word] }))
      .filter(hit => hit.i >= 0),
  );

// Word matches [{ w, i }] without any that sit inside a longer match: "rocking-chair", not
// "chair" too.
export const longestMatches = hits => {
  const insideLonger = (hit, other) =>
    other !== hit &&
    other.w.length > hit.w.length &&
    other.i <= hit.i &&
    other.i + other.w.length >= hit.i + hit.w.length;
  return hits.filter(hit => !hits.some(other => insideLonger(hit, other)));
};

export const capitalize = word => word[0].toUpperCase() + word.slice(1);

// Plants and fences get their own colors [main, trim] when a piece becomes one.
export const NATURAL_COLORS = {
  roses: ['#47663a', '#c8506a'],
  bush: ['#4d6b3a', '#33492a'],
  tree: ['#55733a', '#5a4330'],
  fence: ['#e8e4da', '#e8e4da'],
};
const WOOD_COLORS = ['#6e4526', '#4a2f1c']; // for a plant that becomes furniture
// Pieces drawn as walls. Changing one into another keeps the wall's size.
export const WALL_TYPES = /^(flat|door|window|arch)$/;

// Change a piece's type, keeping it where it is. It takes the new type's default size (unless both
// are walls), kept within the type's limits, and plant colors where they apply.
export function changeType(piece, type) {
  if (piece.type === type) return;
  const [, defaultSize, smallest, largest] = TYPES[type];
  if (NATURAL_COLORS[type]) [piece.c1, piece.c2] = NATURAL_COLORS[type];
  else if (NATURAL_COLORS[piece.type]) [piece.c1, piece.c2] = WOOD_COLORS;
  if (!(WALL_TYPES.test(piece.type) && WALL_TYPES.test(type)))
    [piece.w, piece.h, piece.d] = defaultSize;
  piece.w = clamp(piece.w, smallest[0], largest[0]);
  piece.h = clamp(piece.h, smallest[1], largest[1]);
  piece.type = type;
  piece.detail = 'plain';
}

// The script now names the piece with word, a word for type: the piece becomes that thing. Its
// name follows ("Garden bushes" becomes "Garden tree"), or becomes the word.
export function linkToWord(piece, word, type) {
  changeType(piece, type);
  piece.name =
    piece.word && hasWord(piece.name, piece.word)
      ? capitalize(piece.name.replace(wordPattern(piece.word), (match, before) => before + word))
      : capitalize(word);
  piece.word = word;
  piece.off = false;
  piece.src = 'script';
}

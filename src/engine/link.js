// Links between script words and set pieces.
import { clamp } from './units.js';
import { TYPES } from './parts.js';
// ---------- script links: words the tool recognises, and the piece each one means ----------
export const VOC = {};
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
  for (const x of w.split(' ')) VOC[x.replace('_', ' ')] = t;
export const rx = w =>
  new RegExp(
    '(^|[^\\p{L}\\p{N}])(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\p{L}\\p{N}])',
    'iu',
  );
export const at = (t, w) => {
    const m = w && rx(w).exec(t);
    return m ? m.index + m[1].length : -1;
  },
  has = (t, w) => at(t, w) >= 0;
export const nouns = t =>
  Object.keys(VOC)
    .map(w => ({ w, i: at(t, w), t: VOC[w] }))
    .filter(q => q.i >= 0)
    .filter(
      (q, _, a) =>
        !a.some(
          b =>
            b !== q &&
            b.w.length > q.w.length &&
            b.i <= q.i &&
            b.i + b.w.length >= q.i + q.w.length,
        ),
    );
export const cap = w => w[0].toUpperCase() + w.slice(1),
  NAT = {
    roses: ['#47663a', '#c8506a'],
    bush: ['#4d6b3a', '#33492a'],
    tree: ['#55733a', '#5a4330'],
    fence: ['#e8e4da', '#e8e4da'],
  },
  WALL = /^(flat|door|window|arch)$/;
export function swap(p, type) {
  if (p.type === type) return;
  const v = TYPES[type][1];
  if (NAT[type]) [p.c1, p.c2] = NAT[type];
  else if (NAT[p.type]) [p.c1, p.c2] = ['#6e4526', '#4a2f1c'];
  if (!(WALL.test(p.type) && WALL.test(type))) [p.w, p.h, p.d] = v;
  p.w = clamp(p.w, TYPES[type][2][0], TYPES[type][3][0]);
  p.h = clamp(p.h, TYPES[type][2][1], TYPES[type][3][1]);
  p.type = type;
  p.detail = 'plain';
}
export function become(p, w, type) {
  swap(p, type);
  p.name =
    p.word && has(p.name, p.word) ? cap(p.name.replace(rx(p.word), (m, a) => a + w)) : cap(w);
  p.word = w;
  p.off = false;
  p.src = 'script';
}

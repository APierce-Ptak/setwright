// The benchmark: the scorer, plus the test plays (test-plays.js) passed through for callers.
import { hasWord, WALL_TYPES } from './link.js';
import { ingest } from './project.js';
import { footprint, footprintsOverlap } from './geom.js';
import { clashes, blocked, offStage } from './check.js';
import { TESTS } from './test-plays.js';
export { footprint as foot, footprintsOverlap as hit }; // kept for older imports
export { TESTS };
export const testScene = k => {
  const T = TESTS[k],
    s = { title: T.title, mood: T.mood, from: 1, to: T.rows.length, pieces: T.pieces() };
  ingest({ scenes: [s] }, T.rows);
  return { ...s, test: k };
};
export function score(s, stage = [360, 240]) {
  const T = TESTS[s.test],
    f = t => s.pieces.filter(p => p.type === t);
  const key = T.key.map(([n, l, ty, pl, min, old]) => {
    if (ty === '*') {
      const ok = pl(null, f, s);
      return { n, l, found: true, placed: ok, linked: true, old: 1, any: 1 };
    }
    const c = ty.split('|').flatMap(f),
      g = pl ? c.filter(p => pl(p, f, s)) : c;
    return {
      n,
      l,
      found: c.length >= min,
      placed: g.length >= min,
      linked: (g.length ? g : c).some(p => (p.word && !linkBrokenInScene(p, s)) || p.line === l),
      old,
    };
  });
  // Overlaps, blocked doors and pieces off the stage use the same rules as the set checker
  // (check.js).
  const solid = s.pieces.filter(
    p =>
      !WALL_TYPES.test(p.type) &&
      !['rug', 'platform', 'picture', 'lamp', 'tree', 'steps'].includes(p.type),
  );
  const clash = clashes(s).map(([a, b]) => a.name + ' and ' + b.name),
    block = blocked(s).map(([p, d]) => p.name + ' blocks ' + d.name);
  const wide = offStage(s, stage).map(p => p.name),
    hide = solid.filter(p => p.z > 10 && Math.abs(p.x) < 100 && p.y + p.h > 56).map(p => p.name),
    loose = s.pieces.filter(p => !s.text.some(l => l.id === p.line)).map(p => p.name);
  const design = [
    ['Nothing overlaps', clash],
    ['Doors and archways are clear', block],
    ['Everything fits on the stage', wide],
    ['Nothing tall hides the action', hide],
    ['Every piece links to a script line', loose],
  ].map(([n, b]) => ({ n, b, ok: !b.length }));
  const pc = (a, k) => a.filter(x => x[k]).length,
    N = key.length,
    g = {
      found: [pc(key, 'found'), N],
      placed: [pc(key, 'placed'), N],
      linked: [key.filter(k => k.found && k.linked).length, N],
      design: [pc(design, 'ok'), design.length],
    };
  return {
    key,
    design,
    g,
    old: pc(key, 'old'),
    all: Math.round((Object.values(g).reduce((t, [a, b]) => t + a / b, 0) / 4) * 100),
  };
}
export const linkBrokenInScene = (p, s) =>
  p.off || !hasWord(s.text.find(l => l.id === p.line)?.t || '', p.word);
export const RATING_QUESTIONS = [
  'Layout',
  'Entrances',
  'Light and mood',
  'Period look',
  'Main focus',
];

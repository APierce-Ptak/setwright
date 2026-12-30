// The project model. Every project, saved, opened or written by AI, passes through clean().
import { clamp, numberOr, validColor } from './units.js';
import { TYPES } from './parts.js';
import { hasWord } from './link.js';
import { LIGHTING_MOODS, lightingMood } from './sample.js';
import { TESTS } from './test-plays.js';
import { cleanProps } from './props.js';
export function clean(j) {
  // every project, saved, opened or written by Claude, passes through here
  if (!j || !Array.isArray(j.scenes) || !j.scenes.length) throw Error('no scenes');
  const st = Array.isArray(j.stage) ? j.stage : [],
    stage = [clamp(numberOr(st[0], 360), 120, 720), clamp(numberOr(st[1], 240), 96, 480)];
  let id = 1;
  return {
    name: String(j.name || 'Untitled').slice(0, 80),
    stage,
    draft: String(j.draft || '').slice(0, 250000),
    prices: Object.fromEntries(
      Object.entries(j.prices || {}).map(([k, v]) => [k, Math.max(0, numberOr(v, 0))]),
    ),
    scenes: j.scenes.slice(0, 40).map((s, n) => {
      const m = lightingMood(LIGHTING_MOODS[s.mood] ? s.mood : 'Harsh daylight');
      return {
        title: String(s.title || 'Scene ' + (n + 1)).slice(0, 120),
        approved: !!s.approved,
        test: Object.hasOwn(TESTS, s.test ?? '') ? s.test : '',
        live: !!s.live,
        rate: Array.isArray(s.rate) ? s.rate.slice(0, 5).map(v => clamp(numberOr(v, 0), 0, 5)) : [],
        amb: clamp(numberOr(s.amb, m.amb), 0, 1),
        l: (Array.isArray(s.l) && s.l.length ? s.l : m.l).slice(0, 6).map(l => ({
          n: String(l.n || 'Light').slice(0, 40),
          c: validColor(l.c, '#ffffff'),
          i: clamp(numberOr(l.i, 0.6), 0, 2),
          b: clamp(numberOr(l.b, 40), 10, 90),
          x: clamp(numberOr(l.x, 0), -400, 400),
          y: clamp(numberOr(l.y, 200), 24, 320),
          z: clamp(numberOr(l.z, 200), -400, 400),
          tx: clamp(numberOr(l.tx, 0), -300, 300),
          ty: 30,
          tz: clamp(numberOr(l.tz, 0), -300, 300),
          on: l.on !== false,
        })),
        text: (Array.isArray(s.text) ? s.text : [])
          .slice(0, 1500)
          .map((t, i) => ({ id: numberOr(t?.id, i + 1), t: String(t?.t ?? t).slice(0, 800) })),
        pieces: (Array.isArray(s.pieces) ? s.pieces : [])
          .filter(p => p && Object.hasOwn(TYPES, p.type))
          .slice(0, 60)
          .map(p => {
            const [lb, v, a, b] = TYPES[p.type];
            return {
              id: id++,
              type: p.type,
              name: String(p.name || lb).slice(0, 60),
              x: clamp(numberOr(p.x, 0), -stage[0] / 2, stage[0] / 2),
              z: clamp(numberOr(p.z, 0), -stage[1] / 2, stage[1] / 2),
              y: clamp(numberOr(p.y, 0), 0, 120),
              rot: numberOr(p.rot, 0) % 360,
              w: clamp(numberOr(p.w, v[0]), a[0], b[0]),
              h: clamp(numberOr(p.h, v[1]), a[1], b[1]),
              d: clamp(numberOr(p.d, v[2]), a[2], b[2]),
              c1: validColor(p.c1, '#8a8378'),
              c2: validColor(p.c2, '#4a443c'),
              detail: p.detail === 'wainscot' ? 'wainscot' : 'plain',
              src: p.src === 'script' ? 'script' : 'idea',
              why: String(p.why || '').slice(0, 300),
              line: numberOr(p.line, 0),
              word: String(p.word || '').slice(0, 40),
              off: !!p.off,
              owned: !!p.owned,
            };
          }),
        props: cleanProps(s.props, () => id++),
      };
    }),
  };
}
export const ingest = (j, rows) => {
  for (const s of j.scenes || []) {
    const a = clamp(numberOr(s.from, 1) | 0, 1, rows.length),
      b = clamp(numberOr(s.to, rows.length) | 0, a, rows.length);
    s.text = rows.slice(a - 1, b).map((t, i) => ({ id: a + i, t }));
    for (const p of [...(s.pieces || []), ...(Array.isArray(s.props) ? s.props : [])]) {
      if (!p || typeof p !== 'object') continue;
      const l = s.text.find(l => l.id === +p.line);
      p.line = l ? l.id : a;
      p.word = l && hasWord(l.t, String(p.word || '')) ? String(p.word) : '';
      p.src = p.word ? 'script' : 'idea';
    }
  }
  return j;
};

// The project model. Every project, saved, opened or written by AI, passes through clean().
import { clamp, num, hex } from './units.js';
import { TYPES } from './parts.js';
import { has } from './link.js';
import { MOOD, mood } from './sample.js';
import { TESTS } from './test-plays.js';
import { cleanProps } from './props.js';
export function clean(j) {
  // every project, saved, opened or written by Claude, passes through here
  if (!j || !Array.isArray(j.scenes) || !j.scenes.length) throw Error('no scenes');
  const st = Array.isArray(j.stage) ? j.stage : [],
    stage = [clamp(num(st[0], 360), 120, 720), clamp(num(st[1], 240), 96, 480)];
  let id = 1;
  return {
    name: String(j.name || 'Untitled').slice(0, 80),
    stage,
    draft: String(j.draft || '').slice(0, 250000),
    prices: Object.fromEntries(
      Object.entries(j.prices || {}).map(([k, v]) => [k, Math.max(0, num(v, 0))]),
    ),
    scenes: j.scenes.slice(0, 40).map((s, n) => {
      const m = mood(MOOD[s.mood] ? s.mood : 'Harsh daylight');
      return {
        title: String(s.title || 'Scene ' + (n + 1)).slice(0, 120),
        approved: !!s.approved,
        test: Object.hasOwn(TESTS, s.test ?? '') ? s.test : '',
        live: !!s.live,
        rate: Array.isArray(s.rate) ? s.rate.slice(0, 5).map(v => clamp(num(v, 0), 0, 5)) : [],
        amb: clamp(num(s.amb, m.amb), 0, 1),
        l: (Array.isArray(s.l) && s.l.length ? s.l : m.l).slice(0, 6).map(l => ({
          n: String(l.n || 'Light').slice(0, 40),
          c: hex(l.c, '#ffffff'),
          i: clamp(num(l.i, 0.6), 0, 2),
          b: clamp(num(l.b, 40), 10, 90),
          x: clamp(num(l.x, 0), -400, 400),
          y: clamp(num(l.y, 200), 24, 320),
          z: clamp(num(l.z, 200), -400, 400),
          tx: clamp(num(l.tx, 0), -300, 300),
          ty: 30,
          tz: clamp(num(l.tz, 0), -300, 300),
          on: l.on !== false,
        })),
        text: (Array.isArray(s.text) ? s.text : [])
          .slice(0, 1500)
          .map((t, i) => ({ id: num(t?.id, i + 1), t: String(t?.t ?? t).slice(0, 800) })),
        pieces: (Array.isArray(s.pieces) ? s.pieces : [])
          .filter(p => p && Object.hasOwn(TYPES, p.type))
          .slice(0, 60)
          .map(p => {
            const [lb, v, a, b] = TYPES[p.type];
            return {
              id: id++,
              type: p.type,
              name: String(p.name || lb).slice(0, 60),
              x: clamp(num(p.x, 0), -stage[0] / 2, stage[0] / 2),
              z: clamp(num(p.z, 0), -stage[1] / 2, stage[1] / 2),
              y: clamp(num(p.y, 0), 0, 120),
              rot: num(p.rot, 0) % 360,
              w: clamp(num(p.w, v[0]), a[0], b[0]),
              h: clamp(num(p.h, v[1]), a[1], b[1]),
              d: clamp(num(p.d, v[2]), a[2], b[2]),
              c1: hex(p.c1, '#8a8378'),
              c2: hex(p.c2, '#4a443c'),
              detail: p.detail === 'wainscot' ? 'wainscot' : 'plain',
              src: p.src === 'script' ? 'script' : 'idea',
              why: String(p.why || '').slice(0, 300),
              line: num(p.line, 0),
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
    const a = clamp(num(s.from, 1) | 0, 1, rows.length),
      b = clamp(num(s.to, rows.length) | 0, a, rows.length);
    s.text = rows.slice(a - 1, b).map((t, i) => ({ id: a + i, t }));
    for (const p of [...(s.pieces || []), ...(Array.isArray(s.props) ? s.props : [])]) {
      if (!p || typeof p !== 'object') continue;
      const l = s.text.find(l => l.id === +p.line);
      p.line = l ? l.id : a;
      p.word = l && has(l.t, String(p.word || '')) ? String(p.word) : '';
      p.src = p.word ? 'script' : 'idea';
    }
  }
  return j;
};

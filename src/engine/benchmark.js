// Test plays, their answer keys, and the scorer.
import { has, WALL } from './link.js';
import { ingest } from './project.js';
import { foot, hit } from './geom.js';
import { clashes, blocked, offStage } from './check.js';
export { foot, hit }; // kept for older imports
// ---------- test plays: script lines, first draft, and the answer key ----------
export const near = (a, b, d) => Math.hypot(a.x - b.x, a.z - b.z) <= d,
  B = p => p.z < -60,
  Lf = p => p.x < -60,
  Rt = p => p.x > 60;
export const t_ = (type, name, x, z, rot, c1, c2, line, word, why = '', o = {}) => ({
  type,
  name,
  x,
  z,
  rot,
  c1,
  c2,
  line,
  word,
  why,
  ...o,
});
export const TESTS = {
  doll: {
    title: "A Doll's House, Act 1: Helmer's room",
    detail: 'Lots of set detail',
    mood: 'Bright morning',
    rows: [
      'ACT I. SCENE. A room furnished comfortably and tastefully, but not extravagantly.',
      "At the back, a door to the right leads to the entrance-hall, another to the left leads to Helmer's study.",
      'Between the doors stands a piano.',
      'In the middle of the left-hand wall is a door, and beyond it a window.',
      'Near the window are a round table, arm-chairs and a small sofa.',
      'In the right-hand wall, at the farther end, another door; and on the same side, nearer the footlights, a stove, two easy chairs and a rocking-chair;',
      'between the stove and the door, a small table.',
      'Engravings on the walls; a cabinet with china and other small objects; a small book-case with well-bound books.',
      'The floors are carpeted, and a fire burns in the stove.',
      'It is winter.',
    ],
    pieces: () => {
      const w = '#8fa39b',
        t = '#ece6d8',
        o = '#6a4527',
        u = '#5f7486',
        e = { detail: 'wainscot', w: 84 };
      return [
        t_('door', "Door to Helmer's study", -96, -96, 0, w, t, 2, 'door', '', e),
        t_(
          'flat',
          'Back wall, center',
          0,
          -96,
          0,
          w,
          t,
          1,
          '',
          'Backs the piano and joins the two doors.',
          { detail: 'wainscot', w: 108 },
        ),
        t_('door', 'Door to entrance hall', 96, -96, 0, w, t, 2, 'door', '', e),
        t_('door', 'Left wall door', -146.7, -54.9, 78, w, t, 4, 'door', '', e),
        t_('window', 'Left wall window', -164.2, 27.2, 78, w, t, 4, 'window', '', e),
        t_('door', 'Right wall door', 146.7, -54.9, -78, w, t, 6, 'door', '', e),
        t_(
          'flat',
          'Right wall',
          164.2,
          27.2,
          -78,
          w,
          t,
          6,
          '',
          'Gives the stove a wall to stand against.',
          e,
        ),
        t_('piano', 'Piano', 0, -81, 0, o, o, 3, 'piano'),
        t_('roundtable', 'Round table', -112, 34, 0, o, o, 5, 'round table'),
        t_('armchair', 'Arm-chair, back', -122, -4, 10, o, u, 5, 'arm-chairs'),
        t_('armchair', 'Arm-chair, front', -76, 46, -70, o, u, 5, 'arm-chairs'),
        t_('bench', 'Small sofa', -66, 2, 20, o, u, 5, 'sofa', '', { w: 54, detail: 'wainscot' }),
        t_('stove', 'Stove', 146, 58, -78, '#dfe3df', '#8a8f8c', 6, 'stove'),
        t_('armchair', 'Easy chair, back', 92, 14, 40, o, '#7d3b35', 6, 'easy chairs'),
        t_('armchair', 'Easy chair, front', 84, 58, 70, o, '#7d3b35', 6, 'easy chairs'),
        t_('rocker', 'Rocking-chair', 118, 88, 120, o, '#7d3b35', 6, 'rocking-chair'),
        t_('table', 'Small table', 146, 12, -78, o, o, 7, 'table', '', { w: 20, d: 20 }),
        t_('picture', 'Engraving, left', -15, -94, 0, '#d8d0bd', '#3a2a1c', 8, 'Engravings', '', {
          y: 62,
        }),
        t_('picture', 'Engraving, right', 15, -94, 0, '#d8d0bd', '#3a2a1c', 8, 'Engravings', '', {
          y: 62,
        }),
        t_('cabinet', 'China cabinet', -42, -86, 0, o, '#e6dfcf', 8, 'cabinet', '', { w: 26 }),
        t_('bookcase', 'Small book-case', 44, -88, 0, o, o, 8, 'book-case', '', { w: 26, h: 48 }),
        t_('rug', 'Carpet', 0, 6, 0, '#7f5a50', '#c9b48f', 9, 'carpeted', '', { w: 180, d: 130 }),
      ];
    },
    key: [
      [
        'Back door on the left, to the study',
        2,
        'door',
        p => p.x < 0 && B(p) && Math.abs(p.rot) < 30,
        1,
        1,
      ],
      [
        'Back door on the right, to the hall',
        2,
        'door',
        p => p.x > 0 && B(p) && Math.abs(p.rot) < 30,
        1,
        1,
      ],
      ['Piano between the back doors', 3, 'piano', p => Math.abs(p.x) < 50 && B(p), 1],
      ['Door in the left wall', 4, 'door', p => p.x < -100 && Math.abs(p.rot) > 30, 1, 1],
      ['Window in the left wall', 4, 'window', p => p.x < -100, 1, 1],
      [
        'Round table near the window',
        5,
        'roundtable',
        (p, f) => f('window').some(q => near(p, q, 80)),
        1,
      ],
      [
        'Arm-chairs near the round table',
        5,
        'armchair',
        (p, f) => f('roundtable').some(q => near(p, q, 60)),
        2,
      ],
      [
        'Small sofa near the window',
        5,
        'bench',
        (p, f) => p.w <= 66 && f('window').some(q => near(p, q, 110)),
        1,
        1,
      ],
      [
        'Door in the right wall, at the far end',
        6,
        'door',
        p => p.x > 100 && p.z < 0 && Math.abs(p.rot) > 30,
        1,
        1,
      ],
      ['Stove on the right, nearer the audience', 6, 'stove', p => Rt(p) && p.z > 0, 1],
      ['Two easy chairs on the right', 6, 'armchair', Rt, 2],
      ['Rocking-chair on the right', 6, 'rocker', Rt, 1],
      [
        'Small table between stove and right door',
        7,
        'table',
        (p, f) =>
          p.w <= 30 &&
          f('stove').some(a =>
            f('door').some(
              d =>
                d.x > 100 &&
                p.z > Math.min(a.z, d.z) &&
                p.z < Math.max(a.z, d.z) &&
                Math.abs(p.x - a.x) < 40,
            ),
          ),
        1,
        1,
      ],
      [
        'Engravings on the walls',
        8,
        'picture',
        (p, f) => p.y > 40 && ['flat', 'door', 'window'].some(t => f(t).some(w => near(p, w, 60))),
        2,
      ],
      ['Cabinet with china', 8, 'cabinet', null, 1],
      ['Small book-case', 8, 'bookcase', p => p.w <= 40 && p.h <= 66, 1, 1],
      ['Carpeted floor', 9, 'rug', p => p.w * p.d >= 15000, 1, 1],
    ],
    video: {
      what: 'Young Vic, 2012, with Hattie Morahan',
      url: 'https://www.digitaltheatre.com/watch/37637502',
      notes: [
        [
          'The whole apartment turns on a revolve: four rooms and corridors, not one room.',
          'https://variety.com/2012/legit/reviews/a-doll-s-house-1117947889',
          'Variety',
        ],
        [
          'Pale Gustavian rooms in muted shades.',
          'https://theartsdesk.com/theatre/dolls-house-young-vic',
          'The Arts Desk',
        ],
      ],
    },
  },
  earnest: {
    title: 'The Importance of Being Earnest, Act 2: The garden',
    detail: 'Some set detail',
    mood: 'Bright morning',
    rows: [
      'SECOND ACT. SCENE. Garden at the Manor House.',
      'A flight of grey stone steps leads up to the house.',
      'The garden, an old-fashioned one, full of roses.',
      'Time of year, July.',
      'Basket chairs, and a table covered with books, are set under a large yew-tree.',
      'MISS PRISM discovered seated at the table.',
      'CECILY is at the back watering flowers.',
    ],
    pieces: () => {
      const b = '#b98a6c',
        t = '#efe9dc',
        g = '#8f918c',
        k = '#c2a36b',
        G = '#47663a';
      return [
        t_(
          'window',
          'House wall, window',
          -120,
          -110,
          0,
          b,
          t,
          2,
          '',
          'The house needs a front for the steps to reach.',
          { w: 72, y: 21, h: 123 },
        ),
        t_('door', 'House wall, garden door', -48, -110, 0, b, t, 2, 'house', '', {
          w: 72,
          y: 21,
          h: 123,
        }),
        t_(
          'platform',
          'Stone terrace',
          -84,
          -85,
          0,
          g,
          g,
          2,
          '',
          'Raises the house so the steps have somewhere to go.',
          { w: 144, d: 48, h: 21 },
        ),
        t_('steps', 'Grey stone steps', -48, -43, 0, g, g, 2, 'steps', '', { w: 60, h: 14, d: 36 }),
        t_('tree', 'Large yew-tree', 98, -28, -6, '#2f4a2c', '#5a4030', 5, 'yew-tree', '', {
          w: 150,
          h: 168,
          d: 44,
        }),
        t_('table', 'Garden table', 84, 26, 0, '#e8e2d2', '#e8e2d2', 5, 'table', '', {
          w: 44,
          d: 28,
        }),
        t_('armchair', 'Basket chair, left', 40, 30, 50, k, '#e5d5b0', 5, 'Basket chairs'),
        t_('armchair', 'Basket chair, right', 128, 32, -50, k, '#e5d5b0', 5, 'Basket chairs'),
        t_('roses', 'Roses by the steps', -104, -38, 0, G, '#c8506a', 3, 'roses'),
        t_('roses', 'Roses, back center', 18, -96, 0, G, '#e9a0ae', 3, 'roses', '', {
          w: 60,
          h: 50,
        }),
        t_('roses', 'Roses, left', -146, 14, 40, G, '#f1e3d0', 3, 'roses'),
        t_(
          'bush',
          'Clipped hedge',
          104,
          -112,
          0,
          '#3c5a34',
          '#2d4527',
          1,
          '',
          'Closes the back of the garden without a wall.',
          { w: 140, h: 66 },
        ),
      ];
    },
    key: [
      [
        'Garden, not a room: no side walls',
        1,
        '*',
        (p, f, s) => !s.pieces.some(q => WALL.test(q.type) && Math.abs(q.rot) > 45),
        0,
        1,
      ],
      ['Stone steps', 2, 'steps', null, 1, 1],
      [
        'Steps lead up to a house door',
        2,
        'door',
        (p, f) => f('steps').some(q => near(p, q, 90)) && p.y >= 6,
        1,
        1,
      ],
      ['Plenty of roses', 3, 'roses', null, 3],
      [
        'Basket chairs by the table',
        5,
        'armchair',
        (p, f) => ['table', 'roundtable'].some(t => f(t).some(q => near(p, q, 60))),
        2,
      ],
      ['Table for the books', 5, 'table|roundtable', null, 1, 1],
      ['Large yew-tree', 5, 'tree', p => p.h >= 120, 1, 1],
      [
        'Table and chairs under the tree',
        5,
        'table|roundtable',
        (p, f) => f('tree').some(q => Math.abs(p.x - q.x) < q.w / 2 && Math.abs(p.z - q.z) < 48),
        1,
        1,
      ],
      ['Flowers at the back for Cecily to water', 7, 'roses|bush', B, 1, 1],
    ],
    video: {
      what: 'National Theatre, 2024, with Ncuti Gatwa',
      url: 'https://www.ntathome.com/of-being-earnest',
      notes: [
        [
          'A deliberately overbright garden and sky, with bursts of roses.',
          'https://fringereview.co.uk/review/fringereview-uk/2024/the-importance-of-being-earnest-4/',
          'FringeReview',
        ],
        [
          'A sloped lawn that characters skid down.',
          'https://www.londontheatre.co.uk/reviews/the-importance-of-being-earnest-review-national-theatre',
          'London Theatre',
        ],
      ],
    },
  },
  macbeth: {
    title: 'Macbeth, Act 3, scene 4: The banquet',
    detail: 'Very little set detail',
    mood: 'Lamplit evening',
    rows: [
      'SCENE IV. The same. A Room of state in the Palace.',
      'MACBETH: You know your own degrees, sit down.',
      'MACBETH: Our hostess keeps her state; but, in best time,',
      'Enter first Murderer to the door.',
      "MACBETH: Both sides are even: here I'll sit i' th' midst.",
      "The Ghost of Banquo rises, and sits in Macbeth's place.",
      "MACBETH: The table's full.",
      "LENNOX: Here is a place reserv'd, sir.",
      'LADY MACBETH: You look but on a stool.',
    ],
    pieces: () => {
      const g = '#6b6862',
        d = '#47443f',
        o = '#4a3120',
        r = '#6d1f24';
      return [
        t_(
          'flat',
          'Stone wall, left',
          -96,
          -112,
          0,
          g,
          d,
          1,
          '',
          'Tall plain walls read as a fortress.',
          { h: 144 },
        ),
        t_(
          'arch',
          'Great archway',
          0,
          -112,
          0,
          g,
          d,
          1,
          '',
          'A central opening for the court and, later, the ghost.',
          { h: 144 },
        ),
        t_(
          'flat',
          'Stone wall, right',
          96,
          -112,
          0,
          g,
          d,
          1,
          '',
          'Tall plain walls read as a fortress.',
          { h: 144 },
        ),
        t_('door', 'Side door', -158, -52, 65, g, d, 4, 'door', '', { w: 84, h: 132 }),
        t_('platform', 'Dais', 0, -78, 0, d, d, 3, '', 'Lifts the hostess above the guests.', {
          w: 120,
          d: 40,
          h: 12,
        }),
        t_(
          'throne',
          "Macbeth's throne",
          -24,
          -82,
          0,
          o,
          r,
          3,
          '',
          'The place of a king who never settles in it.',
          { y: 12 },
        ),
        t_('throne', "Lady Macbeth's throne", 24, -82, 0, o, r, 3, 'state', '', { y: 12, h: 68 }),
        t_('table', 'Banquet table', 0, 12, 0, o, o, 7, 'table', '', { w: 120, d: 32 }),
        t_(
          'bench',
          'Guest bench, left',
          -86,
          12,
          90,
          o,
          o,
          5,
          '',
          'Seats guests at the end without hiding the table.',
          { w: 36, h: 26, d: 16 },
        ),
        t_(
          'bench',
          'Guest bench, right',
          86,
          12,
          -90,
          o,
          o,
          5,
          '',
          'Seats guests at the end without hiding the table.',
          { w: 36, h: 26, d: 16 },
        ),
        t_(
          'bench',
          'Guest bench, back',
          0,
          -22,
          0,
          o,
          o,
          5,
          '',
          'Faces the audience across the table.',
          { w: 108, h: 26, d: 16 },
        ),
        t_('stool', 'Empty stool', 0, 46, 0, o, o, 9, 'stool'),
        t_(
          'column',
          'Pillar, left',
          -140,
          30,
          0,
          g,
          d,
          1,
          '',
          'Frames the hall and gives the Murderer cover.',
          { h: 144, w: 16, d: 16 },
        ),
        t_(
          'column',
          'Pillar, right',
          140,
          -30,
          0,
          g,
          d,
          1,
          '',
          'Frames the hall and gives the Murderer cover.',
          { h: 144, w: 16, d: 16 },
        ),
        t_(
          'lamp',
          'Candle stand, left',
          -76,
          -62,
          0,
          '#ffb765',
          '#2a2624',
          1,
          '',
          'Firelight suits a night feast.',
          { h: 66 },
        ),
        t_(
          'lamp',
          'Candle stand, right',
          76,
          -62,
          0,
          '#ffb765',
          '#2a2624',
          1,
          '',
          'Firelight suits a night feast.',
          { h: 66 },
        ),
      ];
    },
    key: [
      ['A grand state room: pillars, dais or archway', 1, 'column|platform|arch', null, 2, 1],
      ['Raised seat of honor for Lady Macbeth', 3, 'throne|chair|armchair', p => p.y >= 6, 1, 1],
      [
        'A door away from the table, for the Murderer',
        4,
        'door|arch',
        (p, f) =>
          f('table')
            .concat(f('roundtable'))
            .every(q => !near(p, q, 90)),
        1,
        1,
      ],
      ['A banquet table', 7, 'table|roundtable', p => p.w >= 72, 1, 1],
      [
        'Seats on both sides of the table',
        5,
        'bench|chair|stool',
        (p, f) => {
          const t = f('table')[0] || f('roundtable')[0];
          return (
            !!t &&
            [-1, 1].every(k =>
              ['bench', 'chair', 'stool'].some(n =>
                f(n).some(q => (q.x - t.x) * k > t.w / 2 - 4 || (q.z - t.z) * k > t.d / 2),
              ),
            )
          );
        },
        2,
        1,
      ],
      [
        'One empty stool at the table, for the ghost',
        9,
        'stool|chair',
        (p, f) =>
          f('table')
            .concat(f('roundtable'))
            .some(q => near(p, q, 80)),
        1,
        1,
      ],
      [
        'The ghost seat faces no obstruction',
        6,
        'stool|chair',
        (p, f, s) =>
          !s.pieces.some(
            q => q !== p && q.h + q.y > 30 && q.z > p.z && Math.abs(q.x - p.x) < q.w / 2 + 8,
          ),
        1,
        1,
      ],
    ],
    video: {
      what: 'Folger Theatre, 2008',
      url: 'https://www.folger.edu/explore/shakespeare-in-performance/video-folger-theatre-2008-macbeth/',
      notes: [
        [
          'One large central gate of twisting metal rods, like vines, with an industrial and primitive look.',
          'https://www.talkinbroadway.com/page/regional/dc/dc350.html',
          "Talkin' Broadway",
        ],
        [
          'The banquet is at the end of Part 1.',
          'https://www.folger.edu/explore/shakespeare-in-performance/video-folger-theatre-2008-macbeth/',
          'Folger',
        ],
      ],
    },
  },
};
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
      linked: (g.length ? g : c).some(p => (p.word && !broken2(p, s)) || p.line === l),
      old,
    };
  });
  // Overlaps, blocked doors and pieces off the stage use the same rules as the set checker (check.js).
  const solid = s.pieces.filter(
    p =>
      !WALL.test(p.type) &&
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
export const broken2 = (p, s) => p.off || !has(s.text.find(l => l.id === p.line)?.t || '', p.word);
export const RATE = ['Layout', 'Entrances', 'Light and mood', 'Period look', 'Main focus'];

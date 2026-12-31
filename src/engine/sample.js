import { TYPES } from './parts.js';
import { pieceWords, NATURAL_COLORS } from './link.js';
// The sample project, the lighting looks, and the helpers that make pieces and lights. No DOM.
//
// Fields saved in project files, kept short because changing them would break saved projects:
//   piece: type, name, x and z (inches from center; x toward stage left, z toward the audience),
//          y (off the floor), rot (degrees), w h d (width, height, depth), c1 c2 (main and trim
//          paint), detail ('plain' or 'wainscot'), src ('script' or 'idea'), why, line (script
//          line id), word (the script word), off (flagged), owned (in stock, not built)
//   light: n (name), c (color), i (brightness), b (beam angle, degrees), x y z (position),
//          tx ty tz (where it points), on

// The next id for a new piece or prop. Kept above every id in the open project.
export const pieceIds = { next: 1 };
// A piece of a type at its default size: position x, z; turn rot; paints c1, c2; where it came from
// (src) and why. extra overrides any field.
// Paint [main, trim] for a new piece before anyone chooses colors: a plain gray-brown.
export const NEW_PIECE_PAINT = ['#8a8378', '#4a443c'];

export const makePiece = (type, name, x, z, rot, c1, c2, src, why, extra = {}) => {
  const [, v] = TYPES[type];
  return {
    id: pieceIds.next++,
    type,
    name,
    x,
    z,
    rot,
    w: v[0],
    h: v[1],
    d: v[2],
    y: 0,
    c1,
    c2,
    detail: 'plain',
    src,
    why,
    line: 0,
    word: '',
    off: false,
    owned: false,
    ...extra,
  };
};
// A spotlight: name, color, brightness, beam angle, position x y z, and where it points (tx, tz,
// at 30 in up).
export const makeLight = (n, c, i, b, x, y, z, tx, tz, on = true) => ({
  n,
  c,
  i,
  b,
  x,
  y,
  z,
  tx,
  ty: 30,
  tz,
  on,
});
export const LIGHTING_MOODS = {
  'Lamplit evening': {
    amb: 0.16,
    l: [
      makeLight('Front warm', '#ffd9a3', 0.75, 50, -130, 200, 220, -10, -30),
      makeLight('Front cool fill', '#a9bfe8', 0.3, 55, 150, 200, 210, 10, -30),
      makeLight('Table special', '#ffb765', 0.9, 26, 70, 210, 60, 62, 5),
      makeLight('Moon through window', '#8fb2ff', 1.2, 30, -140, 170, -230, -55, 20),
    ],
  },
  'Bright morning': {
    amb: 0.36,
    l: [
      makeLight('Front warm', '#fff1d6', 0.75, 55, -130, 200, 220, 0, -30),
      makeLight('Front fill', '#dfe9ff', 0.5, 55, 150, 200, 210, 0, -30),
      makeLight('Table special', '#fff0cf', 0.2, 30, 70, 210, 60, 60, 5),
      makeLight('Sun through window', '#ffdf9e', 1.8, 34, -190, 190, -220, -40, 30),
    ],
  },
  'Moonlit night': {
    amb: 0.1,
    l: [
      makeLight('Front steel blue', '#7f9ff0', 0.42, 55, -130, 200, 220, 0, -30),
      makeLight('Front fill', '#5568a8', 0.25, 55, 150, 200, 210, 0, -30),
      makeLight('Center special', '#cfdcff', 0.5, 24, 30, 215, 90, 20, 10),
      makeLight('Back moon', '#8fb2ff', 1.6, 42, -140, 200, -230, -20, 20),
    ],
  },
  'Harsh daylight': {
    amb: 0.42,
    l: [
      makeLight('Front white', '#ffffff', 0.9, 60, -130, 200, 220, 0, -30),
      makeLight('Front fill', '#ffffff', 0.6, 60, 150, 200, 210, 0, -30),
      makeLight('Center special', '#ffffff', 0.2, 30, 0, 215, 90, 0, 10),
      makeLight('Overhead back', '#ffffff', 0.8, 55, 0, 215, -190, 0, 0),
    ],
  },
};
// A copy of a named look, to change without changing the original.
export const lightingMood = name => JSON.parse(JSON.stringify(LIGHTING_MOODS[name]));
// The sample parlor's paints.
const WALL_GREEN = '#46624f';
const TRIM_CREAM = '#e2d8c0';
const OAK_BROWN = '#6e4526';
export function sample() {
  pieceIds.next = 1;
  const a = [
    makePiece(
      'window',
      'Back wall, window',
      -90,
      -90,
      0,
      WALL_GREEN,
      TRIM_CREAM,
      'script',
      'A tall window looks onto the street.',
      { detail: 'wainscot' },
    ),
    makePiece(
      'flat',
      'Back wall, center',
      0,
      -90,
      0,
      WALL_GREEN,
      TRIM_CREAM,
      'script',
      'A parlor. The room is paneled to the waist.',
      { detail: 'wainscot' },
    ),
    makePiece(
      'door',
      'Back wall, door',
      90,
      -90,
      0,
      WALL_GREEN,
      TRIM_CREAM,
      'script',
      'The door slams. EDITH enters.',
      { detail: 'wainscot' },
    ),
    makePiece(
      'flat',
      'Left wall',
      -152.5,
      -33.6,
      70,
      WALL_GREEN,
      TRIM_CREAM,
      'idea',
      'Closes the room and hides the wing from most seats.',
      { w: 120, detail: 'wainscot' },
    ),
    makePiece(
      'flat',
      'Right wall',
      152.5,
      -33.6,
      -70,
      WALL_GREEN,
      TRIM_CREAM,
      'idea',
      'Mirrors the left wall, raked 20 degrees for sightlines.',
      { w: 120, detail: 'wainscot' },
    ),
    makePiece(
      'fireplace',
      'Fireplace',
      0,
      -81,
      0,
      '#d9cdb4',
      '#d9cdb4',
      'script',
      'EDITH burns the letter in the grate.',
    ),
    makePiece(
      'bookcase',
      'Bookcase',
      -137,
      -34,
      70,
      OAK_BROWN,
      OAK_BROWN,
      'script',
      'He pulls a ledger from the shelf.',
    ),
    makePiece(
      'table',
      'Tea table',
      66,
      8,
      0,
      OAK_BROWN,
      OAK_BROWN,
      'script',
      'A letter lies on the table.',
      {
        w: 42,
      },
    ),
    makePiece(
      'chair',
      'Chair, left of table',
      34,
      10,
      75,
      OAK_BROWN,
      '#8c2f39',
      'script',
      'THOMAS sits in the chair.',
    ),
    makePiece(
      'chair',
      'Chair, right of table',
      98,
      10,
      -75,
      OAK_BROWN,
      '#8c2f39',
      'idea',
      'Gives Edith a seat facing Thomas.',
    ),
    makePiece(
      'bench',
      'Settee',
      -66,
      16,
      28,
      OAK_BROWN,
      '#8c2f39',
      'idea',
      'Upholstered settees were common in 1890s parlors.',
      { detail: 'wainscot' },
    ),
    makePiece(
      'rug',
      'Rug',
      4,
      14,
      0,
      '#7c2531',
      '#c9a877',
      'idea',
      'Ties the two seating areas together and quiets footsteps.',
      { w: 168, d: 96 },
    ),
    makePiece(
      'lamp',
      'Standing lamp',
      -104,
      -60,
      0,
      '#ffd08a',
      '#8a6a34',
      'script',
      'A lamp burns in the corner.',
    ),
  ];
  const g = '#7d8a86',
    k = '#3d4a4d';
  const b = [
    makePiece(
      'flat',
      'Back wall, left',
      -96,
      -96,
      0,
      g,
      k,
      'idea',
      'No set is described, so this is a plain painted station wall.',
      { w: 96 },
    ),
    makePiece(
      'door',
      'Platform door',
      0,
      -96,
      0,
      g,
      k,
      'script',
      'EDITH runs in from the platform.',
      {
        w: 96,
      },
    ),
    makePiece('flat', 'Back wall, right', 96, -96, 0, g, k, 'idea', 'Backs the ticket counter.', {
      w: 96,
    }),
    makePiece(
      'platform',
      'Raised doorway',
      0,
      -70,
      0,
      '#6a5038',
      k,
      'idea',
      'Lifts Edith above the room for her entrance.',
      { w: 96, h: 14, d: 48 },
    ),
    makePiece(
      'steps',
      'Steps down',
      0,
      -34,
      0,
      '#6a5038',
      k,
      'idea',
      'Two steps down from the doorway.',
      {
        w: 60,
      },
    ),
    makePiece(
      'counter',
      'Ticket counter',
      112,
      -46,
      -35,
      '#5b3a24',
      '#2e2018',
      'idea',
      'Marks the place as a station at first glance.',
    ),
    makePiece(
      'bench',
      'Waiting bench',
      -70,
      22,
      18,
      '#5b3a24',
      '#5b3a24',
      'script',
      'THOMAS waits alone on a bench.',
      { w: 72 },
    ),
    makePiece(
      'column',
      'Iron column, left',
      -140,
      -20,
      0,
      k,
      k,
      'idea',
      'Slim columns suggest an 1890s train shed.',
      { w: 10, d: 10 },
    ),
    makePiece(
      'column',
      'Iron column, right',
      150,
      14,
      0,
      k,
      k,
      'idea',
      'Slim columns suggest an 1890s train shed.',
      { w: 10, d: 10 },
    ),
    makePiece(
      'crate',
      'Travel trunk',
      -22,
      44,
      -12,
      '#4f3b2a',
      '#a5834b',
      'script',
      'His trunk is already packed.',
    ),
  ];
  b[1].y = 14;
  b[1].h = 106;
  const G1 = NATURAL_COLORS.bush,
    c = [
      makePiece('bush', 'Bushes', -84, 18, 8, ...G1, 'script', 'BOB is hiding in the bushes.', {
        w: 84,
        h: 44,
      }),
      makePiece(
        'tree',
        'Tree',
        104,
        -58,
        -8,
        ...NATURAL_COLORS.tree,
        'idea',
        'Frames the right side and gives the evening light something to break up.',
        { h: 156 },
      ),
      makePiece(
        'fence',
        'Garden fence, left',
        -92,
        -88,
        0,
        ...NATURAL_COLORS.fence,
        'script',
        'EDITH stops at the garden fence.',
        { w: 120 },
      ),
      makePiece(
        'fence',
        'Garden fence, right',
        46,
        -88,
        0,
        ...NATURAL_COLORS.fence,
        'idea',
        'Continues the fence line, leaving a gap to enter through.',
        { w: 96 },
      ),
      makePiece(
        'bench',
        'Garden bench',
        40,
        4,
        -14,
        '#7a5a3a',
        '#7a5a3a',
        'script',
        'THOMAS sits on the bench, reading the letter.',
        { w: 54 },
      ),
      makePiece(
        'lamp',
        'Garden lantern',
        -16,
        -70,
        0,
        '#ffd08a',
        '#2a2a2a',
        'script',
        'A lantern glows by the gap in the fence.',
        { h: 66 },
      ),
    ];
  const D3 = {
    title: 'Act 1, scene 3: The garden, dusk',
    approved: false,
    ...lightingMood('Lamplit evening'),
    pieces: c,
    text: [
      'THE HALLORAN GARDEN, 1892. DUSK.',
      'A lantern glows by the gap in the fence.',
      'THOMAS sits on the bench, reading the letter.',
      'BOB is hiding in the bushes.',
      'EDITH stops at the garden fence.',
      'EDITH: Who is there?',
      'BOB (whispering): Nobody. Only the bushes.',
    ],
  };
  D3.amb = 0.24;
  D3.l[2] = makeLight('Bench special', '#ffd9a3', 0.7, 28, 70, 210, 80, 40, 4);
  D3.l[3] = makeLight('Dusk from behind', '#e79a86', 1.1, 50, -150, 190, -230, 0, 0);
  const out = {
    name: 'The Last Letter',
    stage: [360, 240],
    draft: '',
    prices: {},
    scenes: [
      {
        title: 'Act 1, scene 1: The parlor, 1892',
        approved: false,
        ...lightingMood('Lamplit evening'),
        pieces: a,
        text: [
          'INT. HALLORAN PARLOR, 1892. EVENING.',
          'A lamp burns in the corner.',
          'The room is paneled to the waist.',
          'A tall window looks onto the street.',
          'A letter lies on the table.',
          'THOMAS sits in the chair.',
          'He pulls a ledger from the shelf.',
          'The door slams. EDITH enters.',
          'EDITH: You were never going to tell me.',
          'EDITH burns the letter in the grate.',
        ],
      },
      {
        title: 'Act 1, scene 2: Railway station, night',
        approved: false,
        ...lightingMood('Moonlit night'),
        pieces: b,
        text: [
          'A RAILWAY STATION. NIGHT.',
          'THOMAS waits alone on a bench.',
          'His trunk is already packed.',
          'A whistle, far off.',
          'EDITH runs in from the platform.',
          'EDITH: One more hour. Give me one more hour.',
        ],
      },
      D3,
    ],
  };
  for (const s of out.scenes) {
    s.text = s.text.map((t, i) => ({ id: i + 1, t }));
    for (const p of s.pieces) {
      const l = p.src === 'script' && s.text.find(l => l.t === p.why);
      p.line = l ? l.id : 1;
      if (l) {
        p.word = pieceWords(l.t).find(n => n.t === p.type)?.w || '';
        p.why = '';
      }
    }
  }
  return out;
}

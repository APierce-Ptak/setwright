// Geometry shared by the checks, plans, exports and 3D view: a piece's footprint on the floor,
// whether two footprints overlap, and 3D vector math. No DOM.
import { parts } from './parts.js';
import { DEGREE } from './units.js';

// The four corners [x, z] of a piece's footprint on the floor, turned with it. margin grows (or,
// if negative, shrinks) it on every side, in inches.
export const footprint = (piece, margin = 0) => {
  const turn = piece.rot * DEGREE;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const halfWidth = piece.w / 2 + margin;
  const halfDepth = piece.d / 2 + margin;
  return [
    [-halfWidth, -halfDepth],
    [halfWidth, -halfDepth],
    [halfWidth, halfDepth],
    [-halfWidth, halfDepth],
  ].map(([x, z]) => [piece.x + cos * x + sin * z, piece.z - sin * x + cos * z]);
};

// Whether two footprints overlap by more than a sliver (1.5 in), by the separating-axis test:
// they are apart if, along some edge's normal, their shadows do not overlap.
export const footprintsOverlap = (a, b) => {
  for (const shape of [a, b])
    for (let i = 0; i < 4; i++) {
      const next = shape[(i + 1) % 4];
      const edge = [next[0] - shape[i][0], next[1] - shape[i][1]];
      const normal = [-edge[1], edge[0]];
      const length = Math.hypot(...normal) || 1;
      const shadow = corners => corners.map(p => (p[0] * normal[0] + p[1] * normal[1]) / length);
      const shadowA = shadow(a);
      const shadowB = shadow(b);
      const overlap =
        Math.min(Math.max(...shadowA), Math.max(...shadowB)) -
        Math.max(Math.min(...shadowA), Math.min(...shadowB));
      if (overlap < 1.5) return false;
    }
  return true;
};

// Operations on 3D vectors [x, y, z].
export const vec3 = {
  sub: (a, b) => a.map((v, i) => v - b[i]),
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  // The same direction, length 1 (a zero vector stays zero).
  norm: a => {
    const length = Math.hypot(...a) || 1;
    return a.map(v => v / length);
  },
};
export const solids = s =>
  s.pieces.flatMap(p => {
    const a = p.rot * DEGREE,
      c = Math.cos(a),
      n = Math.sin(a);
    return parts(p)
      .filter(q => !q.hide)
      .map(q => ({
        p,
        col: q.c === 0 ? '#cda878' : q.c === 1 ? p.c1 : q.c === 2 ? p.c2 : q.c,
        c: [p.x + c * q.x + n * q.z, p.y + q.y, p.z - n * q.x + c * q.z],
        s: [q.sx, q.sy, q.sz],
        cos: c,
        sin: n,
      }));
  });
export const FACES = [
  [
    [1, 1, 1],
    [1, -1, 1],
    [1, -1, -1],
    [1, 1, -1],
  ],
  [
    [-1, 1, -1],
    [-1, -1, -1],
    [-1, -1, 1],
    [-1, 1, 1],
  ],
  [
    [-1, 1, -1],
    [-1, 1, 1],
    [1, 1, 1],
    [1, 1, -1],
  ],
  [
    [-1, -1, 1],
    [-1, -1, -1],
    [1, -1, -1],
    [1, -1, 1],
  ],
  [
    [-1, 1, 1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
  ],
  [
    [1, 1, -1],
    [1, -1, -1],
    [-1, -1, -1],
    [-1, 1, -1],
  ],
];
export const corner = (b, k) => {
  const x = (k[0] * b.s[0]) / 2,
    y = (k[1] * b.s[1]) / 2,
    z = (k[2] * b.s[2]) / 2;
  return [b.c[0] + b.cos * x + b.sin * z, b.c[1] + y, b.c[2] - b.sin * x + b.cos * z];
};

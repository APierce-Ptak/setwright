// Geometry shared by the checks, plans, exports and 3D view: a piece's footprint on the floor,
// whether two footprints overlap, 3D vector math, and every part of a scene as a box in stage
// space. No DOM.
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

// Whether two footprints overlap by more than a sliver (1.5 in unless given), by the
// separating-axis test: they are apart if, along some edge's normal, their shadows do not overlap.
export const footprintsOverlap = (a, b, sliver = 1.5) => {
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
      if (overlap < sliver) return false;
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
// Every visible part of a scene as a box in stage space: { p: its piece, col: its paint, c: its
// center, s: its size, cos and sin: of the piece's turn }.
export const solids = scene =>
  scene.pieces.flatMap(piece => {
    const turn = piece.rot * DEGREE;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return parts(piece)
      .filter(part => !part.hide)
      .map(part => ({
        p: piece,
        col: part.c === 0 ? '#cda878' : part.c === 1 ? piece.c1 : part.c === 2 ? piece.c2 : part.c,
        c: [
          piece.x + cos * part.x + sin * part.z,
          piece.y + part.y,
          piece.z - sin * part.x + cos * part.z,
        ],
        s: [part.sx, part.sy, part.sz],
        cos,
        sin,
      }));
  });
// A box's six faces, each as four corners given by the signs of x, y and z, counterclockwise seen
// from outside.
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
// The corner of a box (from solids()) on the sides given by signs [±1, ±1, ±1], in stage space.
export const corner = (box, signs) => {
  const x = (signs[0] * box.s[0]) / 2;
  const y = (signs[1] * box.s[1]) / 2;
  const z = (signs[2] * box.s[2]) / 2;
  return [box.c[0] + box.cos * x + box.sin * z, box.c[1] + y, box.c[2] - box.sin * x + box.cos * z];
};

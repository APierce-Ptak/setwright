// Scene changes: which pieces are the same physical piece from one scene to the next, a shift plot
// (strike, set, move) between scenes, and a build list that counts reused pieces once. Stage
// directions use the actor's view: stage left is the audience's right (x > 0), upstage is the back
// (z < 0). No DOM.
import { csvCell, feetAndInches } from './units.js';
import { job } from './shift-timing.js';

const close = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
const MOVED = 3; // inches a piece must move to count as moved
const TURNED = 5; // degrees
// Same physical piece: same type and size, and the same name or the same paint. Strict on purpose:
// a missed reuse only costs money; a wrong one would leave a piece unbuilt.
export const isSamePiece = (a, b) =>
  a.type === b.type &&
  close(a.w, b.w, 0.5) &&
  close(a.h, b.h, 0.5) &&
  close(a.d, b.d, 0.5) &&
  (a.name.trim().toLowerCase() === b.name.trim().toLowerCase() || (a.c1 === b.c1 && a.c2 === b.c2));

// Pair pieces of two scenes, closest first, each used once. Returns [[a, b]] plus the unpaired
// ones.
export function pairPieces(before, after) {
  const matches = [];
  for (const a of before)
    for (const b of after)
      if (isSamePiece(a, b)) matches.push([a, b, Math.hypot(a.x - b.x, a.z - b.z)]);
  matches.sort((m, n) => m[2] - n[2]);
  const pairedBefore = new Set();
  const pairedAfter = new Set();
  const pairs = [];
  for (const [a, b] of matches)
    if (!pairedBefore.has(a) && !pairedAfter.has(b)) {
      pairedBefore.add(a);
      pairedAfter.add(b);
      pairs.push([a, b]);
    }
  return {
    pairs,
    strike: before.filter(a => !pairedBefore.has(a)),
    set: after.filter(b => !pairedAfter.has(b)),
  };
}

// Where a piece stands, as a crew says it: "4' 6\" SL, 2' US", or "center stage". Within 6 in of
// center counts as center.
export const stageDirection = piece => {
  const across =
    Math.abs(piece.x) < 6
      ? 'center'
      : `${feetAndInches(Math.abs(piece.x))} ${piece.x > 0 ? 'SL' : 'SR'}`;
  const upDown =
    Math.abs(piece.z) < 6
      ? 'center'
      : `${feetAndInches(Math.abs(piece.z))} ${piece.z < 0 ? 'US' : 'DS'}`;
  return across === 'center' && upDown === 'center' ? 'center stage' : `${across}, ${upDown}`;
};

// What a crew needs to know to handle a piece: its type and footprint (width and depth, inches).
const sizeOf = piece => ({ type: piece.type, w: piece.w, d: piece.d });

// The change from scene a to scene b: strikes, sets and moves, in a crew's order (strike first).
// Each move also carries the piece's type, w and d.
export function shiftPlot(a, b) {
  const { pairs, strike, set } = pairPieces(a.pieces, b.pieces);
  const out = [];
  for (const p of strike)
    out.push({ do: 'Strike', piece: p.name, from: stageDirection(p), to: '', ...sizeOf(p) });
  for (const [p, q] of pairs) {
    const moved = Math.hypot(p.x - q.x, p.z - q.z) > MOVED || !close(p.y, q.y, 1);
    const turnDifference = ((((p.rot - q.rot) % 360) + 540) % 360) - 180; // -180 to 180
    const turned = !close(turnDifference, 0, TURNED);
    if (moved || turned)
      out.push({
        ...sizeOf(q),
        do: moved ? 'Move' : 'Turn',
        piece: q.name,
        from: stageDirection(p),
        to:
          stageDirection(q) +
          (turned && moved
            ? `, turned ${Math.round(q.rot)}°`
            : turned
              ? `, to ${Math.round(q.rot)}°`
              : ''),
      });
  }
  for (const q of set)
    out.push({ do: 'Set', piece: q.name, from: '', to: stageDirection(q), ...sizeOf(q) });
  return {
    from: a.title,
    to: b.title,
    moves: out,
    stays: pairs.length - out.filter(m => m.do === 'Move' || m.do === 'Turn').length,
  };
}
export const shifts = scenes => scenes.slice(1).map((b, i) => shiftPlot(scenes[i], b));

// Scenes for an "all scenes" build list: a piece that is the same physical piece as one built for
// an earlier scene is marked owned (built already), so takeoff() counts it once, and reusedFrom
// names the built piece it is. Returns copies, and how many were reused.
export function buildOnce(scenes) {
  const pool = [];
  let reused = 0;
  const out = scenes.map(scene => {
    const taken = new Set(); // each built piece is reused at most once per scene
    const pieces = scene.pieces.map(piece => {
      if (piece.owned) return piece;
      const match = pool.findIndex((built, i) => !taken.has(i) && isSamePiece(built, piece));
      if (match < 0) return piece;
      taken.add(match);
      reused++;
      return { ...piece, owned: true, reused: true, reusedFrom: pool[match].id };
    });
    pool.push(...pieces.filter(piece => !piece.owned));
    return { ...scene, pieces };
  });
  return { scenes: out, reused };
}

// The shift plot as CSV for every change in the show, with formula-safe cells, and each move's
// estimated crew and seconds.
export function shiftCsv(scenes) {
  const rows = [
    [
      'From scene',
      'To scene',
      'Do',
      'Piece',
      'From',
      'To',
      'Crew (estimate)',
      'Seconds (estimate)',
    ],
  ];
  for (const s of shifts(scenes))
    for (const m of s.moves) {
      const { crew, seconds } = job(m);
      rows.push([s.from, s.to, m.do, m.piece, m.from, m.to, crew, seconds]);
    }
  return rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

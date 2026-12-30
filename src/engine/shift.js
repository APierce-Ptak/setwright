// Scene changes: which pieces are the same physical piece from one scene to the next,
// a shift plot (strike, set, move) between scenes, and a build list that counts reused pieces once.
// Stage directions use the actor's view: stage left is the audience's right (x > 0), upstage is the
// back (z < 0).
import { feetAndInches } from './units.js';

const close = (a, b, t) => Math.abs(a - b) <= t;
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
export function pairPieces(A, B) {
  const opts = [];
  for (const a of A)
    for (const b of B) if (isSamePiece(a, b)) opts.push([a, b, Math.hypot(a.x - b.x, a.z - b.z)]);
  opts.sort((p, q) => p[2] - q[2]);
  const ua = new Set(),
    ub = new Set(),
    pairs = [];
  for (const [a, b] of opts)
    if (!ua.has(a) && !ub.has(b)) {
      ua.add(a);
      ub.add(b);
      pairs.push([a, b]);
    }
  return { pairs, strike: A.filter(a => !ua.has(a)), set: B.filter(b => !ub.has(b)) };
}

export const stageDirection = p => {
  const x =
      Math.abs(p.x) < 6 ? 'center' : `${feetAndInches(Math.abs(p.x))} ${p.x > 0 ? 'SL' : 'SR'}`,
    z = Math.abs(p.z) < 6 ? 'center' : `${feetAndInches(Math.abs(p.z))} ${p.z < 0 ? 'US' : 'DS'}`;
  return x === 'center' && z === 'center' ? 'center stage' : `${x}, ${z}`;
};

// The change from scene a to scene b: strikes, sets and moves, in a crew's order (strike first).
export function shiftPlot(a, b) {
  const { pairs, strike, set } = pairPieces(a.pieces, b.pieces),
    out = [];
  for (const p of strike)
    out.push({ do: 'Strike', piece: p.name, from: stageDirection(p), to: '' });
  for (const [p, q] of pairs) {
    const moved = Math.hypot(p.x - q.x, p.z - q.z) > 3 || !close(p.y, q.y, 1),
      turned = !close(((((p.rot - q.rot) % 360) + 540) % 360) - 180, 0, 5);
    if (moved || turned)
      out.push({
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
  for (const q of set) out.push({ do: 'Set', piece: q.name, from: '', to: stageDirection(q) });
  return {
    from: a.title,
    to: b.title,
    moves: out,
    stays: pairs.length - out.filter(m => m.do === 'Move' || m.do === 'Turn').length,
  };
}
export const shifts = scenes => scenes.slice(1).map((b, i) => shiftPlot(scenes[i], b));

// Scenes for an "all scenes" build list: a piece that is the same physical piece as one built for
// an
// earlier scene is marked owned (built already), so takeoff() counts it once. Returns copies, and
// how many were reused.
export function buildOnce(scenes) {
  const pool = [];
  let reused = 0;
  const out = scenes.map(s => {
    const taken = new Set();
    const pieces = s.pieces.map(p => {
      if (p.owned) return p;
      const k = pool.findIndex((b, i) => !taken.has(i) && isSamePiece(b, p));
      if (k < 0) return p;
      taken.add(k);
      reused++;
      return { ...p, owned: true, reused: true };
    });
    pool.push(...pieces.filter(p => !p.owned));
    return { ...s, pieces };
  });
  return { scenes: out, reused };
}

// The shift plot as CSV for every change in the show, with formula-safe cells.
const cell = v => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};
export function shiftCsv(scenes) {
  const rows = [['From scene', 'To scene', 'Do', 'Piece', 'From', 'To']];
  for (const s of shifts(scenes))
    for (const m of s.moves) rows.push([s.from, s.to, m.do, m.piece, m.from, m.to]);
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

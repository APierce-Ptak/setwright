// Set checks for any scene: problems a designer or scene shop would flag.
// The first four use exactly the rules of the benchmark's design checks (benchmark.js), so scores
// and checks agree.
// The sightline check is new: it samples seats across the house and looks for pieces that block the
// view.
// It is a guide, like Setplot's: flat stage, fixed eye height, a simple raked house, no balcony, no
// heads in front.
import { WALL_TYPES } from './link.js';
import { footprint, footprintsOverlap } from './geom.js';
import { solids } from './exchange.js';
import { DEGREE } from './units.js';

// Pieces that take up floor space. Rugs, platforms, steps and trees are meant to be stood on, sat
// on or under.
const SOLID = p =>
  !WALL_TYPES.test(p.type) &&
  !['rug', 'platform', 'picture', 'lamp', 'tree', 'steps'].includes(p.type);
export const isEntrance = p => p.type === 'door' || p.type === 'arch';

export const clashes = s => {
  const solid = s.pieces.filter(SOLID),
    out = [];
  solid.forEach((a, i) =>
    solid.slice(i + 1).forEach(b => {
      if (a.y < b.y + b.h && b.y < a.y + a.h && footprintsOverlap(footprint(a), footprint(b)))
        out.push([a, b]);
    }),
  );
  return out;
};
export const blocked = s => {
  const solid = s.pieces.filter(SOLID);
  return s.pieces.filter(isEntrance).flatMap(d => {
    const a = d.rot * DEGREE,
      z = { ...d, x: d.x + Math.sin(a) * 18, z: d.z + Math.cos(a) * 18, w: 32, d: 32 };
    return solid
      .filter(
        p => p.y + p.h > d.y + 2 && p.y < d.y + 80 && footprintsOverlap(footprint(z), footprint(p)),
      )
      .map(p => [p, d]);
  });
};
export const offStage = (s, stage) =>
  s.pieces.filter(p =>
    footprint(p).some(([x, z]) => Math.abs(x) > stage[0] / 2 + 1 || Math.abs(z) > stage[1] / 2 + 1),
  );
export const unlinked = s => s.pieces.filter(p => !s.text.some(l => l.id === p.line));
// What a piece stands on: the top of the highest platform or steps under its center (with a 3 in
// margin,
// since walls stand on a platform's edge), else the floor.
const inside = ([x, z], f) => {
  let c = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const [a, b] = f[i],
      [e, g] = f[j];
    if (b > z !== g > z && x < ((e - a) * (z - b)) / (g - b) + a) c = !c;
  }
  return c;
};
export const support = (s, p) =>
  Math.max(
    0,
    ...s.pieces
      .filter(
        q =>
          q !== p &&
          (q.type === 'platform' || q.type === 'steps') &&
          inside([p.x, p.z], footprint(q, 3)),
      )
      .map(q => q.y + q.h),
  );
// Pieces raised off the floor with nothing under them. Pictures hang on walls, so they may float.
export const floating = s =>
  s.pieces.filter(p => p.y > 2 && p.type !== 'picture' && Math.abs(support(s, p) - p.y) > 3);

// ---------- sightlines ----------
// Seats: five across the house (a little wider than the stage), four rows from front to back.
// The stage floor is 30 in above the house floor, a seated eye is 44 in up, and each row rises 4
// in.
export function audienceSeats([W, Dp]) {
  const out = [];
  for (const r of [0, 5, 10, 15])
    for (const f of [-0.55, -0.28, 0, 0.28, 0.55])
      out.push([f * W, 14 + r * 4, Dp / 2 + 72 + r * 36]);
  return out;
}
// Points on a piece that the audience needs to see: across an entrance at an actor's body and head
// height,
// the head of an actor sitting on a seat (or lying on a bed), or the top of any other piece.
const SEAT = new Set(['chair', 'armchair', 'rocker', 'bench', 'stool', 'throne']);
export function lookAt(p) {
  const a = p.rot * DEGREE,
    c = Math.cos(a),
    n = Math.sin(a),
    us = [-0.35, 0, 0.35].map(k => k * p.w);
  const ys = isEntrance(p)
      ? [p.y + 30, p.y + 62]
      : SEAT.has(p.type)
        ? [p.y + 44]
        : p.type === 'bed'
          ? [p.y + Math.min(p.h, 24) + 8]
          : [p.y + p.h * 0.85],
    zl = isEntrance(p) ? 2 : 0; // just in front of a door's own frame
  return us.flatMap(u => ys.map(y => [p.x + c * u + n * zl, y, p.z - n * u + c * zl]));
}
// Does the segment from e to t pass through box b (an oriented box from solids())?
export function through(e, t, b) {
  const loc = ([X, Y, Z]) => {
    const dx = X - b.c[0],
      dz = Z - b.c[2];
    return [b.cos * dx - b.sin * dz, Y - b.c[1], b.sin * dx + b.cos * dz];
  };
  const A = loc(e),
    B = loc(t);
  let lo = 0,
    hi = 1;
  for (let k = 0; k < 3; k++) {
    const h = b.s[k] / 2,
      d = B[k] - A[k];
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(A[k]) > h) return false;
      continue;
    }
    let t1 = (-h - A[k]) / d,
      t2 = (h - A[k]) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    lo = Math.max(lo, t1);
    hi = Math.min(hi, t2);
    if (lo > hi) return false;
  }
  return hi > 0.001 && lo < 0.999;
}
// For each piece the audience must see (entrances and pieces the script names), the share of
// seat-to-point views that something else blocks, and which piece blocks most.
export function sightlines(s, stage) {
  const eyes = audienceSeats(stage),
    boxes = solids(s).filter(b => !['rug', 'picture'].includes(b.p.type) && b.s[1] > 2);
  const targets = s.pieces.filter(
    p =>
      isEntrance(p) ||
      (p.word && !WALL_TYPES.test(p.type) && !['rug', 'picture', 'platform'].includes(p.type)),
  );
  return targets.map(p => {
    const by = new Map(),
      pts = lookAt(p);
    let hidden = 0;
    for (const e of eyes)
      for (const t of pts) {
        const b = boxes.find(b => b.p !== p && through(e, t, b));
        if (b) {
          hidden++;
          by.set(b.p, (by.get(b.p) || 0) + 1);
        }
      }
    const worst = [...by].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return { p, share: hidden / (eyes.length * pts.length), by: worst };
  });
}
export const HIDDEN_AT = 0.4; // flagged when 40% or more of the views are blocked

// Every problem in one list, worst first. Each has kind, text, and the piece ids involved.
export function checkScene(s, stage) {
  const out = [],
    add = (kind, fix, text, ps) => out.push({ kind, fix, text, ids: ps.map(p => p.id) });
  for (const [p, d] of blocked(s)) add('door', true, `${p.name} blocks ${d.name}.`, [p, d]);
  for (const [a, b] of clashes(s)) add('overlap', true, `${a.name} and ${b.name} overlap.`, [a, b]);
  for (const p of offStage(s, stage)) add('off', true, `${p.name} runs off the stage.`, [p]);
  for (const p of floating(s))
    add('float', true, `${p.name} is off the floor with nothing under it.`, [p]);
  for (const v of sightlines(s, stage))
    if (v.share >= HIDDEN_AT)
      add(
        'sight',
        false,
        `${v.p.name} is hidden from about ${Math.round(v.share * 100)}% of the audience's views${v.by ? `, mostly by ${v.by.name}` : ''}.`,
        v.by ? [v.p, v.by] : [v.p],
      );
  for (const p of unlinked(s)) add('link', false, `${p.name} has no script line.`, [p]);
  return out;
}

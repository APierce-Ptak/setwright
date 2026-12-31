// Fit to stock: plain walls that could come wholly from the shop's stock flats if resized a
// little, with what that would save. Code proposes and checks every offer; the person applies it.
// No DOM.
import { offStage, takesFloorSpace } from './check.js';
import { footprint, footprintsOverlap } from './geom.js';
import { WALL_TYPES } from './link.js';
import { TYPES } from './parts.js';
import { pullFromStock, stockKey, unitsOf } from './stock.js';
import { takeoff } from './takeoff.js';
import { DEGREE } from './units.js';

// How far a wall may be resized to fit stock, in inches, each way.
const FIT_TOLERANCE = 12;
// Walls are 1 in thick, so the set checker's 1.5 in sliver would never see two walls meet. A
// grown end may touch another piece, but not run more than this far into it.
const CLEARANCE_SLIVER = 0.25;

// Plain walls that could be built wholly from stock flats if resized a little, best saving first:
// [{ id, ids, name, scene, w, h, units, stock, saves }]. ids are the wall and its reused copies
// in later scenes (from buildOnce), which must all be resized together, or the copies would no
// longer match and be built again. Each offer is checked by code: the resized wall's flats are
// all that stock size, the shop has that many free, the size is within the wall's limits, every
// copy still has room in its scene and stays on the stage ([width, depth]), and saves (dollars)
// comes from the real take-off with every copy resized.
export function stockFits(scenes, prices, stock, stage) {
  const { pulled, sizes } = pullFromStock(scenes, stock);
  const free = new Map(sizes.map(size => [size.stock, size.have - size.used]));
  const total = takeoff(scenes, prices, stock).total;
  const offers = [];
  for (const scene of scenes)
    for (const piece of scene.pieces) {
      if (piece.type !== 'flat' || piece.owned) continue;
      const standing = [[scene, piece], ...copiesOf(scenes, piece)];
      const ids = standing.map(([, copy]) => copy.id);
      const units = unitsOf(piece);
      if (units.every(({ unit }) => pulled.has(`${piece.id}:${unit}`))) continue;
      const fits = stock
        .filter(entry => entry.kind === 'flat')
        .map(entry => fitTo(piece, entry, units, pulled, free))
        .filter(Boolean)
        .filter(fit => standing.every(([where, copy]) => hasRoom(where, copy, fit.w, stage)))
        .map(fit => ({ ...fit, saves: total - totalWith(scenes, ids, fit, prices, stock) }))
        .filter(fit => fit.saves > 0)
        .sort((a, b) => b.saves - a.saves);
      if (fits.length)
        offers.push({ id: piece.id, ids, name: piece.name, scene: scene.title, ...fits[0] });
    }
  return offers.sort((a, b) => b.saves - a.saves);
}

// The size that builds this wall from one stock flat size, or null if none is close enough, the
// shop has too few free, or the resized wall's flats would not be exactly that size.
function fitTo(piece, entry, units, pulled, free) {
  const key = stockKey(entry);
  const count = Math.max(1, Math.round(piece.w / entry.width));
  const [w, h] = [count * entry.width, entry.height];
  const [, , smallest, largest] = TYPES.flat;
  if (w === piece.w && h === piece.h) return null;
  if (Math.abs(w - piece.w) > FIT_TOLERANCE || Math.abs(h - piece.h) > FIT_TOLERANCE) return null;
  if (w < smallest[0] || w > largest[0] || h < smallest[1] || h > largest[1]) return null;
  // Units of this wall already from that stock are freed when it is resized.
  const ownPulled = units.filter(u => u.stock === key && pulled.has(`${piece.id}:${u.unit}`));
  if (count > (free.get(key) || 0) + ownPulled.length) return null;
  const resized = unitsOf({ ...piece, w, h });
  if (resized.length !== count || resized.some(unit => unit.stock !== key)) return null;
  return { w, h, units: count, stock: key };
}

// Copies of a built piece reused in later scenes, as buildOnce marks them: [[scene, copy]].
const copiesOf = (scenes, piece) =>
  scenes.flatMap(scene =>
    scene.pieces.filter(other => other.reusedFrom === piece.id).map(copy => [scene, copy]),
  );

// Whether a wall made w wide still has room: its new length stays on the stage, and neither grown
// end runs into another wall or a piece standing on the floor. A narrower wall always has room.
function hasRoom(scene, piece, w, stage) {
  if (w <= piece.w) return true;
  if (offStage({ pieces: [{ ...piece, w }] }, stage).length) return false;
  const ends = grownEnds(piece, w);
  return !scene.pieces.some(
    other =>
      other !== piece &&
      (WALL_TYPES.test(other.type) || takesFloorSpace(other)) &&
      other.y < piece.y + piece.h &&
      piece.y < other.y + other.h &&
      ends.some(end => footprintsOverlap(end, footprint(other), CLEARANCE_SLIVER)),
  );
}

// The footprints a wall gains at each end when made w wide, along its own length.
function grownEnds(piece, w) {
  const grow = (w - piece.w) / 2;
  const turn = piece.rot * DEGREE;
  return [-1, 1].map(side => {
    const along = (side * (piece.w + grow)) / 2;
    const x = piece.x + Math.cos(turn) * along;
    const z = piece.z - Math.sin(turn) * along;
    return footprint({ ...piece, w: grow, x, z });
  });
}

// The take-off total with the pieces whose ids are given resized.
const totalWith = (scenes, ids, { w, h }, prices, stock) =>
  takeoff(
    scenes.map(scene => ({
      ...scene,
      pieces: scene.pieces.map(other => (ids.includes(other.id) ? { ...other, w, h } : other)),
    })),
    prices,
    stock,
  ).total;

// Set checks for any scene: problems a designer or scene shop would flag. Overlaps, blocked doors,
// pieces off the stage and floating pieces use exactly the rules of the benchmark's design checks
// (benchmark.js), so scores and checks agree. The sightline check samples seats across the house
// and finds pieces that block the view. It is a guide, like Setplot's: flat stage, fixed eye
// height, a simple raked house, no balcony, no heads in front. No DOM.
import { WALL_TYPES } from './link.js';
import { footprint, footprintsOverlap } from './geom.js';
import { solids } from './exchange.js';
import { DEGREE } from './units.js';

// Pieces that take up floor space. Rugs, platforms, steps and trees are stood on, sat on or under;
// pictures and lamps hang or stand aside.
export const takesFloorSpace = piece =>
  !WALL_TYPES.test(piece.type) &&
  !['rug', 'platform', 'picture', 'lamp', 'tree', 'steps'].includes(piece.type);
export const isEntrance = piece => piece.type === 'door' || piece.type === 'arch';

const DOORWAY_CLEARANCE = 32; // inches square in front of an entrance that must stay clear
const DOORWAY_HEIGHT = 80;
const PLATFORM_EDGE = 3; // inches: walls may stand on a platform's edge
export const HIDDEN_AT = 0.4; // flagged when 40% or more of the views are blocked

// Pairs of pieces whose footprints overlap at heights that meet.
export const clashes = scene => {
  const solid = scene.pieces.filter(takesFloorSpace);
  const pairs = [];
  solid.forEach((a, i) =>
    solid.slice(i + 1).forEach(b => {
      const heightsMeet = a.y < b.y + b.h && b.y < a.y + a.h;
      if (heightsMeet && footprintsOverlap(footprint(a), footprint(b))) pairs.push([a, b]);
    }),
  );
  return pairs;
};

// [piece, entrance] pairs: a piece standing in the space an actor walks through.
export const blocked = scene => {
  const solid = scene.pieces.filter(takesFloorSpace);
  return scene.pieces.filter(isEntrance).flatMap(entrance => {
    const turn = entrance.rot * DEGREE;
    const doorway = {
      ...entrance,
      x: entrance.x + Math.sin(turn) * 18,
      z: entrance.z + Math.cos(turn) * 18,
      w: DOORWAY_CLEARANCE,
      d: DOORWAY_CLEARANCE,
    };
    return solid
      .filter(
        piece =>
          piece.y + piece.h > entrance.y + 2 &&
          piece.y < entrance.y + DOORWAY_HEIGHT &&
          footprintsOverlap(footprint(doorway), footprint(piece)),
      )
      .map(piece => [piece, entrance]);
  });
};

// Pieces with any corner more than 1 in past the stage's edge.
export const offStage = (scene, [width, depth]) =>
  scene.pieces.filter(piece =>
    footprint(piece).some(([x, z]) => Math.abs(x) > width / 2 + 1 || Math.abs(z) > depth / 2 + 1),
  );

// Pieces linked to no line of the script.
export const unlinked = scene =>
  scene.pieces.filter(piece => !scene.text.some(line => line.id === piece.line));

// Whether point [x, z] is inside a four-cornered footprint (ray-crossing test).
const pointInFootprint = ([x, z], corners) => {
  let inside = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const [xi, zi] = corners[i];
    const [xj, zj] = corners[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};

// What a piece stands on: the top of the highest platform or steps under its center, else the
// floor (0).
export const standingHeight = (scene, piece) =>
  Math.max(
    0,
    ...scene.pieces
      .filter(
        other =>
          other !== piece &&
          (other.type === 'platform' || other.type === 'steps') &&
          pointInFootprint([piece.x, piece.z], footprint(other, PLATFORM_EDGE)),
      )
      .map(other => other.y + other.h),
  );

// Pieces raised off the floor with nothing under them. Pictures hang on walls, so they may float.
export const floating = scene =>
  scene.pieces.filter(
    piece =>
      piece.y > 2 &&
      piece.type !== 'picture' &&
      Math.abs(standingHeight(scene, piece) - piece.y) > 3,
  );

// ---------- sightlines ----------

// Seats [x, eye height, z]: five across the house (a little wider than the stage), four rows from
// front to back. The stage floor is 30 in above the house floor, a seated eye is 44 in up, and
// each row rises 4 in.
export function audienceSeats([width, depth]) {
  const seats = [];
  for (const row of [0, 5, 10, 15])
    for (const across of [-0.55, -0.28, 0, 0.28, 0.55])
      seats.push([across * width, 14 + row * 4, depth / 2 + 72 + row * 36]);
  return seats;
}

// Points on a piece the audience needs to see: across an entrance at an actor's body and head
// height, the head of an actor sitting on a seat (or lying on a bed), or near the top of any other
// piece. Three across its width.
const SEAT_TYPES = new Set(['chair', 'armchair', 'rocker', 'bench', 'stool', 'throne']);
export function sightTargets(piece) {
  const turn = piece.rot * DEGREE;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const acrossOffsets = [-0.35, 0, 0.35].map(share => share * piece.w);
  const heights = isEntrance(piece)
    ? [piece.y + 30, piece.y + 62]
    : SEAT_TYPES.has(piece.type)
      ? [piece.y + 44]
      : piece.type === 'bed'
        ? [piece.y + Math.min(piece.h, 24) + 8]
        : [piece.y + piece.h * 0.85];
  const inFront = isEntrance(piece) ? 2 : 0; // just in front of a door's own frame
  return acrossOffsets.flatMap(across =>
    heights.map(y => [
      piece.x + cos * across + sin * inFront,
      y,
      piece.z - sin * across + cos * inFront,
    ]),
  );
}

// Does the line from eye to target pass through box (an oriented box from solids())? The line is
// turned into the box's own axes and clipped against its three pairs of faces.
export function segmentPassesThrough(eye, target, box) {
  const toBox = ([x, y, z]) => {
    const dx = x - box.c[0];
    const dz = z - box.c[2];
    return [box.cos * dx - box.sin * dz, y - box.c[1], box.sin * dx + box.cos * dz];
  };
  const start = toBox(eye);
  const end = toBox(target);
  let enter = 0;
  let exit = 1;
  for (let axis = 0; axis < 3; axis++) {
    const half = box.s[axis] / 2;
    const along = end[axis] - start[axis];
    if (Math.abs(along) < 1e-9) {
      if (Math.abs(start[axis]) > half) return false;
      continue;
    }
    let near = (-half - start[axis]) / along;
    let far = (half - start[axis]) / along;
    if (near > far) [near, far] = [far, near];
    enter = Math.max(enter, near);
    exit = Math.min(exit, far);
    if (enter > exit) return false;
  }
  return exit > 0.001 && enter < 0.999;
}

// For each piece the audience must see (entrances, and pieces the script names), the share of
// seat-to-point views something else blocks, and which piece blocks most.
export function sightlines(scene, stage) {
  const seats = audienceSeats(stage);
  const boxes = solids(scene).filter(
    box => !['rug', 'picture'].includes(box.p.type) && box.s[1] > 2,
  );
  const mustSee = scene.pieces.filter(
    piece =>
      isEntrance(piece) ||
      (piece.word &&
        !WALL_TYPES.test(piece.type) &&
        !['rug', 'picture', 'platform'].includes(piece.type)),
  );
  return mustSee.map(piece => {
    const blockers = new Map();
    const targets = sightTargets(piece);
    let hidden = 0;
    for (const seat of seats)
      for (const target of targets) {
        const box = boxes.find(b => b.p !== piece && segmentPassesThrough(seat, target, b));
        if (!box) continue;
        hidden++;
        blockers.set(box.p, (blockers.get(box.p) || 0) + 1);
      }
    const worst = [...blockers].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return { p: piece, share: hidden / (seats.length * targets.length), by: worst };
  });
}

// Every problem in one list, worst first: { kind, fix (must fix, or only check), text, ids }.
export function checkScene(scene, stage) {
  const problems = [];
  const add = (kind, fix, text, pieces) =>
    problems.push({ kind, fix, text, ids: pieces.map(piece => piece.id) });
  for (const [piece, entrance] of blocked(scene))
    add('door', true, `${piece.name} blocks ${entrance.name}.`, [piece, entrance]);
  for (const [a, b] of clashes(scene))
    add('overlap', true, `${a.name} and ${b.name} overlap.`, [a, b]);
  for (const piece of offStage(scene, stage))
    add('off', true, `${piece.name} runs off the stage.`, [piece]);
  for (const piece of floating(scene))
    add('float', true, `${piece.name} is off the floor with nothing under it.`, [piece]);
  for (const view of sightlines(scene, stage)) {
    if (view.share < HIDDEN_AT) continue;
    const percent = Math.round(view.share * 100);
    const mostly = view.by ? `, mostly by ${view.by.name}` : '';
    add(
      'sight',
      false,
      `${view.p.name} is hidden from about ${percent}% of the audience's views${mostly}.`,
      view.by ? [view.p, view.by] : [view.p],
    );
  }
  for (const piece of unlinked(scene))
    add('link', false, `${piece.name} has no script line.`, [piece]);
  return problems;
}

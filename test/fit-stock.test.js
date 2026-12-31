import test from 'node:test';
import assert from 'node:assert/strict';
import { stockFits } from '../src/engine/fit-stock.js';
import { makePiece } from '../src/engine/sample.js';
import { buildOnce } from '../src/engine/shift.js';
import { takeoff } from '../src/engine/takeoff.js';

const wall = (w, h) =>
  makePiece('flat', 'Back wall', 0, -100, 0, '#808080', '#404040', 'idea', '', { w, h });
const flats = count => [{ kind: 'flat', width: 40, height: 120, count }];
const STAGE = [480, 360];
const fits = (piece, stock) => stockFits([{ title: 'A', pieces: [piece] }], {}, stock, STAGE);

test('a wall a little narrower than three stock flats is offered their width', () => {
  const back = wall(118, 120);
  const [fit, ...rest] = fits(back, flats(4));
  assert.equal(rest.length, 0);
  assert.equal(fit.id, back.id);
  assert.deepEqual([fit.w, fit.h, fit.units, fit.stock], [120, 120, 3, 'flat 40x120']);
  const scene = pieces => [{ title: 'A', pieces }];
  const saves =
    takeoff(scene([back]), {}, flats(4)).total -
    takeoff(scene([{ ...back, w: 120 }]), {}, flats(4)).total;
  assert.equal(fit.saves, saves);
  assert.ok(fit.saves > 0);
});

test('a wall a little shorter than stock is offered its height', () => {
  const [fit] = fits(wall(120, 118), flats(3));
  assert.deepEqual([fit.w, fit.h], [120, 120]);
});

test('no offer without enough stock, when too far off, or when it fits already', () => {
  assert.deepEqual(fits(wall(118, 120), flats(2)), []);
  assert.deepEqual(fits(wall(100, 120), flats(10)), []);
  assert.deepEqual(fits(wall(120, 120), flats(3)), []);
});

test('doors and windows are not resized', () => {
  const door = makePiece('door', 'Door', 0, -100, 0, '#808080', '#404040', 'idea', '');
  assert.deepEqual(fits({ ...door, w: 118, h: 120 }, flats(10)), []);
});

// A wall used again in a later scene is built once. Resizing only the first copy would break the
// reuse and build the later one new, costing more, so the offer covers every copy.
test('a wall reused in a later scene is resized with its copies, and saves what it says', () => {
  const show = [
    { title: 'A', pieces: [wall(118, 120)] },
    { title: 'B', pieces: [wall(118, 120)] },
  ];
  const stock = flats(3);
  const before = takeoff(buildOnce(show).scenes, {}, stock).total;
  const [fit, ...rest] = stockFits(buildOnce(show).scenes, {}, stock, STAGE);
  assert.equal(rest.length, 0);
  const ids = show.map(scene => scene.pieces[0].id);
  assert.deepEqual(fit.ids, ids);
  const resized = show.map(scene => ({
    ...scene,
    pieces: scene.pieces.map(piece =>
      fit.ids.includes(piece.id) ? { ...piece, w: fit.w } : piece,
    ),
  }));
  const after = takeoff(buildOnce(resized).scenes, {}, stock).total;
  assert.ok(fit.saves > 0);
  assert.equal(fit.saves, before - after);
});

// Clearance. A 110 in wall at center stage is offered 120 in (three 40 in flats): it grows 5 in at
// each end, from 55 in to 60 in either side of its center.
const offersFor = (pieces, stage = STAGE) =>
  stockFits([{ title: 'A', pieces }], {}, flats(3), stage).filter(fit => fit.id === pieces[0].id);
const neighbor = (x, rot = 0, z = -100) =>
  makePiece('flat', 'Next wall', x, z, rot, '#808080', '#404040', 'idea', '', { w: 48, h: 120 });

test('a wall is not offered a size that runs into the wall next to it', () => {
  assert.equal(offersFor([wall(110, 120)]).length, 1);
  // 1 in gap: the end would run 4 in into the next wall.
  assert.deepEqual(offersFor([wall(110, 120), neighbor(55 + 1 + 24)]), []);
  // 6 in gap: still clear after growing 5 in.
  assert.equal(offersFor([wall(110, 120), neighbor(55 + 6 + 24)]).length, 1);
});

test('a wall is not offered a size that pushes through a side wall at its corner', () => {
  // A side wall turned 90 degrees, standing against the back wall's end.
  assert.deepEqual(offersFor([wall(110, 120), neighbor(55.5, 90, -76)]), []);
});

test('a wall is not offered a size that runs off the stage', () => {
  // On a 240 in wide stage the left end moves from 117 in to 122 in off center, past the edge.
  const nearEdge = { ...wall(110, 120), x: -62 };
  assert.deepEqual(offersFor([nearEdge], [240, 240]), []);
  assert.equal(offersFor([{ ...nearEdge, x: -50 }], [240, 240]).length, 1);
});

test('every scene a reused wall stands in must have room for it', () => {
  const show = [
    { title: 'A', pieces: [wall(110, 120)] },
    { title: 'B', pieces: [wall(110, 120), neighbor(55 + 1 + 24)] },
  ];
  const offers = stockFits(buildOnce(show).scenes, {}, flats(3), STAGE);
  assert.deepEqual(
    offers.filter(fit => fit.id === show[0].pieces[0].id),
    [],
  );
});

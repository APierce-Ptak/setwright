import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSamePiece,
  pairPieces,
  stageDirection,
  shiftPlot,
  shifts,
  buildOnce,
  shiftCsv,
} from '../src/engine/shift.js';
import { sample } from '../src/engine/sample.js';
import { takeoff } from '../src/engine/takeoff.js';

// Two acts in the same parlor: act 2 moves the tea table, strikes the rug and adds a stool.
const acts = () => {
  const P = sample(),
    a = P.scenes[0],
    b = JSON.parse(JSON.stringify(a));
  b.title = 'Act 2: The parlor, later';
  b.pieces.forEach(p => (p.id += 1000));
  b.pieces.find(p => p.type === 'table').x += 40;
  b.pieces = b.pieces.filter(p => p.type !== 'rug');
  b.pieces.push({
    ...b.pieces[0],
    id: 5000,
    type: 'stool',
    name: 'Stool',
    w: 16,
    h: 18,
    d: 16,
    x: -40,
    z: 40,
    rot: 0,
    y: 0,
  });
  return [a, b];
};

test('same piece: same type and size, and same name or paint', () => {
  const p = { type: 'table', w: 48, h: 30, d: 30, name: 'Tea table', c1: '#111111', c2: '#222222' };
  assert.ok(isSamePiece(p, { ...p }));
  assert.ok(isSamePiece(p, { ...p, name: 'Table, renamed' }));
  assert.ok(isSamePiece(p, { ...p, name: 'TEA TABLE ', c1: '#999999' }));
  assert.ok(!isSamePiece(p, { ...p, w: 60 }));
  assert.ok(!isSamePiece(p, { ...p, type: 'counter' }));
  assert.ok(!isSamePiece(p, { ...p, name: 'Other', c1: '#999999' }));
});

test('pairs the closest matches, each piece once', () => {
  const t = (x, id) => ({
    id,
    type: 'chair',
    w: 17,
    h: 38,
    d: 17,
    name: 'Chair',
    c1: '#1',
    c2: '#2',
    x,
    z: 0,
  });
  const r = pairPieces([t(0, 1), t(100, 2)], [t(90, 3), t(10, 4), t(200, 5)]);
  assert.deepEqual(
    r.pairs.map(([a, b]) => [a.id, b.id]),
    [
      [1, 4],
      [2, 3],
    ],
  );
  assert.deepEqual(
    r.set.map(p => p.id),
    [5],
  );
  assert.deepEqual(r.strike, []);
});

test("stage directions use the actor's view", () => {
  assert.equal(stageDirection({ x: 48, z: -36 }), "4' SL, 3' US");
  assert.equal(stageDirection({ x: -48, z: 36 }), "4' SR, 3' DS");
  assert.equal(stageDirection({ x: 2, z: -3 }), 'center stage');
  assert.equal(stageDirection({ x: 0, z: 60 }), "center, 5' DS");
});

test('the shift plot strikes first, then moves, then sets', () => {
  const [a, b] = acts(),
    s = shiftPlot(a, b);
  assert.deepEqual(
    s.moves.map(m => [m.do, m.piece]),
    [
      ['Strike', 'Rug'],
      ['Move', 'Tea table'],
      ['Set', 'Stool'],
    ],
  );
  assert.equal(s.moves[1].from, `5' 6" SL, 8" DS`);
  assert.equal(s.moves[1].to, `8' 10" SL, 8" DS`);
  assert.equal(s.stays, a.pieces.length - 2);
});

test('a turn on the spot is a turn, not a move', () => {
  const [a] = acts(),
    b = JSON.parse(JSON.stringify(a));
  b.pieces[0].rot = (a.pieces[0].rot + 90) % 360;
  const m = shiftPlot(a, b).moves;
  assert.equal(m.length, 1);
  assert.equal(m[0].do, 'Turn');
});

test('a different room strikes everything and sets everything', () => {
  const P = sample(),
    s = shiftPlot(P.scenes[0], P.scenes[1]);
  assert.equal(s.moves.filter(m => m.do === 'Strike').length, P.scenes[0].pieces.length);
  assert.equal(s.moves.filter(m => m.do === 'Set').length, P.scenes[1].pieces.length);
  assert.equal(shifts(P.scenes).length, 2);
});

test('a room used in two acts is built once', () => {
  const two = acts(),
    once = buildOnce(two);
  assert.equal(once.reused, two[1].pieces.length - 1); // everything but the new stool
  const one = takeoff([two[0]]).total,
    both = takeoff(once.scenes).total;
  assert.ok(both > one && both < one + 80, `${one} vs ${both}`); // the room once, plus a stool
  assert.ok(takeoff(two).total > one * 1.8, 'without it, the room is counted twice');
  assert.ok(!two[1].pieces.some(p => p.reused), 'the original scenes are not changed');
});

test('two identical chairs in one scene still count as two, even if a later scene has two as well', () => {
  const c = (id, x) => ({
    id,
    type: 'chair',
    name: 'Chair',
    w: 17,
    h: 38,
    d: 17,
    x,
    z: 0,
    y: 0,
    rot: 0,
    c1: '#111111',
    c2: '#222222',
    detail: 'plain',
  });
  const r = buildOnce([
    { title: '1', pieces: [c(1, 0), c(2, 30)] },
    { title: '2', pieces: [c(3, 0), c(4, 30), c(5, 60)] },
  ]);
  assert.equal(r.reused, 2);
  assert.deepEqual(
    r.scenes[1].pieces.map(p => !!p.reused),
    [true, true, false],
  );
  // Each reused copy names the built piece it comes from, so a change can follow it.
  assert.deepEqual(
    r.scenes[1].pieces.map(p => p.reusedFrom),
    [1, 2, undefined],
  );
});

test('shift plot CSV guards against spreadsheet formulas', () => {
  const [a, b] = acts();
  b.pieces.find(p => p.type === 'stool').name = '=cmd()';
  const csv = shiftCsv([a, b]);
  assert.match(csv, /^"From scene","To scene","Do","Piece","From","To","Crew \(estimate\)"/);
  assert.match(csv, /"'=cmd\(\)"/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { findPieces } from '../src/engine/find-pieces.js';
import { clashes, offStage } from '../src/engine/check.js';
import { makePiece } from '../src/engine/sample.js';
import { testScene } from '../src/engine/benchmark.js';
import { TESTS } from '../src/engine/test-plays.js';

const STAGE = [360, 240];
const drawingRoom = (pieces = []) => ({
  title: 'Drawing room',
  text: [
    { id: 1, t: 'A drawing room. A piano stands by the window.' },
    { id: 2, t: 'EDITH: Shall I sit on the sofa?' },
    { id: 3, t: 'THOMAS crosses to the fireplace and sits in an armchair.' },
    { id: 4, t: 'A door at the back.' },
    { id: 5, t: 'The piano is open.' },
  ],
  pieces,
  props: [],
});
const summary = pieces => pieces.map(p => [p.type, p.line, p.word]);

test('set pieces named in the script are found, each linked to its first mention', () => {
  assert.deepEqual(summary(findPieces(drawingRoom(), STAGE)).sort(), [
    ['armchair', 3, 'armchair'],
    ['bench', 2, 'sofa'],
    ['door', 4, 'door'],
    ['fireplace', 3, 'fireplace'],
    ['piano', 1, 'piano'],
    ['window', 1, 'window'],
  ]);
});

test('dialogue adds a piece only when it names a thing, and the reason says it was spoken', () => {
  const sofa = findPieces(drawingRoom(), STAGE).find(p => p.type === 'bench');
  assert.equal(sofa.why, 'Spoken in the script: "sofa".');
  const figure = {
    ...drawingRoom(),
    text: [{ id: 1, t: 'EDITH: I am at the window of my soul.' }],
  };
  assert.deepEqual(findPieces(figure, STAGE), [], '"the window of my soul" is a figure of speech');
});

test('a piece the scene already has is not added again', () => {
  const piano = makePiece('piano', 'Piano', 0, 0, 0, '#333333', '#111111', 'script', '', {
    line: 5,
    word: 'piano',
  });
  const found = findPieces(drawingRoom([piano]), STAGE);
  assert.ok(!found.some(p => p.type === 'piano'));
  assert.equal(found.length, 5);
});

test('found pieces come from the script, with a reason a person can check', () => {
  for (const piece of findPieces(drawingRoom(), STAGE)) {
    assert.equal(piece.src, 'script');
    assert.match(piece.why, new RegExp(`"${piece.word}"`));
  }
});

test('walls, doors and windows stand along the back; nothing overlaps or leaves the stage', () => {
  const found = findPieces(drawingRoom(), STAGE);
  for (const piece of found.filter(p => ['door', 'window', 'fireplace'].includes(p.type)))
    assert.ok(piece.z < -STAGE[1] / 2 + 40, `${piece.name} at z ${piece.z}`);
  const scene = { ...drawingRoom(), pieces: found };
  assert.deepEqual(clashes(scene), []);
  assert.deepEqual(offStage(scene, STAGE), []);
});

test('on the three test plays: pieces found, none overlapping, all on the stage', () => {
  for (const name of Object.keys(TESTS)) {
    const scene = { ...testScene(name), pieces: [] };
    const found = findPieces(scene, STAGE);
    assert.ok(found.length >= 3, `${name}: ${found.length} pieces`);
    const placed = { ...scene, pieces: found };
    assert.deepEqual(
      clashes(placed).map(([a, b]) => `${a.name}/${b.name}`),
      [],
      name,
    );
    assert.deepEqual(
      offStage(placed, STAGE).map(p => p.name),
      [],
      name,
    );
  }
});

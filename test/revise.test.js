import test from 'node:test';
import assert from 'node:assert/strict';
import { reviseScene } from '../src/engine/revise.js';
import { makePiece } from '../src/engine/sample.js';

const piece = (type, name, line, word) =>
  makePiece(type, name, 0, 0, 0, '#808080', '#404040', 'script', '', { line, word });

function garden() {
  return {
    title: 'Garden',
    text: [
      { id: 1, t: 'THE GARDEN. DUSK.' },
      { id: 2, t: 'A lantern glows by the fence.' },
      { id: 3, t: 'THOMAS sits on the bench.' },
      { id: 4, t: 'BOB is hiding in the bushes.' },
    ],
    pieces: [
      piece('lamp', 'Lantern', 2, 'lantern'),
      piece('bench', 'Bench', 3, 'bench'),
      piece('bush', 'Bushes', 4, 'bushes'),
    ],
    props: [],
  };
}

test('a revision: unchanged lines keep their ids, changed lines follow, removed lines unlink', () => {
  const original = garden();
  const { scene, report } = reviseScene(original, [
    'THE GARDEN. DUSK.',
    'A lantern glows by the fence.',
    'BOB is hiding behind the tree.',
    'EDITH calls from the house.',
  ]);
  assert.deepEqual(
    scene.text.map(line => [line.id, line.t]),
    [
      [1, 'THE GARDEN. DUSK.'],
      [2, 'A lantern glows by the fence.'],
      [4, 'BOB is hiding behind the tree.'],
      [5, 'EDITH calls from the house.'],
    ],
  );
  const byName = Object.fromEntries(scene.pieces.map(p => [p.name, p]));
  assert.equal(byName.Tree.type, 'tree', 'the bushes followed "tree"');
  assert.ok(byName.Bench.word, 'the bench, whose line was removed, keeps its word (Check script)');
  assert.deepEqual(report.counts, { kept: 2, changed: 1, added: 1, removed: 1 });
  assert.deepEqual(report.flagged, ['Bench']);
  assert.equal(original.pieces[2].type, 'bush', 'the original scene is not changed');
});

test('a revision with no changes changes nothing', () => {
  const { report } = reviseScene(
    garden(),
    garden().text.map(line => line.t),
  );
  assert.deepEqual(report.counts, { kept: 4, changed: 0, added: 0, removed: 0 });
});

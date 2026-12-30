import test from 'node:test';
import assert from 'node:assert/strict';
import { costByPiece } from '../src/engine/budget.js';
import { takeoff } from '../src/engine/takeoff.js';
import { makePiece } from '../src/engine/sample.js';

const flat = makePiece('flat', 'Back wall', 0, -100, 0, '#808080', '#404040', 'idea', '', {
  detail: 'wainscot',
});
const chair = makePiece('chair', 'Chair', 0, 0, 0, '#808080', '#404040', 'idea', '');
const scene = { title: 'Parlor', pieces: [flat, chair] };

test('cost by piece: what the total drops without each piece, largest first', () => {
  const rows = costByPiece([scene], {});
  const total = takeoff([scene], {}).total;
  assert.deepEqual(
    rows.map(row => row.name),
    ['Back wall', 'Chair'],
  );
  for (const row of rows) {
    const without = takeoff([{ ...scene, pieces: scene.pieces.filter(p => p.id !== row.id) }], {});
    assert.equal(row.cost, total - without.total, row.name);
  }
});

test('a paneled wall shows what plain would save', () => {
  const wall = costByPiece([scene], {}).find(row => row.name === 'Back wall');
  const plain = takeoff([{ ...scene, pieces: [{ ...flat, detail: 'plain' }, chair] }], {});
  assert.equal(wall.plainSaves, takeoff([scene], {}).total - plain.total);
  assert.ok(wall.plainSaves > 0);
});

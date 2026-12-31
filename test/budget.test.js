import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetStatus, costByPiece, showCost } from '../src/engine/budget.js';
import { clean } from '../src/engine/project.js';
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

test('budget status says how far over or under, and nothing without a budget', () => {
  assert.deepEqual(budgetStatus(1800, 1500), { budget: 1500, total: 1800, over: 300 });
  assert.deepEqual(budgetStatus(1200, 1500), { budget: 1500, total: 1200, over: -300 });
  assert.equal(budgetStatus(1200, 0), null);
});

test('clean keeps a budget only as a dollar amount of zero or more', () => {
  const scenes = [{ title: 'A', pieces: [] }];
  assert.equal(clean({ scenes, budget: 1500 }).budget, 1500);
  assert.equal(clean({ scenes, budget: -5 }).budget, 0);
  assert.equal(clean({ scenes, budget: 'lots' }).budget, 0);
  assert.equal(clean({ scenes }).budget, 0);
});

test('show cost: materials plus labor at the rate the person typed', () => {
  const wall = makePiece('flat', 'Wall', 0, 0, 0, '#808080', '#404040', 'idea', '', {
    w: 96,
    h: 120,
  });
  const scenes = [{ title: 'A', pieces: [wall] }];
  const materials = takeoff(scenes, {}).total;
  const cost = showCost(scenes, {}, [], 20);
  assert.equal(cost.materials, materials);
  assert.ok(Math.abs(cost.labor - 58) < 1e-9, cost.labor);
  assert.ok(Math.abs(cost.total - (materials + 58)) < 1e-9);
  assert.deepEqual(
    [showCost(scenes, {}, [], 0).labor, showCost(scenes, {}, [], 0).total],
    [0, materials],
  );
});

test('clean keeps a labor rate of zero or more dollars an hour', () => {
  const scenes = [{ title: 'A', pieces: [] }];
  assert.equal(clean({ scenes, laborRate: 22.5 }).laborRate, 22.5);
  assert.equal(clean({ scenes, laborRate: -1 }).laborRate, 0);
  assert.equal(clean({ scenes }).laborRate, 0);
});

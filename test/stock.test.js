import test from 'node:test';
import assert from 'node:assert/strict';
import { pullFromStock, sizesUsed, stockForPiece, stockLabel } from '../src/engine/stock.js';
import { sheetsHtml } from '../src/engine/sheets.js';
import { feetAndInches } from '../src/engine/units.js';
import { makePiece } from '../src/engine/sample.js';
import { clean, cleanStockEntry } from '../src/engine/project.js';
import { takeoff } from '../src/engine/takeoff.js';

const wall = name =>
  makePiece('flat', name, 0, -100, 0, '#808080', '#404040', 'idea', '', { w: 120, h: 120 });
const flats = (count, height = 120) => [{ kind: 'flat', width: 40, height, count }];

test('a wall of three 40 x 120 flats comes from stock when the shop has enough', () => {
  const back = wall('Back wall');
  const result = pullFromStock([{ title: 'A', pieces: [back] }], flats(4));
  assert.equal(result.pulled.size, 3);
  assert.deepEqual(result.sizes, [{ stock: 'flat 40x120', have: 4, needed: 3, used: 3 }]);
});

test('with too few in stock, the rest are built', () => {
  const back = wall('Back wall');
  const result = pullFromStock([{ title: 'A', pieces: [back] }], flats(2));
  assert.equal(result.pulled.size, 2);
  assert.deepEqual(result.sizes, [{ stock: 'flat 40x120', have: 2, needed: 3, used: 2 }]);
});

test('a stock flat of another height is never used', () => {
  const back = wall('Back wall');
  const result = pullFromStock([{ title: 'A', pieces: [back] }], flats(10, 144));
  assert.equal(result.pulled.size, 0);
  assert.deepEqual(result.sizes, [{ stock: 'flat 40x144', have: 10, needed: 0, used: 0 }]);
});

test('each stock unit is used once across the show', () => {
  const [first, second] = [wall('Left wall'), wall('Right wall')];
  const scenes = [
    { title: 'A', pieces: [first] },
    { title: 'B', pieces: [second] },
  ];
  const result = pullFromStock(scenes, flats(4));
  assert.equal(result.pulled.size, 4);
  assert.ok([0, 1, 2].every(unit => result.pulled.has(`${first.id}:${unit}`)));
  assert.equal([0, 1, 2].filter(unit => result.pulled.has(`${second.id}:${unit}`)).length, 1);
});

test('pieces already owned or reused take nothing from stock', () => {
  const back = { ...wall('Back wall'), owned: true };
  assert.equal(pullFromStock([{ title: 'A', pieces: [back] }], flats(4)).pulled.size, 0);
});

test('platform decks match by width and depth, whatever the leg height', () => {
  const riser = makePiece('platform', 'Riser', 0, 0, 0, '#808080', '#404040', 'idea', '', {
    w: 96,
    d: 96,
    h: 24,
  });
  const stock = [{ kind: 'platform', width: 96, depth: 48, count: 2 }];
  const result = pullFromStock([{ title: 'A', pieces: [riser] }], stock);
  assert.equal(result.pulled.size, 2);
});

test('clean keeps only sensible stock entries', () => {
  const scenes = [{ title: 'A', pieces: [] }];
  const stock = clean({
    scenes,
    stock: [
      { kind: 'flat', width: 48, height: 144, count: 8 },
      { kind: 'platform', width: 500, depth: 48, count: 2.6 },
      { kind: 'flat', width: 48, height: 144, count: -3 },
      { kind: 'rocket', width: 48, height: 144, count: 1 },
      'lots of flats',
    ],
  }).stock;
  assert.deepEqual(stock, [
    { kind: 'flat', width: 48, height: 144, count: 8 },
    { kind: 'platform', width: 96, depth: 48, count: 3 },
    { kind: 'flat', width: 48, height: 144, count: 0 },
  ]);
  assert.deepEqual(clean({ scenes }).stock, []);
});

test('the take-off builds nothing for units from stock, but still paints them', () => {
  const back = wall('Back wall');
  const scenes = [{ title: 'A', pieces: [back] }];
  const built = takeoff(scenes, {});
  const fromStock = takeoff(scenes, {}, flats(3));
  assert.equal(fromStock.cuts.length, 0);
  assert.equal(fromStock.area, built.area);
  assert.ok(fromStock.total < built.total);
  assert.deepEqual(fromStock.fromStock, [{ stock: 'flat 40x120', have: 3, needed: 3, used: 3 }]);
  const braces = list => list.items.find(item => item.k === 'brace').q;
  assert.equal(braces(fromStock), braces(built));
});

test('without stock, the take-off is unchanged', () => {
  const scenes = [{ title: 'A', pieces: [wall('Back wall')] }];
  const { fromStock, ...withEmptyStock } = takeoff(scenes, {}, []);
  const { fromStock: none, ...plain } = takeoff(scenes, {});
  assert.deepEqual(withEmptyStock, plain);
  assert.deepEqual([fromStock, none], [[], []]);
});

test('the sizes a show uses, most first, with readable labels', () => {
  const riser = makePiece('platform', 'Riser', 0, 0, 0, '#808080', '#404040', 'idea', '', {
    w: 96,
    d: 96,
    h: 24,
  });
  const sizes = sizesUsed([{ title: 'A', pieces: [wall('Back wall'), riser] }]);
  assert.deepEqual(sizes, [
    { stock: 'flat 40x120', count: 3 },
    { stock: 'platform 96x48', count: 2 },
  ]);
  assert.equal(stockLabel('flat 40x120'), `Hard flat ${feetAndInches(40)} × ${feetAndInches(120)}`);
  assert.equal(
    stockLabel('platform 96x48'),
    `Platform deck ${feetAndInches(96)} × ${feetAndInches(48)}`,
  );
});

test('a stock entry of an unknown kind never keeps that kind', () => {
  assert.equal(
    cleanStockEntry({ kind: 'rocket', width: 48, depth: 48, count: 1 }).kind,
    'platform',
  );
});

test("a piece's share of the stock, from the show-wide matching", () => {
  const [first, second] = [wall('Left wall'), wall('Right wall')];
  const scenes = [{ title: 'A', pieces: [first, second] }];
  const { pulled } = pullFromStock(scenes, flats(4));
  assert.deepEqual(stockForPiece(first, pulled), [
    { kind: 'flat', width: 40, height: 120, count: 3 },
  ]);
  assert.deepEqual(stockForPiece(second, pulled), [
    { kind: 'flat', width: 40, height: 120, count: 1 },
  ]);
});

test('build sheets leave stock units out of the cut list and say so', () => {
  const back = wall('Back wall');
  const project = clean({
    name: 'Show',
    stock: flats(2),
    scenes: [{ title: 'A', pieces: [back] }],
  });
  const html = sheetsHtml(project);
  assert.match(html, /From stock \(paint only\): 2 × Hard flat 3&#39; 4&#34; × 10&#39;/);
  assert.match(html, />2<\/text>\s*<text[^>]*>Rail</);
  assert.doesNotMatch(sheetsHtml({ ...project, stock: [] }), /From stock/);
});

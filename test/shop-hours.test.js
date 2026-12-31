import test from 'node:test';
import assert from 'node:assert/strict';
import { shopHours } from '../src/engine/shop-hours.js';
import { makePiece } from '../src/engine/sample.js';

const piece = (type, name, extra = {}) =>
  makePiece(type, name, 0, 0, 0, '#808080', '#404040', 'idea', '', extra);
const wall = piece('flat', 'Back wall', { w: 96, h: 120 });
const near = (actual, expected) => Math.abs(actual - expected) < 1e-9;

test('a plain 8 x 10 ft wall: cutting, assembly and painting hours', () => {
  const hours = shopHours([{ title: 'A', pieces: [wall] }]);
  // 16 parts x 3 min; 2 flats x 15 min; 80 sq ft x 3 passes / 150 sq ft an hour.
  assert.ok(near(hours.cutting, 0.8), hours.cutting);
  assert.ok(near(hours.assembly, 0.5), hours.assembly);
  assert.ok(near(hours.painting, 1.6), hours.painting);
  assert.ok(near(hours.total, 2.9), hours.total);
});

test('flats from stock are painted, not cut or assembled', () => {
  const stock = [{ kind: 'flat', width: 48, height: 120, count: 2 }];
  const hours = shopHours([{ title: 'A', pieces: [wall] }], stock);
  assert.deepEqual([hours.cutting, hours.assembly], [0, 0]);
  assert.ok(near(hours.painting, 1.6));
});

test('other built pieces take 30 minutes to assemble; bought ones take none', () => {
  const hours = shopHours([{ title: 'A', pieces: [piece('chair', 'Chair'), piece('rug', 'Rug')] }]);
  assert.ok(near(hours.assembly, 0.5));
});

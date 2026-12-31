import test from 'node:test';
import assert from 'node:assert/strict';
import { parts } from '../src/engine/parts.js';
import { makePiece } from '../src/engine/sample.js';

const lamp = name =>
  makePiece('lamp', name, 0, 0, 0, '#ffb765', '#2a2624', 'script', '', { h: 66 });
const glowing = piece => parts(piece).filter(part => part.glow);
const top = piece => Math.max(...parts(piece).map(part => part.y + part.sy / 2));

test('a lamp keeps its glowing shade', () => {
  const [shade] = glowing(lamp('Floor lamp'));
  assert.equal(shade.sx, 14);
});

test('a candle stand is drawn as one: a lit candle on a thin stand, no shade', () => {
  for (const name of ['Candle stand, right', 'Candelabra', 'Iron candlestick', 'Wall sconce']) {
    const stand = lamp(name);
    const lit = glowing(stand);
    assert.ok(lit.length > 0, `${name} is lit`);
    assert.ok(
      lit.every(part => part.sx <= 1.5),
      `${name}: only a candle glows`,
    );
    const wideAboveBase = parts(stand).filter(part => part.y > 3 && part.sx > 7);
    assert.deepEqual(wideAboveBase, [], `${name}: nothing wide above the base`);
    assert.ok(Math.abs(top(stand) - 66) < 0.01, `${name} stands ${top(stand)} in tall`);
  }
});

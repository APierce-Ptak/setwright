import test from 'node:test';
import assert from 'node:assert/strict';
import { colorName } from '../src/engine/color-name.js';
import { makePiece } from '../src/engine/sample.js';
import { takeoff } from '../src/engine/takeoff.js';

test('a paint color in plain words, from its hue and lightness', () => {
  assert.equal(colorName('#3b5129'), 'dark green');
  assert.equal(colorName('#e8e4da'), 'off-white');
  assert.equal(colorName('#7a5a3a'), 'brown');
  assert.equal(colorName('#808080'), 'gray');
  assert.equal(colorName('#404040'), 'dark gray');
  assert.equal(colorName('#c8506a'), 'red');
  assert.equal(colorName('#111111'), 'black');
  assert.equal(colorName('#2a4f9a'), 'blue');
  assert.equal(colorName('red"><svg onload=1>'), 'unnamed');
});

test('muted colors get the words painters use', () => {
  assert.equal(colorName('#e2d8c0'), 'cream');
  assert.equal(colorName('#c9a877'), 'tan');
  assert.equal(colorName('#5f7486'), 'grayish blue');
  assert.equal(colorName('#7f5a50'), 'brown');
  assert.equal(colorName('#8c2f39'), 'red');
  assert.equal(colorName('#2d4527'), 'dark green');
  assert.equal(colorName('#ffb765'), 'light orange');
});

test('the buying list names each paint in words, with its code', () => {
  const wall = makePiece('flat', 'Wall', 0, 0, 0, '#3b5129', '#404040', 'idea', '', {
    w: 96,
    h: 120,
  });
  const paint = takeoff([{ title: 'A', pieces: [wall] }], {}).items.find(item =>
    item.n.includes('#3b5129'),
  );
  assert.deepEqual([paint.n, paint.q], ['Paint, dark green (#3b5129), quart', 2]);
});

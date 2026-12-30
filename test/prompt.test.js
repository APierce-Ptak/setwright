import test from 'node:test';
import assert from 'node:assert/strict';
import { draftPrompt, draftSchema, splitScript } from '../src/engine/prompt.js';
import { TYPES } from '../src/engine/parts.js';
import { LIGHTING_MOODS } from '../src/engine/sample.js';

test('the answer schema lists every piece type and mood, and every object is closed with all keys required', () => {
  const s = draftSchema(),
    scene = s.properties.scenes.items,
    piece = scene.properties.pieces.items;
  assert.deepEqual(piece.properties.type.enum, Object.keys(TYPES));
  assert.deepEqual(scene.properties.mood.enum, Object.keys(LIGHTING_MOODS));
  for (const o of [s, scene, piece]) {
    assert.equal(o.additionalProperties, false);
    assert.deepEqual(o.required, Object.keys(o.properties));
  }
  // Keywords Claude and OpenAI reject in schemas must not appear.
  assert.doesNotMatch(JSON.stringify(s), /minimum|maximum|minLength|maxLength|nullable/);
});

test('prompt numbers lines from the given start', () => {
  assert.match(draftPrompt(['a', 'b'], [360, 240]), /\n1: a\n2: b$/);
  assert.match(draftPrompt(['a', 'b'], [360, 240], 41), /\n41: a\n42: b$/);
});

test('splitting keeps every line once, in order, and cuts at scene headings', () => {
  const rows = [];
  for (let s = 1; s <= 6; s++) {
    rows.push(s % 2 ? `INT. ROOM ${s} - DAY` : `Scene ${s}`);
    for (let i = 0; i < 40; i++) rows.push(`line ${s}.${i} ` + 'y'.repeat(50));
  }
  const parts = splitScript(rows, 6000);
  assert.ok(parts.length > 1);
  assert.deepEqual(
    parts.flatMap(p => p.rows),
    rows,
  );
  let next = 1;
  for (const p of parts) {
    assert.equal(p.start, next);
    next += p.rows.length;
  }
  for (const p of parts) {
    assert.match(p.rows[0], /^(INT\.|Scene)/);
    assert.ok(p.rows.join('\n').length <= 6000 + 60);
  }
});

test('splitting a script with no headings still cuts it, and short scripts stay whole', () => {
  const rows = Array.from({ length: 500 }, (_, i) => 'z'.repeat(40) + i);
  const parts = splitScript(rows, 5000);
  assert.deepEqual(
    parts.flatMap(p => p.rows),
    rows,
  );
  assert.ok(parts.every(p => p.rows.join('\n').length <= 5000 + 50));
  assert.deepEqual(splitScript(['a', 'b']), [{ start: 1, rows: ['a', 'b'] }]);
});

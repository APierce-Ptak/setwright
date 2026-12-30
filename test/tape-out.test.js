import test from 'node:test';
import assert from 'node:assert/strict';
import { tapeOut, tapeOutCsv } from '../src/engine/tape-out.js';
import { makePiece } from '../src/engine/sample.js';

// Stage 360 x 240 in: the front edge is z = 120. A 48 x 48 in table 24 in stage left of center
// (x = 24) with its center 48 in upstage of the edge (z = 72).
const table = makePiece('table', 'Table', 24, 72, 0, '#808080', '#404040', 'idea', '', {
  w: 48,
  d: 48,
});

test('tape-out: each footprint corner from the center line and the front edge', () => {
  assert.deepEqual(tapeOut({ pieces: [table] }, [360, 240]), [
    { piece: 'Table', corner: 1, across: 'center', upstage: `6'` },
    { piece: 'Table', corner: 2, across: `4' SL`, upstage: `6'` },
    { piece: 'Table', corner: 3, across: `4' SL`, upstage: `2'` },
    { piece: 'Table', corner: 4, across: 'center', upstage: `2'` },
  ]);
});

test('tape-out CSV', () => {
  const csv = tapeOutCsv([{ title: 'Parlor', pieces: [table] }], [360, 240]);
  assert.match(csv, /^"Scene","Piece","Corner","From center","Upstage of the front edge"\r\n/);
  assert.match(csv, /"Parlor","Table","2","4' SL","6'"/);
});

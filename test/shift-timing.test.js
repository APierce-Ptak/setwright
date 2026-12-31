import test from 'node:test';
import assert from 'node:assert/strict';
import { changeTiming } from '../src/engine/shift-timing.js';
import { shiftCsv, shiftPlot } from '../src/engine/shift.js';
import { makePiece } from '../src/engine/sample.js';
import { clean } from '../src/engine/project.js';

const piece = (type, name, x, extra = {}) =>
  makePiece(type, name, x, 0, 0, '#808080', '#404040', 'idea', '', extra);
const wall = piece('flat', 'Back wall', 0, { w: 96, h: 120 });
const chairs = [piece('chair', 'Chair 1', -30), piece('chair', 'Chair 2', 30)];
const change = shiftPlot({ title: 'A', pieces: [wall] }, { title: 'B', pieces: chairs });

test('strikes first, then sets, shared among the crew', () => {
  assert.deepEqual(changeTiming(change, 2), { seconds: 55, crewNeeded: 2, shortHanded: false });
});

test('too small a crew is slower and says so', () => {
  assert.deepEqual(changeTiming(change, 1), { seconds: 110, crewNeeded: 2, shortHanded: true });
});

test('moves and turns take less time than a set', () => {
  const chair = chairs[0];
  const moved = shiftPlot(
    { title: 'A', pieces: [chair, chairs[1]] },
    {
      title: 'B',
      pieces: [
        { ...chair, x: 60 },
        { ...chairs[1], rot: 90 },
      ],
    },
  );
  assert.equal(changeTiming(moved, 1).seconds, 12.5);
});

test('no changes take no time', () => {
  const none = shiftPlot({ title: 'A', pieces: [wall] }, { title: 'B', pieces: [wall] });
  assert.deepEqual(changeTiming(none, 4), { seconds: 0, crewNeeded: 0, shortHanded: false });
});

test('clean keeps a crew of 1 to 40, 4 when not given', () => {
  const scenes = [{ title: 'A', pieces: [] }];
  assert.equal(clean({ scenes }).crew, 4);
  assert.equal(clean({ scenes, crew: 6 }).crew, 6);
  assert.equal(clean({ scenes, crew: 0 }).crew, 1);
  assert.equal(clean({ scenes, crew: 500 }).crew, 40);
  assert.equal(clean({ scenes, crew: 2.6 }).crew, 3);
});

test('the shift plot CSV gives each move its crew and seconds, as estimates', () => {
  const csv = shiftCsv([
    { title: 'A', pieces: [wall] },
    { title: 'B', pieces: chairs },
  ]);
  assert.match(csv, /"Crew \(estimate\)","Seconds \(estimate\)"\r\n/);
  assert.match(csv, /"Strike","Back wall","center stage","","2","45"\r\n/);
  assert.match(csv, /"Set","Chair 1","","2' 6"" SR, center","1","10"\r\n/);
});

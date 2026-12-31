import test from 'node:test';
import assert from 'node:assert/strict';
import { propsTracking, propsTrackingCsv } from '../src/engine/props-tracking.js';

const scenes = [
  {
    title: 'Parlor',
    props: [
      { name: 'Letter', who: 'Edith', preset: 'On the table' },
      { name: 'Ledger', who: 'Thomas', preset: '' },
    ],
  },
  { title: 'Station', props: [{ name: 'letter', who: 'Thomas', preset: '' }] },
  { title: 'Garden', props: [{ name: 'Lantern', who: '', preset: 'By the fence' }] },
];

test('a prop is followed from scene to scene by name: new, carried over, and when it leaves', () => {
  assert.deepEqual(propsTracking(scenes), [
    {
      scene: 'Parlor',
      prop: 'Letter',
      who: 'Edith',
      status: 'New',
      startsAt: 'On the table',
      leavesAfter: false,
      side: 'On stage',
    },
    {
      scene: 'Parlor',
      prop: 'Ledger',
      who: 'Thomas',
      status: 'New',
      startsAt: '',
      leavesAfter: true,
      side: 'Not placed',
    },
    {
      scene: 'Station',
      prop: 'letter',
      who: 'Thomas',
      status: 'Carried from Parlor',
      startsAt: 'On the table',
      leavesAfter: true,
      side: '',
    },
    {
      scene: 'Garden',
      prop: 'Lantern',
      who: '',
      status: 'New',
      startsAt: 'By the fence',
      leavesAfter: true,
      side: 'On stage',
    },
  ]);
});

test('the tracking sheet as CSV', () => {
  const csv = propsTrackingCsv(scenes);
  assert.match(
    csv,
    /^"Scene","Prop","Used by","Status","Starts at","Preset side","After this scene"\r\n/,
  );
  assert.match(
    csv,
    /"Station","letter","Thomas","Carried from Parlor","On the table","","Strike or reset"/,
  );
  assert.match(
    csv,
    /"Parlor","Letter","Edith","New","On the table","On stage","Stays for the next scene"/,
  );
});

test('a prop that skips a scene comes back, not new', () => {
  const rows = propsTracking([
    { title: 'Parlor', props: [{ name: 'Letter', who: 'Edith', preset: 'On the table' }] },
    { title: 'Station', props: [] },
    { title: 'Garden', props: [{ name: 'letter', who: 'Thomas', preset: '' }] },
  ]);
  assert.deepEqual(
    rows.map(row => [row.scene, row.status, row.startsAt, row.leavesAfter]),
    [
      ['Parlor', 'New', 'On the table', true],
      ['Garden', 'Back from Parlor', '', true],
    ],
  );
});

test('the preset side comes from the preset text the person typed', () => {
  const sides = propsTracking([
    {
      title: 'Parlor',
      props: [
        { name: 'Letter', preset: 'SL props table' },
        { name: 'Ledger', preset: 'Stage right, top shelf' },
        { name: 'Teacup', preset: 'On the tea table' },
        { name: 'Slipper', preset: '' },
        { name: 'Pen', preset: 'Desk drawer, SR' },
      ],
    },
    { title: 'Station', props: [{ name: 'Letter', preset: '' }] },
  ]).map(row => [row.prop, row.side]);
  assert.deepEqual(sides, [
    ['Letter', 'Stage left'],
    ['Ledger', 'Stage right'],
    ['Teacup', 'On stage'],
    ['Slipper', 'Not placed'],
    ['Pen', 'Stage right'],
    ['Letter', ''],
  ]);
});

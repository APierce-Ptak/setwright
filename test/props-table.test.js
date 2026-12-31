import test from 'node:test';
import assert from 'node:assert/strict';
import { propsTable, propsTableHtml } from '../src/engine/props-table.js';

const scenes = [
  {
    title: 'Parlor',
    props: [
      { name: 'Letter', who: 'Edith', preset: 'SL table, top shelf' },
      { name: 'Ledger', who: 'Thomas', preset: 'stage right' },
      { name: 'Teacup', who: '', preset: 'On the side table' },
      { name: 'Umbrella', who: 'Edith', preset: '' },
    ],
  },
  // The letter is carried on: it is already out, so it needs no second spot on a table.
  { title: 'Station', props: [{ name: 'letter', who: 'Thomas', preset: '' }] },
  // The ledger skipped the station, so it is struck and preset again.
  { title: 'Garden', props: [{ name: 'Ledger', who: 'Thomas', preset: 'SR' }] },
];

const names = rows => rows.map(row => `${row.scene}: ${row.prop}`);

test('each prop is placed on the table its preset names, once per time it is preset', () => {
  const table = propsTable(scenes);
  assert.deepEqual(names(table.left), ['Parlor: Letter']);
  assert.deepEqual(names(table.right), ['Parlor: Ledger', 'Garden: Ledger']);
  assert.deepEqual(names(table.onStage), ['Parlor: Teacup']);
  assert.deepEqual(names(table.notPlaced), ['Parlor: Umbrella']);
  assert.equal(table.left[0].startsAt, 'SL table, top shelf');
  assert.equal(table.left[0].who, 'Edith');
});

test('a show with no props gives empty tables', () => {
  const table = propsTable([{ title: 'Empty', props: [] }, { title: 'No list' }]);
  assert.deepEqual(table, { left: [], right: [], onStage: [], notPlaced: [] });
});

test('the printable page lists each side under its own heading', () => {
  const html = propsTableHtml({ name: 'Test play', scenes });
  assert.match(html, /<title>Test play props tables<\/title>/);
  const left = html.indexOf('Stage left table');
  const right = html.indexOf('Stage right table');
  const onStage = html.indexOf('Preset on stage');
  const notPlaced = html.indexOf('No preset yet');
  assert.ok(left > 0 && right > left && onStage > right && notPlaced > onStage);
  assert.ok(html.indexOf('Letter') > left && html.indexOf('Letter') < right);
  assert.ok(html.indexOf('Umbrella') > notPlaced);
  // The page allows no scripts and loads nothing.
  assert.match(html, /default-src 'none'/);
});

test('an empty side says so instead of printing a blank table', () => {
  const html = propsTableHtml({ name: 'Bare', scenes: [{ title: 'One', props: [] }] });
  assert.equal((html.match(/Nothing here\./g) || []).length, 4);
});

test('text from the script or an AI is escaped on the page', () => {
  const hostile = '<img src=x onerror=alert(1)>';
  const html = propsTableHtml({
    name: '<script>alert(1)</script>',
    scenes: [{ title: hostile, props: [{ name: hostile, who: hostile, preset: `SL ${hostile}` }] }],
  });
  assert.doesNotMatch(html, /<img|<script>alert/);
  assert.match(html, /&#60;img src=x onerror=alert\(1\)&#62;/);
});

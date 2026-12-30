import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneBreakdown, breakdownCsv } from '../src/engine/breakdown.js';
import { charactersIn } from '../src/engine/props.js';

const lines = texts => texts.map((t, i) => ({ id: i + 1, t }));

test('characters in a scene: speakers in every format, and who enters', () => {
  const found = charactersIn(
    lines([
      'Enter Lady Macbeth, reading a letter.',
      'FIRST WITCH.',
      'Fair is foul.',
      'FREDDY. I brought the umbrella.',
      'NORA: Give me the key.',
      'EDITH burns the letter.',
      'A RAILWAY STATION. NIGHT.',
    ]),
  );
  assert.deepEqual(found, ['Lady Macbeth', 'First Witch', 'Freddy', 'Nora', 'Edith']);
});

test('the breakdown: one row per scene with lines, characters, pieces and props', () => {
  const scene = {
    title: 'Act 1: The parlor',
    text: lines(['A letter lies on the table.', 'EDITH: You knew.']),
    pieces: [
      { name: 'Tea table', line: 1 },
      { name: 'Bookcase', line: 0 },
    ],
    props: [{ name: 'Letter', who: 'Edith' }],
  };
  assert.deepEqual(sceneBreakdown([scene]), [
    {
      scene: 'Act 1: The parlor',
      lines: '1-2',
      characters: ['Edith'],
      pieces: ['Tea table', 'Bookcase'],
      unlinked: ['Bookcase'],
      props: ['Letter (Edith)'],
    },
  ]);
  const csv = breakdownCsv([scene]);
  assert.match(
    csv,
    /^"Scene","Lines","Characters","Set pieces","Props","Pieces not linked to the script"\r\n/,
  );
  assert.match(
    csv,
    /"Act 1: The parlor","1-2","Edith","Tea table; Bookcase","Letter \(Edith\)","Bookcase"/,
  );
});

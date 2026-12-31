import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A tiny play in Project Gutenberg's layout: front matter, a contents page, two acts.
const PLAY = `Front matter.
*** START OF THE PROJECT GUTENBERG EBOOK TINY ***
Contents

ACT I
Scene I. A hall.

ACT I

SCENE I. A hall in the castle.

 Enter Thomas, with a lantern.

THOMAS.
The table is laid.

ACT II

SCENE I. The garden.

EDITH sits on the bench.
*** END OF THE PROJECT GUTENBERG EBOOK TINY ***
Licence text.`;

test('a plain-text play becomes one scene per SCENE heading, with what each scene names', () => {
  const folder = mkdtempSync(join(tmpdir(), 'play-'));
  writeFileSync(join(folder, 'play.txt'), PLAY);
  const out = join(folder, 'play.json');
  execFileSync('node', [
    'tools/play-to-project.mjs',
    join(folder, 'play.txt'),
    out,
    '--name',
    'Tiny',
  ]);
  const project = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(project.name, 'Tiny');
  assert.deepEqual(
    project.scenes.map(scene => scene.title),
    ['Act 1, scene 1: A hall in the castle', 'Act 2, scene 1: The garden'],
  );
  assert.deepEqual(
    project.scenes[0].text.map(line => line.t),
    [
      'SCENE I. A hall in the castle.',
      'Enter Thomas, with a lantern.',
      'THOMAS. The table is laid.',
    ],
  );
  assert.deepEqual(project.scenes[0].pieces.map(p => p.type).sort(), ['lamp', 'table']);
  assert.deepEqual(
    project.scenes[1].pieces.map(p => p.type),
    ['bench'],
  );
  assert.ok(
    !JSON.stringify(project).includes('Licence'),
    'Gutenberg front and back matter left out',
  );
});

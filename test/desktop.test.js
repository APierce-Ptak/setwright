import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeAtomic, readLimited, safeName } from '../desktop/files.mjs';

const box = async t => {
  const d = await mkdtemp(join(tmpdir(), 'setstage-'));
  t.after(() => rm(d, { recursive: true, force: true }));
  return d;
};

test('atomic save writes the file, keeps the old one as .bak and leaves no temp file', async t => {
  const d = await box(t),
    f = join(d, 'My set project.json');
  await writeAtomic(f, 'first');
  assert.equal(await readFile(f, 'utf8'), 'first');
  assert.deepEqual(await readdir(d), ['My set project.json']);
  await writeAtomic(f, 'second');
  assert.equal(await readFile(f, 'utf8'), 'second');
  assert.equal(await readFile(f + '.bak', 'utf8'), 'first');
  assert.deepEqual((await readdir(d)).sort(), ['My set project.json', 'My set project.json.bak']);
});

test('atomic save without backup writes bytes and no .bak', async t => {
  const d = await box(t),
    f = join(d, 'view.png');
  await writeAtomic(f, new Uint8Array([1, 2, 3]), { backup: false });
  await writeAtomic(f, new Uint8Array([4]), { backup: false });
  assert.deepEqual([...(await readFile(f))], [4]);
  assert.deepEqual(await readdir(d), ['view.png']);
});

test('a failed save leaves the old file untouched', async t => {
  const d = await box(t),
    f = join(d, 'a.json');
  await writeFile(f, 'safe');
  await assert.rejects(writeAtomic(join(d, 'missing-folder', 'a.json'), 'x'));
  assert.equal(await readFile(f, 'utf8'), 'safe');
});

test('reading refuses files over the limit', async t => {
  const d = await box(t),
    f = join(d, 'big.txt');
  await writeFile(f, 'x'.repeat(100));
  assert.equal(await readLimited(f, 100), 'x'.repeat(100));
  await assert.rejects(readLimited(f, 99), /too large/);
});

test('suggested file names cannot reach other folders', () => {
  assert.equal(safeName('../../Windows/evil.json'), 'Windowsevil.json');
  assert.equal(safeName('C:\\x\\y.csv'), 'Cxy.csv');
  assert.equal(safeName('a<b>c:"d|e?f*g.zip'), 'abcdefg.zip');
  assert.equal(safeName('  ..  '), 'Untitled');
  assert.equal(safeName('CON.json'), '_CON.json');
  assert.equal(safeName('Doll\u0000House.json'), 'DollHouse.json');
  assert.equal(safeName('x'.repeat(300)).length, 120);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../src/engine/sample.js';
import { takeoff } from '../src/engine/takeoff.js';
import { clean } from '../src/engine/project.js';
import { TESTS, testScene, score } from '../src/engine/benchmark.js';
import { productionPackage } from '../src/engine/exchange.js';
import { TYPES, parts } from '../src/engine/parts.js';
const P = clean({ scenes: Object.keys(TESTS).map(testScene), stage: [360, 240] });
test('sample take-off total is stable', () =>
  assert.equal(takeoff(sample().scenes).total.toFixed(2), '4839.20'));
test('benchmark first drafts keep their scores', () =>
  assert.deepEqual(
    P.scenes.map(s => score(s, P.stage).all),
    [95, 87, 95],
  ));
test('every part fits stock at min, default and max size', () => {
  const sec = {
    '1x2': [0.75, 1.5],
    '1x3': [0.75, 2.5],
    '1x4': [0.75, 3.5],
    '1x6': [0.75, 5.5],
    '2x2': [1.5, 1.5],
    '2x4': [1.5, 3.5],
  };
  for (const [type, v] of Object.entries(TYPES))
    for (const [w, h, d] of v.slice(1))
      for (const detail of ['plain', 'wainscot'])
        for (const q of parts({ type, w, h, d, detail, c1: '#446644', c2: '#223322' })) {
          if (!q.m) continue;
          const s = [q.sx, q.sy, q.sz].sort((a, b) => b - a),
            n = [type, w, h, d, q.n, s].join(' ');
          assert.ok(s[2] > 0, n);
          if (sec[q.m])
            assert.ok(
              s[0] <= 192.01 && sec[q.m].every(x => s.some(y => Math.abs(x - y) < 0.01)),
              n,
            );
          else assert.ok(s[0] <= 96.01 && s[1] <= 48.01, n);
        }
});
test('plywood layouts never overlap or leave the sheet', () => {
  for (const [, sheets] of takeoff(P.scenes).lay)
    for (const { c } of sheets)
      c.forEach((a, i) => {
        assert.ok(a[0] + a[2] <= 96.02 && a[1] + a[3] <= 48.02);
        c.slice(i + 1).forEach(b =>
          assert.ok(
            !(
              a[0] < b[0] + b[2] - 0.01 &&
              b[0] < a[0] + a[2] - 0.01 &&
              a[1] < b[1] + b[3] - 0.01 &&
              b[1] < a[1] + a[3] - 0.01
            ),
          ),
        );
      });
});
test('production package builds for every scene', async () => {
  for (const s of P.scenes)
    assert.ok(
      (await productionPackage(s, { stage: P.stage, prices: {} }).arrayBuffer()).byteLength > 1e5,
    );
});

test('build-list CSV: a cell starting with a tab or line break cannot run as a formula', async () => {
  const { buildCsv } = await import('../src/engine/exchange.js');
  const { makePiece } = await import('../src/engine/sample.js');
  const rug = makePiece('rug', '\t=HYPERLINK("x")', 0, 0, 0, '#808080', '#404040', 'idea', '');
  const csv = buildCsv([{ title: 'Scene', pieces: [rug] }], {});
  assert.ok(csv.includes(`"'\t=HYPERLINK(""x"")"`), csv);
});

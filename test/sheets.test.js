import test from 'node:test';
import assert from 'node:assert/strict';
import { extent, sheetScale, buildSheet, buildable, sheetsHtml } from '../src/engine/sheets.js';
import { parts } from '../src/engine/parts.js';
import { takeoff } from '../src/engine/takeoff.js';
import { sample } from '../src/engine/sample.js';
import { clean } from '../src/engine/project.js';

const P = () => clean(sample()),
  ctx = p => ({ name: p.name, stage: p.stage, prices: p.prices });

test('extent covers every drawn part, and hidden blanks are left out', () => {
  const p = P().scenes[0].pieces.find(q => q.type === 'table'),
    e = extent(p);
  assert.deepEqual(
    e.size.map(v => +v.toFixed(2)),
    [p.w, p.h, p.d],
  );
  assert.equal(e.bs.length, parts(p).filter(q => !q.hide).length);
});

test('scale: furniture large, walls smaller, always a standard scale', () => {
  assert.equal(sheetScale([42, 30, 30]).label, `1" = 1'-0"`);
  assert.equal(sheetScale([84, 120, 4]).label, `1/2" = 1'-0"`);
  // 3 + .9 + 3 in each way fits 9.6 x 8.5assert.equal(sheetScale([5000,5000,5000]).label,`1/8" =
  // 1'-0"`);
  assert.equal(sheetScale([12, 12, 12]).label, `3" = 1'-0"`);
});

test('a sheet draws three views of every part and lists every cut', () => {
  const p = P(),
    s = p.scenes[0],
    door = s.pieces.find(q => q.type === 'door'),
    svg = buildSheet(door, s, ctx(p), 2, 11);
  const drawn = parts(door).filter(q => !q.hide).length;
  assert.equal((svg.match(/class="(lum|ply|dec)"/g) || []).length, drawn * 3);
  for (const c of takeoff([{ title: s.title, pieces: [door] }]).cuts)
    assert.ok(svg.includes(`>${c.n}</text>`), c.n);
  assert.match(svg, />FRONT</);
  assert.match(svg, />RIGHT SIDE</);
  assert.match(svg, />TOP</);
  assert.match(svg, /Sheet 2 of 11/);
  assert.match(svg, /Not an engineered drawing/);
  assert.match(svg, /In the script, line \d+:/);
});

test('pieces people use carry the technical director warning', () => {
  const p = P(),
    s = p.scenes[0],
    chair = s.pieces.find(q => q.type === 'chair'),
    wall = s.pieces.find(q => q.type === 'flat');
  assert.match(buildSheet(chair, s, ctx(p)), /have a technical director check it/);
  assert.doesNotMatch(buildSheet(wall, s, ctx(p)), /technical director/);
});

test('project text is escaped', () => {
  const p = P(),
    s = p.scenes[0],
    q = s.pieces.find(x => x.type === 'table');
  q.name = '<script>x</script>';
  q.c1 = 'red"><svg onload=1>';
  s.title = '</svg><img src=x>';
  const svg = buildSheet(q, s, { ...ctx(p), name: '<b>' });
  assert.doesNotMatch(svg, /<script|<img |<b>|onload=1>/);
  assert.equal((svg.match(/<svg/g) || []).length, 1);
});

test('one sheet per buildable piece, none for bought, stocked or reused pieces', () => {
  const p = P(),
    n = p.scenes.flatMap(s => s.pieces).filter(buildable).length,
    html = sheetsHtml(p);
  assert.equal((html.match(/<svg /g) || []).length, n);
  assert.ok(!buildable({ ...p.scenes[0].pieces[0], owned: true }));
  assert.ok(!buildable({ type: 'rug', w: 96, h: 1, d: 66 }));
  const twice = {
    ...p,
    scenes: [
      p.scenes[0],
      {
        ...p.scenes[0],
        title: 'Again',
        pieces: p.scenes[0].pieces.map(x => ({ ...x, id: x.id + 900 })),
      },
    ],
  };
  assert.equal(
    (sheetsHtml(twice).match(/<svg /g) || []).length,
    p.scenes[0].pieces.filter(buildable).length,
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { testScene } from '../src/engine/benchmark.js';
import { clean } from '../src/engine/project.js';
import { checkScene, floating } from '../src/engine/check.js';
import {
  applyMoves,
  repairScene,
  repairPrompt,
  repairSchema,
  safeScene,
  badness,
} from '../src/engine/repair.js';

const stage = [360, 240];
const macbeth = () => clean({ name: 't', stage, scenes: [testScene('macbeth')] }).scenes[0];
const thrones = s => s.pieces.filter(p => p.type === 'throne');

test('moves are applied to a copy, clamped to size limits and the stage, and unknown ids ignored', () => {
  const s = macbeth(),
    t = thrones(s)[0],
    before = JSON.stringify(s);
  const out = applyMoves(
    s,
    [
      { id: t.id, x: 9999, z: -9999, rot: -90, w: 1, d: 500 },
      { id: 424242, x: 0, z: 0, rot: 0, w: 1, d: 1 },
      null,
      'x',
    ],
    stage,
  );
  assert.equal(JSON.stringify(s), before);
  const m = out.pieces.find(p => p.id === t.id);
  assert.deepEqual([m.x, m.z, m.rot, m.w, m.d], [180, -120, 270, 28, 36]);
  assert.equal(out.pieces.length, s.pieces.length);
});

test('a moved piece settles: on the floor off the dais, on the dais when moved along it', () => {
  const s = macbeth(),
    [a, b] = thrones(s);
  const off = applyMoves(s, [{ id: a.id, x: -100, z: -40, rot: 0, w: a.w, d: a.d }], stage);
  assert.equal(off.pieces.find(p => p.id === a.id).y, 0);
  const on = applyMoves(s, [{ id: b.id, x: 50, z: -82, rot: 0, w: b.w, d: b.d }], stage);
  assert.equal(on.pieces.find(p => p.id === b.id).y, 12);
});

test('the checker flags a piece left floating', () => {
  const s = macbeth();
  thrones(s)[0].z = 40;
  assert.deepEqual(
    floating(s).map(p => p.name),
    ["Macbeth's throne"],
  );
  assert.ok(checkScene(s, stage).some(c => c.kind === 'float' && c.fix));
});

test('a repair that fixes the problems is kept', async () => {
  const s = macbeth();
  let calls = 0;
  const r = await repairScene(s, stage, async sc => {
    calls++;
    return {
      moves: thrones(sc).map(p => ({
        id: p.id,
        x: p.x < 0 ? -100 : 100,
        z: -60,
        rot: 0,
        w: p.w,
        d: p.d,
      })),
    };
  });
  assert.ok(r.before >= 20);
  assert.equal(r.after, 0);
  assert.equal(calls, 1);
  assert.equal(r.rounds, 1);
  assert.deepEqual(checkScene(r.scene, stage), []);
  assert.deepEqual(
    r.scene.pieces.map(p => [p.id, p.line, p.word]),
    s.pieces.map(p => [p.id, p.line, p.word]),
    'links unchanged',
  );
});

test('a repair that makes things worse is thrown away', async () => {
  const s = macbeth(),
    table = s.pieces.find(p => p.type === 'table');
  const r = await repairScene(s, stage, async () => ({
    moves: [{ id: table.id, x: 0, z: -82, rot: 0, w: 120, d: 32 }],
  }));
  assert.equal(r.scene, s);
  assert.equal(r.after, r.before);
});

test('stops after the set number of rounds', async () => {
  const s = macbeth();
  let calls = 0,
    k = 0;
  // Each round fixes a little: first one throne, then the other.
  const r = await repairScene(
    s,
    stage,
    async sc => {
      calls++;
      const t = thrones(sc)[k++];
      return { moves: [{ id: t.id, x: t.x < 0 ? -100 : 100, z: -60, rot: 0, w: t.w, d: t.d }] };
    },
    2,
  );
  assert.equal(calls, 2);
  assert.equal(r.after, 0);
});

test('a clean scene asks the AI nothing', async () => {
  const s = macbeth();
  for (const t of thrones(s)) {
    t.x = t.x < 0 ? -100 : 100;
    t.z = -60;
    t.y = 0;
  }
  let calls = 0;
  const r = await repairScene(s, stage, async () => {
    calls++;
    return { moves: [] };
  });
  assert.equal(calls, 0);
  assert.equal(r.scene, s);
});

test('an AI failure reaches the caller, so the draft is kept unrepaired', async () => {
  await assert.rejects(
    repairScene(macbeth(), stage, async () => {
      throw Object.assign(Error('x'), { code: 'rate_limited' });
    }),
    e => e.code === 'rate_limited',
  );
});

test('the repair prompt lists the problems, the pieces with ids and limits, and asks for moves only', () => {
  const s = macbeth(),
    p = repairPrompt(s, stage, checkScene(s, stage));
  assert.match(p, /- Macbeth's throne blocks Great archway\./);
  assert.match(p, new RegExp(`${thrones(s)[0].id}: Macbeth's throne \\(throne\\)`));
  assert.match(p, /Do not add or remove pieces/);
  const sc = repairSchema();
  assert.deepEqual(sc.properties.moves.items.required, ['id', 'x', 'z', 'rot', 'w', 'd']);
});

test('scenes from the page are bounded, keep ids, and drop junk', () => {
  const s = macbeth(),
    j = JSON.parse(JSON.stringify(s));
  j.pieces.push(
    { id: '7', type: 'throne' },
    { id: 99, type: 'spaceship' },
    { id: 100, type: 'chair', x: 1e9, name: '<b>x</b>'.repeat(50) },
  );
  const out = safeScene(j);
  assert.deepEqual(
    out.pieces.slice(0, s.pieces.length).map(p => p.id),
    s.pieces.map(p => p.id),
  );
  const last = out.pieces.at(-1);
  assert.equal(last.id, 100);
  assert.equal(last.x, 400);
  assert.equal(last.name.length, 60);
  assert.equal(out.pieces.length, s.pieces.length + 1);
  assert.equal(safeScene(null), null);
  assert.equal(badness(out, stage) > 0, true);
});

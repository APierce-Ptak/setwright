import test from 'node:test';
import assert from 'node:assert/strict';
import { TESTS, testScene } from '../src/engine/benchmark.js';
import { clean } from '../src/engine/project.js';
import { sample } from '../src/engine/sample.js';
import {
  checkScene,
  sightlines,
  segmentPassesThrough,
  audienceSeats,
} from '../src/engine/check.js';

const stage = [360, 240];
const plays = () => clean({ name: 't', stage, scenes: Object.keys(TESTS).map(testScene) }).scenes;
const kinds = s => checkScene(s, stage).map(c => c.kind + ': ' + c.text);

test('finds the known flaws in each first draft, and nothing else that must be fixed', () => {
  const [doll, earnest, macbeth] = plays(),
    fix = s =>
      checkScene(s, stage)
        .filter(c => c.fix)
        .map(c => c.text);
  assert.deepEqual(fix(doll), ['Round table and Arm-chair, front overlap.']);
  assert.deepEqual(fix(earnest), [
    'Roses, back center and Clipped hedge overlap.',
    'Clipped hedge runs off the stage.',
  ]);
  assert.deepEqual(fix(macbeth), [
    "Macbeth's throne blocks Great archway.",
    "Lady Macbeth's throne blocks Great archway.",
  ]);
});

test('sightlines: the thrones hide the archway in Macbeth', () => {
  const m = plays()[2],
    arch = sightlines(m, stage).find(v => v.p.name === 'Great archway');
  assert.ok(arch.share >= 0.6, `${arch.share}`);
  assert.match(arch.by.name, /throne/);
});

test('the sample project passes every check', () => {
  const P = sample();
  for (const s of P.scenes) assert.deepEqual(checkScene(s, P.stage), [], s.title);
});

test('moving the thrones aside clears both the door check and the sightline check', () => {
  const m = plays()[2];
  for (const p of m.pieces.filter(p => p.type === 'throne')) {
    p.x = p.x < 0 ? -100 : 100;
    p.z = -60;
  }
  const k = kinds(m);
  assert.ok(!k.some(t => /archway/.test(t)), k.join('\n'));
});

test('a tall cabinet right in front of a door hides it; a stool does not', () => {
  const scene = extra =>
    clean({
      name: 't',
      stage,
      scenes: [
        {
          title: 'x',
          text: ['A door.'],
          pieces: [{ type: 'door', name: 'Door', x: 0, z: -100, line: 1 }, extra],
        },
      ],
    }).scenes[0];
  const door = s => sightlines(s, stage).find(v => v.p.name === 'Door');
  assert.ok(
    door(scene({ type: 'cabinet', name: 'Cabinet', x: 0, z: -40, w: 48, h: 96, line: 1 })).share >
      0.4,
  );
  assert.ok(door(scene({ type: 'stool', name: 'Stool', x: 0, z: -40, line: 1 })).share < 0.1);
});

test('segment and box test', () => {
  const b = { c: [0, 50, 0], s: [20, 100, 20], cos: 1, sin: 0 };
  assert.equal(segmentPassesThrough([0, 50, -100], [0, 50, 100], b), true);
  assert.equal(segmentPassesThrough([30, 50, -100], [30, 50, 100], b), false);
  assert.equal(segmentPassesThrough([0, 50, -100], [0, 50, -20], b), false); // stops short
  const r = {
    c: [0, 50, 0],
    s: [100, 100, 4],
    cos: Math.cos(Math.PI / 2),
    sin: Math.sin(Math.PI / 2),
  }; // a wide thin wall turned 90 degrees
  assert.equal(segmentPassesThrough([30, 50, -100], [30, 50, 100], r), false);
  assert.equal(segmentPassesThrough([0, 50, -100], [0, 50, 100], r), true);
});

test('seats sit in front of the stage, spread across the house', () => {
  const e = audienceSeats(stage);
  assert.equal(e.length, 20);
  assert.ok(e.every(([, y, z]) => z > stage[1] / 2 && y > 0));
  assert.ok(Math.min(...e.map(s => s[0])) < -150 && Math.max(...e.map(s => s[0])) > 150);
});

test('checks do not change the scene', () => {
  const m = plays()[2],
    before = JSON.stringify(m);
  checkScene(m, stage);
  assert.equal(JSON.stringify(m), before);
});

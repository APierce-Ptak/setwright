import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSchedule, cleanWorkforce } from '../src/engine/workforce.js';

const hours = { cutting: 10, assembly: 20, painting: 15, total: 45 };
const group = (role, rate, count = 1, speed = 1) => ({ role, count, rate, speed });

test('one set builder does everything: all the hours, at their pay', () => {
  const plan = buildSchedule(hours, [group('builder', 20)]);
  assert.equal(plan.hours, 45);
  assert.equal(plan.days, 45 / 8);
  assert.equal(plan.labor, 900);
  assert.deepEqual(plan.unstaffed, []);
});

test('a carpenter and a scenic painter work side by side; the longer job sets the days', () => {
  const plan = buildSchedule(hours, [group('carpenter', 30), group('painter', 25)]);
  assert.equal(plan.hours, 30);
  assert.equal(plan.days, 3.75);
  assert.deepEqual(
    plan.groups.map(g => [g.role, g.hours, g.cost]),
    [
      ['carpenter', 30, 900],
      ['painter', 15, 375],
    ],
  );
  assert.equal(plan.labor, 1275);
});

test('work two roles can do is shared so they finish together', () => {
  // The carpenter alone cuts (10 h) and the laborer alone paints (15 h); assembly is shared.
  const plan = buildSchedule(hours, [group('carpenter', 30), group('laborer', 18)]);
  assert.deepEqual(
    plan.groups.map(g => g.hours),
    [22.5, 22.5],
  );
  assert.equal(plan.hours, 22.5);
});

test('slower people take longer and are paid for the hours they work', () => {
  const plan = buildSchedule(hours, [group('builder', 15, 1, 0.5)]);
  assert.equal(plan.hours, 90);
  assert.equal(plan.days, 11.25);
  assert.equal(plan.labor, 1350);
});

test('more people of one role share the work', () => {
  const plan = buildSchedule(hours, [group('builder', 20, 3)]);
  assert.equal(plan.hours, 15);
  assert.equal(plan.groups[0].hours, 45, 'the group works 45 hours between them');
  assert.equal(plan.labor, 900);
});

test('work no one on the crew can do is named, and no crew gives no plan', () => {
  const plan = buildSchedule(hours, [group('carpenter', 30)]);
  assert.deepEqual(plan.unstaffed, ['painting']);
  assert.equal(plan.hours, 30);
  assert.equal(buildSchedule(hours, []), null);
});

test('clean keeps known roles and sensible numbers only', () => {
  assert.deepEqual(
    cleanWorkforce([
      { role: 'painter', count: 2.6, rate: '24.5', speed: 0.75 },
      { role: 'wizard', count: 1, rate: 10, speed: 1 },
      { role: 'carpenter', count: -3, rate: -5, speed: 9 },
      null,
    ]),
    [
      { role: 'painter', count: 3, rate: 24.5, speed: 0.75 },
      { role: 'carpenter', count: 1, rate: 0, speed: 1.25 },
    ],
  );
  assert.deepEqual(cleanWorkforce(undefined), []);
  assert.equal(cleanWorkforce(Array(30).fill(group('laborer', 15))).length, 10);
});

test('an older project with one labor rate becomes one set builder at that rate', () => {
  assert.deepEqual(cleanWorkforce(undefined, 22), [group('builder', 22)]);
  assert.deepEqual(cleanWorkforce([], 22), [], 'a crew list, even empty, wins');
});

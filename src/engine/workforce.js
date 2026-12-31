// The shop's workforce: who builds the set, what each role does, their pay and speed, and how
// long the build takes with them. The shop hours (shop-hours.js) are shared among the people who
// can do each kind of work, so the build takes as many days as the busiest person works. The
// pace and the sharing are rough guesses a shop would adjust; the screen says so. No DOM.
import { clamp, numberOr } from './units.js';

// Each role and the kinds of work it does. To add a role, add one line here.
export const ROLES = {
  carpenter: { label: 'Carpenter', plural: 'Carpenters', does: ['cutting', 'assembly'] },
  painter: { label: 'Scenic painter', plural: 'Scenic painters', does: ['painting'] },
  builder: {
    label: 'Set builder',
    plural: 'Set builders',
    does: ['cutting', 'assembly', 'painting'],
  },
  laborer: { label: 'Laborer', plural: 'Laborers', does: ['assembly', 'painting'] },
};

// Speeds against the standard pace of the shop hours: 0.5 takes twice as long.
export const SPEEDS = [
  [1.25, 'Faster'],
  [1, 'Standard'],
  [0.75, 'Slower'],
  [0.5, 'Student crew'],
];

export const HOURS_PER_DAY = 8;
const TASKS = ['cutting', 'assembly', 'painting'];
const CHUNK_HOURS = 0.25; // standard hours handed out at a time
const LIMITS = { groups: 10, count: [1, 20], rate: [0, 1000] };

// A workforce from a saved or hand-typed project: known roles only, a whole count of people, pay
// in dollars an hour, and the nearest listed speed. An older project with only a labor rate
// becomes one set builder at that rate.
export function cleanWorkforce(workforce, legacyLaborRate = 0) {
  if (!Array.isArray(workforce))
    return legacyLaborRate > 0
      ? [{ role: 'builder', count: 1, rate: legacyLaborRate, speed: 1 }]
      : [];
  return workforce
    .filter(group => group && Object.hasOwn(ROLES, group.role))
    .slice(0, LIMITS.groups)
    .map(group => ({
      role: group.role,
      count: clamp(Math.round(numberOr(group.count, 1)), ...LIMITS.count),
      rate: clamp(numberOr(group.rate, 0), ...LIMITS.rate),
      speed: nearestSpeed(numberOr(group.speed, 1)),
    }));
}

const nearestSpeed = speed =>
  SPEEDS.map(([value]) => value).reduce((best, value) =>
    Math.abs(value - speed) < Math.abs(best - speed) ? value : best,
  );

// How the build comes together with this workforce, from shop hours { cutting, assembly,
// painting }: { hours: the busiest person's hours, days: those in 8-hour days, groups: [{ role,
// count, hours (worked between them), cost }], labor: total pay, unstaffed: kinds of work no one
// can do }, or null without a workforce. Assumes the work overlaps across pieces (painters paint
// what carpenters finished) and that people are paid for the hours they work.
export function buildSchedule(hours, workforce) {
  const people = workforce.flatMap((group, index) =>
    Array.from({ length: group.count }, () => ({ index, ...group, busy: 0 })),
  );
  if (!people.length) return null;
  const canDo = task => people.filter(person => ROLES[person.role].does.includes(task));
  // Work fewer people can do is handed out first, so the all-rounders fill in where needed.
  const tasks = [...TASKS].sort((a, b) => canDo(a).length - canDo(b).length);
  const unstaffed = [];
  for (const task of tasks) {
    const able = canDo(task);
    if (!(hours[task] > 0)) continue;
    if (!able.length) unstaffed.push(task);
    else shareWork(hours[task], able);
  }
  const groups = workforce.map((group, index) => {
    const worked = people
      .filter(person => person.index === index)
      .reduce((sum, p) => sum + p.busy, 0);
    return { role: group.role, count: group.count, hours: worked, cost: worked * group.rate };
  });
  const busiest = Math.max(...people.map(person => person.busy));
  return {
    hours: busiest,
    days: busiest / HOURS_PER_DAY,
    groups,
    labor: groups.reduce((sum, group) => sum + group.cost, 0),
    unstaffed: TASKS.filter(task => unstaffed.includes(task)),
  };
}

// Hand out standard hours a little at a time, each to whoever would finish it soonest.
function shareWork(standardHours, people) {
  for (let left = standardHours; left > 1e-9; left -= CHUNK_HOURS) {
    const chunk = Math.min(CHUNK_HOURS, left);
    const next = people.reduce((best, person) =>
      person.busy + chunk / person.speed < best.busy + chunk / best.speed ? person : best,
    );
    next.busy += chunk / next.speed;
  }
}

// The Build tab's shop time and Shop crew box: how many hours of work the build list is, who
// builds it (roles, how many people, pay, speed), and how many working days and how much pay
// that comes to. The box's buttons use data-wa (workforce action) and its fields data-wf
// ('index:field').
import { shopHours } from '../engine/shop-hours.js';
import { buildSchedule, cleanWorkforce, ROLES, SPEEDS } from '../engine/workforce.js';
import { parseDollars } from '../engine/units.js';
import { byId } from './dom.js';
import { each, flag, money, options, when } from './html.js';
import { app, commitKeepingApproval } from './state.js';

const DAYS_PER_WEEK = 5;

// Estimates are no finer than half an hour or half a day; past 10, whole numbers.
const round = value => (value >= 10 ? Math.round(value) : Math.round(value * 2) / 2);

// Shop time for the scenes shown, then the crew box.
export function workforceBox(scenes) {
  const { stock, workforce } = app.project;
  const hours = shopHours(scenes, stock);
  const plan = buildSchedule(hours, workforce);
  const people = workforce.reduce((sum, group) => sum + group.count, 0);
  return `<p class="s">Shop time: about ${round(hours.total)} hours of work (cutting ${round(
    hours.cutting,
  )}, assembly ${round(hours.assembly)}, painting ${round(hours.painting)}). ${
    plan ? crewSummary(plan, scenes) : onePerson(hours.total)
  }</p><details${flag('open', people)}><summary>Shop crew${when(
    people,
    `: ${people} ${people === 1 ? 'person' : 'people'}`,
  )}</summary><p class="s">Who builds the set. Each role does its own kinds of work: carpenters
    cut and assemble, scenic painters paint, set builders do all three, and laborers help
    assemble and paint.</p>${when(
      workforce.length,
      `<table class="crew"><thead><tr><th>Role</th><th class="n">People</th>
      <th class="n">$ per hour</th><th></th></tr></thead><tbody>${each(workforce, (group, index) =>
        crewRow(group, index, plan),
      )}</tbody></table>`,
    )}<div class="row">${each(
      Object.entries(ROLES),
      ([role, { plural }]) =>
        `<button data-wa="add" data-role="${role}">Add ${plural.toLowerCase()}</button>`,
    )}</div>${plan ? crewNotes(plan) : ''}</details>`;
}

// Without a crew: the hours as days for one person at the standard pace.
function onePerson(totalHours) {
  const days = totalHours / 8;
  return days >= 1 ? `About ${round(days)} working days for one person. A rough estimate.` : '';
}

// Days and pay with the crew, and the time from scratch when the shop's stock shortens it.
function crewSummary(plan, scenes) {
  const { stock, workforce } = app.project;
  const scratch = stock.length ? buildSchedule(shopHours(scenes, []), workforce) : null;
  const weeks = plan.days / DAYS_PER_WEEK;
  return `With your crew: about ${round(plan.days)} working days${when(
    weeks >= 2,
    ` (about ${round(weeks)} weeks)`,
  )}, labor about ${money(plan.labor)}.${when(
    scratch && round(scratch.days) > round(plan.days),
    ` From scratch, without your stock: about ${round(scratch?.days)} days.`,
  )} A rough estimate.`;
}

// One group of the crew in two table rows, to fit the side panel: its role, how many people,
// pay and Remove; then its speed, and the hours they work with their pay for them.
function crewRow(group, index, plan) {
  const worked = plan?.groups[index];
  const label = ROLES[group.role].plural;
  return `<tr class="top"><td><select data-wf="${index}:role" aria-label="Role">${options(
    Object.entries(ROLES).map(([role, { label: name }]) => [role, name]),
    group.role,
  )}</select></td><td class="n"><input data-wf="${index}:count" inputmode="numeric"
    aria-label="How many ${label}" value="${group.count}"></td><td class="n"><input
    data-wf="${index}:rate" inputmode="decimal" aria-label="Pay for ${label}, dollars an hour"
    value="${group.rate || ''}" placeholder="none"></td><td><button class="x" data-wa="rm"
    data-i="${index}">Remove</button></td></tr><tr><td colspan="4"><select
    data-wf="${index}:speed" aria-label="Speed of ${label}">${options(
      SPEEDS.map(([value, name]) => [value, `${name} speed`]),
      group.speed,
    )}</select> ${worked ? workedText(group, worked) : ''}</td></tr>`;
}

const workedText = (group, worked) => `works about ${round(worked.hours)} h${pay(group, worked)}`;

const pay = (group, worked) => (group.rate ? `, ${money(worked.cost)}` : ', pay not entered');

// Work no one can do, pay not entered, and what the estimate assumes.
function crewNotes(plan) {
  const unpaid = app.project.workforce.filter(group => !group.rate).length;
  return `${when(
    plan.unstaffed.length,
    `<p class="why">No one on the crew does ${plan.unstaffed.join(' or ')}. Add someone who
      does, or the days leave that work out.</p>`,
  )}${when(
    unpaid,
    `<p class="s">Pay is not entered for ${unpaid === 1 ? 'one role' : `${unpaid} roles`}, so
      labor leaves them out.</p>`,
  )}<p class="s">Assumes 8-hour days, that cutting, building and painting overlap across pieces,
    and that people are paid for the hours they work. Speeds and hours are rough guesses.</p>`;
}

// ---------- buttons and fields ----------

const WORKFORCE_ACTIONS = {
  add(button) {
    const role = Object.hasOwn(ROLES, button.dataset.role) ? button.dataset.role : 'builder';
    app.project.workforce.push(...cleanWorkforce([{ role, count: 1, rate: 0, speed: 1 }]));
    commitKeepingApproval();
  },
  rm(button) {
    app.project.workforce.splice(+button.dataset.i, 1);
    commitKeepingApproval();
  },
};

byId('panel').addEventListener('click', e => {
  const button = e.target.closest('button');
  const name = button?.dataset.wa;
  // Own keys only, so a name like toString can never reach a built-in.
  if (Object.hasOwn(WORKFORCE_ACTIONS, name)) WORKFORCE_ACTIONS[name](button);
});

// One field of a crew group, from data-wf 'index:field'. The group goes back through the same
// checks as an opened file. The crew changes the estimate, not the set, so approval stays.
byId('panel').addEventListener('change', e => {
  const [index, field] = (e.target.dataset.wf || '').split(':');
  const group = app.project.workforce[+index];
  if (!group || !['role', 'count', 'rate', 'speed'].includes(field)) return;
  const typed = e.target.value;
  const value = field === 'role' ? typed : field === 'rate' ? parseDollars(typed) : +typed;
  const [checked] = cleanWorkforce([{ ...group, [field]: value }]);
  if (checked) app.project.workforce[+index] = checked;
  commitKeepingApproval();
});

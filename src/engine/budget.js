// What is driving the cost: for each piece, how much the build total drops without it, worked out
// by running the real take-off again (so sheet nesting and lumber packing count), and for paneled
// pieces, what plain would save. Prices are placeholders unless the person typed real ones. No DOM.
import { shopHours } from './shop-hours.js';
import { buildSchedule } from './workforce.js';
import { takeoff } from './takeoff.js';

// [{ id, name, scene, cost, plainSaves }] for every piece that is built, largest cost first.
export function costByPiece(scenes, prices = {}, stock = []) {
  const total = takeoff(scenes, prices, stock).total;
  const without = (id, change) =>
    takeoff(
      scenes.map(scene => ({
        ...scene,
        pieces: scene.pieces.flatMap(piece =>
          piece.id !== id ? [piece] : change ? [change(piece)] : [],
        ),
      })),
      prices,
      stock,
    ).total;
  const rows = [];
  for (const scene of scenes)
    for (const piece of scene.pieces) {
      if (piece.owned) continue;
      const cost = total - without(piece.id);
      const plainSaves =
        piece.detail === 'wainscot'
          ? total - without(piece.id, p => ({ ...p, detail: 'plain' }))
          : 0;
      rows.push({ id: piece.id, name: piece.name, scene: scene.title, cost, plainSaves });
    }
  return rows.sort((a, b) => b.cost - a.cost);
}

// What the build costs: materials from the take-off, plus what the shop's workforce is paid to
// build it (workforce.js; none given means labor is left out). { materials, laborHours (shop
// hours at the standard pace), labor, total, schedule (from buildSchedule, or null) }.
export function showCost(scenes, prices = {}, stock = [], workforce = []) {
  const materials = takeoff(scenes, prices, stock).total;
  const hours = shopHours(scenes, stock);
  const schedule = buildSchedule(hours, workforce);
  const labor = schedule ? schedule.labor : 0;
  return { materials, laborHours: hours.total, labor, total: materials + labor, schedule };
}

// The total against the person's budget: over is positive when over, negative when under. No
// budget (0) means nothing to compare, so null.
export function budgetStatus(total, budget) {
  if (!(budget > 0)) return null;
  return { budget, total, over: total - budget };
}

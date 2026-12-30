// The shop's stock: hard flats and platform decks it already owns, and which units of the show's
// pieces can come from it instead of being built. Each stock unit is used once across the show.
// Sizes come from parts(), so a unit matches only stock of exactly its size. No DOM.
import { parts, stockSize } from './parts.js';

// A stock entry's size key: flats by width and height, platform decks by width and depth.
export const stockKey = entry =>
  stockSize(entry.kind, entry.width, entry.kind === 'flat' ? entry.height : entry.depth);

// The stock units in a piece, in order: [{ unit, stock }]. Owned pieces (in stock already, or
// built for an earlier scene) have none to fill.
function unitsOf(piece) {
  if (piece.owned) return [];
  const units = new Map();
  for (const part of parts(piece))
    if (part.stock && !units.has(part.unit)) units.set(part.unit, part.stock);
  return [...units].map(([unit, stock]) => ({ unit, stock }));
}

// Which units come from stock, first come first served in scene and piece order.
// pulled: a Set of 'pieceId:unit'. sizes: one row per stock size, [{ stock, have, needed, used }],
// where needed counts every unit of that size in these scenes.
export function pullFromStock(scenes, stock = []) {
  const have = new Map();
  for (const entry of stock) {
    const key = stockKey(entry);
    have.set(key, (have.get(key) || 0) + entry.count);
  }
  const left = new Map(have);
  const needed = new Map();
  const pulled = new Set();
  for (const scene of scenes)
    for (const piece of scene.pieces)
      for (const { unit, stock: key } of unitsOf(piece)) {
        if (!have.has(key)) continue;
        needed.set(key, (needed.get(key) || 0) + 1);
        if (!left.get(key)) continue;
        left.set(key, left.get(key) - 1);
        pulled.add(`${piece.id}:${unit}`);
      }
  const sizes = [...have].map(([key, count]) => ({
    stock: key,
    have: count,
    needed: needed.get(key) || 0,
    used: count - left.get(key),
  }));
  return { pulled, sizes };
}

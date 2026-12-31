// The shop's stock: hard flats and platform decks it already owns, and which units of the show's
// pieces can come from it instead of being built. Each stock unit is used once across the show.
// Sizes come from parts(), so a unit matches only stock of exactly its size. No DOM.
import { parts, stockSize } from './parts.js';
import { feetAndInches } from './units.js';

// A stock entry's size key: flats by width and height, platform decks by width and depth.
export const stockKey = entry =>
  stockSize(entry.kind, entry.width, entry.kind === 'flat' ? entry.height : entry.depth);

// The stock units in a piece, in order: [{ unit, stock }]. Owned pieces (in stock already, or
// built for an earlier scene) have none to fill.
export function unitsOf(piece) {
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

// A piece's share of the show-wide matching, as stock entries: matching this piece alone against
// them pulls exactly the units pullFromStock gave it (both go through its units in order).
export function stockForPiece(piece, pulled) {
  const counts = new Map();
  for (const { unit, stock } of unitsOf(piece))
    if (pulled.has(`${piece.id}:${unit}`)) counts.set(stock, (counts.get(stock) || 0) + 1);
  return [...counts].map(([key, count]) => stockEntry(key, count));
}

// Every stock-sized unit these scenes would build, by size, most used first: [{ stock, count }].
// A shop compares this with what it owns.
export function sizesUsed(scenes) {
  const counts = new Map();
  for (const scene of scenes)
    for (const piece of scene.pieces)
      for (const { stock } of unitsOf(piece)) counts.set(stock, (counts.get(stock) || 0) + 1);
  return [...counts]
    .map(([stock, count]) => ({ stock, count }))
    .sort((a, b) => b.count - a.count || a.stock.localeCompare(b.stock));
}

// A stock entry from a size key: 'flat 40x120' and 3 give
// { kind: 'flat', width: 40, height: 120, count: 3 }.
export function stockEntry(key, count) {
  const [kind, size] = key.split(' ');
  const [width, other] = size.split('x').map(Number);
  return { kind, width, [kind === 'flat' ? 'height' : 'depth']: other, count };
}

// 'Hard flat 3' 4" × 10'' from the size key 'flat 40x120'.
export function stockLabel(key) {
  const entry = stockEntry(key, 0);
  return entry.kind === 'flat'
    ? `Hard flat ${feetAndInches(entry.width)} × ${feetAndInches(entry.height)}`
    : `Platform deck ${feetAndInches(entry.width)} × ${feetAndInches(entry.depth)}`;
}

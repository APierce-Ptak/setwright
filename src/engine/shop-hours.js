// How long the shop needs to build the set: a rough estimate of cutting, assembly and painting
// hours, from the same take-off as the build list. The rules are guesses a shop would adjust; the
// screen says so. No DOM.
import { parts } from './parts.js';
import { pullFromStock } from './stock.js';
import { takeoff } from './takeoff.js';

const MINUTES_PER_PART = 3; // measure, cut and label one part
const MINUTES_PER_UNIT = 15; // assemble one hard flat or platform deck
const MINUTES_PER_PIECE = 30; // assemble any other built piece
const SQ_FT_PER_HOUR = 150; // painting, one pass
const PAINT_PASSES = 3; // primer and two coats

// { cutting, assembly, painting, total } in hours for these scenes, with the shop's stock.
export function shopHours(scenes, stock = []) {
  const list = takeoff(scenes, {}, stock);
  const { pulled } = pullFromStock(scenes, stock);
  const partsCut = list.cuts.reduce((count, cut) => count + cut.q, 0);
  let assemblyMinutes = 0;
  for (const scene of scenes)
    for (const piece of scene.pieces) assemblyMinutes += assemblyOf(piece, pulled);
  const hours = {
    cutting: (partsCut * MINUTES_PER_PART) / 60,
    assembly: assemblyMinutes / 60,
    painting: (list.area * PAINT_PASSES) / SQ_FT_PER_HOUR,
  };
  return { ...hours, total: hours.cutting + hours.assembly + hours.painting };
}

// Minutes to assemble a piece: each of its own flats or decks not from stock, or one piece.
// Owned and bought pieces (rugs, lamps) take none.
function assemblyOf(piece, pulled) {
  if (piece.owned || piece.type === 'rug' || piece.type === 'lamp') return 0;
  const pieceParts = parts(piece).filter(part => part.m);
  if (!pieceParts.length) return 0;
  const units = new Set(pieceParts.filter(part => part.stock).map(part => part.unit));
  if (!units.size) return MINUTES_PER_PIECE;
  const built = [...units].filter(unit => !pulled.has(`${piece.id}:${unit}`));
  return built.length * MINUTES_PER_UNIT;
}

// Find set pieces in a scene's script without the AI: every set-piece word (the same word list
// the script view underlines) in the stage directions, or spoken in dialogue as a thing ("the
// table's full"), becomes a piece linked to the line and word that first names it, placed by
// simple rules so nothing overlaps. A starting point the designer moves and resizes, not a design.
// No DOM.
import { NATURAL_COLORS, capitalize, pieceWords } from './link.js';
import { directions, namedThings } from './props.js';
import { NEW_PIECE_PAINT, makePiece } from './sample.js';

// Pieces that stand in or against the back wall, across the stage.
const BACK_WALL = new Set(['flat', 'door', 'window', 'arch', 'fireplace']);
// Plants, fences and columns frame the stage at the upstage sides.
const UPSTAGE_SIDES = new Set(['tree', 'bush', 'roses', 'fence', 'column']);
const GAP = 18; // inches between placed pieces
const EDGE = 12; // inches kept clear of the stage's edges

// New pieces for the set-piece words in the scene's script, one per piece type, linked to its
// first mention. Types the scene already has are skipped. stage is [width, depth].
export function findPieces(scene, stage) {
  const have = new Set(scene.pieces.map(piece => piece.type));
  const reading = directions(scene.text);
  const found = [];
  scene.text.forEach((line, index) => {
    for (const hit of namedThings(reading[index], pieceWords)) {
      if (have.has(hit.t)) continue;
      have.add(hit.t);
      const word = line.t.substr(hit.i, hit.w.length);
      found.push(pieceFor(hit.t, word, line.id, hit.spoken));
    }
  });
  place(found, stage);
  return found;
}

// A piece of this type named by word on this line, in natural colors for plants and fences. The
// reason says when the word was spoken, so the designer can check it is really on stage.
function pieceFor(type, word, lineId, spoken) {
  const [main, trim] = NATURAL_COLORS[type] || NEW_PIECE_PAINT;
  const why = spoken ? `Spoken in the script: "${word}".` : `The script says "${word}".`;
  return makePiece(type, capitalize(word), 0, 0, 0, main, trim, 'script', why, {
    line: lineId,
    word,
  });
}

// Back-wall pieces in a row along the back, plants and fences down the upstage sides, a rug at
// center, and the rest in rows across the middle, front rows last.
function place(pieces, [width, depth]) {
  const back = -depth / 2 + EDGE;
  const placeRows = (group, top) =>
    inRows(group, top, width, depth).forEach(([piece, x, z]) => Object.assign(piece, { x, z }));
  placeRows(
    pieces.filter(piece => BACK_WALL.has(piece.type)),
    back,
  );
  placeSides(
    pieces.filter(piece => UPSTAGE_SIDES.has(piece.type)),
    back + 30,
    width,
  );
  for (const rug of pieces.filter(piece => piece.type === 'rug'))
    Object.assign(rug, { x: 0, z: 0 });
  const middle = pieces.filter(
    piece => !BACK_WALL.has(piece.type) && !UPSTAGE_SIDES.has(piece.type) && piece.type !== 'rug',
  );
  const sideWidth = Math.max(0, ...pieces.filter(p => UPSTAGE_SIDES.has(p.type)).map(p => p.w));
  placeRows(middle, back + 60, width - 2 * (sideWidth + GAP));
}

// [piece, x, z] for pieces laid left to right in rows starting at top (the upstage edge of the
// first row), each row centered and no wider than width; a full row starts the next one.
function inRows(pieces, top, width) {
  const rows = [[]];
  let used = 0;
  for (const piece of pieces) {
    if (rows.at(-1).length && used + piece.w > width - 2 * EDGE) {
      rows.push([]);
      used = 0;
    }
    rows.at(-1).push(piece);
    used += piece.w + GAP;
  }
  const placed = [];
  let rowTop = top;
  for (const row of rows) {
    const rowWidth = row.reduce((sum, piece) => sum + piece.w, 0) + GAP * (row.length - 1);
    let left = -rowWidth / 2;
    for (const piece of row) {
      placed.push([piece, left + piece.w / 2, rowTop + piece.d / 2]);
      left += piece.w + GAP;
    }
    rowTop += Math.max(...row.map(piece => piece.d)) + GAP * 2;
  }
  return placed;
}

// Pieces down the two upstage sides, alternating left and right, each side working downstage.
function placeSides(pieces, top, width) {
  const nextTop = { left: top, right: top };
  pieces.forEach((piece, index) => {
    const side = index % 2 ? 'right' : 'left';
    const x = (side === 'left' ? -1 : 1) * (width / 2 - EDGE - piece.w / 2);
    Object.assign(piece, { x, z: nextTop[side] + piece.d / 2 });
    nextTop[side] += piece.d + GAP;
  });
}

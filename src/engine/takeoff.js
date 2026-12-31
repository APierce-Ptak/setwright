// The take-off: from the pieces' parts to what the shop cuts and buys. The cut list, lumber packed
// into stock lengths, plywood nested on 4 x 8 sheets with saw cuts allowed, paint, hardware
// estimates and a total. All arithmetic is here, from parts(); none comes from the AI. No DOM.
import { MATERIALS, needsTechnicalDirector, parts } from './parts.js';
import { pullFromStock } from './stock.js';
import { colorName } from './color-name.js';

// Placeholder prices in dollars, before tax, until the person types a supplier's price (which
// replaces these by item key). The Build tab says they are placeholders; never present them as
// real. Lumber is per foot.
const PLACEHOLDER_PRICES = {
  lumberPerFoot: { '1x2': 0.5, '1x3': 0.75, '1x4': 0.95, '1x6': 1.5, '2x2': 0.6, '2x4': 0.55 },
  sheet: { ply14: 28, ply34: 55 },
  primerGallon: 28,
  paintGallon: 38,
  paintQuart: 18,
  screwsBox: 12,
  glue: 8,
  brace: 35,
  door: 75,
  doorHardware: 30,
  boughtPiece: 60,
};
const STOCK_LENGTHS = [96, 120, 144, 192]; // lumber, inches: 8, 10, 12 and 16 ft
const SAW_CUT = 0.125; // inches lost to each cut
const SQ_FT_PER_GALLON = 350; // one coat
const COATS = 2;
const PRIMER_SQ_FT_PER_GALLON = 300;
const SCREWS_PER_BOX = 100;
const CUTS_PER_GLUE_BOTTLE = 60;
const WALL_LIKE = /flat|door|window|arch$/; // (pattern kept exactly as it was)

// What to build and buy for these scenes. prices: the person's prices by item key. stock: the
// shop's stock list; units that come from it are painted but not built.
// Returns { cuts, items, lay, warn, area, total, fromStock }:
//   cuts: [{ q: how many, n: part name, m: material, size: [length] or [length, width], p: piece
//          name, s: scene title }]
//   items: [{ k: price key, n: what to buy, q: how many, p: price each, c: paint color }]
//   lay: [[material, sheets]], each sheet { c: [[x, y, width, height]] of parts on it }
//   warn: names of pieces a technical director should check; area: painted sq ft; total: dollars
//   fromStock: per stock size, [{ stock, have, needed, used }] (see pullFromStock)
export function takeoff(scenes, prices = {}, stock = []) {
  const { pulled, sizes } = pullFromStock(scenes, stock);
  const found = collectParts(scenes, pulled);
  const lumber = packLumber(found.sticks);
  const plywood = nestPlywood(found.sheets);
  const items = [
    ...lumber,
    ...plywood.items,
    ...paintItems(found.paint, found.area),
    ...hardwareItems(found),
    ...Object.entries(found.bought).map(([name, count]) => ({
      k: 'buy-' + name,
      n: name,
      q: count,
      p: PLACEHOLDER_PRICES.boughtPiece,
    })),
  ];
  for (const item of items) item.p = prices[item.k] ?? item.p;
  return {
    cuts: [...found.cuts.values()],
    items,
    lay: plywood.layouts,
    warn: [...new Set(found.warn)],
    area: found.area,
    total: items.reduce((total, item) => total + item.q * item.p, 0),
    fromStock: sizes,
  };
}

// Every part to cut, grouped for the cut list and by material, with painted area, screws and
// braces. Pieces in stock are skipped, and units pulled from the stock list (a Set of
// 'pieceId:unit') are painted but not cut; rugs and lamps are bought, not built.
function collectParts(scenes, pulled) {
  const found = {
    cuts: new Map(),
    sticks: {},
    sheets: {},
    paint: {},
    area: 0,
    warn: [],
    bought: {},
    screws: 0,
    braces: 0,
    doors: 0,
  };
  const addPaint = (color, squareInches) => {
    found.paint[color] = (found.paint[color] || 0) + squareInches / 144;
    found.area += squareInches / 144;
  };
  for (const scene of scenes)
    for (const piece of scene.pieces) {
      if (piece.owned) continue;
      if (piece.type === 'rug' || piece.type === 'lamp') {
        found.bought[piece.name] = (found.bought[piece.name] || 0) + 1;
        continue;
      }
      if (needsTechnicalDirector(piece)) found.warn.push(piece.name);
      if (WALL_LIKE.test(piece.type)) found.braces += Math.ceil(piece.w / 48);
      if (piece.type === 'door') found.doors++;
      for (const part of parts(piece)) {
        if (!part.m) continue;
        if (pulled.has(`${piece.id}:${part.unit}`)) paintPart(piece, part, addPaint);
        else addCut(found, scene, piece, part, addPaint);
      }
      if (piece.type === 'door') addPaint(piece.c2, 36 * 80 * 2); // the bought door, both faces
    }
  return found;
}

// A part's sizes longest first, and whether it is cut from plywood sheet (else from lumber).
const shapeOf = part => ({
  dims: [part.sx, part.sy, part.sz].sort((a, b) => b - a),
  isSheet: part.m.startsWith('ply'),
});

// One part: into the cut list (identical parts of a piece counted together), the lumber or sheet
// pile and the screw count, and then painted.
function addCut(found, scene, piece, part, addPaint) {
  const { dims, isSheet } = shapeOf(part);
  const size = isSheet ? [dims[0], dims[1]] : [dims[0]];
  const key = [piece.id, scene.title, part.n, part.m, ...size.map(v => v.toFixed(2))].join('|');
  const cut = found.cuts.get(key);
  if (cut) cut.q++;
  else found.cuts.set(key, { q: 1, n: part.n, m: part.m, size, p: piece.name, s: scene.title });
  const pile = isSheet ? found.sheets : found.sticks;
  pile[part.m] ??= [];
  pile[part.m].push({ s: size, n: part.n, p: piece.name });
  // A screw every 8 in around a sheet's edge; four per board.
  found.screws += isSheet ? Math.ceil(((dims[0] + dims[1]) * 2) / 8) : 4;
  paintPart(piece, part, addPaint);
}

// A part's painted area: a board's four long faces, or a sheet's face (split between trim and
// main paint at a wainscot line). Raw wood is not painted.
function paintPart(piece, part, addPaint) {
  if (!part.c) return;
  const { dims, isSheet } = shapeOf(part);
  const color = part.c === 1 ? piece.c1 : part.c === 2 ? piece.c2 : part.c;
  if (!isSheet) return addPaint(color, 2 * dims[0] * (dims[1] + dims[2])); // all four long faces
  const face = dims[0] * dims[1];
  const bottom = part.y - part.sy / 2;
  if (part.split && bottom < part.split) {
    // Trim paint below the split, main paint above.
    const below = Math.min(1, (part.split - bottom) / part.sy);
    addPaint(piece.c2, face * below);
    addPaint(color, face * (1 - below));
  } else addPaint(color, face);
}

// Lumber, packed longest first into the shortest stock length that fits (first fit), allowing a
// saw cut per part. One buying-list line per material and length.
function packLumber(sticks) {
  const items = [];
  for (const material of Object.keys(sticks).sort()) {
    const boards = [];
    for (const stick of sticks[material].sort((a, b) => b.s[0] - a.s[0])) {
      const length = stick.s[0];
      let board = boards.find(b => b.left >= length);
      if (!board) {
        const stock = STOCK_LENGTHS.find(v => v >= length - 0.01);
        board = { L: stock, left: stock, c: [] };
        boards.push(board);
      }
      board.left -= length + SAW_CUT;
      board.c.push(length);
    }
    for (const stock of STOCK_LENGTHS) {
      const count = boards.filter(b => b.L === stock).length;
      if (count)
        items.push({
          k: material + '-' + stock,
          n: `${material} × ${stock / 12} ft`,
          q: count,
          p: (PLACEHOLDER_PRICES.lumberPerFoot[material] * stock) / 12,
        });
    }
  }
  return items;
}

// Plywood parts, largest first, each placed on the sheet space it fits most tightly (turned if
// that fits better), with a saw cut around it; a new 4 x 8 sheet when none fits. The space left
// beside and above each part is split off as new free space.
function nestPlywood(sheets) {
  const items = [];
  const layouts = [];
  for (const material of Object.keys(sheets).sort()) {
    const used = [];
    const byArea = (a, b) => b.s[0] * b.s[1] - a.s[0] * a.s[1];
    for (const part of sheets[material].sort(byArea)) {
      let best = null;
      const tryFits = sheet =>
        sheet.free.forEach((space, index) => {
          for (const [width, height] of [
            [part.s[0], part.s[1]],
            [part.s[1], part.s[0]],
          ])
            if (width <= space[2] + 0.01 && height <= space[3] + 0.01) {
              const slack = Math.min(space[2] - width, space[3] - height);
              if (!best || slack < best.slack) best = { sheet, index, width, height, slack };
            }
        });
      used.forEach(tryFits);
      if (!best) {
        const sheet = { free: [[0, 0, 96, 48]], c: [] };
        used.push(sheet);
        tryFits(sheet);
      }
      placePart(best);
    }
    items.push({
      k: material,
      n: MATERIALS[material] + ', 4 × 8 ft',
      q: used.length,
      p: PLACEHOLDER_PRICES.sheet[material],
    });
    layouts.push([material, used]);
  }
  return { items, layouts };
}

// Put a part in its free space, and split what is left into the larger side strip and the rest.
function placePart({ sheet, index, width, height }) {
  const [x, y, spaceWidth, spaceHeight] = sheet.free.splice(index, 1)[0];
  sheet.c.push([x, y, width, height]);
  const rightWidth = spaceWidth - width - SAW_CUT;
  const aboveHeight = spaceHeight - height - SAW_CUT;
  if (rightWidth > aboveHeight) {
    if (rightWidth > 1) sheet.free.push([x + width + SAW_CUT, y, rightWidth, spaceHeight]);
    if (aboveHeight > 1) sheet.free.push([x, y + height + SAW_CUT, width, aboveHeight]);
  } else {
    if (aboveHeight > 1) sheet.free.push([x, y + height + SAW_CUT, spaceWidth, aboveHeight]);
    if (rightWidth > 1) sheet.free.push([x + width + SAW_CUT, y, rightWidth, height]);
  }
}

// Primer for the whole painted area, and each paint color in gallons and quarts for two coats.
// Three quarts cost about a gallon, so three become a gallon.
function paintItems(paint, area) {
  const items = [];
  if (area)
    items.push({
      k: 'primer',
      n: 'Primer, gallon',
      q: Math.ceil(area / PRIMER_SQ_FT_PER_GALLON),
      p: PLACEHOLDER_PRICES.primerGallon,
    });
  for (const [color, squareFeet] of Object.entries(paint)) {
    if (squareFeet < 0.5) continue;
    let quarts = Math.ceil(((squareFeet * COATS) / SQ_FT_PER_GALLON) * 4);
    let gallons = Math.floor(quarts / 4);
    quarts %= 4;
    if (quarts === 3) {
      gallons++;
      quarts = 0;
    }
    const name = `Paint, ${colorName(color)} (${color})`;
    if (gallons)
      items.push({
        k: 'gal',
        id: color,
        c: color,
        n: name + ', gallon',
        q: gallons,
        p: PLACEHOLDER_PRICES.paintGallon,
      });
    if (quarts)
      items.push({
        k: 'qt',
        c: color,
        n: name + ', quart',
        q: quarts,
        p: PLACEHOLDER_PRICES.paintQuart,
      });
  }
  return items;
}

// Screws, glue, stage braces for walls, and doors with their hardware. These are estimates.
function hardwareItems({ screws, cuts, braces, doors }) {
  const items = [];
  const price = PLACEHOLDER_PRICES;
  if (screws) {
    const boxes = Math.ceil(screws / SCREWS_PER_BOX);
    items.push({ k: 'screws', n: 'Wood screws, box of 100', q: boxes, p: price.screwsBox });
    const bottles = Math.ceil(cuts.size / CUTS_PER_GLUE_BOTTLE);
    items.push({ k: 'glue', n: 'Wood glue, 16 oz', q: bottles, p: price.glue });
  }
  if (braces) items.push({ k: 'brace', n: 'Stage brace and weight', q: braces, p: price.brace });
  if (doors) {
    items.push({ k: 'door', n: 'Hollow-core door, 36 × 80 in', q: doors, p: price.door });
    items.push({ k: 'knob', n: 'Hinges and knob set', q: doors, p: price.doorHardware });
  }
  return items;
}

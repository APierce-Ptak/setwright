// Build sheets: one 11 x 17 sheet per piece a shop must build, drawn from parts() so it always
// matches the cut list and the 3D view. Third-angle projection, as US shops expect: the top view
// above the front view, the right side view to its right. With overall dimensions, the piece's own
// cut list, its paints and script line, and a title block that says it is not engineered. All
// project text is escaped (svgText). No DOM.
import { feetAndInches, formatFraction } from './units.js';
import { parts, materialName, needsTechnicalDirector } from './parts.js';
import { pullFromStock, stockForPiece, stockKey, stockLabel } from './stock.js';
import { takeoff } from './takeoff.js';
import { buildOnce } from './shift.js';
import {
  printablePage,
  sheetFooter,
  sheetSvg,
  svgNumber,
  svgText,
  truncate,
  warningText,
} from './drawing.js';

export const SHEET_SCALES = [
  [3, '3"'],
  [1.5, '1 1/2"'],
  [1, '1"'],
  [0.75, '3/4"'],
  [0.5, '1/2"'],
  [0.375, '3/8"'],
  [0.25, '1/4"'],
  [0.1875, '3/16"'],
  [0.125, '1/8"'],
];
const VIEW = { x: 0.8, y: 1.45, w: 9.6, h: 8.5, gap: 0.9 }; // drawing area for the three views
const PANEL_X = 11; // left edge of the right-hand panel
const CUT_LIST_BOTTOM = 6.6;
const TITLE_BLOCK_Y = 8.6;
const STYLE =
  '.lum{fill:#f3e3c3;stroke:#000;stroke-width:.008}' +
  '.ply{fill:#e4cfa6;stroke:#000;stroke-width:.008}' +
  '.dec{fill:none;stroke:#666;stroke-width:.006;stroke-dasharray:.04 .03}' +
  '.dim{stroke:#000;stroke-width:.006}.tb{fill:none;stroke:#000;stroke-width:.015}';
const LABEL = 'font-weight="700" fill="#555"';

// The boxes a piece is drawn from (cut parts and decoration, not hidden blanks), and their extents:
// { bs: the boxes, lo and hi: the lowest and highest [x, y, z], size: [width, height, depth] }.
export function extent(piece) {
  const boxes = parts(piece).filter(part => !part.hide);
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  for (const box of boxes) {
    const center = [box.x, box.y, box.z];
    const size = [box.sx, box.sy, box.sz];
    for (let axis = 0; axis < 3; axis++) {
      lo[axis] = Math.min(lo[axis], center[axis] - size[axis] / 2);
      hi[axis] = Math.max(hi[axis], center[axis] + size[axis] / 2);
    }
  }
  return { bs: boxes, lo, hi, size: hi.map((v, i) => v - lo[i]) };
}

// The largest standard scale at which the front and side views fit across, and the top and front
// views fit down.
export function sheetScale([width, height, depth]) {
  for (const [k, label] of SHEET_SCALES) {
    const toPaper = inches => (inches / 12) * k;
    const across = toPaper(width) + VIEW.gap + toPaper(depth);
    const down = toPaper(depth) + VIEW.gap + toPaper(height);
    if (across <= VIEW.w && down <= VIEW.h) return { k, label: label + ' = 1\'-0"' };
  }
  const [k, label] = SHEET_SCALES.at(-1);
  return { k, label: label + ' = 1\'-0"' };
}

// Pieces that need a build sheet: not bought, not already in stock, with something to cut.
export const buildable = piece =>
  !piece.owned && piece.type !== 'rug' && piece.type !== 'lamp' && parts(piece).some(p => p.m);

// One piece's build sheet. scene: the scene it is in; context: { name, prices, and pulled: the
// stock units matched across the show (see pullFromStock), if any }.
export function buildSheet(piece, scene, context, page = 1, pages = 1) {
  const shape = extent(piece);
  const [width, height, depth] = shape.size;
  const { k, label } = sheetScale(shape.size);
  const toPaper = inches => (inches / 12) * k;
  // Top-left corners of the views: front, with top above it and right side to its right.
  const frontX = VIEW.x + 0.4;
  const topY = VIEW.y + 0.2;
  const frontY = topY + toPaper(depth) + VIEW.gap;
  const sideX = frontX + toPaper(width) + VIEW.gap;
  const at = { frontX, frontY, topY, sideX, toPaper, ...shape };
  const elements = [
    ...views(at),
    ...dimensions(at, width, height, depth),
    svgText(frontX, frontY + toPaper(height) + 0.6, 0.1, 'FRONT', LABEL),
    svgText(sideX, frontY + toPaper(height) + 0.6, 0.1, 'RIGHT SIDE', LABEL),
    svgText(frontX, topY - 0.08, 0.1, 'TOP', LABEL),
    ...cutList(piece, scene, context),
    ...paints(piece),
    ...scriptLink(piece, scene),
    ...titleBlock(piece, scene, context, `Scale ${label}`, shape.size, page, pages),
    svgText(VIEW.x, 0.75, 0.16, 'BUILD SHEET', 'font-weight="700"'),
    svgText(VIEW.x + 1.65, 0.75, 0.13, truncate(piece.name, 60), 'font-weight="700"'),
  ];
  return sheetSvg(STYLE, elements);
}

// The three views, each part a rectangle: lumber, plywood, or dashed decoration. Far parts are
// drawn first so near ones cover them.
function views({ frontX, frontY, topY, sideX, toPaper, bs: boxes, lo, hi }) {
  const style = box => (!box.m ? 'dec' : box.m.startsWith('ply') ? 'ply' : 'lum');
  const rect = (x, y, w, h, className) =>
    `<rect x="${svgNumber(x)}" y="${svgNumber(y)}" width="${svgNumber(Math.max(w, 0.004))}" ` +
    `height="${svgNumber(Math.max(h, 0.004))}" class="${className}"/>`;
  const fromTop = box => hi[1] - (box.y + box.sy / 2);
  const fromLeft = box => box.x - box.sx / 2 - lo[0];
  const elements = [];
  // Front view: from the audience (+z), x to the right, y up.
  for (const box of [...boxes].sort((a, b) => a.z - b.z))
    elements.push(
      rect(
        frontX + toPaper(fromLeft(box)),
        frontY + toPaper(fromTop(box)),
        toPaper(box.sx),
        toPaper(box.sy),
        style(box),
      ),
    );
  // Right side view: from +x, the front (+z) on the left, next to the front view.
  for (const box of [...boxes].sort((a, b) => a.x - b.x))
    elements.push(
      rect(
        sideX + toPaper(hi[2] - (box.z + box.sz / 2)),
        frontY + toPaper(fromTop(box)),
        toPaper(box.sz),
        toPaper(box.sy),
        style(box),
      ),
    );
  // Top view: from above, the front (+z) at the bottom, next to the front view.
  for (const box of [...boxes].sort((a, b) => a.y - b.y))
    elements.push(
      rect(
        frontX + toPaper(fromLeft(box)),
        topY + toPaper(box.z - box.sz / 2 - lo[2]),
        toPaper(box.sx),
        toPaper(box.sz),
        style(box),
      ),
    );
  return elements;
}

// A dimension line from (x1, y1) to (x2, y2) with end ticks and its measurement; vertical lines
// have their text turned to read upward.
function dimensionLine(x1, y1, x2, y2, text, vertical) {
  const middleX = (x1 + x2) / 2;
  const middleY = (y1 + y2) / 2;
  const line = (ax, ay, bx, by) =>
    `<line x1="${svgNumber(ax)}" y1="${svgNumber(ay)}" ` +
    `x2="${svgNumber(bx)}" y2="${svgNumber(by)}" ` +
    `class="dim"/>`;
  const tick = ([x, y]) =>
    vertical ? line(x - 0.06, y, x + 0.06, y) : line(x, y - 0.06, x, y + 0.06);
  const turned = `rotate(-90 ${svgNumber(middleX - 0.08)} ${svgNumber(middleY)})`;
  const label = vertical
    ? svgText(middleX - 0.08, middleY, 0.11, text, `text-anchor="middle" transform="${turned}"`)
    : svgText(middleX, middleY - 0.06, 0.11, text, 'text-anchor="middle"');
  const ends = [
    [x1, y1],
    [x2, y2],
  ];
  return line(x1, y1, x2, y2) + ends.map(tick).join('') + label;
}

// Overall width and height on the front view, depth on the side view.
function dimensions({ frontX, frontY, sideX, toPaper }, width, height, depth) {
  const below = frontY + toPaper(height) + 0.25;
  return [
    dimensionLine(frontX, below, frontX + toPaper(width), below, feetAndInches(width)),
    dimensionLine(
      frontX - 0.25,
      frontY,
      frontX - 0.25,
      frontY + toPaper(height),
      feetAndInches(height),
      true,
    ),
    dimensionLine(sideX, below, sideX + toPaper(depth), below, feetAndInches(depth)),
  ];
}

// This piece's own cut list, from the same take-off as the build list, without the units it gets
// from the shop's stock. Rows that do not fit point to the build list.
function cutList(piece, scene, context) {
  const stock = context.pulled ? stockForPiece(piece, context.pulled) : [];
  const single = [{ title: scene.title, pieces: [piece] }];
  const cuts = takeoff(single, context.prices || {}, stock).cuts;
  let y = 1.15;
  const elements = [svgText(PANEL_X, y, 0.13, 'CUT LIST', 'font-weight="700"')];
  if (stock.length) {
    const units = stock.map(entry => `${entry.count} × ${stockLabel(stockKey(entry))}`);
    y += 0.2;
    elements.push(svgText(PANEL_X, y, 0.085, `From stock (paint only): ${units.join(', ')}`));
  }
  y += 0.25;
  elements.push(
    svgText(PANEL_X, y, 0.085, 'Qty', 'fill="#555"'),
    svgText(PANEL_X + 0.4, y, 0.085, 'Part', 'fill="#555"'),
    svgText(PANEL_X + 2.1, y, 0.085, 'Material', 'fill="#555"'),
    svgText(16.4, y, 0.085, 'Size', 'text-anchor="end" fill="#555"'),
  );
  const fontSize = cuts.length > 30 ? 0.075 : 0.09;
  const lineHeight = fontSize * 1.5;
  cuts.forEach((cut, i) => {
    const rowY = y + lineHeight * (i + 1);
    if (rowY > CUT_LIST_BOTTOM) return;
    const size = cut.size.map(v => formatFraction(v) + '"').join(' × ');
    elements.push(
      svgText(PANEL_X, rowY, fontSize, String(cut.q)),
      svgText(PANEL_X + 0.4, rowY, fontSize, truncate(cut.n, 22)),
      svgText(PANEL_X + 2.1, rowY, fontSize * 0.95, truncate(materialName(cut.m), 26)),
      svgText(16.4, rowY, fontSize, size, 'text-anchor="end"'),
    );
  });
  if (y + lineHeight * (cuts.length + 1) > CUT_LIST_BOTTOM)
    elements.push(
      svgText(
        PANEL_X,
        6.7,
        0.08,
        `${cuts.length} cuts in all; see the build list for the rest.`,
        'fill="#555"',
      ),
    );
  return elements;
}

// Swatches of the main and trim paint with their codes.
function paints(piece) {
  const y = 7.0;
  const elements = [svgText(PANEL_X, y, 0.11, 'PAINT', 'font-weight="700"')];
  [
    [piece.c1, 'Main'],
    [piece.c2, 'Trim'],
  ].forEach(([color, name], i) => {
    const x = PANEL_X + i * 2.6;
    const fill = /^#[0-9a-f]{6}$/i.test(color) ? color : '#cccccc'; // gray if not a color
    elements.push(
      `<rect x="${svgNumber(x)}" y="${svgNumber(y + 0.1)}" width=".3" height=".2" ` +
        `fill="${fill}" stroke="#000" stroke-width=".008"/>`,
      svgText(x + 0.38, y + 0.25, 0.09, `${name} ${color}`),
    );
  });
  return elements;
}

// The script line the piece comes from, wrapped to at most three lines.
function scriptLink(piece, scene) {
  const y = 7.65;
  const line = scene.text.find(l => l.id === piece.line);
  const heading = line
    ? piece.word
      ? 'In the script, line ' + line.id + ':'
      : 'Suggested from line ' + line.id + ':'
    : 'Not linked to the script.';
  const elements = [svgText(PANEL_X, y, 0.09, heading, 'font-weight="700"')];
  if (!line) return elements;
  let row = '';
  let rows = 0;
  for (const word of line.t.split(' ')) {
    if ((row + ' ' + word).length > 62) {
      elements.push(svgText(PANEL_X, y + 0.17 * ++rows, 0.085, row));
      row = word;
      if (rows >= 3) break;
    } else row = row ? row + ' ' + word : word;
  }
  if (rows < 3 && row) elements.push(svgText(PANEL_X, y + 0.17 * (rows + 1), 0.085, row));
  return elements;
}

// The title block: project, scene, scale and overall size, the not-engineered warning (and the
// technical director check where people use the piece), and the sheet number.
function titleBlock(piece, scene, context, scale, [width, height, depth], page, pages) {
  const y = TITLE_BLOCK_Y;
  const overall =
    `${scale}. Overall ${feetAndInches(width)} wide × ${feetAndInches(height)} high × ` +
    `${feetAndInches(depth)} deep.`;
  const secondWarning = needsTechnicalDirector(piece)
    ? 'been checked. People sit, stand or lean on this: have a technical director check it.'
    : 'been checked. Verify all dimensions before cutting.';
  return [
    `<rect x="${PANEL_X - 0.1}" y="${y}" width="${svgNumber(16.5 - PANEL_X + 0.1)}" ` +
      `height="${svgNumber(10.5 - y)}" class="tb"/>`,
    svgText(PANEL_X, y + 0.3, 0.15, context.name || 'Untitled', 'font-weight="700"'),
    svgText(PANEL_X, y + 0.52, 0.1, truncate(scene.title, 60)),
    svgText(PANEL_X, y + 0.8, 0.1, overall),
    warningText(
      PANEL_X,
      y + 1.1,
      'Not an engineered drawing. Structure, loads and fixings have not',
    ),
    warningText(PANEL_X, y + 1.24, secondWarning),
    ...sheetFooter(PANEL_X, y + 1.7, page, pages),
  ];
}

// Every buildable piece in the project, one sheet each. A piece reused from an earlier scene gets
// no second sheet.
export function sheetsHtml(project) {
  const scenes = buildOnce(project.scenes).scenes;
  // Stock is matched across the whole show, as on the Build tab with all scenes together.
  const { pulled } = pullFromStock(scenes, project.stock);
  const context = { name: project.name, stage: project.stage, prices: project.prices, pulled };
  const toDraw = [];
  for (const scene of scenes)
    for (const piece of scene.pieces) if (buildable(piece)) toDraw.push([piece, scene]);
  const sheets = toDraw.map(([piece, scene], i) =>
    buildSheet(piece, scene, context, i + 1, toDraw.length),
  );
  return printablePage(`${project.name} build sheets`, sheets);
}

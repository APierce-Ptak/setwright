// Scaled ground plans: one 11 x 17 sheet per scene, as SVG measured in inches of paper. Drawn from
// the pieces' footprints, so they always match the 3D view and the cut list. Every text comes from
// the project, which may hold AI or imported text: svgText escapes all of it. No DOM.
import { feetAndInches } from './units.js';
import { footprint } from './geom.js';
import { WALL_TYPES } from './link.js';
import {
  printablePage,
  sheetFooter,
  sheetSvg,
  svgNumber,
  svgPoint,
  svgText,
  truncate,
  warningText,
} from './drawing.js';

export const SHEET = [17, 11]; // tabloid, landscape
// Standard US architectural scales, in inches of paper per foot of stage, largest first.
export const SCALES = [
  [1, '1"'],
  [0.75, '3/4"'],
  [0.5, '1/2"'],
  [0.375, '3/8"'],
  [0.25, '1/4"'],
  [0.1875, '3/16"'],
  [0.125, '1/8"'],
];
// The drawing area, leaving the right side for the key and title block.
const AREA = { x: 0.75, y: 0.95, w: 11.1, h: 8.9 };
const KEY_X = 12.2; // left edge of the key and title block
const KEY_BOTTOM = 7.9;
const TITLE_BLOCK_Y = 8.15;
const STYLE =
  '.g{stroke:#ddd;stroke-width:.006}.st{fill:none;stroke:#000;stroke-width:.025}' +
  '.cl{stroke:#000;stroke-width:.01;stroke-dasharray:.2 .05 .03 .05}\n' +
  '.w{fill:#222;stroke:#000;stroke-width:.012}.pl{fill:#eeeeee;stroke:#000;stroke-width:.012}' +
  '.rg{fill:none;stroke:#777;stroke-width:.008;stroke-dasharray:.06 .04}' +
  '.f{fill:#fff;stroke:#000;stroke-width:.012}\n' +
  '.tag{fill:#fff;stroke:#000;stroke-width:.008}.tb{fill:none;stroke:#000;stroke-width:.015}';

// The largest standard scale at which the stage, plus room for labels and the front of the house,
// fits the drawing area: { k: paper inches per stage foot, label }.
export function pickScale([width, depth]) {
  for (const [k, label] of SCALES)
    if (((width + 36) / 12) * k <= AREA.w && ((depth + 66) / 12) * k <= AREA.h)
      return { k, label: label + ' = 1\'-0"' };
  const [k, label] = SCALES.at(-1);
  return { k, label: label + ' = 1\'-0"' };
}

// One scene's ground plan sheet. context: { stage, name }.
export function planSheet(scene, context, page = 1, pages = 1) {
  const [width, depth] = context.stage;
  const { k, label } = pickScale(context.stage);
  const toPaper = inches => (inches / 12) * k;
  const centerX = AREA.x + AREA.w / 2;
  // The stage is centered, a little high, to leave room for the house in front.
  const centerY = AREA.y + (AREA.h - toPaper(30)) / 2;
  const onPaper = ([x, z]) => [centerX + toPaper(x), centerY + toPaper(z)];
  const plan = { width, depth, toPaper, onPaper, centerX };
  const elements = [
    ...grid(plan),
    ...stageOutline(plan),
    ...pieceShapes(scene, plan),
    ...scaleBar(toPaper),
    ...pieceKey(scene),
    ...titleBlock(scene, context, label, page, pages),
    svgText(AREA.x, 0.75, 0.16, 'GROUND PLAN', 'font-weight="700"'),
    svgText(AREA.x + 1.75, 0.75, 0.11, truncate(scene.title, 80), 'fill="#555"'),
  ];
  return sheetSvg(STYLE, elements);
}

// A 2 ft grid inside the stage, labelled along the front in feet from center (SL and SR are the
// actor's left and right).
function grid({ width, depth, onPaper }) {
  const elements = [];
  for (let x = -Math.floor(width / 48) * 24; x <= width / 2; x += 24) {
    const [paperX, top] = onPaper([x, -depth / 2]);
    const [, bottom] = onPaper([x, depth / 2]);
    const label = x ? `${Math.abs(x / 12)}' ${x < 0 ? 'SR' : 'SL'}` : '0';
    elements.push(
      `<line x1="${svgNumber(paperX)}" y1="${svgNumber(top)}" x2="${svgNumber(paperX)}" ` +
        `y2="${svgNumber(bottom)}" class="g"/>`,
      svgText(paperX, bottom + 0.22, 0.09, label, `text-anchor="middle" fill="#777"`),
    );
  }
  for (let z = -Math.floor(depth / 48) * 24; z <= depth / 2; z += 24) {
    const [left, paperY] = onPaper([-width / 2, z]);
    const [right] = onPaper([width / 2, z]);
    elements.push(
      `<line x1="${svgNumber(left)}" y1="${svgNumber(paperY)}" x2="${svgNumber(right)}" ` +
        `y2="${svgNumber(paperY)}" class="g"/>`,
    );
  }
  return elements;
}

// The stage edge, the centerline, and which way is upstage and where the audience is.
function stageOutline({ width, depth, onPaper, centerX }) {
  const [left, top] = onPaper([-width / 2, -depth / 2]);
  const [right, bottom] = onPaper([width / 2, depth / 2]);
  return [
    `<rect x="${svgNumber(left)}" y="${svgNumber(top)}" width="${svgNumber(right - left)}" ` +
      `height="${svgNumber(bottom - top)}" class="st"/>`,
    `<line x1="${svgNumber(centerX)}" y1="${svgNumber(top - 0.25)}" x2="${svgNumber(centerX)}" ` +
      `y2="${svgNumber(bottom + 0.1)}" class="cl"/>`,
    svgText(centerX, top - 0.3, 0.13, 'CL', 'text-anchor="middle" font-weight="700"'),
    svgText(left, top - 0.12, 0.1, 'UPSTAGE', 'fill="#555"'),
    svgText(left, bottom + 0.45, 0.1, 'STAGE EDGE', 'fill="#555"'),
    svgText(
      centerX,
      bottom + 0.7,
      0.14,
      'AUDIENCE',
      'text-anchor="middle" letter-spacing=".05" fill="#555"',
    ),
  ];
}

const isPlatform = piece => piece.type === 'platform' || piece.type === 'steps';

// Each piece's footprint with its number tag. Platforms and rugs are drawn first and walls last,
// so walls read on top. A platform shows the height of its top.
function pieceShapes(scene, { onPaper }) {
  const layer = piece =>
    isPlatform(piece) ? 0 : piece.type === 'rug' ? 1 : WALL_TYPES.test(piece.type) ? 3 : 2;
  const style = piece =>
    WALL_TYPES.test(piece.type)
      ? 'w'
      : isPlatform(piece)
        ? 'pl'
        : piece.type === 'rug'
          ? 'rg'
          : 'f';
  const numbered = scene.pieces
    .map((piece, i) => ({ piece, number: i + 1 }))
    .sort((a, b) => layer(a.piece) - layer(b.piece));
  const elements = [];
  for (const { piece, number } of numbered) {
    const corners = footprint(piece).map(onPaper);
    elements.push(`<polygon points="${corners.map(svgPoint).join(' ')}" class="${style(piece)}"/>`);
    const [tagX, tagY] = onPaper([piece.x, piece.z]);
    if (isPlatform(piece)) {
      const top = `+${feetAndInches(piece.y + piece.h)}`;
      elements.push(svgText(tagX, tagY + 0.25, 0.09, top, 'text-anchor="middle" fill="#333"'));
    }
    elements.push(
      `<circle cx="${svgNumber(tagX)}" cy="${svgNumber(tagY)}" r=".1" class="tag"/>`,
      svgText(tagX, tagY + 0.035, 0.1, String(number), 'text-anchor="middle" font-weight="700"'),
    );
  }
  return elements;
}

// A scale bar from 0 to 8 ft in alternating 1 ft blocks.
function scaleBar(toPaper) {
  const x = AREA.x;
  const y = AREA.y + AREA.h - 0.05;
  const elements = [];
  for (let foot = 0; foot < 8; foot++)
    elements.push(
      `<rect x="${svgNumber(x + toPaper(foot * 12))}" y="${svgNumber(y - 0.06)}" ` +
        `width="${svgNumber(toPaper(12))}" height=".06" fill="${foot % 2 ? '#fff' : '#000'}" ` +
        `stroke="#000" stroke-width=".008"/>`,
    );
  elements.push(
    svgText(x, y - 0.1, 0.09, '0'),
    svgText(x + toPaper(48), y - 0.1, 0.09, "4'", 'text-anchor="middle"'),
    svgText(x + toPaper(96), y - 0.1, 0.09, "8'", 'text-anchor="middle"'),
  );
  return elements;
}

// The key: each piece's number, name, size and script line. Rows that do not fit point to the
// build list.
function pieceKey(scene) {
  const size = piece => {
    const wall = WALL_TYPES.test(piece.type);
    const second = feetAndInches(wall ? piece.h : piece.d);
    const third = wall ? ' high' : ` × ${feetAndInches(piece.h)}`;
    return `${feetAndInches(piece.w)} × ${second}${third}`;
  };
  const rows = scene.pieces.map((piece, i) => [
    i + 1,
    piece.name,
    size(piece),
    piece.line ? String(piece.line) : '',
  ]);
  const fontSize = rows.length > 34 ? 0.075 : 0.09;
  const lineHeight = fontSize * 1.45;
  const elements = [
    svgText(KEY_X, 1.05, 0.13, 'KEY', 'font-weight="700"'),
    svgText(KEY_X, 1.3, 0.085, 'No.   Piece', 'fill="#555"'),
    svgText(KEY_X + 2.85, 1.3, 0.085, 'Size', 'fill="#555"'),
    svgText(16.4, 1.3, 0.085, 'Line', 'text-anchor="end" fill="#555"'),
  ];
  rows.forEach(([number, name, pieceSize, line], i) => {
    const y = 1.3 + lineHeight * (i + 1.2);
    if (y > KEY_BOTTOM) return;
    elements.push(
      svgText(KEY_X, y, fontSize, `${number}.`),
      svgText(KEY_X + 0.3, y, fontSize, truncate(name, 30)),
      svgText(KEY_X + 2.85, y, fontSize * 0.95, pieceSize),
      svgText(16.4, y, fontSize, line, 'text-anchor="end"'),
    );
  });
  if (1.3 + lineHeight * (rows.length + 1.2) > KEY_BOTTOM)
    elements.push(
      svgText(
        KEY_X,
        7.95,
        0.08,
        `${rows.length} pieces; the rest are in the build list.`,
        'fill="#555"',
      ),
    );
  return elements;
}

// The title block: project, scene, scale, stage size, the not-engineered warning, sheet number.
function titleBlock(scene, context, scaleLabel, page, pages) {
  const [width, depth] = context.stage;
  const y = TITLE_BLOCK_Y;
  const titles = [
    [context.name || 'Untitled', '.17', '700'],
    [scene.title, '.12', '400'],
    ['Ground plan', '.12', '700'],
  ];
  return [
    `<rect x="${KEY_X - 0.1}" y="${y}" width="${svgNumber(16.5 - KEY_X + 0.1)}" ` +
      `height="${svgNumber(10.5 - y)}" class="tb"/>`,
    ...titles.map(([text, size, weight], i) =>
      svgText(KEY_X, y + 0.3 + i * 0.24, size, truncate(text, 44), `font-weight="${weight}"`),
    ),
    svgText(KEY_X, y + 1.15, 0.1, `Scale ${scaleLabel} on 11 × 17`),
    svgText(
      KEY_X,
      y + 1.32,
      0.1,
      `Stage ${feetAndInches(width)} wide × ${feetAndInches(depth)} deep. Dimensions in feet and ` +
        'inches.',
    ),
    warningText(KEY_X, y + 1.55, 'Not an engineered drawing. Structure, loads and fixings'),
    warningText(KEY_X, y + 1.68, 'have not been checked. Verify all dimensions on site.'),
    ...sheetFooter(KEY_X, y + 2.15, page, pages),
  ];
}

// All scenes as one printable HTML page, one sheet per page. The desktop app prints it to PDF.
export function planHtml(project) {
  const context = { stage: project.stage, name: project.name };
  const count = project.scenes.length;
  const sheets = project.scenes.map((scene, i) => planSheet(scene, context, i + 1, count));
  return printablePage(`${project.name} ground plans`, sheets);
}

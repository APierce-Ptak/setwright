// What every piece is built from: its boards and plywood, each a box with a size, position and
// paint. This is the single source of truth: the 3D view, cut list, plans, build sheets and every
// export read parts(piece). Never keep a second copy of a dimension. No DOM.
import { clamp, shadeColor } from './units.js';

// Stock: lumber as [thickness, width] in inches (actual size: a 1x3 is 3/4 x 2 1/2), plywood by
// name. Plywood comes in 4 x 8 ft sheets.
export const MATERIALS = {
  '1x2': [0.75, 1.5],
  '1x3': [0.75, 2.5],
  '1x4': [0.75, 3.5],
  '1x6': [0.75, 5.5],
  '2x2': [1.5, 1.5],
  '2x4': [1.5, 3.5],
  ply14: '1/4" plywood',
  ply34: '3/4" plywood',
};
export const materialName = material =>
  typeof MATERIALS[material] === 'string' ? MATERIALS[material] : material + ' lumber';

// A stock unit's kind and size in inches, to the nearest 1/4 in: 'flat 40x120' (width x height)
// or 'platform 96x48' (width x depth).
export const stockSize = (kind, width, other) =>
  `${kind} ${Math.round(width * 4) / 4}x${Math.round(other * 4) / 4}`;

const SHEET_LONG = 96; // plywood sheet, inches
const SHEET_SHORT = 48;

// The parts of a piece, in its own space: x across, y up from the floor, z toward the audience,
// centered on the piece. Each part is
//   { n: name, m: material (a MATERIALS key, or '' for decoration that is never cut),
//     x, y, z: center, sx, sy, sz: size,
//     c: paint (0 raw wood, 1 the piece's main paint, 2 its trim paint, or a #rrggbb color),
//     and sometimes hide (cut but not drawn), leaf (foliage), glow (lit from inside),
//     split (height where trim paint below changes to main paint above),
//     and for a hard flat or platform deck, which could come from a shop's stock: unit (its
//     number within the piece) and stock (its kind and size, such as 'flat 40x120') }.
export function parts(piece) {
  const partsList = [];
  // The stock unit being added, if any; addPart tags every part with it.
  let currentUnit = null;
  let unitCount = 0;
  const asStockUnit = (stock, addUnit) => {
    currentUnit = { unit: unitCount++, stock };
    addUnit();
    currentUnit = null;
  };
  const { w, h, d } = piece;
  // A darker shade of the main paint, for the back layer of foliage.
  piece = { ...piece, leaf2: shadeColor(piece.c1 || '#446644', 0.7) };

  const addPart = (name, material, x, y, z, sizeX, sizeY, sizeZ, color, extra) =>
    partsList.push({
      n: name,
      m: material,
      x,
      y,
      z,
      sx: sizeX,
      sy: sizeY,
      sz: sizeZ,
      c: color,
      ...currentUnit,
      ...extra,
    });

  // Shown in 3D but never cut: leaves, picture glass, flames and the like.
  const addDecoration = (x, y, z, sizeX, sizeY, sizeZ, color, extra) =>
    addPart('', '', x, y, z, sizeX, sizeY, sizeZ, color, extra);

  // A plywood panel, split into pieces that each fit on a 4 x 8 sheet: the longer of its two large
  // sides in 8 ft lengths, the other in 4 ft widths.
  const addPlywood = (name, material, x, y, z, sizeX, sizeY, sizeZ, color, extra) => {
    const size = [sizeX, sizeY, sizeZ];
    const thin = size.indexOf(Math.min(...size));
    const [a, b] = [0, 1, 2].filter(axis => axis !== thin);
    const long = size[a] >= size[b] ? a : b;
    const short = long === a ? b : a;
    for (let along = 0; along < size[long] - 0.01; along += SHEET_LONG)
      for (let across = 0; across < size[short] - 0.01; across += SHEET_SHORT) {
        const center = [x, y, z];
        const pieceSize = [...size];
        pieceSize[long] = Math.min(SHEET_LONG, size[long] - along);
        pieceSize[short] = Math.min(SHEET_SHORT, size[short] - across);
        center[long] += -size[long] / 2 + along + pieceSize[long] / 2;
        center[short] += -size[short] / 2 + across + pieceSize[short] / 2;
        addPart(name, material, ...center, ...pieceSize, color, extra);
      }
  };

  // A hard flat: a 1x3 frame (rails top and bottom, stiles at the sides, toggles every 4 ft) with a
  // 1/4" plywood face toward the audience.
  const addHardFlat = (left, bottom, width, height, extra) =>
    asStockUnit(stockSize('flat', width, height), () =>
      addHardFlatParts(left, bottom, width, height, extra),
    );
  const addHardFlatParts = (left, bottom, width, height, extra) => {
    const centerX = left + width / 2;
    const frameZ = -0.375;
    addPart('Rail', '1x3', centerX, bottom + 1.25, frameZ, width, 2.5, 0.75, 0);
    addPart('Rail', '1x3', centerX, bottom + height - 1.25, frameZ, width, 2.5, 0.75, 0);
    if (height > 6)
      for (const x of [left + 1.25, left + width - 1.25])
        addPart('Stile', '1x3', x, bottom + height / 2, frameZ, 2.5, height - 5, 0.75, 0);
    const toggles = Math.ceil(height / 48) - 1;
    if (width > 9)
      for (let i = 1; i <= toggles; i++) {
        const y = bottom + (height * i) / (toggles + 1);
        addPart('Toggle', '1x3', centerX, y, frameZ, width - 5, 2.5, 0.75, 0);
      }
    addPlywood('Face', 'ply14', centerX, bottom + height / 2, 0.125, width, height, 0.25, 1, extra);
  };

  // A wall of hard flats, each no wider than 4 ft.
  const addWall = (left, bottom, width, height, extra) => {
    const flats = Math.ceil(width / 48 - 0.001);
    for (let i = 0; i < flats; i++)
      addHardFlat(left + (width * i) / flats, bottom, width / flats, height, extra);
  };

  // Wood paneling to a 36 in chair rail: baseboard, chair rail and battens about every 2 ft, all in
  // trim paint.
  const addWainscot = (left, width) => {
    addPart('Baseboard', '1x6', left + width / 2, 2.75, 0.625, width, 5.5, 0.75, 2);
    addPart('Chair rail', '1x3', left + width / 2, 36, 0.625, width, 2.5, 0.75, 2);
    const spaces = Math.max(1, Math.round(width / 24));
    for (let i = 0; i <= spaces; i++) {
      const x = clamp(left + (width * i) / spaces, left + 0.75, left + width - 0.75);
      addPart('Batten', '1x2', x, 20.125, 0.625, 1.5, 29.25, 0.75, 2);
    }
  };
  const wainscoted = piece.detail === 'wainscot';
  const wainscotSplit = wainscoted ? { split: 36 } : {};

  // A shape cut from one plywood blank (a bush, a tree's canopy): the blank goes on the cut list
  // but is not drawn; what is drawn is a leafy outline of thin slices. bottom 0 is a mound from the
  // floor, above it an oval. seed varies the outline. color 'back' is the darker foliage shade.
  const addCutout = (name, x, bottom, z, blankWidth, blankHeight, color, seed) => {
    const paint = color === 'back' ? piece.leaf2 : color;
    const blankY = bottom + blankHeight / 2;
    addPart(name + ', cut to shape', 'ply14', x, blankY, z, blankWidth, blankHeight, 0.25, paint, {
      hide: 1,
    });
    const SLICES = 26;
    for (let i = 0; i < SLICES; i++) {
      const t = (i + 0.5) / SLICES;
      const outline = bottom
        ? Math.sqrt(1 - (2 * t - 1) ** 2)
        : Math.sqrt(1 - (Math.max(0, t - 0.3) / 0.7) ** 2);
      const ragged = 0.9 + 0.1 * Math.sin(i * 2.3 + seed * 1.7) * Math.cos(i * 0.9 + seed);
      addDecoration(
        x + Math.sin(i * 1.7 + seed * 2) * blankWidth * 0.025,
        bottom + blankHeight * t,
        z,
        Math.max(1, blankWidth * 0.95 * outline * ragged),
        blankHeight / SLICES + 0.02,
        0.25,
        paint,
        { leaf: 1 },
      );
    }
  };

  // How each type of piece is built, from its size w, h, d.
  const RECIPES = {
    flat() {
      addWall(-w / 2, 0, w, h, wainscotSplit);
      if (wainscoted) {
        addWainscot(-w / 2, w);
        addPart('Cornice', '1x4', 0, h - 1.75, 0.625, w, 3.5, 0.75, 2);
      }
    },
    door() {
      const sideWidth = (w - 36) / 2;
      addWall(-w / 2, 0, sideWidth, h, wainscotSplit);
      addWall(18, 0, sideWidth, h, wainscotSplit);
      addWall(-18, 80, 36, h - 80);
      if (wainscoted) {
        addWainscot(-w / 2, sideWidth - 3.5);
        addWainscot(21.5, sideWidth - 3.5);
        addPart('Cornice', '1x4', 0, h - 1.75, 0.625, w, 3.5, 0.75, 2);
      }
      for (const x of [-19.75, 19.75])
        addPart('Door casing', '1x4', x, 40, 0.625, 3.5, 80, 0.75, 2);
      addPart('Door casing', '1x4', 0, 81.75, 0.625, 43, 3.5, 0.75, 2);
      addDecoration(0, 40, -1, 35.6, 79.6, 1.4, 2);
      for (const [y, k] of [
        [22, 28],
        [58, 34],
      ])
        for (const x of [-8, 8]) addDecoration(x, y, -0.2, 11, k, 0.5, 2);
      addDecoration(14, 37, 1, 2, 2, 2, '#b08d4a');
    },
    window() {
      const sideWidth = (w - 36) / 2;
      addWall(-w / 2, 0, sideWidth, h, wainscotSplit);
      addWall(18, 0, sideWidth, h, wainscotSplit);
      addWall(-18, 0, 36, 36, wainscotSplit);
      addWall(-18, 84, 36, h - 84);
      if (wainscoted) {
        addWainscot(-w / 2, w);
        addPart('Cornice', '1x4', 0, h - 1.75, 0.625, w, 3.5, 0.75, 2);
      }
      for (const x of [-19.75, 19.75])
        addPart('Window casing', '1x4', x, 61, 0.625, 3.5, 46, 0.75, 2);
      addPart('Window casing', '1x4', 0, 85.75, 0.625, 43, 3.5, 0.75, 2);
      addPart('Window sill', '1x4', 0, 37.6, 1.75, 43, 0.75, 3.5, 2);
      addPart('Muntin', '1x2', 0, 60, -0.375, 1.5, 48, 0.75, 2);
      for (const y of [52, 68]) addPart('Muntin', '1x2', 0, y, -1.125, 36, 1.5, 0.75, 2);
    },
    platform() {
      const panelsAcross = Math.ceil(w / 96 - 0.001),
        panelsDeep = Math.ceil(d / 48 - 0.001),
        panelWidth = w / panelsAcross,
        panelDepth = d / panelsDeep,
        leg = h - 4.25;
      for (let i = 0; i < panelsAcross; i++)
        for (let j = 0; j < panelsDeep; j++) {
          const x = -w / 2 + panelWidth * (i + 0.5),
            z = -d / 2 + panelDepth * (j + 0.5),
            y = h - 2.5;
          // The deck is a stock unit; legs are cut to each show's height.
          asStockUnit(stockSize('platform', panelWidth, panelDepth), () => {
            addPart('Platform top', 'ply34', x, h - 0.375, z, panelWidth, 0.75, panelDepth, 1);
            for (const s of [-1, 1])
              addPart('Rim', '2x4', x, y, z + s * (panelDepth / 2 - 0.75), panelWidth, 3.5, 1.5, 0);
            const joists = Math.max(1, Math.ceil(panelWidth / 24));
            for (let k = 0; k <= joists; k++)
              addPart(
                'Joist',
                '2x4',
                clamp(
                  x - panelWidth / 2 + (panelWidth * k) / joists,
                  x - panelWidth / 2 + 0.75,
                  x + panelWidth / 2 - 0.75,
                ),
                y,
                z,
                1.5,
                3.5,
                panelDepth - 3,
                0,
              );
          });
          if (leg > 1)
            for (const sx of [-1, 0, 1])
              for (const s of [-1, 1])
                addPart(
                  'Leg',
                  '2x4',
                  x + sx * (panelWidth / 2 - 3.25),
                  leg / 2,
                  z + s * (panelDepth / 2 - 2.25),
                  3.5,
                  leg,
                  1.5,
                  0,
                );
        }
      addPlywood('Facing', 'ply14', 0, (h - 0.75) / 2, d / 2 + 0.125, w, h - 0.75, 0.25, 2);
      for (const s of [-1, 1])
        addPlywood('Facing', 'ply14', s * (w / 2 + 0.125), (h - 0.75) / 2, 0, 0.25, h - 0.75, d, 2);
    },
    steps() {
      const stepCount = Math.max(1, Math.round(h / 7)),
        rise = h / stepCount,
        tread = d / stepCount,
        stringerSides = w > 36 ? [-1, 0, 1] : [-1, 1];
      for (let i = 0; i < stepCount; i++) {
        const z = d / 2 - tread * (i + 0.5),
          y = rise * (i + 1);
        addPlywood('Tread', 'ply34', 0, y - 0.375, z, w, 0.75, tread, 1);
        addPlywood(
          'Riser',
          'ply34',
          0,
          y - 0.75 - (rise - 0.75) / 2,
          z + tread / 2 - 0.375,
          w,
          rise - 0.75,
          0.75,
          2,
        );
        for (const s of stringerSides)
          addPlywood(
            'Step support',
            'ply34',
            s * (w / 2 - 0.375),
            (y - 0.75) / 2,
            z - 0.375,
            0.75,
            y - 0.75,
            tread - 0.75,
            2,
          );
      }
    },
    table() {
      addPlywood('Table top', 'ply34', 0, h - 0.375, 0, w, 0.75, d, 1);
      for (const s of [-1, 1]) {
        addPart('Apron', '1x3', 0, h - 2, s * (d / 2 - 2.4), w - 6, 2.5, 0.75, 1);
        addPart('Apron', '1x3', s * (w / 2 - 2.4), h - 2, 0, 0.75, 2.5, d - 6, 1);
        for (const t of [-1, 1])
          addPart(
            'Leg',
            '2x2',
            s * (w / 2 - 2.25),
            (h - 0.75) / 2,
            t * (d / 2 - 2.25),
            1.5,
            h - 0.75,
            1.5,
            1,
          );
      }
    },
    chair() {
      const seatHeight = 17.5;
      addPart('Seat', 'ply34', 0, seatHeight - 0.375, 0, w, 0.75, d, 2);
      for (const x of [-1, 1]) {
        addPart(
          'Front leg',
          '2x2',
          x * (w / 2 - 1),
          (seatHeight - 0.75) / 2,
          d / 2 - 1,
          1.5,
          seatHeight - 0.75,
          1.5,
          1,
        );
        addPart('Back leg', '2x2', x * (w / 2 - 0.75), h / 2, -d / 2 - 0.75, 1.5, h, 1.5, 1);
        addPart('Stretcher', '1x2', x * (w / 2 - 1), 7, 0, 0.75, 1.5, d - 3, 1);
      }
      addPart('Back rail', '1x4', 0, h - 2, -d / 2 - 0.75, w - 3, 3.5, 0.75, 1);
      addPart('Back rail', '1x3', 0, h - 10, -d / 2 - 0.75, w - 3, 2.5, 0.75, 1);
      for (const x of [-3, 0, 3]) addDecoration(x, h - 20, -d / 2 - 0.75, 1, 19, 0.6, 1);
    },
    bench() {
      const seatHeight = 17;
      addPlywood('Seat', 'ply34', 0, seatHeight - 0.375, 0, w, 0.75, d, 2);
      for (const x of [-1, 1])
        addPart('End panel', 'ply34', x * (w / 2 + 0.375), 12.5, 0, 0.75, 25, d, 1);
      addPart('Front apron', '1x4', 0, seatHeight - 2.5, d / 2 - 0.375, w, 3.5, 0.75, 1);
      addPlywood(
        'Back',
        'ply34',
        0,
        seatHeight + (h - seatHeight) / 2,
        -d / 2 + 0.375,
        w,
        h - seatHeight,
        0.75,
        piece.detail === 'wainscot' ? 2 : 1,
      );
      if (w > 60)
        addPart(
          'Center support',
          'ply34',
          0,
          (seatHeight - 0.75) / 2,
          0,
          0.75,
          seatHeight - 0.75,
          d - 3,
          1,
        );
      if (piece.detail === 'wainscot') {
        const n = Math.round(w / 24);
        for (let i = 0; i < n; i++)
          addDecoration(
            -w / 2 + (w * (i + 0.5)) / n,
            seatHeight + 1.5,
            1,
            w / n - 0.6,
            4,
            d - 3,
            2,
          );
      }
    },
    bookcase() {
      for (const s of [-1, 1])
        addPart('Side', 'ply34', s * (w / 2 - 0.375), h / 2, 0, 0.75, h, d, 1);
      addPlywood('Back', 'ply14', 0, h / 2, -d / 2 + 0.125, w - 1.5, h, 0.25, 1);
      const shelfSpaces = Math.max(2, Math.round(h / 14));
      for (let i = 0; i <= shelfSpaces; i++) {
        const y =
          i === shelfSpaces ? h - 0.375 : (i * (h - 0.75)) / shelfSpaces + (i ? 0 : 3) + 0.375;
        addPart('Shelf', 'ply34', 0, y, 0.125, w - 1.5, 0.75, d - 0.25, 1);
        if (i < shelfSpaces) {
          let x = -w / 2 + 2,
            bookSeed = i * 7 + 3;
          const bookColors = ['#6b2a2a', '#2f4538', '#3a3550', '#7a5a32', '#4b3626', '#8a7a5c'];
          while (x < w / 2 - 6) {
            bookSeed = (bookSeed * 31 + 17) % 97;
            const bookWidth = 1 + (bookSeed % 3) * 0.5;
            if (bookSeed % 11)
              addDecoration(
                x + bookWidth / 2,
                y + 0.4 + (7 + (bookSeed % 4)) / 2,
                -1,
                bookWidth - 0.1,
                7 + (bookSeed % 4),
                6.5,
                bookColors[bookSeed % 6],
              );
            x += bookWidth;
          }
        }
      }
    },
    fireplace() {
      const legWidth = Math.max(8, w * 0.17),
        openingHeight = h - 14;
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - legWidth / 2);
        addPlywood(
          'Surround leg',
          'ply34',
          x,
          openingHeight / 2,
          d / 2 - 0.375,
          legWidth,
          openingHeight,
          0.75,
          1,
        );
        for (const t of [-1, 1])
          addPart(
            'Return',
            'ply34',
            x + t * (legWidth / 2 - 0.375),
            openingHeight / 2,
            -0.375,
            0.75,
            openingHeight,
            d - 0.75,
            1,
          );
        addDecoration(x, openingHeight / 2, d / 2 + 0.3, legWidth - 4, openingHeight - 8, 0.6, 1);
      }
      addPlywood('Lintel', 'ply34', 0, openingHeight + 6, d / 2 - 0.375, w, 12, 0.75, 1);
      for (const s of [-1, 1])
        addPart(
          'Lintel return',
          'ply34',
          s * (w / 2 - 0.375),
          openingHeight + 6,
          -0.375,
          0.75,
          12,
          d - 0.75,
          1,
        );
      addPlywood('Mantel shelf', 'ply34', 0, h - 0.4, 1.5, w + 6, 0.75, d + 3, 1);
      addPart('Mantel mold', '1x3', 0, h - 2.1, d / 2 + 0.4, w + 2, 2.5, 0.75, 1);
      addPlywood(
        'Firebox back',
        'ply14',
        0,
        openingHeight / 2,
        -d / 2 + 0.2,
        w - legWidth * 2,
        openingHeight,
        0.25,
        '#1b1816',
      );
      addDecoration(0, 3, 0, w - legWidth * 2 - 8, 4, 6, '#ff7a2a', { glow: 1 });
      addDecoration(3, 6, 0, 14, 3, 3, '#3a2115');
      addDecoration(-4, 7, -2, 16, 3, 3, '#2c1a12');
    },
    counter() {
      addPlywood('Counter top', 'ply34', 0, h - 0.375, 0, w + 2, 0.75, d + 2, 2);
      addPlywood('Front', 'ply14', 0, (h - 0.75) / 2, d / 2 - 0.125, w, h - 0.75, 0.25, 1);
      for (const s of [-1, 1])
        addPart('End', 'ply14', s * (w / 2 - 0.125), (h - 0.75) / 2, 0, 0.25, h - 0.75, d - 0.5, 1);
      const n = Math.ceil(w / 24);
      for (let i = 0; i <= n; i++)
        for (const z of [d / 2 - 0.625, -d / 2 + 0.625])
          addPart(
            'Stud',
            '1x3',
            clamp(-w / 2 + (w * i) / n, -w / 2 + 1.5, w / 2 - 1.5),
            (h - 0.75) / 2,
            z,
            2.5,
            h - 5.75,
            0.75,
            0,
          );
      for (const y of [1.25, h - 2])
        for (const z of [d / 2 - 0.625, -d / 2 + 0.625])
          addPart('Plate', '1x3', 0, y, z, w - 0.5, 2.5, 0.75, 0);
      addPart('Kick', '1x6', 0, 2.75, d / 2 + 0.375, w, 5.5, 0.75, 2);
      for (let i = 0; i <= n; i++)
        addPart(
          'Batten',
          '1x3',
          clamp(-w / 2 + (w * i) / n, -w / 2 + 1.25, w / 2 - 1.25),
          (h + 4.75) / 2,
          d / 2 + 0.375,
          2.5,
          h - 6.25,
          0.75,
          2,
        );
    },
    column() {
      for (const s of [-1, 1]) {
        addPlywood('Column face', 'ply14', 0, h / 2, s * (d / 2 - 0.125), w, h, 0.25, 1);
        addPlywood('Column side', 'ply14', s * (w / 2 - 0.125), h / 2, 0, 0.25, h, d - 0.5, 1);
        for (const t of [-1, 1])
          addPart('Corner', '2x2', s * (w / 2 - 1), h / 2, t * (d / 2 - 1), 1.5, h, 1.5, 0);
        for (const y of [2.75, h - 2.75]) {
          addPart('Column trim', '1x6', 0, y, s * (d / 2 + 0.375), w + 1.5, 5.5, 0.75, 2);
          addPart('Column trim', '1x6', s * (w / 2 + 0.375), y, 0, 0.75, 5.5, d, 2);
        }
      }
    },
    crate() {
      for (const s of [-1, 1]) {
        addPlywood('Panel', 'ply14', 0, h / 2, s * (d / 2 - 0.125), w, h, 0.25, 1);
        addPlywood('Panel', 'ply14', s * (w / 2 - 0.125), h / 2, 0, 0.25, h, d - 0.5, 1);
        addPlywood('Panel', 'ply14', 0, s > 0 ? h - 0.125 : 0.125, 0, w - 0.5, 0.25, d - 0.5, 1);
        for (const t of [-1, 1])
          addPart('Corner', '2x2', s * (w / 2 - 1), h / 2, t * (d / 2 - 1), 1.5, h - 0.5, 1.5, 0);
        for (const y of [1.25, h - 1.25])
          addPart('Band', '1x3', 0, y, s * (d / 2 + 0.375), w, 2.5, 0.75, 2);
      }
    },
    arch() {
      const o2 = Math.min(w - 24, 60),
        s = (w - o2) / 2,
        oh = Math.min(h - 14, 96);
      addWall(-w / 2, 0, s, h, wainscotSplit);
      addWall(o2 / 2, 0, s, h, wainscotSplit);
      addWall(-o2 / 2, oh, o2, h - oh);
      for (const x of [-1, 1])
        addPart('Arch casing', '1x6', x * (o2 / 2 + 2.75), oh / 2, 0.625, 5.5, oh, 0.75, 2);
      addPart('Arch casing', '1x6', 0, oh + 2.75, 0.625, o2 + 11, 5.5, 0.75, 2);
      for (const x of [-1, 1])
        for (const [k, v] of [
          [0, 14],
          [1, 9],
          [2, 5],
        ])
          addDecoration(x * (o2 / 2 - v / 2), oh - 3 - k * 5, -0.2, v, 5, 0.5, 2);
    },
    piano() {
      for (const x of [-1, 1]) {
        addPlywood('Case side', 'ply34', x * (w / 2 - 0.375), h / 2, -2, 0.75, h, d - 8, 1);
        addPart('Key bed leg', '2x2', x * (w / 2 - 1.5), 12.5, d / 2 - 1.5, 1.5, 25, 1.5, 1);
      }
      addPlywood('Case back', 'ply14', 0, h / 2, -d / 2 + 2.1, w - 1.5, h, 0.25, 1);
      addPlywood('Upper front', 'ply14', 0, (h + 30) / 2, d / 2 - 7, w - 1.5, h - 30.5, 0.25, 1);
      addPlywood('Lower front', 'ply14', 0, 13, d / 2 - 8, w - 1.5, 24, 0.25, 1);
      addPlywood('Lid', 'ply34', 0, h + 0.375, -2, w + 2, 0.75, d - 6, 1);
      addPlywood('Key bed', 'ply34', 0, 25.4, d / 2 - 4.5, w, 0.75, 9, 1);
      addDecoration(0, 26.6, d / 2 - 3.6, w - 6, 1.4, 5.6, '#f3eee0');
      for (let i = 0; i < 36; i++)
        if (![2, 6].includes(i % 7))
          addDecoration(
            -w / 2 + 4.4 + (i * (w - 8)) / 36,
            27.6,
            d / 2 - 5,
            0.7,
            0.7,
            3.4,
            '#15120f',
          );
      addDecoration(0, h * 0.76, d / 2 - 5.6, 20, 9, 0.5, '#efe8d6');
    },
    stove() {
      addPlywood('Stove base', 'ply34', 0, 4, 0, w + 4, 0.75, d + 4, 2);
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          addPart('Foot', '2x2', x * (w / 2 - 1), 1.8, z * (d / 2 - 1), 1.5, 3.6, 1.5, 2);
          addPart(
            'Corner',
            '2x2',
            x * (w / 2 - 1),
            (h + 4.4) / 2,
            z * (d / 2 - 1),
            1.5,
            h - 5.2,
            1.5,
            0,
          );
        }
      for (const k of [-1, 1]) {
        addPlywood('Stove panel', 'ply14', 0, (h + 4) / 2, k * (d / 2 - 0.125), w, h - 5, 0.25, 1);
        addPlywood(
          'Stove side',
          'ply14',
          k * (w / 2 - 0.125),
          (h + 4) / 2,
          0,
          0.25,
          h - 5,
          d - 0.5,
          1,
        );
      }
      addPlywood('Stove top', 'ply34', 0, h - 0.375, 0, w + 3, 0.75, d + 3, 2);
      addDecoration(0, 18, d / 2 + 0.3, w * 0.6, 13, 0.7, '#1b1918');
      addDecoration(0, 17, d / 2 + 0.8, w * 0.42, 6, 0.4, '#ff7a2a', { glow: 1 });
      for (let y = 30; y < h - 6; y += 10) addDecoration(0, y, d / 2 + 0.2, w - 1, 0.6, 0.4, 2);
    },
    armchair() {
      const seatHeight = 15;
      addPart('Seat board', 'ply34', 0, seatHeight, 0, w - 1.5, 0.75, d - 2, 2);
      for (const x of [-1, 1]) {
        addPart('Arm side', 'ply34', x * (w / 2 - 0.375), 12, 0, 0.75, 24, d, 1);
        addPart('Arm top', '1x4', x * (w / 2 - 1.6), 24.4, 0, 3.5, 0.75, d, 1);
        addDecoration(x * (w / 2 - 2.6), 18, 0, 3.6, 11, d - 2, 2);
      }
      addPart(
        'Chair back',
        'ply34',
        0,
        (h + seatHeight) / 2,
        -d / 2 + 0.375,
        w - 1.5,
        h - seatHeight,
        0.75,
        1,
      );
      addPart('Front apron', '1x4', 0, seatHeight - 2.2, d / 2 - 0.4, w - 1.5, 3.5, 0.75, 1);
      addDecoration(0, seatHeight + 2.6, 1, w - 9, 4.4, d - 5, 2);
      addDecoration(0, (h + seatHeight) / 2 + 2, -d / 2 + 2.6, w - 9, h - seatHeight - 5, 3.6, 2);
    },
    rocker() {
      const seatHeight = 17;
      addPart('Seat', 'ply34', 0, seatHeight, 0, w - 2, 0.75, d * 0.55, 2);
      for (const x of [-1, 1]) {
        const postX = x * (w / 2 - 1);
        addPart('Front leg', '2x2', postX, 9.8, d * 0.24, 1.5, 13.6, 1.5, 1);
        addPart('Back post', '2x2', postX, (h + 3) / 2, -d * 0.26, 1.5, h - 3, 1.5, 1);
        addPart('Arm', '1x3', postX, 25, 0, 2.5, 0.75, d * 0.58, 1);
        addPart('Arm post', '2x2', postX, 20.9, d * 0.24, 1.5, 7, 1.5, 1);
        addPart('Rocker runner, cut to shape', 'ply34', postX, 2.5, 0, 0.75, 5, d, 1, { hide: 1 });
        for (let i = 0; i < 11; i++) {
          const t = (i - 5) / 5;
          addDecoration(postX, 1.2 + t * t * 3.4, t * (d / 2 - 1.5), 1.2, 2.2, d / 11 + 0.3, 1);
        }
      }
      for (const [y, k] of [
        [h - 2, '1x4'],
        [h - 12, '1x3'],
        [24, '1x3'],
      ])
        addPart('Back rail', k, 0, y, -d * 0.26, w - 3.5, MATERIALS[k][1], 0.75, 1);
      for (let x = -6; x <= 6; x += 3)
        addDecoration(x, (h + 22) / 2, -d * 0.26, 0.9, h - 26, 0.6, 1);
    },
    throne() {
      const seatHeight = 18;
      addPart('Seat', 'ply34', 0, seatHeight, 0, w - 1.5, 0.75, d, 2);
      for (const x of [-1, 1]) {
        addPart('Side', 'ply34', x * (w / 2 - 0.375), 14, 0, 0.75, 28, d, 1);
        addPart('Arm', '1x4', x * (w / 2 - 1.7), 28.4, 0, 3.5, 0.75, d + 2, 1);
        addPart('Back post', '2x4', x * (w / 2 - 1.75), h / 2, -d / 2 + 0.75, 3.5, h, 1.5, 1);
        addDecoration(x * (w / 2 - 1.75), h + 2.5, -d / 2 + 0.75, 5, 5, 3, 2);
      }
      addPlywood(
        'Throne back',
        'ply34',
        0,
        (h + seatHeight) / 2 - 1,
        -d / 2 + 0.4,
        w - 7,
        h - seatHeight - 2,
        0.75,
        1,
      );
      addPart('Crest', '1x6', 0, h + 0.5, -d / 2 + 1, w, 5.5, 0.75, 2);
      addPart(
        'Front',
        'ply34',
        0,
        (seatHeight - 0.75) / 2,
        d / 2 - 0.4,
        w - 1.5,
        seatHeight - 0.75,
        0.75,
        1,
      );
      addDecoration(0, seatHeight + 2, 1, w - 5, 3.4, d - 4, 2);
      addDecoration(0, seatHeight + 22, -d / 2 + 1.6, w - 12, 30, 1.4, 2);
    },
    stool() {
      addPart('Stool top', 'ply34', 0, h - 0.375, 0, w, 0.75, d, 1);
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          addPart(
            'Leg',
            '2x2',
            x * (w / 2 - 1.6),
            (h - 0.75) / 2,
            z * (d / 2 - 1.6),
            1.5,
            h - 0.75,
            1.5,
            1,
          );
      for (const z of [-1, 1])
        addPart('Stretcher', '1x2', 0, 6, z * (d / 2 - 1.6), w - 4.7, 1.5, 0.75, 1);
    },
    roundtable() {
      const radius = w / 2,
        slices = 22;
      addPlywood('Round top, cut to shape', 'ply34', 0, h - 0.375, 0, w, 0.75, w, 1, { hide: 1 });
      for (let i = 0; i < slices; i++) {
        const x = (((i + 0.5) / slices) * 2 - 1) * radius;
        addDecoration(
          x,
          h - 0.375,
          0,
          w / slices + 0.02,
          0.75,
          2 * Math.sqrt(radius * radius - x * x),
          1,
          {
            leaf: 1,
          },
        );
      }
      for (const k of [-1, 1]) {
        addPart('Pedestal', 'ply34', 0, (h + 1) / 2, k * 3.6, 8, h - 3.5, 0.75, 1);
        addPart('Pedestal side', 'ply34', k * 3.6, (h + 1) / 2, 0, 0.75, h - 3.5, 6.45, 1);
      }
      addPart('Foot', '2x4', 0, 0.75, 0, w * 0.62, 1.5, 3.5, 1);
      addPart('Foot', '2x4', 0, 2.25, 0, 3.5, 1.5, w * 0.62, 1);
    },
    picture() {
      for (const k of [-1, 1]) {
        addPart('Frame rail', '1x2', 0, h / 2 + k * (h / 2 - 0.75), 0, w, 1.5, 0.75, 2);
        addPart('Frame stile', '1x2', k * (w / 2 - 0.75), h / 2, 0, 1.5, h - 3, 0.75, 2);
      }
      addPart('Picture panel', 'ply14', 0, h / 2, -0.2, w - 1, h - 1, 0.25, 1);
      addDecoration(0, h * 0.44, 0.02, w - 9, h * 0.34, 0.2, '#8d8678');
      addDecoration(-w * 0.12, h * 0.56, 0.05, w * 0.26, h * 0.22, 0.25, '#5d584e');
    },
    cabinet() {
      for (const x of [-1, 1])
        addPart('Side', 'ply34', x * (w / 2 - 0.375), h / 2, 0, 0.75, h, d, 1);
      addPlywood('Back', 'ply14', 0, h / 2, -d / 2 + 0.125, w - 1.5, h, 0.25, 2);
      addPart('Cornice', '1x4', 0, h - 1.2, d / 2 + 0.4, w + 2, 3.5, 0.75, 1);
      const shelfHeights = [3.4, h * 0.4, h * 0.58, h * 0.77, h - 0.4];
      shelfHeights.forEach(y => addPart('Shelf', 'ply34', 0, y, 0.125, w - 1.5, 0.75, d - 0.25, 1));
      for (const k of [-1, 1]) {
        addPart(
          'Cupboard door',
          'ply34',
          k * (w / 4 - 0.3),
          h * 0.2 + 1.4,
          d / 2 + 0.375,
          w / 2 - 1,
          h * 0.4 - 4,
          0.75,
          1,
        );
        addDecoration(k * 2.4, h * 0.22, d / 2 + 1.1, 0.9, 0.9, 0.9, '#c9a24a');
      }
      for (const y of shelfHeights.slice(1, 4))
        for (let i = 0; i < 5; i++) {
          const x = ((i - 2) * (w - 8)) / 5;
          addDecoration(
            x,
            y + 0.5 + (i % 2 ? 2 : 3.6),
            i % 2 ? 1 : -3,
            i % 2 ? 3.4 : 6.4,
            i % 2 ? 4 : 7,
            i % 2 ? 3.4 : 0.7,
            i % 2 ? '#dfe7ee' : '#4f74a3',
          );
        }
    },
    roses() {
      for (const q of parts({
        ...piece,
        type: 'bush',
        detail: 'plain',
        c2: shadeColor(piece.c1, 0.72),
      }))
        partsList.push(q.c === 2 ? { ...q, c: shadeColor(piece.c1, 0.72) } : q);
      for (let i = 0; i < Math.round(w / 2.4); i++) {
        const t = ((i * 37) % 100) / 100 - 0.5,
          y = 0.18 + (((i * 53) % 67) / 100) * (1 - Math.abs(t) * 0.7);
        addDecoration(t * w * 0.88, y * h, d / 2 - 2.2 + (i % 3) * 0.4, 2.6, 2.6, 1.6, 2);
      }
    },
    bush() {
      const n = Math.max(3, Math.round(w / 22));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5,
          k = i % 2,
          bw = Math.min(48, (w / n) * 1.75),
          bh = h * (k ? 0.82 : 1) * (1 - Math.abs(t) * 0.45);
        addCutout(
          'Foliage profile',
          (t * (w - bw) * n) / (n - 1 || 1),
          0,
          (k ? 1 : -1) * (d / 2 - 3),
          bw,
          bh,
          k ? 1 : 2,
          i,
        );
      }
      for (const z of [-1, 1])
        addPart('Foot rail', '1x3', 0, 1.25, z * (d / 2 - 3) - 0.7, w * 0.8, 2.5, 0.75, 0);
      for (const x of [-1, 1]) {
        addPart('Spreader', '1x3', x * w * 0.36, 1.25, 0, 0.75, 2.5, Math.max(4, d - 9), 0);
        addPart('Upright', '1x3', x * w * 0.2, h * 0.3 + 2.5, -d / 2 + 2.3, 2.5, h * 0.6, 0.75, 0);
      }
    },
    tree() {
      const t = clamp(w * 0.13, 7, 16),
        th = h * 0.62;
      for (const s of [-1, 1]) {
        addPlywood('Trunk face', 'ply14', 0, th / 2, s * (t / 2 - 0.125), t, th, 0.25, 2);
        addPlywood('Trunk side', 'ply14', s * (t / 2 - 0.125), th / 2, 0, 0.25, th, t - 0.5, 2);
        addPart('Trunk corner', '2x2', s * (t / 2 - 1.05), th / 2, t / 2 - 1.05, 1.5, th, 1.5, 0);
        addPart('Trunk corner', '2x2', s * (t / 2 - 1.05), th / 2, -t / 2 + 1.05, 1.5, th, 1.5, 0);
        addPart('Foot', '2x4', 0, 1.75, s * (t / 2 + 0.8), Math.min(w * 0.6, 48), 3.5, 1.5, 2);
      }
      addPart('Branch', '2x4', 0, h * 0.6, t / 2 + 0.8, w * 0.6, 3.5, 1.5, 2);
      addPart('Branch', '2x4', 0, h * 0.72, -t / 2 - 0.8, w * 0.6, 3.5, 1.5, 2);
      [
        [-0.27, 0.38, 0.36, 1],
        [0.27, 0.42, 0.34, 1],
        [0, 0.56, 0.44, 1],
        [-0.2, 0.55, 0.36, -1],
        [0.22, 0.6, 0.36, -1],
      ].forEach(([x, y, hh, z], i) =>
        addCutout(
          'Leaf profile',
          x * w,
          h * y,
          z * (t / 2 + 2 + i * 1.3),
          Math.min(w * 0.52, 96),
          Math.min(h * hh, 48),
          z > 0 ? 1 : 'back',
          i + 3,
        ),
      );
    },
    fence() {
      const n = Math.max(1, Math.ceil(w / 72));
      for (let i = 0; i <= n; i++)
        addPart(
          'Post',
          '2x4',
          clamp(-w / 2 + (w * i) / n, -w / 2 + 1.75, w / 2 - 1.75),
          h / 2,
          -1.5,
          3.5,
          h,
          1.5,
          1,
        );
      for (const y of [h * 0.22, h * 0.8]) addPart('Rail', '1x3', 0, y, -0.375, w, 2.5, 0.75, 1);
      const m = Math.floor(w / 6);
      for (let i = 0; i < m; i++)
        addPart(
          'Picket',
          '1x4',
          -w / 2 + (w * (i + 0.5)) / m,
          h / 2 + 0.5,
          0.375,
          3.5,
          h - 3,
          0.75,
          1,
        );
      addPart('Foot', '2x4', 0, 0.75, -d / 2, 3.5, 1.5, d - 3, 0);
    },
    bed() {
      addPlywood('Bed deck', 'ply34', 0, 13, 0, w, 0.75, d, 1);
      for (const s of [-1, 1]) {
        addPart('Side rail', '1x6', s * (w / 2 - 0.375), 9.8, 0, 0.75, 5.5, d, 1);
        for (const t of [-1, 1])
          addPart('Leg', '2x4', s * (w / 2 - 2.6), 6.3, t * (d / 2 - 1.5), 3.5, 12.6, 1.5, 1);
      }
      for (let i = 0; i < 4; i++)
        addPart('Slat', '2x4', 0, 10.8, -d / 2 + (d * (i + 0.5)) / 4, w - 1.6, 3.5, 1.5, 0);
      addPlywood('Headboard', 'ply34', 0, h / 2, -d / 2 - 0.375, w, h, 0.75, 1);
      addPlywood('Footboard', 'ply34', 0, 12, d / 2 + 0.375, w, 24, 0.75, 1);
      addDecoration(0, 18, 0, w - 2, 9, d - 2, 2);
      addDecoration(0, 24, -d / 2 + 11, w * 0.8, 4, 15, '#e8e2d4');
    },
    rug() {
      addDecoration(0, 0.15, 0, w, 0.3, d, 2);
      addDecoration(0, 0.3, 0, w - 8, 0.3, d - 8, 1);
      addDecoration(0, 0.45, 0, w - 22, 0.2, d - 22, 2);
      addDecoration(0, 0.55, 0, w - 28, 0.2, d - 28, 1);
    },
    // A shaded lamp, or a candle stand when its name says so: a period piece should not get a
    // lampshade.
    lamp() {
      if (CANDLE_NAMES.test(piece.name)) return addCandleStand();
      addDecoration(0, 0.75, 0, 11, 1.5, 11, 2);
      addDecoration(0, h / 2, 0, 1.2, h, 1.2, 2);
      addDecoration(0, h - 5, 0, Math.min(w, 16), 10, Math.min(w, 16), 1, { glow: 1 });
    },
  };
  // A base, a thin stem, a drip dish, and a candle whose flame is the only part that glows.
  function addCandleStand() {
    addDecoration(0, 0.75, 0, 10, 1.5, 10, 2);
    addDecoration(0, (h - 6.5) / 2, 0, 1.2, h - 9.5, 1.2, 2);
    addDecoration(0, h - 7.625, 0, 6, 0.75, 6, 2);
    addDecoration(0, h - 4.25, 0, 1.5, 6, 1.5, 1);
    addDecoration(0, h - 0.625, 0, 0.75, 1.25, 0.75, 1, { glow: 1 });
  }
  RECIPES[piece.type]();
  return partsList;
}
// Lamp names that mean a candle, drawn without a shade.
const CANDLE_NAMES = /candle|candelabr|sconce|taper/i;

// Every piece type: [label, default size, smallest, largest], each size [width, height, depth] in
// inches. Sizes are kept within these limits, which also keep every part within stock sizes.
export const TYPES = {
  flat: ['Wall flat', [96, 120, 1], [24, 48, 1], [192, 192, 1]],
  door: ['Wall with door', [84, 120, 1], [62, 96, 1], [192, 192, 1]],
  window: ['Wall with window', [84, 120, 1], [62, 96, 1], [192, 192, 1]],
  platform: ['Platform', [96, 12, 96], [24, 6, 24], [288, 60, 192]],
  steps: ['Steps', [48, 14, 24], [18, 5, 8], [120, 60, 108]],
  column: ['Column', [12, 120, 12], [8, 24, 8], [36, 192, 36]],
  counter: ['Counter', [72, 42, 24], [24, 28, 12], [144, 54, 36]],
  fireplace: ['Fireplace', [60, 52, 14], [40, 40, 8], [96, 84, 24]],
  bookcase: ['Bookcase', [36, 84, 12], [18, 30, 8], [48, 96, 20]],
  table: ['Table', [48, 30, 30], [16, 16, 16], [120, 42, 48]],
  chair: ['Chair', [17, 38, 17], [14, 30, 14], [26, 54, 24]],
  bench: ['Bench or settee', [60, 36, 20], [30, 26, 14], [120, 60, 30]],
  bush: ['Bushes', [72, 42, 24], [24, 18, 12], [144, 72, 48]],
  tree: ['Tree', [108, 144, 40], [48, 84, 24], [180, 192, 72]],
  fence: ['Fence', [96, 42, 18], [24, 24, 8], [192, 72, 30]],
  bed: ['Bed', [40, 40, 76], [30, 24, 60], [78, 72, 84]],
  arch: ['Wall with archway', [96, 120, 1], [60, 96, 1], [192, 192, 1]],
  piano: ['Upright piano', [58, 50, 25], [48, 44, 22], [66, 60, 32]],
  stove: ['Stove', [30, 64, 22], [18, 36, 16], [44, 100, 32]],
  armchair: ['Armchair', [31, 37, 31], [24, 30, 24], [40, 48, 40]],
  rocker: ['Rocking chair', [24, 42, 34], [20, 36, 28], [30, 50, 42]],
  throne: ['Throne', [34, 76, 26], [28, 54, 22], [48, 96, 36]],
  stool: ['Stool', [16, 18, 16], [12, 12, 12], [24, 32, 24]],
  roundtable: ['Round table', [40, 30, 40], [20, 18, 20], [48, 42, 48]],
  picture: ['Framed picture', [22, 28, 1], [10, 12, 1], [48, 60, 1]],
  cabinet: ['China cabinet', [38, 78, 16], [24, 48, 10], [48, 96, 24]],
  roses: ['Rose bush', [48, 42, 20], [24, 20, 12], [96, 72, 36]],
  crate: ['Crate or trunk', [30, 18, 18], [10, 8, 8], [96, 96, 48]],
  rug: ['Rug (buy or borrow)', [96, 1, 66], [24, 1, 24], [180, 1, 144]],
  lamp: ['Lamp (buy or borrow)', [14, 60, 14], [8, 18, 8], [20, 78, 20]],
};
// Pieces people sit, stand, lie or climb on. Their build sheets and the build list say to have a
// technical director check them: this tool does not verify strength.
export const CARRIES_PEOPLE = {
  armchair: 1,
  rocker: 1,
  throne: 1,
  stool: 1,
  bed: 1,
  tree: 1,
  platform: 1,
  steps: 1,
  bench: 1,
  chair: 1,
  crate: 1,
  table: 1,
};

const TALL_WALL = 120; // inches: walls taller than this need checking too
// Whether a technical director should check the piece before anyone uses it: people sit, stand or
// lean on it, it is raised off the floor, or it is a tall wall. The Build tab and the build sheets
// both use this one rule, so they always agree.
export const needsTechnicalDirector = piece =>
  !!CARRIES_PEOPLE[piece.type] ||
  piece.y > 0 ||
  (piece.h > TALL_WALL && /flat|door|window|arch$/.test(piece.type));

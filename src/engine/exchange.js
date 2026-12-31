// Files other tools can open, bundled as the production package. Add a format by writing one
// function and adding one entry to PACKAGE_FILES. context = { stage: [width, depth] in inches,
// prices, stock: the shop's stock list, name }. No DOM.
import { csvCell, linearRgb } from './units.js';
import { MATERIALS, materialName } from './parts.js';
import { WALL_TYPES } from './link.js';
import { takeoff } from './takeoff.js';
import { corner, FACES, footprint, solids, vec3 } from './geom.js';
import { planSheet } from './plan.js';
import { sheetsHtml } from './sheets.js';
import { propsCsv } from './props.js';
import { breakdownCsv } from './breakdown.js';
import { tapeOutCsv } from './tape-out.js';
import { ascii, dxf, dxfNumber, dxfPolyline, dxfText } from './dxf.js';
import { zip } from './zip.js';
export function buildCsv(scenes, prices, stock = []) {
  const t = takeoff(scenes, prices, stock),
    rows = [
      ['To buy', 'Quantity', 'Each', 'Total'],
      ...t.items.map(i => [i.n, i.q, i.p.toFixed(2), (i.q * i.p).toFixed(2)]),
      ['Total', '', '', t.total.toFixed(2)],
      [],
      ['Scene', 'Piece', 'Part', 'Material', 'Quantity', 'Length in', 'Width in'],
      ...t.cuts.map(c => [
        c.s,
        c.p,
        c.n,
        materialName(c.m).replace(/"/g, ' in'),
        c.q,
        c.size[0].toFixed(3),
        c.size[1]?.toFixed(3) ?? '',
      ]),
    ];
  return rows.map(r => r.map(csvCell).join(',')).join('\n');
}
// The DXF layer a piece type is drawn on.
export const LAYER = type =>
  WALL_TYPES.test(type) || type === 'column'
    ? 'WALLS'
    : /^(platform|steps)$/.test(type)
      ? 'PLATFORMS'
      : /^(bush|tree|roses|fence)$/.test(type)
        ? 'GREENERY'
        : 'FURNITURE';
// ground-plan.dxf: Ground plan in inches, on layers.
function groundPlanDxf(scene, context) {
  const [width, depth] = context.stage;
  return dxf(
    [
      ['STAGE', 8],
      ['WALLS', 7],
      ['PLATFORMS', 5],
      ['FURNITURE', 30],
      ['GREENERY', 3],
      ['LIGHTS', 2],
      ['LABELS', 1],
    ],
    [
      dxfPolyline('STAGE', [
        [-width / 2, -depth / 2],
        [width / 2, -depth / 2],
        [width / 2, depth / 2],
        [-width / 2, depth / 2],
      ]),
      ...scene.pieces.flatMap(p => [
        dxfPolyline(
          LAYER(p.type),
          footprint(p).map(([x, z]) => [x, -z]),
        ),
        dxfText('LABELS', p.x - p.w / 3, -p.z, 4, p.name),
      ]),
      ...scene.l.flatMap(l => [
        dxfPolyline(
          'LIGHTS',
          [
            [-4, -4],
            [4, -4],
            [4, 4],
            [-4, 4],
          ].map(([x, y]) => [l.x + x, -l.z + y]),
        ),
        dxfText('LABELS', l.x + 7, -l.z, 4, l.n),
      ]),
    ],
  );
}

// plywood-cuts.dxf: Nested 4 x 8 sheets, true size, for a CNC router. Sheets are drawn one
// above the other, 60 in apart, each labelled with its material.
function plywoodCutsDxf(scene, context) {
  const entities = [];
  let sheetTop = 0;
  for (const [material, sheets] of takeoff([scene], context.prices, context.stock).lay)
    sheets.forEach((sheet, i) => {
      entities.push(
        dxfPolyline('SHEET', [
          [0, sheetTop],
          [96, sheetTop],
          [96, sheetTop + 48],
          [0, sheetTop + 48],
        ]),
        dxfText('NOTES', 0, sheetTop + 50, 2.5, MATERIALS[material] + ', sheet ' + (i + 1)),
      );
      for (const [x, y, width, height] of sheet.c)
        entities.push(
          dxfPolyline('CUT', [
            [x, sheetTop + y],
            [x + width, sheetTop + y],
            [x + width, sheetTop + y + height],
            [x, sheetTop + y + height],
          ]),
        );
      sheetTop += 60;
    });
  return dxf(
    [
      ['SHEET', 8],
      ['CUT', 1],
      ['NOTES', 3],
    ],
    entities,
  );
}

const METERS_PER_INCH = 0.0254;
const GL_ARRAY_BUFFER = 34962;
const GL_FLOAT = 5126;

// set-model.glb: Colored 3D model in meters. One mesh per piece, one material per paint, and each
// piece's script line kept in its node's extras, so other tools can see why it is there.
function setModelGlb(stageScene) {
  const groups = facesByPieceAndPaint(stageScene);
  const paints = [...new Set([...groups.values()].map(group => group.col))];
  const json = {
    asset: { version: '2.0', generator: 'Setwright' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
    materials: paints.map(paint => ({
      name: paint,
      pbrMetallicRoughness: {
        baseColorFactor: [...linearRgb(paint), 1],
        metallicFactor: 0,
        roughnessFactor: 0.85,
      },
    })),
  };
  const binary = [];
  let byteLength = 0;
  // Add a list of 3D points as a buffer view and accessor; with bounds for positions.
  const addVectors = (values, withBounds) => {
    const floats = new Float32Array(values);
    json.bufferViews.push({
      buffer: 0,
      byteOffset: byteLength,
      byteLength: floats.byteLength,
      target: GL_ARRAY_BUFFER,
    });
    const accessor = {
      bufferView: json.bufferViews.length - 1,
      componentType: GL_FLOAT,
      count: values.length / 3,
      type: 'VEC3',
    };
    if (withBounds) {
      accessor.min = [0, 1, 2].map(axis => boundOf(floats, axis, Math.min, 1 / 0));
      accessor.max = [0, 1, 2].map(axis => boundOf(floats, axis, Math.max, -1 / 0));
    }
    json.accessors.push(accessor);
    binary.push(new Uint8Array(floats.buffer));
    byteLength += floats.byteLength;
    return json.accessors.length - 1;
  };
  for (const piece of stageScene.pieces) {
    const pieceGroups = [...groups.values()].filter(group => group.p === piece);
    json.meshes.push({
      name: piece.name,
      primitives: pieceGroups.map(group => ({
        attributes: { POSITION: addVectors(group.v, 1), NORMAL: addVectors(group.n) },
        material: paints.indexOf(group.col),
      })),
    });
    json.nodes.push({
      name: piece.name,
      mesh: json.meshes.length - 1,
      extras: {
        type: piece.type,
        scriptLine: scriptLineFor(stageScene, piece)?.t || '',
        scriptWord: piece.word,
      },
    });
    json.scenes[0].nodes.push(json.nodes.length - 1);
  }
  json.buffers.push({ byteLength });
  return packGlb(json, binary, byteLength);
}

// Every box face of the scene in meters, two triangles each, grouped by piece and paint:
// Map(key, { p: piece, col: paint, v: positions, n: normals }).
function facesByPieceAndPaint(stageScene) {
  const groups = new Map();
  for (const box of solids(stageScene)) {
    const key = box.p.id + box.col;
    groups.has(key) || groups.set(key, { p: box.p, col: box.col, v: [], n: [] });
    const group = groups.get(key);
    for (const face of FACES) {
      const corners = face.map(signs => corner(box, signs).map(v => v * METERS_PER_INCH));
      const edgeA = vec3.sub(corners[1], corners[0]);
      const edgeB = vec3.sub(corners[2], corners[0]);
      const normal = vec3.norm(vec3.cross(edgeA, edgeB));
      for (const i of [0, 1, 2, 0, 2, 3]) {
        group.v.push(...corners[i]);
        group.n.push(...normal);
      }
    }
  }
  return groups;
}

// The lowest (or highest, with Math.max) value of one axis in a list of [x, y, z] floats.
function boundOf(floats, axis, pick, start) {
  let bound = start;
  for (let i = axis; i < floats.length; i += 3) bound = pick(bound, floats[i]);
  return bound;
}

// A binary glTF file: a 12-byte header, the JSON chunk padded with spaces to 4 bytes, then the
// binary chunk.
function packGlb(json, binary, byteLength) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const padded = new Uint8Array(Math.ceil(jsonBytes.length / 4) * 4).fill(32);
  padded.set(jsonBytes);
  const out = new Uint8Array(28 + padded.length + byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, out.length, true);
  view.setUint32(12, padded.length, true);
  view.setUint32(16, 0x4e4f534a, true); // "JSON"
  out.set(padded, 20);
  let at = 20 + padded.length;
  view.setUint32(at, byteLength, true);
  view.setUint32(at + 4, 0x004e4942, true); // "BIN"
  at += 8;
  for (const bytes of binary) {
    out.set(bytes, at);
    at += bytes.length;
  }
  return out;
}

// set-model.obj: 3D model in inches, one object per piece.
function setModelObj(scene) {
  let obj = '# Setwright, inches, Y up\nmtllib set-model.mtl\n';
  let vertices = 0;
  let lastPieceId = 0;
  for (const box of solids(scene)) {
    if (box.p.id !== lastPieceId) {
      lastPieceId = box.p.id;
      obj += 'o ' + ascii(box.p.name).replace(/\s+/g, '_') + '_' + box.p.id + '\n';
    }
    obj += 'usemtl c' + box.col.slice(1) + '\n';
    for (const face of FACES) {
      for (const signs of face) obj += 'v ' + corner(box, signs).map(dxfNumber).join(' ') + '\n';
      obj += `f ${vertices + 1} ${vertices + 2} ${vertices + 3} ${vertices + 4}\n`;
      vertices += 4;
    }
  }
  return obj;
}

// set-model.mtl: the OBJ model's paints, one material per color, named c + its hex code.
function setModelMtl(scene) {
  const channels = color =>
    [1, 3, 5].map(i => (parseInt(color.substr(i, 2), 16) / 255).toFixed(4)).join(' ');
  return [...new Set(solids(scene).map(box => box.col))]
    .map(color => `newmtl c${color.slice(1)}\nKd ${channels(color)}\n`)
    .join('\n');
}

// ground-plan.svg: Scaled ground plan on 11 x 17, with a key.
function groundPlanSvg(scene, context) {
  return planSheet(scene, context);
}

// build-sheets.html: A build sheet for each piece: three views, dimensions, cut list.
function buildSheetsHtml(scene, context) {
  return sheetsHtml({
    name: context.name,
    stage: context.stage,
    prices: context.prices,
    stock: context.stock,
    scenes: [scene],
  });
}

// build-list.csv: Materials, prices and cut list.
function buildListCsv(scene, context) {
  return '\ufeff' + buildCsv([scene], context.prices, context.stock);
}

// props-list.csv: Hand props with script lines and who uses them.
function propsListCsv(scene) {
  return '\ufeff' + propsCsv([scene]);
}

// scene-breakdown.csv: the scene's lines, characters, set pieces and props.
function sceneBreakdownCsv(scene) {
  return '\ufeff' + breakdownCsv([scene]);
}

// tape-out.csv: where to tape the set's outline on a rehearsal room floor.
function tapeOutFile(scene, context) {
  return '\ufeff' + tapeOutCsv([scene], context.stage);
}

// script.txt: The scene text with every change made here.
function scriptTxt(scene) {
  return scene.text.map(line => line.t).join('\r\n\r\n');
}

export const PACKAGE_FILES = [
  {
    file: 'ground-plan.dxf',
    who: 'Vectorworks, AutoCAD, SketchUp Pro',
    what: 'Ground plan in inches, on layers',
    make: groundPlanDxf,
  },
  {
    file: 'plywood-cuts.dxf',
    who: 'CNC router software',
    what: 'Nested 4 x 8 sheets, true size',
    make: plywoodCutsDxf,
  },
  {
    file: 'set-model.glb',
    who: 'Blender, Unreal, Unity',
    what: 'Colored 3D model in meters',
    make: setModelGlb,
  },
  {
    file: 'set-model.obj',
    who: 'Rhino, 3ds Max, Vectorworks',
    what: '3D model in inches, one object per piece',
    make: setModelObj,
  },
  {
    file: 'set-model.mtl',
    who: '',
    what: '',
    make: setModelMtl,
  },
  {
    file: 'ground-plan.svg',
    who: 'Print it, or open in Illustrator or Inkscape',
    what: 'Scaled ground plan on 11 x 17, with a key',
    make: groundPlanSvg,
  },
  {
    file: 'build-sheets.html',
    who: 'Print from any browser on 11 x 17',
    what: 'A build sheet for each piece: three views, dimensions, cut list',
    make: buildSheetsHtml,
  },
  {
    file: 'build-list.csv',
    who: 'Excel, Google Sheets',
    what: 'Materials, prices and cut list',
    make: buildListCsv,
  },
  {
    file: 'props-list.csv',
    who: 'Props team, stage management',
    what: 'Hand props with script lines and who uses them',
    make: propsListCsv,
  },
  {
    file: 'scene-breakdown.csv',
    who: 'Stage management',
    what: "The scene's lines, characters, set pieces and props",
    make: sceneBreakdownCsv,
  },
  {
    file: 'tape-out.csv',
    who: 'Stage management, rehearsal room',
    what: "Where to tape each piece's corners on the floor",
    make: tapeOutFile,
  },
  {
    file: 'script.txt',
    who: 'Anyone',
    what: 'The scene text with every change made here',
    make: scriptTxt,
  },
];
export const scriptLineFor = (scene, piece) => scene.text.find(line => line.id === piece.line);

// The production package: every file above for one scene, in one zip.
export const productionPackage = (scene, context) =>
  zip(PACKAGE_FILES.map(entry => [entry.file, entry.make(scene, context)]));

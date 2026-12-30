// Files other tools can open. Add a format by adding one entry to IO.
// ctx = {stage:[widthIn,depthIn], prices:{}, name}
import { DEGREE, linearRgb } from './units.js';
import { MATERIALS, materialName, parts } from './parts.js';
import { WALL_TYPES } from './link.js';
import { takeoff } from './takeoff.js';
import { footprint } from './geom.js';
import { planSheet } from './plan.js';
import { sheetsHtml } from './sheets.js';
import { propsCsv } from './props.js';
export const vec3 = {
  sub: (a, b) => a.map((v, i) => v - b[i]),
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  norm: a => {
    const l = Math.hypot(...a) || 1;
    return a.map(v => v / l);
  },
};
export function buildCsv(scs, prices) {
  const t = takeoff(scs, prices),
    q = v =>
      '"' +
      String(v)
        .replace(/"/g, '""')
        .replace(/^[=+@-]/, "'$&") +
      '"',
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
  return rows.map(r => r.map(q).join(',')).join('\n');
}
// ---------- exchange with other tools: each format is one entry, so adding one touches nothing
// else ----------
export const LAYER = t =>
  WALL_TYPES.test(t) || t === 'column'
    ? 'WALLS'
    : /^(platform|steps)$/.test(t)
      ? 'PLATFORMS'
      : /^(bush|tree|roses|fence)$/.test(t)
        ? 'GREENERY'
        : 'FURNITURE';
export const solids = s =>
  s.pieces.flatMap(p => {
    const a = p.rot * DEGREE,
      c = Math.cos(a),
      n = Math.sin(a);
    return parts(p)
      .filter(q => !q.hide)
      .map(q => ({
        p,
        col: q.c === 0 ? '#cda878' : q.c === 1 ? p.c1 : q.c === 2 ? p.c2 : q.c,
        c: [p.x + c * q.x + n * q.z, p.y + q.y, p.z - n * q.x + c * q.z],
        s: [q.sx, q.sy, q.sz],
        cos: c,
        sin: n,
      }));
  });
export const FACES = [
  [
    [1, 1, 1],
    [1, -1, 1],
    [1, -1, -1],
    [1, 1, -1],
  ],
  [
    [-1, 1, -1],
    [-1, -1, -1],
    [-1, -1, 1],
    [-1, 1, 1],
  ],
  [
    [-1, 1, -1],
    [-1, 1, 1],
    [1, 1, 1],
    [1, 1, -1],
  ],
  [
    [-1, -1, 1],
    [-1, -1, -1],
    [1, -1, -1],
    [1, -1, 1],
  ],
  [
    [-1, 1, 1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
  ],
  [
    [1, 1, -1],
    [1, -1, -1],
    [-1, -1, -1],
    [-1, 1, -1],
  ],
];
export const corner = (b, k) => {
  const x = (k[0] * b.s[0]) / 2,
    y = (k[1] * b.s[1]) / 2,
    z = (k[2] * b.s[2]) / 2;
  return [b.c[0] + b.cos * x + b.sin * z, b.c[1] + y, b.c[2] - b.sin * x + b.cos * z];
};
export const dxf = (layers, ents) =>
  [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1009',
    '9',
    '$INSUNITS',
    '70',
    '1',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    String(layers.length),
    ...layers.flatMap(([n, c]) => [
      '0',
      'LAYER',
      '2',
      n,
      '70',
      '0',
      '62',
      String(c),
      '6',
      'CONTINUOUS',
    ]),
    '0',
    'ENDTAB',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    ...ents.flat(),
    '0',
    'ENDSEC',
    '0',
    'EOF',
    '',
  ].join('\r\n');
export const dxfNumber = v => (+v).toFixed(4),
  ascii = t =>
    String(t)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[^\x20-\x7e]/g, '-');
export const dxfPolyline = (l, pts) => [
  '0',
  'POLYLINE',
  '8',
  l,
  '66',
  '1',
  '70',
  '1',
  '10',
  '0.0',
  '20',
  '0.0',
  '30',
  '0.0',
  ...pts.flatMap(([x, y]) => [
    '0',
    'VERTEX',
    '8',
    l,
    '10',
    dxfNumber(x),
    '20',
    dxfNumber(y),
    '30',
    '0.0',
  ]),
  '0',
  'SEQEND',
  '8',
  l,
];
export const dxfText = (l, x, y, h, t) => [
  '0',
  'TEXT',
  '8',
  l,
  '10',
  dxfNumber(x),
  '20',
  dxfNumber(y),
  '30',
  '0.0',
  '40',
  dxfNumber(h),
  '1',
  ascii(t),
];
export const PACKAGE_FILES = [
  {
    file: 'ground-plan.dxf',
    who: 'Vectorworks, AutoCAD, SketchUp Pro',
    what: 'Ground plan in inches, on layers',
    make(s, ctx) {
      const [W, H] = ctx.stage;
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
            [-W / 2, -H / 2],
            [W / 2, -H / 2],
            [W / 2, H / 2],
            [-W / 2, H / 2],
          ]),
          ...s.pieces.flatMap(p => [
            dxfPolyline(
              LAYER(p.type),
              footprint(p).map(([x, z]) => [x, -z]),
            ),
            dxfText('LABELS', p.x - p.w / 3, -p.z, 4, p.name),
          ]),
          ...s.l.flatMap(l => [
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
    },
  },
  {
    file: 'plywood-cuts.dxf',
    who: 'CNC router software',
    what: 'Nested 4 x 8 sheets, true size',
    make(s, ctx) {
      const e = [];
      let oy = 0;
      for (const [m, b] of takeoff([s], ctx.prices).lay)
        b.forEach((B, i) => {
          e.push(
            dxfPolyline('SHEET', [
              [0, oy],
              [96, oy],
              [96, oy + 48],
              [0, oy + 48],
            ]),
            dxfText('NOTES', 0, oy + 50, 2.5, MATERIALS[m] + ', sheet ' + (i + 1)),
          );
          for (const [x, y, a, c] of B.c)
            e.push(
              dxfPolyline('CUT', [
                [x, oy + y],
                [x + a, oy + y],
                [x + a, oy + y + c],
                [x, oy + y + c],
              ]),
            );
          oy += 60;
        });
      return dxf(
        [
          ['SHEET', 8],
          ['CUT', 1],
          ['NOTES', 3],
        ],
        e,
      );
    },
  },
  {
    file: 'set-model.glb',
    who: 'Blender, Unreal, Unity',
    what: 'Colored 3D model in meters',
    make(s, ctx) {
      const by = new Map();
      for (const b of solids(s)) {
        const k = b.p.id + b.col;
        by.has(k) || by.set(k, { p: b.p, col: b.col, v: [], n: [] });
        const g = by.get(k);
        for (const F of FACES) {
          const q = F.map(f => corner(b, f).map(v => v * 0.0254)),
            u = vec3.sub(q[1], q[0]),
            w = vec3.sub(q[2], q[0]),
            N = vec3.norm(vec3.cross(u, w));
          for (const i of [0, 1, 2, 0, 2, 3]) {
            g.v.push(...q[i]);
            g.n.push(...N);
          }
        }
      }
      const cols = [...new Set([...by.values()].map(g => g.col))],
        j = {
          asset: { version: '2.0', generator: 'Set builder' },
          scene: 0,
          scenes: [{ nodes: [] }],
          nodes: [],
          meshes: [],
          accessors: [],
          bufferViews: [],
          buffers: [],
          materials: cols.map(c => ({
            name: c,
            pbrMetallicRoughness: {
              baseColorFactor: [...linearRgb(c), 1],
              metallicFactor: 0,
              roughnessFactor: 0.85,
            },
          })),
        },
        bufs = [];
      let off = 0;
      const put = (a, mm) => {
        const f = new Float32Array(a);
        j.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: f.byteLength, target: 34962 });
        const ac = {
          bufferView: j.bufferViews.length - 1,
          componentType: 5126,
          count: a.length / 3,
          type: 'VEC3',
        };
        if (mm) {
          ac.min = [0, 1, 2].map(i => {
            let m = 1 / 0;
            for (let k = i; k < f.length; k += 3) m = Math.min(m, f[k]);
            return m;
          });
          ac.max = [0, 1, 2].map(i => {
            let m = -1 / 0;
            for (let k = i; k < f.length; k += 3) m = Math.max(m, f[k]);
            return m;
          });
        }
        j.accessors.push(ac);
        bufs.push(new Uint8Array(f.buffer));
        off += f.byteLength;
        return j.accessors.length - 1;
      };
      for (const p of s.pieces) {
        const gs = [...by.values()].filter(g => g.p === p);
        j.meshes.push({
          name: p.name,
          primitives: gs.map(g => ({
            attributes: { POSITION: put(g.v, 1), NORMAL: put(g.n) },
            material: cols.indexOf(g.col),
          })),
        });
        j.nodes.push({
          name: p.name,
          mesh: j.meshes.length - 1,
          extras: { type: p.type, scriptLine: scriptLineFor(s, p)?.t || '', scriptWord: p.word },
        });
        j.scenes[0].nodes.push(j.nodes.length - 1);
      }
      j.buffers.push({ byteLength: off });
      let js = new TextEncoder().encode(JSON.stringify(j));
      const pad = new Uint8Array(Math.ceil(js.length / 4) * 4).fill(32);
      pad.set(js);
      const out = new Uint8Array(28 + pad.length + off),
        d = new DataView(out.buffer);
      d.setUint32(0, 0x46546c67, true);
      d.setUint32(4, 2, true);
      d.setUint32(8, out.length, true);
      d.setUint32(12, pad.length, true);
      d.setUint32(16, 0x4e4f534a, true);
      out.set(pad, 20);
      let o = 20 + pad.length;
      d.setUint32(o, off, true);
      d.setUint32(o + 4, 0x004e4942, true);
      o += 8;
      for (const b of bufs) {
        out.set(b, o);
        o += b.length;
      }
      return out;
    },
  },
  {
    file: 'set-model.obj',
    who: 'Rhino, 3ds Max, Vectorworks',
    what: '3D model in inches, one object per piece',
    make(s, ctx) {
      let o = '# Set builder, inches, Y up\nmtllib set-model.mtl\n',
        n = 0,
        last = 0;
      for (const b of solids(s)) {
        if (b.p.id !== last) {
          last = b.p.id;
          o += 'o ' + ascii(b.p.name).replace(/\s+/g, '_') + '_' + b.p.id + '\n';
        }
        o += 'usemtl c' + b.col.slice(1) + '\n';
        for (const F of FACES) {
          for (const k of F) o += 'v ' + corner(b, k).map(dxfNumber).join(' ') + '\n';
          o += `f ${n + 1} ${n + 2} ${n + 3} ${n + 4}\n`;
          n += 4;
        }
      }
      return o;
    },
  },
  {
    file: 'set-model.mtl',
    who: '',
    what: '',
    make: (s, ctx) =>
      [...new Set(solids(s).map(b => b.col))]
        .map(
          c =>
            `newmtl c${c.slice(1)}\nKd ${[1, 3, 5].map(i => (parseInt(c.substr(i, 2), 16) / 255).toFixed(4)).join(' ')}\n`,
        )
        .join('\n'),
  },
  {
    file: 'ground-plan.svg',
    who: 'Print it, or open in Illustrator or Inkscape',
    what: 'Scaled ground plan on 11 x 17, with a key',
    make: (s, ctx) => planSheet(s, ctx),
  },
  {
    file: 'build-sheets.html',
    who: 'Print from any browser on 11 x 17',
    what: 'A build sheet for each piece: three views, dimensions, cut list',
    make: (s, ctx) =>
      sheetsHtml({ name: ctx.name, stage: ctx.stage, prices: ctx.prices, scenes: [s] }),
  },
  {
    file: 'build-list.csv',
    who: 'Excel, Google Sheets',
    what: 'Materials, prices and cut list',
    make: (s, ctx) => '\ufeff' + buildCsv([s], ctx.prices),
  },
  {
    file: 'props-list.csv',
    who: 'Props team, stage management',
    what: 'Hand props with script lines and who uses them',
    make: (s, ctx) => '\ufeff' + propsCsv([s]),
  },
  {
    file: 'script.txt',
    who: 'Anyone',
    what: 'The scene text with every change made here',
    make: (s, ctx) => s.text.map(l => l.t).join('\r\n\r\n'),
  },
];
export const scriptLineFor = (s, p) => s.text.find(l => l.id === p.line);
export const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  }),
  crc = b => {
    let c = ~0;
    for (const x of b) c = CRC_TABLE[(c ^ x) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  };
export function zip(fs) {
  const E = new TextEncoder(),
    parts = [],
    dir = [];
  let off = 0;
  for (const [name, data] of fs) {
    const n = E.encode(name),
      b = typeof data === 'string' ? E.encode(data) : data,
      h = new Uint8Array(30 + n.length),
      d = new DataView(h.buffer),
      c = crc(b);
    d.setUint32(0, 0x04034b50, true);
    d.setUint16(4, 20, true);
    d.setUint16(6, 0x800, true);
    d.setUint16(12, 0x5b9d, true);
    d.setUint32(14, c, true);
    d.setUint32(18, b.length, true);
    d.setUint32(22, b.length, true);
    d.setUint16(26, n.length, true);
    h.set(n, 30);
    const q = new Uint8Array(46 + n.length),
      e = new DataView(q.buffer);
    e.setUint32(0, 0x02014b50, true);
    e.setUint16(4, 20, true);
    e.setUint16(6, 20, true);
    e.setUint16(8, 0x800, true);
    e.setUint16(14, 0x5b9d, true);
    e.setUint32(16, c, true);
    e.setUint32(20, b.length, true);
    e.setUint32(24, b.length, true);
    e.setUint16(28, n.length, true);
    e.setUint32(42, off, true);
    q.set(n, 46);
    parts.push(h, b);
    dir.push(q);
    off += h.length + b.length;
  }
  const z = dir.reduce((t, q) => t + q.length, 0),
    end = new Uint8Array(22),
    d = new DataView(end.buffer);
  d.setUint32(0, 0x06054b50, true);
  d.setUint16(8, fs.length, true);
  d.setUint16(10, fs.length, true);
  d.setUint32(12, z, true);
  d.setUint32(16, off, true);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}
export const productionPackage = (s, ctx) => zip(PACKAGE_FILES.map(x => [x.file, x.make(s, ctx)]));
// Script files in: see script.js (no DOM). Re-exported here for older imports.
export { scriptText } from './script.js';

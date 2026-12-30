// Scaled ground plans: one 11 x 17 sheet per scene, as SVG measured in inches.
// Drawn from parts' footprints, so they always match the 3D view and the cut list.
// Every text comes from the project, which may hold AI or imported text: all of it is escaped.
import { esc, feetAndInches } from './units.js';
import { footprint } from './geom.js';
import { WALL_TYPES } from './link.js';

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
// the drawing area, leaving the right side for the key and title block
const AREA = { x: 0.75, y: 0.95, w: 11.1, h: 8.9 };

// The largest standard scale at which the stage, plus room for labels and the front of the house,
// fits the drawing area.
export function pickScale([W, D]) {
  for (const [k, label] of SCALES)
    if (((W + 36) / 12) * k <= AREA.w && ((D + 66) / 12) * k <= AREA.h)
      return { k, label: label + ' = 1\'-0"' };
  const [k, label] = SCALES.at(-1);
  return { k, label: label + ' = 1\'-0"' };
}

const n2 = v => (+v).toFixed(3),
  pt = ([x, y]) => n2(x) + ',' + n2(y);
const txt = (x, y, size, t, o = '') =>
  `<text x="${n2(x)}" y="${n2(y)}" font-size="${size}" ${o}>${esc(t)}</text>`;

export function planSheet(s, ctx, page = 1, pages = 1) {
  const [W, D] = ctx.stage,
    { k, label } = pickScale(ctx.stage),
    u = v => (v / 12) * k;
  const cx = AREA.x + AREA.w / 2,
    cy = AREA.y + (AREA.h - u(30)) / 2; // stage centered, a little high to leave room for the house
  const P = ([x, z]) => [cx + u(x), cy + u(z)],
    L = [];
  // 2 ft grid inside the stage, labelled along the front in feet from center
  for (let x = -Math.floor(W / 48) * 24; x <= W / 2; x += 24) {
    const [a, b] = P([x, -D / 2]),
      [, c] = P([x, D / 2]);
    L.push(
      `<line x1="${n2(a)}" y1="${n2(b)}" x2="${n2(a)}" y2="${n2(c)}" class="g"/>`,
      txt(
        a,
        c + 0.22,
        0.09,
        x ? `${Math.abs(x / 12)}' ${x < 0 ? 'SR' : 'SL'}` : '0',
        `text-anchor="middle" fill="#777"`,
      ),
    );
  }
  for (let z = -Math.floor(D / 48) * 24; z <= D / 2; z += 24) {
    const [a, b] = P([-W / 2, z]),
      [c] = P([W / 2, z]);
    L.push(`<line x1="${n2(a)}" y1="${n2(b)}" x2="${n2(c)}" y2="${n2(b)}" class="g"/>`);
  }
  // stage outline, centerline, labels
  const [x0, y0] = P([-W / 2, -D / 2]),
    [x1, y1] = P([W / 2, D / 2]);
  L.push(
    `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(x1 - x0)}" height="${n2(y1 - y0)}" class="st"/>`,
  );
  L.push(
    `<line x1="${n2(cx)}" y1="${n2(y0 - 0.25)}" x2="${n2(cx)}" y2="${n2(y1 + 0.1)}" class="cl"/>`,
    txt(cx, y0 - 0.3, 0.13, 'CL', 'text-anchor="middle" font-weight="700"'),
  );
  L.push(
    txt(x0, y0 - 0.12, 0.1, 'UPSTAGE', 'fill="#555"'),
    txt(x0, y1 + 0.45, 0.1, 'STAGE EDGE', 'fill="#555"'),
    txt(cx, y1 + 0.7, 0.14, 'AUDIENCE', 'text-anchor="middle" letter-spacing=".05" fill="#555"'),
  );
  // pieces: platforms and rugs first, walls last so they read on top
  const order = p =>
    p.type === 'platform' || p.type === 'steps'
      ? 0
      : p.type === 'rug'
        ? 1
        : WALL_TYPES.test(p.type)
          ? 3
          : 2;
  const list = s.pieces.map((p, i) => ({ p, n: i + 1 })).sort((a, b) => order(a.p) - order(b.p));
  for (const { p, n } of list) {
    const f = footprint(p).map(P),
      cls = WALL_TYPES.test(p.type)
        ? 'w'
        : p.type === 'platform' || p.type === 'steps'
          ? 'pl'
          : p.type === 'rug'
            ? 'rg'
            : 'f';
    L.push(`<polygon points="${f.map(pt).join(' ')}" class="${cls}"/>`);
    const [tx, ty] = P([p.x, p.z]);
    if (p.type === 'platform' || p.type === 'steps')
      L.push(
        txt(
          tx,
          ty + 0.25,
          0.09,
          `+${feetAndInches(p.y + p.h)}`,
          'text-anchor="middle" fill="#333"',
        ),
      );
    L.push(
      `<circle cx="${n2(tx)}" cy="${n2(ty)}" r=".1" class="tag"/>`,
      txt(tx, ty + 0.035, 0.1, String(n), 'text-anchor="middle" font-weight="700"'),
    );
  }
  // scale bar: 0 to 8 ft
  const sbx = AREA.x,
    sby = AREA.y + AREA.h - 0.05;
  for (let i = 0; i < 8; i++)
    L.push(
      `<rect x="${n2(sbx + u(i * 12))}" y="${n2(sby - 0.06)}" width="${n2(u(12))}" height=".06" fill="${i % 2 ? '#fff' : '#000'}" stroke="#000" stroke-width=".008"/>`,
    );
  L.push(
    txt(sbx, sby - 0.1, 0.09, '0'),
    txt(sbx + u(48), sby - 0.1, 0.09, "4'", 'text-anchor="middle"'),
    txt(sbx + u(96), sby - 0.1, 0.09, "8'", 'text-anchor="middle"'),
  );
  // key: one row per piece
  const kx = 12.2,
    rows = s.pieces.map((p, i) => [
      i + 1,
      p.name,
      `${feetAndInches(p.w)} × ${feetAndInches(WALL_TYPES.test(p.type) ? p.h : p.d)}${WALL_TYPES.test(p.type) ? ' high' : ` × ${feetAndInches(p.h)}`}`,
      p.line ? String(p.line) : '',
    ]);
  const fs = rows.length > 34 ? 0.075 : 0.09,
    lh = fs * 1.45;
  L.push(
    txt(kx, 1.05, 0.13, 'KEY', 'font-weight="700"'),
    txt(kx, 1.3, 0.085, 'No.   Piece', 'fill="#555"'),
    txt(kx + 2.85, 1.3, 0.085, 'Size', 'fill="#555"'),
    txt(16.4, 1.3, 0.085, 'Line', 'text-anchor="end" fill="#555"'),
  );
  rows.forEach(([n, name, size, line], i) => {
    const y = 1.3 + lh * (i + 1.2);
    if (y > 7.9) return;
    L.push(
      txt(kx, y, fs, `${n}.`),
      txt(kx + 0.3, y, fs, name.length > 30 ? name.slice(0, 29) + '…' : name),
      txt(kx + 2.85, y, fs * 0.95, size),
      txt(16.4, y, fs, line, 'text-anchor="end"'),
    );
  });
  if (1.3 + lh * (rows.length + 1.2) > 7.9)
    L.push(
      txt(kx, 7.95, 0.08, `${rows.length} pieces; the rest are in the build list.`, 'fill="#555"'),
    );
  // title block
  const ty = 8.15,
    title = [
      [ctx.name || 'Untitled', '.17', '700'],
      [s.title, '.12', '400'],
      ['Ground plan', '.12', '700'],
    ];
  L.push(
    `<rect x="${kx - 0.1}" y="${ty}" width="${n2(16.5 - kx + 0.1)}" height="${n2(10.5 - ty)}" class="tb"/>`,
  );
  title.forEach(([t, size, w], i) =>
    L.push(
      txt(
        kx,
        ty + 0.3 + i * 0.24,
        size,
        t.length > 44 ? t.slice(0, 43) + '…' : t,
        `font-weight="${w}"`,
      ),
    ),
  );
  L.push(
    txt(kx, ty + 1.15, 0.1, `Scale ${label} on 11 × 17`),
    txt(
      kx,
      ty + 1.32,
      0.1,
      `Stage ${feetAndInches(W)} wide × ${feetAndInches(D)} deep. Dimensions in feet and inches.`,
    ),
    txt(
      kx,
      ty + 1.55,
      0.085,
      'Not an engineered drawing. Structure, loads and fixings',
      `fill="#a3142a"`,
    ),
    txt(
      kx,
      ty + 1.68,
      0.085,
      'have not been checked. Verify all dimensions on site.',
      `fill="#a3142a"`,
    ),
    txt(kx, ty + 2.15, 0.09, `Sheet ${page} of ${pages}`),
    txt(16.4, ty + 2.15, 0.09, 'Drawn with Setstage', 'text-anchor="end" fill="#555"'),
  );
  L.push(
    txt(AREA.x, 0.75, 0.16, 'GROUND PLAN', 'font-weight="700"'),
    txt(
      AREA.x + 1.75,
      0.75,
      0.11,
      s.title.length > 80 ? s.title.slice(0, 79) + '…' : s.title,
      'fill="#555"',
    ),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="17in" height="11in" viewBox="0 0 17 11" font-family="Arial, Helvetica, sans-serif">
<style>.g{stroke:#ddd;stroke-width:.006}.st{fill:none;stroke:#000;stroke-width:.025}.cl{stroke:#000;stroke-width:.01;stroke-dasharray:.2 .05 .03 .05}
.w{fill:#222;stroke:#000;stroke-width:.012}.pl{fill:#eeeeee;stroke:#000;stroke-width:.012}.rg{fill:none;stroke:#777;stroke-width:.008;stroke-dasharray:.06 .04}.f{fill:#fff;stroke:#000;stroke-width:.012}
.tag{fill:#fff;stroke:#000;stroke-width:.008}.tb{fill:none;stroke:#000;stroke-width:.015}</style>
<rect x=".5" y=".5" width="16" height="10" fill="none" stroke="#000" stroke-width=".02"/>
${L.join('\n')}
</svg>`;
}

// All scenes as one printable HTML page, one sheet per page. The desktop app prints it to PDF.
export function planHtml(project) {
  const ctx = { stage: project.stage, name: project.name },
    n = project.scenes.length;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(project.name)} ground plans</title><style>@page{size:17in 11in;margin:0}html,body{margin:0}svg{display:block;width:17in;height:11in;break-after:page}</style></head><body>
${project.scenes.map((s, i) => planSheet(s, ctx, i + 1, n)).join('\n')}</body></html>`;
}

// Build sheets: one 11 x 17 sheet per piece a shop must build, drawn from parts() so it always
// matches
// the cut list and the 3D view. Third-angle projection, as US shops expect: top view above the
// front view,
// right side view to its right. All project text is escaped.
import { esc, feetAndInches, formatFraction } from './units.js';
import { parts, materialName, CARRIES_PEOPLE } from './parts.js';
import { takeoff } from './takeoff.js';
import { buildOnce } from './shift.js';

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
const n2 = v => (+v).toFixed(3),
  txt = (x, y, size, t, o = '') =>
    `<text x="${n2(x)}" y="${n2(y)}" font-size="${size}" ${o}>${esc(t)}</text>`;
const VIEW = { x: 0.8, y: 1.45, w: 9.6, h: 8.5, gap: 0.9 }; // drawing area for the three views

// The boxes a piece is drawn from (cut parts and decoration, not hidden blanks), and their extents.
export function extent(p) {
  const bs = parts(p).filter(q => !q.hide),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const q of bs) {
    const c = [q.x, q.y, q.z],
      s = [q.sx, q.sy, q.sz];
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], c[i] - s[i] / 2);
      hi[i] = Math.max(hi[i], c[i] + s[i] / 2);
    }
  }
  return { bs, lo, hi, size: hi.map((v, i) => v - lo[i]) };
}
// Largest standard scale at which front + side fit across, and top + front fit down.
export function sheetScale([W, H, D]) {
  for (const [k, label] of SHEET_SCALES) {
    const u = v => (v / 12) * k;
    if (u(W) + VIEW.gap + u(D) <= VIEW.w && u(D) + VIEW.gap + u(H) <= VIEW.h)
      return { k, label: label + ' = 1\'-0"' };
  }
  const [k, label] = SHEET_SCALES.at(-1);
  return { k, label: label + ' = 1\'-0"' };
}
// Pieces that need a build sheet: not bought, not already in stock, with something to cut.
export const buildable = p =>
  !p.owned && p.type !== 'rug' && p.type !== 'lamp' && parts(p).some(q => q.m);

export function buildSheet(p, s, ctx, page = 1, pages = 1) {
  const {
      bs,
      lo,
      hi,
      size: [W, H, D],
    } = extent(p),
    { k, label } = sheetScale([W, H, D]),
    u = v => (v / 12) * k,
    L = [];
  // Where each view sits on the sheet (top-left corners of the view boxes).
  const fx = VIEW.x + 0.4,
    ty = VIEW.y + 0.2,
    fy = ty + u(D) + VIEW.gap,
    sx = fx + u(W) + VIEW.gap;
  const cls = q => (!q.m ? 'dec' : q.m.startsWith('ply') ? 'ply' : 'lum');
  const rect = (x, y, w, h, c) =>
    `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(Math.max(w, 0.004))}" height="${n2(Math.max(h, 0.004))}" class="${c}"/>`;
  // Front view: from the audience (+z), x to the right, y up. Far parts first so near ones cover
  // them.
  for (const q of [...bs].sort((a, b) => a.z - b.z))
    L.push(
      rect(
        fx + u(q.x - q.sx / 2 - lo[0]),
        fy + u(hi[1] - (q.y + q.sy / 2)),
        u(q.sx),
        u(q.sy),
        cls(q),
      ),
    );
  // Right side view: from +x, front (+z) on the left next to the front view.
  for (const q of [...bs].sort((a, b) => a.x - b.x))
    L.push(
      rect(
        sx + u(hi[2] - (q.z + q.sz / 2)),
        fy + u(hi[1] - (q.y + q.sy / 2)),
        u(q.sz),
        u(q.sy),
        cls(q),
      ),
    );
  // Top view: from above, front (+z) at the bottom next to the front view.
  for (const q of [...bs].sort((a, b) => a.y - b.y))
    L.push(
      rect(
        fx + u(q.x - q.sx / 2 - lo[0]),
        ty + u(q.z - q.sz / 2 - lo[2]),
        u(q.sx),
        u(q.sz),
        cls(q),
      ),
    );
  // View labels and overall dimensions.
  const dim = (x1, y1, x2, y2, t, vert) => {
    const mx = (x1 + x2) / 2,
      my = (y1 + y2) / 2;
    return (
      `<line x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}" class="dim"/>` +
      [
        [x1, y1],
        [x2, y2],
      ]
        .map(([x, y]) =>
          vert
            ? `<line x1="${n2(x - 0.06)}" y1="${n2(y)}" x2="${n2(x + 0.06)}" y2="${n2(y)}" class="dim"/>`
            : `<line x1="${n2(x)}" y1="${n2(y - 0.06)}" x2="${n2(x)}" y2="${n2(y + 0.06)}" class="dim"/>`,
        )
        .join('') +
      (vert
        ? txt(
            mx - 0.08,
            my,
            0.11,
            t,
            `text-anchor="middle" transform="rotate(-90 ${n2(mx - 0.08)} ${n2(my)})"`,
          )
        : txt(mx, my - 0.06, 0.11, t, 'text-anchor="middle"'))
    );
  };
  L.push(
    dim(fx, fy + u(H) + 0.25, fx + u(W), fy + u(H) + 0.25, feetAndInches(W)),
    dim(fx - 0.25, fy, fx - 0.25, fy + u(H), feetAndInches(H), true),
    dim(sx, fy + u(H) + 0.25, sx + u(D), fy + u(H) + 0.25, feetAndInches(D)),
  );
  L.push(
    txt(fx, fy + u(H) + 0.6, 0.1, 'FRONT', 'font-weight="700" fill="#555"'),
    txt(sx, fy + u(H) + 0.6, 0.1, 'RIGHT SIDE', 'font-weight="700" fill="#555"'),
    txt(fx, ty - 0.08, 0.1, 'TOP', 'font-weight="700" fill="#555"'),
  );
  // Right panel: cut list, paint, script link, warnings.
  const px = 11,
    t = takeoff([{ title: s.title, pieces: [p] }], ctx.prices || {}),
    cuts = t.cuts;
  let y = 1.15;
  L.push(txt(px, y, 0.13, 'CUT LIST', 'font-weight="700"'));
  y += 0.25;
  L.push(
    txt(px, y, 0.085, 'Qty', 'fill="#555"'),
    txt(px + 0.4, y, 0.085, 'Part', 'fill="#555"'),
    txt(px + 2.1, y, 0.085, 'Material', 'fill="#555"'),
    txt(16.4, y, 0.085, 'Size', 'text-anchor="end" fill="#555"'),
  );
  const fs = cuts.length > 30 ? 0.075 : 0.09,
    lh = fs * 1.5;
  cuts.forEach((c, i) => {
    const yy = y + lh * (i + 1);
    if (yy > 6.6) return;
    const m = materialName(c.m);
    L.push(
      txt(px, yy, fs, String(c.q)),
      txt(px + 0.4, yy, fs, c.n.length > 22 ? c.n.slice(0, 21) + '…' : c.n),
      txt(px + 2.1, yy, fs * 0.95, m.length > 26 ? m.slice(0, 25) + '…' : m),
      txt(16.4, yy, fs, c.size.map(v => formatFraction(v) + '"').join(' × '), 'text-anchor="end"'),
    );
  });
  if (y + lh * (cuts.length + 1) > 6.6)
    L.push(
      txt(
        px,
        6.7,
        0.08,
        `${cuts.length} cuts in all; see the build list for the rest.`,
        'fill="#555"',
      ),
    );
  y = 7.0;
  L.push(txt(px, y, 0.11, 'PAINT', 'font-weight="700"'));
  [
    [p.c1, 'Main'],
    [p.c2, 'Trim'],
  ].forEach(([c, n], i) => {
    const xx = px + i * 2.6;
    L.push(
      `<rect x="${n2(xx)}" y="${n2(y + 0.1)}" width=".3" height=".2" fill="${/^#[0-9a-f]{6}$/i.test(c) ? c : '#cccccc'}" stroke="#000" stroke-width=".008"/>`,
      txt(xx + 0.38, y + 0.25, 0.09, `${n} ${c}`),
    );
  });
  y = 7.65;
  const line = s.text.find(l => l.id === p.line);
  L.push(
    txt(
      px,
      y,
      0.09,
      line
        ? p.word
          ? 'In the script, line ' + line.id + ':'
          : 'Suggested from line ' + line.id + ':'
        : 'Not linked to the script.',
      'font-weight="700"',
    ),
  );
  if (line) {
    const words = line.t.split(' ');
    let row = '',
      r = 0;
    for (const w of words) {
      if ((row + ' ' + w).length > 62) {
        L.push(txt(px, y + 0.17 * ++r, 0.085, row));
        row = w;
        if (r >= 3) break;
      } else row = row ? row + ' ' + w : w;
    }
    if (r < 3 && row) L.push(txt(px, y + 0.17 * (r + 1), 0.085, row));
  }
  // title block
  const tb = 8.6;
  L.push(
    `<rect x="${px - 0.1}" y="${tb}" width="${n2(16.5 - px + 0.1)}" height="${n2(10.5 - tb)}" class="tb"/>`,
  );
  L.push(
    txt(px, tb + 0.3, 0.15, ctx.name || 'Untitled', 'font-weight="700"'),
    txt(px, tb + 0.52, 0.1, s.title.length > 60 ? s.title.slice(0, 59) + '…' : s.title),
    txt(
      px,
      tb + 0.8,
      0.1,
      `Scale ${label}. Overall ${feetAndInches(W)} wide × ${feetAndInches(H)} high × ${feetAndInches(D)} deep.`,
    ),
  );
  const warn =
    CARRIES_PEOPLE[p.type] || p.y > 0 || (p.h > 120 && /flat|door|window|arch$/.test(p.type));
  L.push(
    txt(
      px,
      tb + 1.1,
      0.085,
      'Not an engineered drawing. Structure, loads and fixings have not',
      'fill="#a3142a"',
    ),
    txt(
      px,
      tb + 1.24,
      0.085,
      warn
        ? 'been checked. People sit, stand or lean on this: have a technical director check it.'
        : 'been checked. Verify all dimensions before cutting.',
      'fill="#a3142a"',
    ),
  );
  L.push(
    txt(px, tb + 1.7, 0.09, `Sheet ${page} of ${pages}`),
    txt(16.4, tb + 1.7, 0.09, 'Drawn with Setstage', 'text-anchor="end" fill="#555"'),
  );
  L.push(
    txt(VIEW.x, 0.75, 0.16, 'BUILD SHEET', 'font-weight="700"'),
    txt(
      VIEW.x + 1.65,
      0.75,
      0.13,
      p.name.length > 60 ? p.name.slice(0, 59) + '…' : p.name,
      'font-weight="700"',
    ),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="17in" height="11in" viewBox="0 0 17 11" font-family="Arial, Helvetica, sans-serif">
<style>.lum{fill:#f3e3c3;stroke:#000;stroke-width:.008}.ply{fill:#e4cfa6;stroke:#000;stroke-width:.008}.dec{fill:none;stroke:#666;stroke-width:.006;stroke-dasharray:.04 .03}.dim{stroke:#000;stroke-width:.006}.tb{fill:none;stroke:#000;stroke-width:.015}</style>
<rect x=".5" y=".5" width="16" height="10" fill="none" stroke="#000" stroke-width=".02"/>
${L.join('\n')}
</svg>`;
}

// Every buildable piece in the project, one sheet each. A piece reused from an earlier scene gets
// no second sheet.
export function sheetsHtml(project) {
  const ctx = { name: project.name, stage: project.stage, prices: project.prices },
    list = [];
  for (const s of buildOnce(project.scenes).scenes)
    for (const p of s.pieces) if (buildable(p)) list.push([p, s]);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(project.name)} build sheets</title><style>@page{size:17in 11in;margin:0}html,body{margin:0}svg{display:block;width:17in;height:11in;break-after:page}</style></head><body>
${list.map(([p, s], i) => buildSheet(p, s, ctx, i + 1, list.length)).join('\n')}</body></html>`;
}

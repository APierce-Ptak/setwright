// What every piece is built from. The 3D view, cut list and exports all read these parts.
import { clamp, shadeColor } from './units.js';
// ---------- what each piece is made of. The 3D view and the cut list both come from these parts
// ----------
export const MAT = {
  '1x2': [0.75, 1.5],
  '1x3': [0.75, 2.5],
  '1x4': [0.75, 3.5],
  '1x6': [0.75, 5.5],
  '2x2': [1.5, 1.5],
  '2x4': [1.5, 3.5],
  ply14: '1/4" plywood',
  ply34: '3/4" plywood',
};
export const matName = m => (typeof MAT[m] === 'string' ? MAT[m] : m + ' lumber');
export function parts(p) {
  const o = [],
    { w, h, d } = p;
  p = { ...p, leaf2: shadeColor(p.c1 || '#446644', 0.7) };
  // c: 0 raw, 1 main colour, 2 trim colour, or a hex
  const add = (n, m, x, y, z, sx, sy, sz, c, ex) => o.push({ n, m, x, y, z, sx, sy, sz, c, ...ex });
  // shown but never cut
  const dress = (x, y, z, sx, sy, sz, c, ex) => add('', '', x, y, z, sx, sy, sz, c, ex);
  const sheet = (n, m, x, y, z, sx, sy, sz, c, ex) => {
    // split to fit 4x8 sheets
    const s = [sx, sy, sz],
      k = s.indexOf(Math.min(...s)),
      [a, b] = [0, 1, 2].filter(i => i !== k),
      lim = [0, 0, 0];
    const L = s[a] >= s[b] ? a : b,
      S = L === a ? b : a;
    lim[L] = 96;
    lim[S] = 48;
    for (let i = 0; i < s[L] - 0.01; i += 96)
      for (let j = 0; j < s[S] - 0.01; j += 48) {
        const q = [x, y, z],
          t = [...s];
        t[L] = Math.min(96, s[L] - i);
        t[S] = Math.min(48, s[S] - j);
        q[L] += -s[L] / 2 + i + t[L] / 2;
        q[S] += -s[S] / 2 + j + t[S] / 2;
        add(n, m, ...q, ...t, c, ex);
      }
  };
  const panel = (x0, y0, pw, ph, ex) => {
    // hard flat: 1x3 frame, 1/4" face
    const cx = x0 + pw / 2,
      z = -0.375;
    add('Rail', '1x3', cx, y0 + 1.25, z, pw, 2.5, 0.75, 0);
    add('Rail', '1x3', cx, y0 + ph - 1.25, z, pw, 2.5, 0.75, 0);
    if (ph > 6)
      for (const x of [x0 + 1.25, x0 + pw - 1.25])
        add('Stile', '1x3', x, y0 + ph / 2, z, 2.5, ph - 5, 0.75, 0);
    const n = Math.ceil(ph / 48) - 1;
    if (pw > 9)
      for (let i = 1; i <= n; i++)
        add('Toggle', '1x3', cx, y0 + (ph * i) / (n + 1), z, pw - 5, 2.5, 0.75, 0);
    sheet('Face', 'ply14', cx, y0 + ph / 2, 0.125, pw, ph, 0.25, 1, ex);
  };
  const wall = (x0, y0, pw, ph, ex) => {
    const n = Math.ceil(pw / 48 - 0.001);
    for (let i = 0; i < n; i++) panel(x0 + (pw * i) / n, y0, pw / n, ph, ex);
  };
  const wains = (x0, pw) => {
    add('Baseboard', '1x6', x0 + pw / 2, 2.75, 0.625, pw, 5.5, 0.75, 2);
    add('Chair rail', '1x3', x0 + pw / 2, 36, 0.625, pw, 2.5, 0.75, 2);
    const n = Math.max(1, Math.round(pw / 24));
    for (let i = 0; i <= n; i++)
      add(
        'Batten',
        '1x2',
        clamp(x0 + (pw * i) / n, x0 + 0.75, x0 + pw - 0.75),
        20.125,
        0.625,
        1.5,
        29.25,
        0.75,
        2,
      );
  };
  const W = p.detail === 'wainscot',
    dado = W ? { split: 36 } : {};
  // a profile cut from one plywood blank: the blank goes on the cut list, the leafy outline is what
  // you see
  const leaf = (n, x, y0, z, bw, bh, c, k) => {
    const col = c === 'back' ? p.leaf2 : c;
    add(n + ', cut to shape', 'ply14', x, y0 + bh / 2, z, bw, bh, 0.25, col, { hide: 1 });
    const N = 26;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N,
        q = y0 ? Math.sqrt(1 - (2 * t - 1) ** 2) : Math.sqrt(1 - (Math.max(0, t - 0.3) / 0.7) ** 2);
      const j = 0.9 + 0.1 * Math.sin(i * 2.3 + k * 1.7) * Math.cos(i * 0.9 + k);
      dress(
        x + Math.sin(i * 1.7 + k * 2) * bw * 0.025,
        y0 + bh * t,
        z,
        Math.max(1, bw * 0.95 * q * j),
        bh / N + 0.02,
        0.25,
        col,
        { leaf: 1 },
      );
    }
  };
  const T = {
    flat() {
      wall(-w / 2, 0, w, h, dado);
      if (W) {
        wains(-w / 2, w);
        add('Cornice', '1x4', 0, h - 1.75, 0.625, w, 3.5, 0.75, 2);
      }
    },
    door() {
      const s = (w - 36) / 2;
      wall(-w / 2, 0, s, h, dado);
      wall(18, 0, s, h, dado);
      wall(-18, 80, 36, h - 80);
      if (W) {
        wains(-w / 2, s - 3.5);
        wains(21.5, s - 3.5);
        add('Cornice', '1x4', 0, h - 1.75, 0.625, w, 3.5, 0.75, 2);
      }
      for (const x of [-19.75, 19.75]) add('Door casing', '1x4', x, 40, 0.625, 3.5, 80, 0.75, 2);
      add('Door casing', '1x4', 0, 81.75, 0.625, 43, 3.5, 0.75, 2);
      dress(0, 40, -1, 35.6, 79.6, 1.4, 2);
      for (const [y, k] of [
        [22, 28],
        [58, 34],
      ])
        for (const x of [-8, 8]) dress(x, y, -0.2, 11, k, 0.5, 2);
      dress(14, 37, 1, 2, 2, 2, '#b08d4a');
    },
    window() {
      const s = (w - 36) / 2;
      wall(-w / 2, 0, s, h, dado);
      wall(18, 0, s, h, dado);
      wall(-18, 0, 36, 36, dado);
      wall(-18, 84, 36, h - 84);
      if (W) {
        wains(-w / 2, w);
        add('Cornice', '1x4', 0, h - 1.75, 0.625, w, 3.5, 0.75, 2);
      }
      for (const x of [-19.75, 19.75]) add('Window casing', '1x4', x, 61, 0.625, 3.5, 46, 0.75, 2);
      add('Window casing', '1x4', 0, 85.75, 0.625, 43, 3.5, 0.75, 2);
      add('Window sill', '1x4', 0, 37.6, 1.75, 43, 0.75, 3.5, 2);
      add('Muntin', '1x2', 0, 60, -0.375, 1.5, 48, 0.75, 2);
      for (const y of [52, 68]) add('Muntin', '1x2', 0, y, -1.125, 36, 1.5, 0.75, 2);
    },
    platform() {
      const nx = Math.ceil(w / 96 - 0.001),
        nz = Math.ceil(d / 48 - 0.001),
        a = w / nx,
        b = d / nz,
        leg = h - 4.25;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const x = -w / 2 + a * (i + 0.5),
            z = -d / 2 + b * (j + 0.5),
            y = h - 2.5;
          add('Platform top', 'ply34', x, h - 0.375, z, a, 0.75, b, 1);
          for (const s of [-1, 1]) add('Rim', '2x4', x, y, z + s * (b / 2 - 0.75), a, 3.5, 1.5, 0);
          const n = Math.max(1, Math.ceil(a / 24));
          for (let k = 0; k <= n; k++)
            add(
              'Joist',
              '2x4',
              clamp(x - a / 2 + (a * k) / n, x - a / 2 + 0.75, x + a / 2 - 0.75),
              y,
              z,
              1.5,
              3.5,
              b - 3,
              0,
            );
          if (leg > 1)
            for (const sx of [-1, 0, 1])
              for (const s of [-1, 1])
                add(
                  'Leg',
                  '2x4',
                  x + sx * (a / 2 - 3.25),
                  leg / 2,
                  z + s * (b / 2 - 2.25),
                  3.5,
                  leg,
                  1.5,
                  0,
                );
        }
      sheet('Facing', 'ply14', 0, (h - 0.75) / 2, d / 2 + 0.125, w, h - 0.75, 0.25, 2);
      for (const s of [-1, 1])
        sheet('Facing', 'ply14', s * (w / 2 + 0.125), (h - 0.75) / 2, 0, 0.25, h - 0.75, d, 2);
    },
    steps() {
      const n = Math.max(1, Math.round(h / 7)),
        r = h / n,
        t = d / n,
        k = w > 36 ? [-1, 0, 1] : [-1, 1];
      for (let i = 0; i < n; i++) {
        const z = d / 2 - t * (i + 0.5),
          y = r * (i + 1);
        sheet('Tread', 'ply34', 0, y - 0.375, z, w, 0.75, t, 1);
        sheet(
          'Riser',
          'ply34',
          0,
          y - 0.75 - (r - 0.75) / 2,
          z + t / 2 - 0.375,
          w,
          r - 0.75,
          0.75,
          2,
        );
        for (const s of k)
          sheet(
            'Step support',
            'ply34',
            s * (w / 2 - 0.375),
            (y - 0.75) / 2,
            z - 0.375,
            0.75,
            y - 0.75,
            t - 0.75,
            2,
          );
      }
    },
    table() {
      sheet('Table top', 'ply34', 0, h - 0.375, 0, w, 0.75, d, 1);
      for (const s of [-1, 1]) {
        add('Apron', '1x3', 0, h - 2, s * (d / 2 - 2.4), w - 6, 2.5, 0.75, 1);
        add('Apron', '1x3', s * (w / 2 - 2.4), h - 2, 0, 0.75, 2.5, d - 6, 1);
        for (const t of [-1, 1])
          add(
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
      const s = 17.5;
      add('Seat', 'ply34', 0, s - 0.375, 0, w, 0.75, d, 2);
      for (const x of [-1, 1]) {
        add('Front leg', '2x2', x * (w / 2 - 1), (s - 0.75) / 2, d / 2 - 1, 1.5, s - 0.75, 1.5, 1);
        add('Back leg', '2x2', x * (w / 2 - 0.75), h / 2, -d / 2 - 0.75, 1.5, h, 1.5, 1);
        add('Stretcher', '1x2', x * (w / 2 - 1), 7, 0, 0.75, 1.5, d - 3, 1);
      }
      add('Back rail', '1x4', 0, h - 2, -d / 2 - 0.75, w - 3, 3.5, 0.75, 1);
      add('Back rail', '1x3', 0, h - 10, -d / 2 - 0.75, w - 3, 2.5, 0.75, 1);
      for (const x of [-3, 0, 3]) dress(x, h - 20, -d / 2 - 0.75, 1, 19, 0.6, 1);
    },
    bench() {
      const s = 17;
      sheet('Seat', 'ply34', 0, s - 0.375, 0, w, 0.75, d, 2);
      for (const x of [-1, 1])
        add('End panel', 'ply34', x * (w / 2 + 0.375), 12.5, 0, 0.75, 25, d, 1);
      add('Front apron', '1x4', 0, s - 2.5, d / 2 - 0.375, w, 3.5, 0.75, 1);
      sheet(
        'Back',
        'ply34',
        0,
        s + (h - s) / 2,
        -d / 2 + 0.375,
        w,
        h - s,
        0.75,
        p.detail === 'wainscot' ? 2 : 1,
      );
      if (w > 60) add('Center support', 'ply34', 0, (s - 0.75) / 2, 0, 0.75, s - 0.75, d - 3, 1);
      if (p.detail === 'wainscot') {
        const n = Math.round(w / 24);
        for (let i = 0; i < n; i++)
          dress(-w / 2 + (w * (i + 0.5)) / n, s + 1.5, 1, w / n - 0.6, 4, d - 3, 2);
      }
    },
    bookcase() {
      for (const s of [-1, 1]) add('Side', 'ply34', s * (w / 2 - 0.375), h / 2, 0, 0.75, h, d, 1);
      sheet('Back', 'ply14', 0, h / 2, -d / 2 + 0.125, w - 1.5, h, 0.25, 1);
      const n = Math.max(2, Math.round(h / 14));
      for (let i = 0; i <= n; i++) {
        const y = i === n ? h - 0.375 : (i * (h - 0.75)) / n + (i ? 0 : 3) + 0.375;
        add('Shelf', 'ply34', 0, y, 0.125, w - 1.5, 0.75, d - 0.25, 1);
        if (i < n) {
          let x = -w / 2 + 2,
            k = i * 7 + 3;
          const cs = ['#6b2a2a', '#2f4538', '#3a3550', '#7a5a32', '#4b3626', '#8a7a5c'];
          while (x < w / 2 - 6) {
            k = (k * 31 + 17) % 97;
            const b = 1 + (k % 3) * 0.5;
            if (k % 11)
              dress(
                x + b / 2,
                y + 0.4 + (7 + (k % 4)) / 2,
                -1,
                b - 0.1,
                7 + (k % 4),
                6.5,
                cs[k % 6],
              );
            x += b;
          }
        }
      }
    },
    fireplace() {
      const lw = Math.max(8, w * 0.17),
        ih = h - 14;
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - lw / 2);
        sheet('Surround leg', 'ply34', x, ih / 2, d / 2 - 0.375, lw, ih, 0.75, 1);
        for (const t of [-1, 1])
          add('Return', 'ply34', x + t * (lw / 2 - 0.375), ih / 2, -0.375, 0.75, ih, d - 0.75, 1);
        dress(x, ih / 2, d / 2 + 0.3, lw - 4, ih - 8, 0.6, 1);
      }
      sheet('Lintel', 'ply34', 0, ih + 6, d / 2 - 0.375, w, 12, 0.75, 1);
      for (const s of [-1, 1])
        add('Lintel return', 'ply34', s * (w / 2 - 0.375), ih + 6, -0.375, 0.75, 12, d - 0.75, 1);
      sheet('Mantel shelf', 'ply34', 0, h - 0.4, 1.5, w + 6, 0.75, d + 3, 1);
      add('Mantel mold', '1x3', 0, h - 2.1, d / 2 + 0.4, w + 2, 2.5, 0.75, 1);
      sheet('Firebox back', 'ply14', 0, ih / 2, -d / 2 + 0.2, w - lw * 2, ih, 0.25, '#1b1816');
      dress(0, 3, 0, w - lw * 2 - 8, 4, 6, '#ff7a2a', { glow: 1 });
      dress(3, 6, 0, 14, 3, 3, '#3a2115');
      dress(-4, 7, -2, 16, 3, 3, '#2c1a12');
    },
    counter() {
      sheet('Counter top', 'ply34', 0, h - 0.375, 0, w + 2, 0.75, d + 2, 2);
      sheet('Front', 'ply14', 0, (h - 0.75) / 2, d / 2 - 0.125, w, h - 0.75, 0.25, 1);
      for (const s of [-1, 1])
        add('End', 'ply14', s * (w / 2 - 0.125), (h - 0.75) / 2, 0, 0.25, h - 0.75, d - 0.5, 1);
      const n = Math.ceil(w / 24);
      for (let i = 0; i <= n; i++)
        for (const z of [d / 2 - 0.625, -d / 2 + 0.625])
          add(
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
          add('Plate', '1x3', 0, y, z, w - 0.5, 2.5, 0.75, 0);
      add('Kick', '1x6', 0, 2.75, d / 2 + 0.375, w, 5.5, 0.75, 2);
      for (let i = 0; i <= n; i++)
        add(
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
        sheet('Column face', 'ply14', 0, h / 2, s * (d / 2 - 0.125), w, h, 0.25, 1);
        sheet('Column side', 'ply14', s * (w / 2 - 0.125), h / 2, 0, 0.25, h, d - 0.5, 1);
        for (const t of [-1, 1])
          add('Corner', '2x2', s * (w / 2 - 1), h / 2, t * (d / 2 - 1), 1.5, h, 1.5, 0);
        for (const y of [2.75, h - 2.75]) {
          add('Column trim', '1x6', 0, y, s * (d / 2 + 0.375), w + 1.5, 5.5, 0.75, 2);
          add('Column trim', '1x6', s * (w / 2 + 0.375), y, 0, 0.75, 5.5, d, 2);
        }
      }
    },
    crate() {
      for (const s of [-1, 1]) {
        sheet('Panel', 'ply14', 0, h / 2, s * (d / 2 - 0.125), w, h, 0.25, 1);
        sheet('Panel', 'ply14', s * (w / 2 - 0.125), h / 2, 0, 0.25, h, d - 0.5, 1);
        sheet('Panel', 'ply14', 0, s > 0 ? h - 0.125 : 0.125, 0, w - 0.5, 0.25, d - 0.5, 1);
        for (const t of [-1, 1])
          add('Corner', '2x2', s * (w / 2 - 1), h / 2, t * (d / 2 - 1), 1.5, h - 0.5, 1.5, 0);
        for (const y of [1.25, h - 1.25])
          add('Band', '1x3', 0, y, s * (d / 2 + 0.375), w, 2.5, 0.75, 2);
      }
    },
    arch() {
      const o2 = Math.min(w - 24, 60),
        s = (w - o2) / 2,
        oh = Math.min(h - 14, 96);
      wall(-w / 2, 0, s, h, dado);
      wall(o2 / 2, 0, s, h, dado);
      wall(-o2 / 2, oh, o2, h - oh);
      for (const x of [-1, 1])
        add('Arch casing', '1x6', x * (o2 / 2 + 2.75), oh / 2, 0.625, 5.5, oh, 0.75, 2);
      add('Arch casing', '1x6', 0, oh + 2.75, 0.625, o2 + 11, 5.5, 0.75, 2);
      for (const x of [-1, 1])
        for (const [k, v] of [
          [0, 14],
          [1, 9],
          [2, 5],
        ])
          dress(x * (o2 / 2 - v / 2), oh - 3 - k * 5, -0.2, v, 5, 0.5, 2);
    },
    piano() {
      for (const x of [-1, 1]) {
        sheet('Case side', 'ply34', x * (w / 2 - 0.375), h / 2, -2, 0.75, h, d - 8, 1);
        add('Key bed leg', '2x2', x * (w / 2 - 1.5), 12.5, d / 2 - 1.5, 1.5, 25, 1.5, 1);
      }
      sheet('Case back', 'ply14', 0, h / 2, -d / 2 + 2.1, w - 1.5, h, 0.25, 1);
      sheet('Upper front', 'ply14', 0, (h + 30) / 2, d / 2 - 7, w - 1.5, h - 30.5, 0.25, 1);
      sheet('Lower front', 'ply14', 0, 13, d / 2 - 8, w - 1.5, 24, 0.25, 1);
      sheet('Lid', 'ply34', 0, h + 0.375, -2, w + 2, 0.75, d - 6, 1);
      sheet('Key bed', 'ply34', 0, 25.4, d / 2 - 4.5, w, 0.75, 9, 1);
      dress(0, 26.6, d / 2 - 3.6, w - 6, 1.4, 5.6, '#f3eee0');
      for (let i = 0; i < 36; i++)
        if (![2, 6].includes(i % 7))
          dress(-w / 2 + 4.4 + (i * (w - 8)) / 36, 27.6, d / 2 - 5, 0.7, 0.7, 3.4, '#15120f');
      dress(0, h * 0.76, d / 2 - 5.6, 20, 9, 0.5, '#efe8d6');
    },
    stove() {
      sheet('Stove base', 'ply34', 0, 4, 0, w + 4, 0.75, d + 4, 2);
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          add('Foot', '2x2', x * (w / 2 - 1), 1.8, z * (d / 2 - 1), 1.5, 3.6, 1.5, 2);
          add(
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
        sheet('Stove panel', 'ply14', 0, (h + 4) / 2, k * (d / 2 - 0.125), w, h - 5, 0.25, 1);
        sheet('Stove side', 'ply14', k * (w / 2 - 0.125), (h + 4) / 2, 0, 0.25, h - 5, d - 0.5, 1);
      }
      sheet('Stove top', 'ply34', 0, h - 0.375, 0, w + 3, 0.75, d + 3, 2);
      dress(0, 18, d / 2 + 0.3, w * 0.6, 13, 0.7, '#1b1918');
      dress(0, 17, d / 2 + 0.8, w * 0.42, 6, 0.4, '#ff7a2a', { glow: 1 });
      for (let y = 30; y < h - 6; y += 10) dress(0, y, d / 2 + 0.2, w - 1, 0.6, 0.4, 2);
    },
    armchair() {
      const st = 15;
      add('Seat board', 'ply34', 0, st, 0, w - 1.5, 0.75, d - 2, 2);
      for (const x of [-1, 1]) {
        add('Arm side', 'ply34', x * (w / 2 - 0.375), 12, 0, 0.75, 24, d, 1);
        add('Arm top', '1x4', x * (w / 2 - 1.6), 24.4, 0, 3.5, 0.75, d, 1);
        dress(x * (w / 2 - 2.6), 18, 0, 3.6, 11, d - 2, 2);
      }
      add('Chair back', 'ply34', 0, (h + st) / 2, -d / 2 + 0.375, w - 1.5, h - st, 0.75, 1);
      add('Front apron', '1x4', 0, st - 2.2, d / 2 - 0.4, w - 1.5, 3.5, 0.75, 1);
      dress(0, st + 2.6, 1, w - 9, 4.4, d - 5, 2);
      dress(0, (h + st) / 2 + 2, -d / 2 + 2.6, w - 9, h - st - 5, 3.6, 2);
    },
    rocker() {
      const st = 17;
      add('Seat', 'ply34', 0, st, 0, w - 2, 0.75, d * 0.55, 2);
      for (const x of [-1, 1]) {
        const X = x * (w / 2 - 1);
        add('Front leg', '2x2', X, 9.8, d * 0.24, 1.5, 13.6, 1.5, 1);
        add('Back post', '2x2', X, (h + 3) / 2, -d * 0.26, 1.5, h - 3, 1.5, 1);
        add('Arm', '1x3', X, 25, 0, 2.5, 0.75, d * 0.58, 1);
        add('Arm post', '2x2', X, 20.9, d * 0.24, 1.5, 7, 1.5, 1);
        add('Rocker runner, cut to shape', 'ply34', X, 2.5, 0, 0.75, 5, d, 1, { hide: 1 });
        for (let i = 0; i < 11; i++) {
          const t = (i - 5) / 5;
          dress(X, 1.2 + t * t * 3.4, t * (d / 2 - 1.5), 1.2, 2.2, d / 11 + 0.3, 1);
        }
      }
      for (const [y, k] of [
        [h - 2, '1x4'],
        [h - 12, '1x3'],
        [24, '1x3'],
      ])
        add('Back rail', k, 0, y, -d * 0.26, w - 3.5, MAT[k][1], 0.75, 1);
      for (let x = -6; x <= 6; x += 3) dress(x, (h + 22) / 2, -d * 0.26, 0.9, h - 26, 0.6, 1);
    },
    throne() {
      const st = 18;
      add('Seat', 'ply34', 0, st, 0, w - 1.5, 0.75, d, 2);
      for (const x of [-1, 1]) {
        add('Side', 'ply34', x * (w / 2 - 0.375), 14, 0, 0.75, 28, d, 1);
        add('Arm', '1x4', x * (w / 2 - 1.7), 28.4, 0, 3.5, 0.75, d + 2, 1);
        add('Back post', '2x4', x * (w / 2 - 1.75), h / 2, -d / 2 + 0.75, 3.5, h, 1.5, 1);
        dress(x * (w / 2 - 1.75), h + 2.5, -d / 2 + 0.75, 5, 5, 3, 2);
      }
      sheet('Throne back', 'ply34', 0, (h + st) / 2 - 1, -d / 2 + 0.4, w - 7, h - st - 2, 0.75, 1);
      add('Crest', '1x6', 0, h + 0.5, -d / 2 + 1, w, 5.5, 0.75, 2);
      add('Front', 'ply34', 0, (st - 0.75) / 2, d / 2 - 0.4, w - 1.5, st - 0.75, 0.75, 1);
      dress(0, st + 2, 1, w - 5, 3.4, d - 4, 2);
      dress(0, st + 22, -d / 2 + 1.6, w - 12, 30, 1.4, 2);
    },
    stool() {
      add('Stool top', 'ply34', 0, h - 0.375, 0, w, 0.75, d, 1);
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          add(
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
        add('Stretcher', '1x2', 0, 6, z * (d / 2 - 1.6), w - 4.7, 1.5, 0.75, 1);
    },
    roundtable() {
      const R = w / 2,
        N = 22;
      sheet('Round top, cut to shape', 'ply34', 0, h - 0.375, 0, w, 0.75, w, 1, { hide: 1 });
      for (let i = 0; i < N; i++) {
        const x = (((i + 0.5) / N) * 2 - 1) * R;
        dress(x, h - 0.375, 0, w / N + 0.02, 0.75, 2 * Math.sqrt(R * R - x * x), 1, { leaf: 1 });
      }
      for (const k of [-1, 1]) {
        add('Pedestal', 'ply34', 0, (h + 1) / 2, k * 3.6, 8, h - 3.5, 0.75, 1);
        add('Pedestal side', 'ply34', k * 3.6, (h + 1) / 2, 0, 0.75, h - 3.5, 6.45, 1);
      }
      add('Foot', '2x4', 0, 0.75, 0, w * 0.62, 1.5, 3.5, 1);
      add('Foot', '2x4', 0, 2.25, 0, 3.5, 1.5, w * 0.62, 1);
    },
    picture() {
      for (const k of [-1, 1]) {
        add('Frame rail', '1x2', 0, h / 2 + k * (h / 2 - 0.75), 0, w, 1.5, 0.75, 2);
        add('Frame stile', '1x2', k * (w / 2 - 0.75), h / 2, 0, 1.5, h - 3, 0.75, 2);
      }
      add('Picture panel', 'ply14', 0, h / 2, -0.2, w - 1, h - 1, 0.25, 1);
      dress(0, h * 0.44, 0.02, w - 9, h * 0.34, 0.2, '#8d8678');
      dress(-w * 0.12, h * 0.56, 0.05, w * 0.26, h * 0.22, 0.25, '#5d584e');
    },
    cabinet() {
      for (const x of [-1, 1]) add('Side', 'ply34', x * (w / 2 - 0.375), h / 2, 0, 0.75, h, d, 1);
      sheet('Back', 'ply14', 0, h / 2, -d / 2 + 0.125, w - 1.5, h, 0.25, 2);
      add('Cornice', '1x4', 0, h - 1.2, d / 2 + 0.4, w + 2, 3.5, 0.75, 1);
      const g = [3.4, h * 0.4, h * 0.58, h * 0.77, h - 0.4];
      g.forEach(y => add('Shelf', 'ply34', 0, y, 0.125, w - 1.5, 0.75, d - 0.25, 1));
      for (const k of [-1, 1]) {
        add(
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
        dress(k * 2.4, h * 0.22, d / 2 + 1.1, 0.9, 0.9, 0.9, '#c9a24a');
      }
      for (const y of g.slice(1, 4))
        for (let i = 0; i < 5; i++) {
          const x = ((i - 2) * (w - 8)) / 5;
          dress(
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
      for (const q of parts({ ...p, type: 'bush', detail: 'plain', c2: shadeColor(p.c1, 0.72) }))
        o.push(q.c === 2 ? { ...q, c: shadeColor(p.c1, 0.72) } : q);
      for (let i = 0; i < Math.round(w / 2.4); i++) {
        const t = ((i * 37) % 100) / 100 - 0.5,
          y = 0.18 + (((i * 53) % 67) / 100) * (1 - Math.abs(t) * 0.7);
        dress(t * w * 0.88, y * h, d / 2 - 2.2 + (i % 3) * 0.4, 2.6, 2.6, 1.6, 2);
      }
    },
    bush() {
      const n = Math.max(3, Math.round(w / 22));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5,
          k = i % 2,
          bw = Math.min(48, (w / n) * 1.75),
          bh = h * (k ? 0.82 : 1) * (1 - Math.abs(t) * 0.45);
        leaf(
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
        add('Foot rail', '1x3', 0, 1.25, z * (d / 2 - 3) - 0.7, w * 0.8, 2.5, 0.75, 0);
      for (const x of [-1, 1]) {
        add('Spreader', '1x3', x * w * 0.36, 1.25, 0, 0.75, 2.5, Math.max(4, d - 9), 0);
        add('Upright', '1x3', x * w * 0.2, h * 0.3 + 2.5, -d / 2 + 2.3, 2.5, h * 0.6, 0.75, 0);
      }
    },
    tree() {
      const t = clamp(w * 0.13, 7, 16),
        th = h * 0.62;
      for (const s of [-1, 1]) {
        sheet('Trunk face', 'ply14', 0, th / 2, s * (t / 2 - 0.125), t, th, 0.25, 2);
        sheet('Trunk side', 'ply14', s * (t / 2 - 0.125), th / 2, 0, 0.25, th, t - 0.5, 2);
        add('Trunk corner', '2x2', s * (t / 2 - 1.05), th / 2, t / 2 - 1.05, 1.5, th, 1.5, 0);
        add('Trunk corner', '2x2', s * (t / 2 - 1.05), th / 2, -t / 2 + 1.05, 1.5, th, 1.5, 0);
        add('Foot', '2x4', 0, 1.75, s * (t / 2 + 0.8), Math.min(w * 0.6, 48), 3.5, 1.5, 2);
      }
      add('Branch', '2x4', 0, h * 0.6, t / 2 + 0.8, w * 0.6, 3.5, 1.5, 2);
      add('Branch', '2x4', 0, h * 0.72, -t / 2 - 0.8, w * 0.6, 3.5, 1.5, 2);
      [
        [-0.27, 0.38, 0.36, 1],
        [0.27, 0.42, 0.34, 1],
        [0, 0.56, 0.44, 1],
        [-0.2, 0.55, 0.36, -1],
        [0.22, 0.6, 0.36, -1],
      ].forEach(([x, y, hh, z], i) =>
        leaf(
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
        add(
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
      for (const y of [h * 0.22, h * 0.8]) add('Rail', '1x3', 0, y, -0.375, w, 2.5, 0.75, 1);
      const m = Math.floor(w / 6);
      for (let i = 0; i < m; i++)
        add('Picket', '1x4', -w / 2 + (w * (i + 0.5)) / m, h / 2 + 0.5, 0.375, 3.5, h - 3, 0.75, 1);
      add('Foot', '2x4', 0, 0.75, -d / 2, 3.5, 1.5, d - 3, 0);
    },
    bed() {
      sheet('Bed deck', 'ply34', 0, 13, 0, w, 0.75, d, 1);
      for (const s of [-1, 1]) {
        add('Side rail', '1x6', s * (w / 2 - 0.375), 9.8, 0, 0.75, 5.5, d, 1);
        for (const t of [-1, 1])
          add('Leg', '2x4', s * (w / 2 - 2.6), 6.3, t * (d / 2 - 1.5), 3.5, 12.6, 1.5, 1);
      }
      for (let i = 0; i < 4; i++)
        add('Slat', '2x4', 0, 10.8, -d / 2 + (d * (i + 0.5)) / 4, w - 1.6, 3.5, 1.5, 0);
      sheet('Headboard', 'ply34', 0, h / 2, -d / 2 - 0.375, w, h, 0.75, 1);
      sheet('Footboard', 'ply34', 0, 12, d / 2 + 0.375, w, 24, 0.75, 1);
      dress(0, 18, 0, w - 2, 9, d - 2, 2);
      dress(0, 24, -d / 2 + 11, w * 0.8, 4, 15, '#e8e2d4');
    },
    rug() {
      dress(0, 0.15, 0, w, 0.3, d, 2);
      dress(0, 0.3, 0, w - 8, 0.3, d - 8, 1);
      dress(0, 0.45, 0, w - 22, 0.2, d - 22, 2);
      dress(0, 0.55, 0, w - 28, 0.2, d - 28, 1);
    },
    lamp() {
      dress(0, 0.75, 0, 11, 1.5, 11, 2);
      dress(0, h / 2, 0, 1.2, h, 1.2, 2);
      dress(0, h - 5, 0, Math.min(w, 16), 10, Math.min(w, 16), 1, { glow: 1 });
    },
  };
  T[p.type]();
  return o;
}
export const TYPES = {
  // label, default w h d, min, max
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
export const LOAD = {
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

import { MATERIALS, CARRIES_PEOPLE, parts } from './parts.js';
// ---------- take-off: cuts, sheet layouts, buying list ----------
export const PRICE = {
  '1x2': 0.5,
  '1x3': 0.75,
  '1x4': 0.95,
  '1x6': 1.5,
  '2x2': 0.6,
  '2x4': 0.55,
  ply14: 28,
  ply34: 55,
};
export function takeoff(scs, prices = {}) {
  const cuts = new Map(),
    sticks = {},
    sheets = {},
    paint = {},
    warn = [],
    buy = {};
  let screws = 0,
    braces = 0,
    doors = 0,
    area = 0;
  const sm = (k, a) => {
    paint[k] = (paint[k] || 0) + a / 144;
    area += a / 144;
  };
  for (const s of scs)
    for (const p of s.pieces) {
      if (p.owned) continue;
      if (p.type === 'rug' || p.type === 'lamp') {
        buy[p.name] = (buy[p.name] || 0) + 1;
        continue;
      }
      if (CARRIES_PEOPLE[p.type] || p.y > 0 || (p.h > 120 && /flat|door|window|arch$/.test(p.type)))
        warn.push(p.name);
      if (/flat|door|window|arch$/.test(p.type)) braces += Math.ceil(p.w / 48);
      if (p.type === 'door') doors++;
      for (const q of parts(p)) {
        if (!q.m) continue;
        const dim = [q.sx, q.sy, q.sz].sort((a, b) => b - a),
          ply = q.m.startsWith('ply');
        const size = ply ? [dim[0], dim[1]] : [dim[0]],
          key = [p.id, s.title, q.n, q.m, ...size.map(v => v.toFixed(2))].join('|');
        const c = cuts.get(key);
        c ? c.q++ : cuts.set(key, { q: 1, n: q.n, m: q.m, size, p: p.name, s: s.title });
        (ply ? sheets : sticks)[q.m] ??= [];
        (ply ? sheets : sticks)[q.m].push({ s: size, n: q.n, p: p.name });
        screws += ply ? Math.ceil(((dim[0] + dim[1]) * 2) / 8) : 4;
        if (q.c) {
          const col = q.c === 1 ? p.c1 : q.c === 2 ? p.c2 : q.c;
          if (ply) {
            const A = dim[0] * dim[1];
            if (q.split && q.y - q.sy / 2 < q.split) {
              const f = Math.min(1, (q.split - (q.y - q.sy / 2)) / q.sy);
              sm(p.c2, A * f);
              sm(col, A * (1 - f));
            } else sm(col, A);
          } else sm(col, 2 * dim[0] * (dim[1] + dim[2]));
        }
      }
      if (p.type === 'door') sm(p.c2, 36 * 80 * 2);
    }
  const K = 0.125,
    items = [],
    bars = [],
    lay = [];
  for (const m of Object.keys(sticks).sort()) {
    const bins = [];
    for (const it of sticks[m].sort((a, b) => b.s[0] - a.s[0])) {
      let b = bins.find(b => b.left >= it.s[0]);
      if (!b) {
        const L = [96, 120, 144, 192].find(v => v >= it.s[0] - 0.01);
        b = { L, left: L, c: [] };
        bins.push(b);
      }
      b.left -= it.s[0] + K;
      b.c.push(it.s[0]);
    }
    for (const L of [96, 120, 144, 192]) {
      const n = bins.filter(b => b.L === L);
      if (n.length)
        items.push({
          k: m + '-' + L,
          n: `${m} × ${L / 12} ft`,
          q: n.length,
          p: (PRICE[m] * L) / 12,
        });
    }
    bars.push([m, bins]);
  }
  for (const m of Object.keys(sheets).sort()) {
    const bins = [];
    for (const it of sheets[m].sort((a, b) => b.s[0] * b.s[1] - a.s[0] * a.s[1])) {
      let best = null;
      const tryB = B =>
        B.free.forEach((f, i) => {
          for (const [a, b] of [
            [it.s[0], it.s[1]],
            [it.s[1], it.s[0]],
          ])
            if (a <= f[2] + 0.01 && b <= f[3] + 0.01) {
              const sc = Math.min(f[2] - a, f[3] - b);
              if (!best || sc < best.sc) best = { B, i, a, b, sc };
            }
        });
      bins.forEach(tryB);
      if (!best) {
        const B = { free: [[0, 0, 96, 48]], c: [] };
        bins.push(B);
        tryB(B);
      }
      const { B, i, a, b } = best,
        [x, y, w, h] = B.free.splice(i, 1)[0];
      B.c.push([x, y, a, b]);
      const rw = w - a - K,
        rh = h - b - K;
      if (rw > rh) {
        if (rw > 1) B.free.push([x + a + K, y, rw, h]);
        if (rh > 1) B.free.push([x, y + b + K, a, rh]);
      } else {
        if (rh > 1) B.free.push([x, y + b + K, w, rh]);
        if (rw > 1) B.free.push([x + a + K, y, rw, b]);
      }
    }
    items.push({ k: m, n: MATERIALS[m] + ', 4 × 8 ft', q: bins.length, p: PRICE[m] });
    lay.push([m, bins]);
  }
  if (area) items.push({ k: 'primer', n: 'Primer, gallon', q: Math.ceil(area / 300), p: 28 });
  for (const [c, a] of Object.entries(paint)) {
    if (a < 0.5) continue;
    let q = Math.ceil(((a * 2) / 350) * 4),
      g = Math.floor(q / 4);
    q %= 4;
    if (q === 3) {
      g++;
      q = 0;
    }
    const n = `Paint ${c}`;
    if (g) items.push({ k: 'gal', id: c, c, n: n + ', gallon', q: g, p: 38 });
    if (q) items.push({ k: 'qt', c, n: n + ', quart', q, p: 18 });
  }
  if (screws) {
    items.push({ k: 'screws', n: 'Wood screws, box of 100', q: Math.ceil(screws / 100), p: 12 });
    items.push({ k: 'glue', n: 'Wood glue, 16 oz', q: Math.ceil(cuts.size / 60), p: 8 });
  }
  if (braces) items.push({ k: 'brace', n: 'Stage brace and weight', q: braces, p: 35 });
  if (doors) {
    items.push({ k: 'door', n: 'Hollow-core door, 36 × 80 in', q: doors, p: 75 });
    items.push({ k: 'knob', n: 'Hinges and knob set', q: doors, p: 30 });
  }
  for (const [n, q] of Object.entries(buy)) items.push({ k: 'buy-' + n, n, q, p: 60 });
  for (const i of items) i.p = prices[i.k] ?? i.p;
  return {
    cuts: [...cuts.values()],
    items,
    lay,
    warn: [...new Set(warn)],
    area,
    total: items.reduce((t, i) => t + i.q * i.p, 0),
  };
}

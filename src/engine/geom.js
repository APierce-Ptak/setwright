// Floor footprints of pieces and whether two footprints overlap (separating-axis test).
import { DEGREE } from './units.js';
export const footprint = (p, m = 0) => {
  const a = p.rot * DEGREE,
    c = Math.cos(a),
    n = Math.sin(a),
    w = p.w / 2 + m,
    d = p.d / 2 + m;
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([x, z]) => [p.x + c * x + n * z, p.z - n * x + c * z]);
};
export const footprintsOverlap = (a, b) => {
  for (const q of [a, b])
    for (let i = 0; i < 4; i++) {
      const e = [q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]],
        n = [-e[1], e[0]],
        l = Math.hypot(...n) || 1,
        f = g => g.map(v => (v[0] * n[0] + v[1] * n[1]) / l),
        A = f(a),
        C = f(b);
      if (Math.min(Math.max(...A), Math.max(...C)) - Math.max(Math.min(...A), Math.min(...C)) < 1.5)
        return false;
    }
  return true;
};

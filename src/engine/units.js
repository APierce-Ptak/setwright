// Units, number and text helpers. No DOM.
// ---------- helpers ----------
export const D = Math.PI / 180;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
export const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : d);
export const lin = h => [1, 3, 5].map(i => (parseInt(h.substr(i, 2), 16) / 255) ** 2.2);
export const shade = (c, k) =>
  '#' +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(c.substr(i, 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
// inches -> 4'-6 1/2"
export const frac = v => {
  let n = Math.round(v * 16),
    w = Math.floor(n / 16),
    r = n % 16,
    d = 16;
  if (!r) return '' + w;
  while (r % 2 === 0) {
    r /= 2;
    d /= 2;
  }
  return (w ? w + ' ' : '') + r + '/' + d;
};
export const ft = v => {
  const s = v < 0 ? '-' : '';
  v = Math.abs(v);
  let f = Math.floor(v / 12 + 1e-6),
    i = v - f * 12;
  if (16 * i < 0.5) i = 0;
  return s + (f ? f + "'" + (i ? ' ' + frac(i) + '"' : '') : frac(i) + '"');
};
export const parseFt = t => {
  t = String(t).trim().replace(/[′’]/g, "'").replace(/[″”]/g, '"');
  const sg = t[0] === '-' ? -1 : 1;
  t = t.replace(/^-/, '');
  const m = t.match(
    /^(?:([\d.]+)\s*(?:'|ft))?\s*-?\s*(?:([\d.]+)(?:\s+(\d+)\/(\d+))?\s*(?:"|in)?)?$/,
  );
  if (!m || (!m[1] && !m[2])) return NaN;
  return sg * ((+m[1] || 0) * 12 + (+m[2] || 0) + (m[3] ? m[3] / m[4] : 0));
};

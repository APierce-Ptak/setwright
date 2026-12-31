// Units, numbers, colors and text. Lengths are inches everywhere; these turn them into what a
// carpenter reads (4' 6 1/2") and back. No DOM.

// Radians in one degree: degrees * DEGREE gives radians.
export const DEGREE = Math.PI / 180;

// Text made safe to put inside HTML, including attribute values.
export const esc = text =>
  String(text ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// One CSV cell, quoted. A spreadsheet runs a cell starting with = + - @ (or a tab or line break)
// as a formula, so such cells get a leading apostrophe.
export const csvCell = value => {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
};

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// The value as a number, or fallback if it is not one (empty text and null are not numbers).
export const numberOr = (value, fallback) =>
  Number.isFinite(+value) && value !== null && value !== '' ? +value : fallback;

// A #rrggbb color in lowercase, or fallback if the text is not one.
export const validColor = (color, fallback) =>
  /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : fallback;

// A #rrggbb color as linear light values [r, g, b] from 0 to 1, for the 3D view's lighting.
export const linearRgb = color =>
  [1, 3, 5].map(i => (parseInt(color.substr(i, 2), 16) / 255) ** 2.2);

// A #rrggbb color with each channel multiplied by factor (below 1 is darker).
export const shadeColor = (color, factor) =>
  '#' +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(color.substr(i, 2), 16) * factor)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

// Inches to the nearest 1/16, in lowest terms: 4.5 gives "4 1/2", 0.25 gives "1/4", 3 gives "3".
export const formatFraction = inches => {
  const sixteenths = Math.round(inches * 16);
  const whole = Math.floor(sixteenths / 16);
  let numerator = sixteenths % 16;
  let denominator = 16;
  if (!numerator) return '' + whole;
  while (numerator % 2 === 0) {
    numerator /= 2;
    denominator /= 2;
  }
  return (whole ? whole + ' ' : '') + numerator + '/' + denominator;
};

// Inches as feet and inches: 54.5 gives 4' 6 1/2", 48 gives 4', 9 gives 9".
export const feetAndInches = inches => {
  const sign = inches < 0 ? '-' : '';
  const size = Math.abs(inches);
  const feet = Math.floor(size / 12 + 1e-6);
  let rest = size - feet * 12;
  if (16 * rest < 0.5) rest = 0; // less than 1/32 in rounds away
  if (!feet) return sign + formatFraction(rest) + '"';
  return sign + feet + "'" + (rest ? ' ' + formatFraction(rest) + '"' : '');
};

// What a person typed, in inches: 4' 6", 4'-6 1/2", 4 ft 6 in, 54, 54.5", -3'. NaN if none of
// those. Curly quotes and primes count as feet and inch marks.
export const parseFeetAndInches = typed => {
  let text = String(typed).trim().replace(/[′’]/g, "'").replace(/[″”]/g, '"');
  const sign = text[0] === '-' ? -1 : 1;
  text = text.replace(/^-/, '');
  const match = text.match(
    /^(?:([\d.]+)\s*(?:'|ft))?\s*-?\s*(?:([\d.]+)(?:\s+(\d+)\/(\d+))?\s*(?:"|in)?)?$/,
  );
  if (!match || (!match[1] && !match[2])) return NaN;
  const [, feet, inches, numerator, denominator] = match;
  return sign * ((+feet || 0) * 12 + (+inches || 0) + (numerator ? numerator / denominator : 0));
};

// Dollars a person typed: '$1,500' reads as 1500; empty, negative or nonsense is 0 (none).
export const parseDollars = text =>
  Math.max(0, parseFloat(String(text).replace(/[$,\s]/g, '')) || 0);

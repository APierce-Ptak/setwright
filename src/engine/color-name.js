// A paint color in plain words ("dark green", "cream", "grayish blue"), worked out from its hue,
// lightness and saturation, so a painter can read the buying list. The hex code stays beside it
// for matching. No DOM.

// Hue names by where each range ends, in degrees; red wraps around 0.
const HUES = [
  [15, 'red'],
  [45, 'orange'],
  [70, 'yellow'],
  [165, 'green'],
  [195, 'teal'],
  [255, 'blue'],
  [290, 'purple'],
  [345, 'magenta'],
  [360, 'red'],
];
// Below these a color reads as gray: chroma (max - min channel) or saturation.
const NEUTRAL_CHROMA = 0.06;
const NEUTRAL_SATURATION = 0.12;
// Below these saturations a hue reads as muted: browns, tans and creams for warm hues, "grayish"
// for the rest. Reds stay red longer than oranges do.
const MUTED = { red: 0.35, orange: 0.5, yellow: 0.5, other: 0.25 };
const WARM = new Set(['red', 'orange', 'yellow']);

// Anything but a #rrggbb code is 'unnamed': pieces are not always cleaned when this runs.
export function colorName(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 'unnamed';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const chroma = max - min;
  const saturation = chroma / (1 - Math.abs(2 * lightness - 1));
  if (chroma < NEUTRAL_CHROMA || saturation < NEUTRAL_SATURATION) return neutralName(lightness);
  const [, hue] = HUES.find(([upTo]) => hueOf(r, g, b, max, chroma) < upTo);
  if (WARM.has(hue)) return warmName(hue, lightness, saturation);
  if (saturation < MUTED.other) return shade(lightness, `grayish ${hue}`);
  return shade(lightness, hue);
}

// Reds, oranges and yellows: muted ones are creams, tans and browns; light vivid reds are pink.
function warmName(hue, lightness, saturation) {
  if (hue !== 'red' && lightness > 0.75 && saturation < 0.8) return 'cream';
  if (saturation < MUTED[hue]) return lightness > 0.55 ? 'tan' : shade(lightness, 'brown');
  if (hue === 'orange' && lightness < 0.45) return shade(lightness, 'brown');
  if (hue === 'yellow' && lightness < 0.4) return shade(lightness, 'olive');
  if (hue === 'red' && lightness > 0.7) return 'pink';
  return shade(lightness, hue);
}

// Hue in degrees, 0 to 360.
function hueOf(r, g, b, max, chroma) {
  const sector =
    max === r
      ? ((g - b) / chroma + 6) % 6
      : max === g
        ? (b - r) / chroma + 2
        : (r - g) / chroma + 4;
  return sector * 60;
}

// "dark green", "green", "light green" by lightness.
function shade(lightness, name) {
  if (lightness < 0.2) return `very dark ${name}`;
  if (lightness < 0.35) return `dark ${name}`;
  if (lightness < 0.6) return name;
  if (lightness < 0.8) return `light ${name}`;
  return `pale ${name}`;
}

function neutralName(lightness) {
  if (lightness < 0.12) return 'black';
  if (lightness < 0.35) return 'dark gray';
  if (lightness < 0.65) return 'gray';
  if (lightness < 0.85) return 'light gray';
  return lightness < 0.95 ? 'off-white' : 'white';
}

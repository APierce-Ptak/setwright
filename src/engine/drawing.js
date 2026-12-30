// Helpers shared by the ground plans and build sheets: 11 x 17 sheets drawn as SVG measured in
// inches of paper, and the printable page that holds them. Every text from the project may come
// from an AI or an imported file, so svgText escapes it. No DOM.
import { esc } from './units.js';

// A number for an SVG attribute, to 1/1000 in.
export const svgNumber = value => (+value).toFixed(3);
export const svgPoint = ([x, y]) => svgNumber(x) + ',' + svgNumber(y);

// A line of text at x, y (inches), size in inches, with any further attributes.
export const svgText = (x, y, size, text, attributes = '') =>
  `<text x="${svgNumber(x)}" y="${svgNumber(y)}" font-size="${size}" ${attributes}>` +
  `${esc(text)}</text>`;

// Text cut to at most max characters, ending with … when cut.
export const truncate = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

// One 11 x 17 landscape sheet with its border. style is CSS for the sheet's classes.
export const sheetSvg = (style, elements) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="17in" height="11in" viewBox="0 0 17 11" ` +
  `font-family="Arial, Helvetica, sans-serif">
<style>${style}</style>
<rect x=".5" y=".5" width="16" height="10" fill="none" stroke="#000" stroke-width=".02"/>
${elements.join('\n')}
</svg>`;

// Sheets as one HTML page to print, one sheet per page. It allows no scripts and loads nothing.
export const printablePage = (title, sheets) =>
  `<!DOCTYPE html><html><head><meta charset="utf-8">` +
  `<meta http-equiv="Content-Security-Policy" ` +
  `content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(title)}</title><style>@page{size:17in 11in;margin:0}html,body{margin:0}` +
  `svg{display:block;width:17in;height:11in;break-after:page}</style></head><body>
${sheets.join('\n')}</body></html>`;

// The bottom line of every sheet's title block.
export const sheetFooter = (x, y, page, pages) => [
  svgText(x, y, 0.09, `Sheet ${page} of ${pages}`),
  svgText(16.4, y, 0.09, 'Drawn with Setwright', 'text-anchor="end" fill="#555"'),
];

// Red warning text: never claim the drawing is engineered (CLAUDE.md).
export const warningText = (x, y, text) => svgText(x, y, 0.085, text, 'fill="#a3142a"');

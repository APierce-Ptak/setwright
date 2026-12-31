// Script files in: Final Draft (.fdx), Fountain, plain text, and the text of a PDF. Imported files
// are hostile data: the XML reader is strict and bounded and refuses document type declarations
// (which can read local files or expand without limit). No DOM, so it runs anywhere.

// A line that starts a scene: ACT, SCENE, INT., EXT., INT/EXT or I/E, capitalized (Act or ACT),
// so a wrapped line that happens to begin "scene is" or "act now" is not taken for a heading.
export const HEADING = /^(ACT\b|Act\b|SCENE\b|Scene\b|INT\.|EXT\.|INT\/EXT|I\/E\b)/;

// ---------- XML ----------

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const MAX_XML_LENGTH = 20 * 1024 * 1024;

// Text with its entities (&amp; &#8212; &#x41;) turned into characters. A number that is not a
// valid character becomes nothing; an unknown name is refused.
const decodeEntities = text =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const hex = entity[1] === 'x' || entity[1] === 'X';
      const code = hex ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      const valid = code > 0 && code < 0x110000 && !(code >= 0xd800 && code < 0xe000);
      return valid ? String.fromCodePoint(code) : '';
    }
    if (Object.hasOwn(NAMED_ENTITIES, entity)) return NAMED_ENTITIES[entity];
    throw Error('xml: unknown entity &' + entity + ';');
  });

// A small XML reader: elements, attributes, text, CDATA and comments, nothing else. Returns the
// root element as { name, attrs, kids: [element or string] }. Throws on anything malformed, too
// large, too deep or with too many elements.
export function readXml(source, { maxNodes = 500000, maxDepth = 64 } = {}) {
  if (typeof source !== 'string') throw Error('xml: not text');
  if (source.length > MAX_XML_LENGTH) throw Error('xml: too large');
  let at = 0;
  let elements = 0;
  const root = { name: '', attrs: {}, kids: [] };
  const open = [root]; // the elements not yet closed, innermost last
  const current = () => open[open.length - 1];
  while (at < source.length) {
    const tagStart = source.indexOf('<', at);
    if (tagStart < 0) {
      if (source.slice(at).trim()) throw Error('xml: text after the root');
      break;
    }
    if (tagStart > at) {
      const text = source.slice(at, tagStart);
      if (open.length > 1) current().kids.push(decodeEntities(text));
      else if (text.trim()) throw Error('xml: text outside the root');
    }
    if (source.startsWith('<!--', tagStart)) {
      const end = source.indexOf('-->', tagStart + 4);
      if (end < 0) throw Error('xml: open comment');
      at = end + 3;
      continue;
    }
    if (source.startsWith('<![CDATA[', tagStart)) {
      const end = source.indexOf(']]>', tagStart + 9);
      if (end < 0 || open.length < 2) throw Error('xml: bad CDATA');
      current().kids.push(source.slice(tagStart + 9, end));
      at = end + 3;
      continue;
    }
    if (source.startsWith('<?', tagStart)) {
      const end = source.indexOf('?>', tagStart + 2);
      if (end < 0) throw Error('xml: open declaration');
      at = end + 2;
      continue;
    }
    if (source.startsWith('<!', tagStart))
      throw Error('xml: document type declarations are not allowed');
    const tagEnd = source.indexOf('>', tagStart);
    if (tagEnd < 0) throw Error('xml: open tag');
    const tag = source.slice(tagStart + 1, tagEnd);
    at = tagEnd + 1;
    if (tag[0] === '/') {
      const name = tag.slice(1).trim();
      const closing = open.pop();
      if (!closing || closing === root || closing.name !== name)
        throw Error('xml: mismatched </' + name + '>');
      continue;
    }
    const element = parseStartTag(tag);
    if (++elements > maxNodes) throw Error('xml: too many elements');
    if (open.length === 1 && root.kids.length) throw Error('xml: two roots');
    current().kids.push(element);
    if (!tag.endsWith('/')) {
      open.push(element);
      if (open.length > maxDepth + 1) throw Error('xml: nested too deeply');
    }
  }
  if (open.length !== 1) throw Error('xml: unclosed <' + current().name + '>');
  if (!root.kids.length) throw Error('xml: empty');
  return root.kids[0];
}

// <Name attr="value" other='value'> (or ending in />), without the angle brackets.
function parseStartTag(tag) {
  const match = /^([A-Za-z_][\w.:-]*)([\s\S]*?)\/?$/.exec(tag);
  if (!match) throw Error('xml: bad tag');
  const attrs = {};
  const attribute = /\s*([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/gy;
  const rest = match[2];
  let parsedTo = 0;
  let found;
  attribute.lastIndex = 0;
  while ((found = attribute.exec(rest))) {
    attrs[found[1]] = decodeEntities(found[3] ?? found[4]);
    parsedTo = attribute.lastIndex;
  }
  if (rest.slice(parsedTo).trim()) throw Error('xml: bad attributes');
  return { name: match[1], attrs, kids: [] };
}

const childElements = (element, name) =>
  element.kids.filter(kid => typeof kid === 'object' && kid.name === name);
const textOf = element =>
  element.kids.map(kid => (typeof kid === 'string' ? kid : textOf(kid))).join('');

// ---------- Final Draft ----------

// Final Draft to script lines: scene headings in capitals with a blank line before, "NAME:
// dialogue" for each speech (parentheticals included), everything else as written. The title page
// is left out.
export function fdxText(source) {
  const document = readXml(source);
  if (document.name !== 'FinalDraft') throw Error('fdx: not a Final Draft file');
  const content = childElements(document, 'Content')[0];
  if (!content) throw Error('fdx: no content');
  const paragraphs = childElements(content, 'Paragraph').map(paragraph => ({
    kind: paragraph.attrs.Type || '',
    text: childElements(paragraph, 'Text').map(textOf).join('').trim(),
  }));
  const lines = [];
  for (let i = 0; i < paragraphs.length; i++) {
    const { kind, text } = paragraphs[i];
    if (!text) continue;
    if (kind === 'Character') {
      let speech = text + ':';
      while (paragraphs[i + 1] && /^(Dialogue|Parenthetical)$/.test(paragraphs[i + 1].kind))
        speech += ' ' + paragraphs[++i].text;
      lines.push(speech);
    } else lines.push(kind === 'Scene Heading' ? '\n' + text.toUpperCase() : text);
  }
  if (!lines.length) throw Error('fdx: empty');
  return lines.join('\n').trim();
}

// Any script file as text. Fountain and plain text are already lines.
export function scriptText(name, text) {
  return /\.fdx$/i.test(name) ? fdxText(text) : text;
}

// ---------- PDF ----------
// pdf.js (desktop/pdf.mjs) gives each page as text pieces with positions: { str, x, y, w, h }, y
// up from the bottom. pdfLayout() rebuilds script lines: wrapped lines joined, page numbers and
// "(CONTINUED)" marks dropped, scene headings set apart, and a character cue followed by speech
// turned into "NAME: speech".

// Page numbers, (CONTINUED), (MORE) and the like.
const PAGE_FURNITURE =
  /^(\d{1,4}\.?|page \d+( of \d+)?|\(?continued\)?:?|\(more\)|cont(inued|'d)\.?|\d+\s*\(continued\))$/i;
const SPEECH_GAP = 1.5; // a gap over this many line spaces starts a new paragraph

// The character's name if the line is a cue ("EDITH", "EDITH (CONT'D)"), else ''.
const cueName = text => {
  const name = text.replace(/\s*\((cont'?d|continued|v\.o\.|o\.s\.|o\.c\.)\)\s*$/i, '').trim();
  const looksLikeName =
    name.length >= 2 &&
    name.length <= 40 &&
    /[A-Z]/.test(name) &&
    name === name.toUpperCase() &&
    !/[.!?:]$/.test(name) &&
    !HEADING.test(name) &&
    /^[A-Z][A-Z0-9 .'&-]*$/.test(name);
  return looksLikeName ? name : '';
};

// One page's pieces as lines, top to bottom: { t, x, y, h }. Pieces at about the same height are
// one line; a gap wider than a little of the text height becomes a space.
function pageLines(items) {
  const pieces = items
    .filter(
      piece =>
        piece &&
        typeof piece.str === 'string' &&
        piece.str.trim() &&
        Number.isFinite(piece.x) &&
        Number.isFinite(piece.y),
    )
    .map(piece => ({
      ...piece,
      h: piece.h > 0 ? piece.h : 10,
      w: piece.w > 0 ? piece.w : piece.str.length * (piece.h || 10) * 0.5,
    }));
  pieces.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const piece of pieces) {
    const line = lines.find(l => Math.abs(l.y - piece.y) <= Math.max(l.h, piece.h) * 0.45);
    if (line) line.items.push(piece);
    else lines.push({ y: piece.y, h: piece.h, items: [piece] });
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map(line => {
      line.items.sort((a, b) => a.x - b.x);
      let text = '';
      let end = null;
      for (const piece of line.items) {
        const gap = end !== null && piece.x - end > piece.h * 0.15;
        if (gap && !text.endsWith(' ') && !piece.str.startsWith(' ')) text += ' ';
        text += piece.str;
        end = piece.x + piece.w;
      }
      return { t: text.replace(/\s+/g, ' ').trim(), x: line.items[0].x, y: line.y, h: line.h };
    })
    .filter(line => line.t);
}

// A line that repeats at the top or bottom of most pages (60%, with 3 or more pages) is a running
// header or footer. Numbers count as the same, so "Page 3" matches "Page 4".
function runningHeadersAndFooters(pages) {
  const atEdge = new Map();
  for (const lines of pages)
    for (const line of [lines[0], lines[lines.length - 1]])
      if (line) {
        const key = line.t.replace(/\d+/g, '#');
        atEdge.set(key, (atEdge.get(key) || 0) + 1);
      }
  return new Set(
    [...atEdge]
      .filter(([, count]) => pages.length >= 3 && count >= pages.length * 0.6)
      .map(([key]) => key),
  );
}

// Single line spacing across the whole script: the tight end of the gaps between lines, since
// scripts double-space between blocks.
function lineSpacing(pages) {
  const gaps = pages
    .flatMap(lines => lines.slice(1).map((line, i) => lines[i].y - line.y))
    .filter(gap => gap > 0)
    .sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 4)] || 12;
}

export function pdfLayout(pages, { maxPages = 400 } = {}) {
  const pageList = (Array.isArray(pages) ? pages : [])
    .slice(0, maxPages)
    .map(page => pageLines(Array.isArray(page) ? page : []));
  const running = runningHeadersAndFooters(pageList);
  const step = lineSpacing(pageList);
  const out = [];
  let paragraph = null; // the paragraph or speech being built
  let speaking = false; // whether that paragraph is a speech
  for (const allLines of pageList) {
    const lines = allLines.filter(
      line => !PAGE_FURNITURE.test(line.t) && !running.has(line.t.replace(/\d+/g, '#')),
    );
    lines.forEach((line, i) => {
      const newParagraph = i === 0 || lines[i - 1].y - line.y > step * SPEECH_GAP;
      if (HEADING.test(line.t)) {
        out.push('\n' + line.t.toUpperCase());
        paragraph = null;
        speaking = false;
        return;
      }
      const name = cueName(line.t);
      const next = lines[i + 1];
      const cueFollowedBySpeech =
        name &&
        next &&
        !cueName(next.t) &&
        !HEADING.test(next.t) &&
        next.y < line.y &&
        line.y - next.y <= step * SPEECH_GAP;
      if (cueFollowedBySpeech) {
        // "THOMAS (CONT'D)" right after Thomas spoke carries the same speech on, usually across a
        // page break.
        const last = out[out.length - 1];
        const continued = /\(cont'?d\)|\(continued\)/i.test(line.t);
        if (continued && speaking && last?.t?.startsWith(name + ':')) {
          paragraph = last;
          return;
        }
        paragraph = { t: name + ':' };
        out.push(paragraph);
        speaking = true;
        return;
      }
      if (paragraph && !newParagraph) {
        paragraph.t += (paragraph.t.endsWith('-') ? '' : ' ') + line.t;
        return;
      }
      paragraph = { t: line.t };
      out.push(paragraph);
      speaking = false;
    });
  }
  const text = out
    .map(item => (typeof item === 'string' ? item : item.t))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) throw Error('pdf: no text found. It may be a scanned image.');
  return text;
}

// ---------- pasted text ----------

// The most characters a script line holds in a project (clean() keeps no more).
export const LONGEST_LINE = 800;

// Script text as lines to read. A script that separates paragraphs with blank lines and wraps
// them (as Project Gutenberg and copied documents do) gets one line per paragraph, so each line is
// a whole speech or direction. A script without blank lines is kept a line per line. A line longer
// than a project holds (a long soliloquy) is split at sentence ends, so no words are lost.
export function scriptLines(text) {
  return readLines(text).flatMap(splitLongLine);
}

function readLines(text) {
  // Blank lines at the start and end are not paragraph breaks.
  const lines = String(text).trim().split(/\r?\n/);
  const hasParagraphs = lines.some(line => !line.trim());
  if (!hasParagraphs) return lines.map(line => line.trim()).filter(Boolean);
  return String(text)
    .split(/\r?\n\s*\r?\n/)
    .map(paragraph =>
      paragraph
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean);
}

// A line in pieces of at most LONGEST_LINE characters: cut after the last sentence end that fits
// (past the first quarter), else at the last space, else (one unbroken run) at the limit.
function splitLongLine(line) {
  const pieces = [];
  let rest = line;
  while (rest.length > LONGEST_LINE) {
    const head = rest.slice(0, LONGEST_LINE + 1);
    const sentenceEnd = Math.max(
      ...[...head.matchAll(/[.!?]['’”)]*(?=\s)/g)].map(m => m.index + m[0].length),
      0,
    );
    const space = head.lastIndexOf(' ');
    // A sentence end too near the start (a speaker's "MACBETH.") would leave a tiny line.
    const cut = sentenceEnd > LONGEST_LINE / 4 ? sentenceEnd : space > 0 ? space : LONGEST_LINE;
    pieces.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  return [...pieces, rest];
}

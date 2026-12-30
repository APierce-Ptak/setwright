// Script files in: Final Draft (.fdx), Fountain and plain text. No DOM, so it runs anywhere.
// Imported files are hostile data: the XML reader is strict, bounded, and refuses document type
// declarations.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '';
    }
    if (Object.hasOwn(ENT, e)) return ENT[e];
    throw Error('xml: unknown entity &' + e + ';');
  });

// A small XML reader: elements, attributes, text, CDATA and comments. Returns the root element as
// {name, attrs, kids:[element or string]}. Throws on anything malformed.
export function readXml(src, { maxNodes = 500000, maxDepth = 64 } = {}) {
  if (typeof src !== 'string') throw Error('xml: not text');
  if (src.length > 20 * 1024 * 1024) throw Error('xml: too large');
  let i = 0,
    nodes = 0;
  const root = { name: '', attrs: {}, kids: [] },
    stack = [root];
  const top = () => stack[stack.length - 1];
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) {
      if (src.slice(i).trim()) throw Error('xml: text after the root');
      break;
    }
    if (lt > i) {
      const t = src.slice(i, lt);
      if (stack.length > 1) top().kids.push(decode(t));
      else if (t.trim()) throw Error('xml: text outside the root');
    }
    if (src.startsWith('<!--', lt)) {
      const e = src.indexOf('-->', lt + 4);
      if (e < 0) throw Error('xml: open comment');
      i = e + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', lt)) {
      const e = src.indexOf(']]>', lt + 9);
      if (e < 0 || stack.length < 2) throw Error('xml: bad CDATA');
      top().kids.push(src.slice(lt + 9, e));
      i = e + 3;
      continue;
    }
    if (src.startsWith('<?', lt)) {
      const e = src.indexOf('?>', lt + 2);
      if (e < 0) throw Error('xml: open declaration');
      i = e + 2;
      continue;
    }
    if (src.startsWith('<!', lt)) throw Error('xml: document type declarations are not allowed');
    const gt = src.indexOf('>', lt);
    if (gt < 0) throw Error('xml: open tag');
    const body = src.slice(lt + 1, gt);
    if (body[0] === '/') {
      const name = body.slice(1).trim(),
        el = stack.pop();
      if (!el || el === root || el.name !== name) throw Error('xml: mismatched </' + name + '>');
      i = gt + 1;
      continue;
    }
    const self = body.endsWith('/'),
      m = /^([A-Za-z_][\w.:-]*)([\s\S]*?)\/?$/.exec(body);
    if (!m) throw Error('xml: bad tag');
    const attrs = {},
      re = /\s*([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/gy;
    let rest = m[2],
      k = 0,
      a;
    re.lastIndex = 0;
    while ((a = re.exec(rest))) {
      attrs[a[1]] = decode(a[3] ?? a[4]);
      k = re.lastIndex;
    }
    if (rest.slice(k).trim()) throw Error('xml: bad attributes');
    if (++nodes > maxNodes) throw Error('xml: too many elements');
    const el = { name: m[1], attrs, kids: [] };
    if (stack.length === 1 && root.kids.length) throw Error('xml: two roots');
    top().kids.push(el);
    if (!self) {
      stack.push(el);
      if (stack.length > maxDepth + 1) throw Error('xml: nested too deeply');
    }
    i = gt + 1;
  }
  if (stack.length !== 1) throw Error('xml: unclosed <' + top().name + '>');
  if (!root.kids.length) throw Error('xml: empty');
  return root.kids[0];
}
const kids = (el, name) => el.kids.filter(k => typeof k === 'object' && k.name === name);
const textOf = el => el.kids.map(k => (typeof k === 'string' ? k : textOf(k))).join('');

// Final Draft to script lines: scene headings in capitals with a blank line before,
// "NAME: dialogue" for each speech (parentheticals included), everything else as written.
export function fdxText(src) {
  const fd = readXml(src);
  if (fd.name !== 'FinalDraft') throw Error('fdx: not a Final Draft file');
  const content = kids(fd, 'Content')[0];
  if (!content) throw Error('fdx: no content');
  const c = kids(content, 'Paragraph').map(p => ({
      k: p.attrs.Type || '',
      t: kids(p, 'Text').map(textOf).join('').trim(),
    })),
    out = [];
  for (let i = 0; i < c.length; i++) {
    if (!c[i].t) continue;
    if (c[i].k === 'Character') {
      let l = c[i].t + ':';
      while (c[i + 1] && /^(Dialogue|Parenthetical)$/.test(c[i + 1].k)) l += ' ' + c[++i].t;
      out.push(l);
    } else out.push(c[i].k === 'Scene Heading' ? '\n' + c[i].t.toUpperCase() : c[i].t);
  }
  if (!out.length) throw Error('fdx: empty');
  return out.join('\n').trim();
}

// Any script file as text. Fountain and plain text are already lines.
export function scriptText(name, t) {
  return /\.fdx$/i.test(name) ? fdxText(t) : t;
}

// ---------- PDF scripts ----------
// pdf.js (desktop/pdf.mjs) gives each page as text pieces with positions: {str, x, y, w, h}, y up
// from the bottom.
// pdfLayout() rebuilds script lines: wrapped lines joined, page numbers and "(CONTINUED)" marks
// dropped,
// scene headings set apart, and a character cue followed by speech turned into "NAME: speech".
const HEAD = /^(int\.|ext\.|int\/ext|i\/e\b|act\b|scene\b)/i;
const FURNITURE =
  /^(\d{1,4}\.?|page \d+( of \d+)?|\(?continued\)?:?|\(more\)|cont(inued|'d)\.?|\d+\s*\(continued\))$/i;
const cueName = t => {
  const s = t.replace(/\s*\((cont'?d|continued|v\.o\.|o\.s\.|o\.c\.)\)\s*$/i, '').trim();
  return s.length >= 2 &&
    s.length <= 40 &&
    /[A-Z]/.test(s) &&
    s === s.toUpperCase() &&
    !/[.!?:]$/.test(s) &&
    !HEAD.test(s) &&
    /^[A-Z][A-Z0-9 .'&-]*$/.test(s)
    ? s
    : '';
};

// One page's pieces as lines, top to bottom: {t, x, y, h}.
function pageLines(items) {
  const it = items
    .filter(
      q =>
        q &&
        typeof q.str === 'string' &&
        q.str.trim() &&
        Number.isFinite(q.x) &&
        Number.isFinite(q.y),
    )
    .map(q => ({
      ...q,
      h: q.h > 0 ? q.h : 10,
      w: q.w > 0 ? q.w : q.str.length * (q.h || 10) * 0.5,
    }));
  it.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const q of it) {
    const l = lines.find(l => Math.abs(l.y - q.y) <= Math.max(l.h, q.h) * 0.45);
    if (l) l.items.push(q);
    else lines.push({ y: q.y, h: q.h, items: [q] });
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map(l => {
      l.items.sort((a, b) => a.x - b.x);
      let t = '',
        end = null;
      for (const q of l.items) {
        if (end !== null && q.x - end > q.h * 0.15 && !t.endsWith(' ') && !q.str.startsWith(' '))
          t += ' ';
        t += q.str;
        end = q.x + q.w;
      }
      return { t: t.replace(/\s+/g, ' ').trim(), x: l.items[0].x, y: l.y, h: l.h };
    })
    .filter(l => l.t);
}

export function pdfLayout(pages, { maxPages = 400 } = {}) {
  const P = (Array.isArray(pages) ? pages : [])
    .slice(0, maxPages)
    .map(p => pageLines(Array.isArray(p) ? p : []));
  // A line that repeats at the top or bottom of most pages is a running header or footer.
  const edge = new Map();
  for (const ls of P)
    for (const l of [ls[0], ls[ls.length - 1]])
      if (l) {
        const k = l.t.replace(/\d+/g, '#');
        edge.set(k, (edge.get(k) || 0) + 1);
      }
  const running = new Set(
    [...edge].filter(([, n]) => P.length >= 3 && n >= P.length * 0.6).map(([k]) => k),
  );
  // Single line spacing, across the whole script: the tight end of the gaps, since scripts
  // double-space between blocks.
  const gaps = P.flatMap(ls => ls.slice(1).map((l, i) => ls[i].y - l.y))
      .filter(g => g > 0)
      .sort((a, b) => a - b),
    step = gaps[Math.floor(gaps.length / 4)] || 12;
  const out = [];
  let cur = null,
    speech = false;
  for (const ls0 of P) {
    const ls = ls0.filter(l => !FURNITURE.test(l.t) && !running.has(l.t.replace(/\d+/g, '#')));
    ls.forEach((l, i) => {
      const big = i === 0 || ls[i - 1].y - l.y > step * 1.5;
      if (HEAD.test(l.t)) {
        out.push('\n' + l.t.toUpperCase());
        cur = null;
        speech = false;
        return;
      }
      const name = cueName(l.t),
        next = ls[i + 1];
      if (
        name &&
        next &&
        !cueName(next.t) &&
        !HEAD.test(next.t) &&
        next.y < l.y &&
        l.y - next.y <= step * 1.5
      ) {
        // "THOMAS (CONT'D)" right after Thomas spoke carries the same speech on, usually across a
        // page break.
        const last = out[out.length - 1];
        if (/\(cont'?d\)|\(continued\)/i.test(l.t) && speech && last?.t?.startsWith(name + ':')) {
          cur = last;
          return;
        }
        cur = { t: name + ':' };
        out.push(cur);
        speech = true;
        return;
      }
      if (cur && !big) {
        cur.t += (cur.t.endsWith('-') ? '' : ' ') + l.t;
        return;
      }
      cur = { t: l.t };
      out.push(cur);
      speech = false;
    });
  }
  const text = out
    .map(o => (typeof o === 'string' ? o : o.t))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) throw Error('pdf: no text found. It may be a scanned image.');
  return text;
}

// The two-way link between script words and the set: script edits carried to pieces and props, and
// set changes carried to the script only after asking.

import { has, at, nouns, become, cap, swap, rx, VOC } from '../engine/link.js';
import { TYPES } from '../engine/parts.js';
import { propWords } from '../engine/props.js';
import { esc } from '../engine/units.js';
import { showDialog, typeOptions, byId } from './dom.js';
import { currentScene, app, draw, commitChange, sceneProps, scriptLineOf } from './state.js';

// the script changed: carry it to the set
export function editLine(l, t) {
  const s = currentScene(),
    old = l.t;
  t = t.trim().slice(0, 800);
  app.editingLineId = 0;
  if (t === old) return draw();
  const link = s.pieces.filter(p => p.line === l.id && p.word),
    words = [...new Set(link.map(p => p.word))],
    said = [],
    lost = [];
  if (!t) {
    s.text = s.text.filter(q => q !== l);
    s.pieces.forEach(p => {
      if (p.line === l.id && !p.word) p.line = 0;
    });
    const pm = propsAfter(s, l, old, '');
    commitChange(false, pm);
    if (link.length) askLost(link, true);
    return;
  }
  l.t = t;
  const used = new Set();
  for (const w of words) {
    const g = link.filter(p => p.word === w);
    if (has(t, w)) {
      g.forEach(p => (p.off = false));
      continue;
    }
    const i = at(old, w),
      c = nouns(t)
        .filter(q => !has(old, q.w) && !used.has(q.w))
        .sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i))[0];
    if (c) {
      used.add(c.w);
      g.forEach(p => become(p, c.w, c.t));
      const left = s.text.filter(q => has(q.t, w)).length;
      said.push(
        `The script now says “${c.w}”, so the ${w} on stage changed to match.${left ? ` ${left} other line${left > 1 ? 's' : ''} still say${left > 1 ? '' : 's'} “${w}”.` : ''}`,
      );
      app.selectedPieceId = g[0].id;
    } else lost.push(...g);
  }
  said.push(propsAfter(s, l, old, t));
  commitChange(false, said.filter(Boolean).join(' '));
  if (lost.length) askLost(lost);
}
// "a envelope" becomes "an envelope", and the other way round, keeping a capital A.
export const fixArticle = (t, w) =>
  t.replace(
    new RegExp('\\b(an?) (?=' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b)', 'gi'),
    (m, a) => {
      const n = /^[aeiou]/i.test(w) ? 'an' : 'a';
      return (a[0] === 'A' ? cap(n) : n) + ' ';
    },
  );
// The script changed: carry it to the props on that line. Returns a message for the user, or ''.
function propsAfter(s, l, old, t) {
  const out = [];
  for (const p of sceneProps(s).filter(p => p.line === l.id)) {
    if (!t) {
      p.line = 0;
      p.word = '';
      out.push(`The line for the prop ${p.name} was deleted. It is now unlinked.`);
      continue;
    }
    if (!p.word || has(t, p.word)) {
      p.off = false;
      continue;
    }
    const i = at(old, p.word),
      c = propWords(t)
        .filter(q => !has(old, q.w))
        .sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i))[0];
    if (c) {
      const w = t.substr(c.i, c.w.length);
      out.push(`The script now says “${w}”, so the prop ${p.name} is now ${cap(w.toLowerCase())}.`);
      p.word = w;
      p.name = cap(w.toLowerCase());
    } else
      out.push(
        `The script no longer says “${p.word}”, so the prop ${p.name} is flagged on the Props tab.`,
      );
  }
  return out.join(' ');
}
async function askLost(g, gone) {
  const p = g[0],
    s = currentScene(),
    w = p.word;
  const v = await showDialog(
    gone ? 'That line put a piece on stage' : `The script no longer says “${esc(w)}”`,
    `<p>${g.map(q => esc(q.name)).join(', ')} ${g.length > 1 ? 'were' : 'was'} linked to it. What should happen on stage?</p>${gone ? '' : `<label>Change it to<select id="lostT">${typeOptions(p.type)}</select></label>`}`,
    [
      ...(gone ? [] : [['chg', 'Change the piece']]),
      ['keep', 'Keep it as is'],
      ['del', 'Remove from the set'],
    ],
  );
  if (v === 'del') {
    s.pieces = s.pieces.filter(q => !g.includes(q));
    app.selectedPieceId = 0;
    commitChange();
  } else if (v === 'chg') {
    const t = byId('lostT').value;
    g.forEach(q => {
      swap(q, t);
      q.name = TYPES[t][0];
      q.word = '';
      q.off = false;
    });
    app.selectedPieceId = p.id;
    commitChange();
  } else if (v === 'keep') {
    g.forEach(q => {
      q.word = '';
      q.src = 'idea';
      q.why = q.why || 'Kept by the designer after the script changed.';
      if (gone) q.line = 0;
    });
    commitChange();
  } else draw();
}
// the set changed: offer to carry it to the script
export async function askScript(p, type) {
  const s = currentScene(),
    w = p.word,
    del = !type,
    nw = type ? Object.keys(VOC).find(k => VOC[k] === type) : '';
  const ls = s.text.filter(l => has(l.t, w)),
    also = s.pieces.filter(q => q !== p && q.word === w && ls.some(l => l.id === q.line)),
    keepCase = m =>
      m === m.toUpperCase() ? nw.toUpperCase() : m[0] === m[0].toUpperCase() ? cap(nw) : nw;
  const next = t =>
    del
      ? t
      : t
          .replace(new RegExp(rx(w).source, 'giu'), (m, a, b) => a + keepCase(b))
          .replace(
            new RegExp('\\b(an?) (?=' + nw + '\\b)', 'gi'),
            (m, a) =>
              (/^[aeiou]/i.test(nw) ? 'an' : 'a')[a[0] === 'A' ? 'replace' : 'toString'](
                /^a/,
                'A',
              ) + ' ',
          );
  const v = await showDialog(
    del ? 'The script still mentions this' : 'Change the matching script too?',
    `<p>${del ? `You're removing <b>${esc(p.name)}</b>, but the script says “${esc(w)}”. Edit the wording if it should go.` : `You're changing <b>${esc(p.name)}</b> to <b>${esc(TYPES[type][0].toLowerCase())}</b>. The script says “${esc(w)}”.`}</p>${ls.map((l, i) => `<label>${del ? 'Script line' : `Was: ${esc(l.t)}`}<textarea id="ln${i}" rows="2">${esc(next(l.t))}</textarea></label>`).join('')}${also.length && !del ? `<p class="s">Also linked to this wording: ${also.map(q => esc(q.name)).join(', ')}. ${also.length > 1 ? 'They' : 'It'} will change too if you update the script.</p>` : ''}`,
    del
      ? [
          ['both', 'Remove and save script'],
          ['set', 'Remove from set only'],
          ['', 'Cancel'],
        ].map(x => (x[0] ? x : ['cancel', 'Cancel']))
      : [
          ['both', 'Change set and script'],
          ['set', 'Change set only'],
          ['cancel', 'Cancel'],
        ],
  );
  if (v !== 'both' && v !== 'set') return draw();
  if (del) {
    s.pieces = s.pieces.filter(q => q !== p);
    app.selectedPieceId = 0;
  } else if (v === 'set') {
    swap(p, type);
    p.name = TYPES[type][0];
    p.off = true;
    return commitChange(
      false,
      `Set changed. The script still says “${w}”, so this piece is flagged.`,
    );
  }
  ls.forEach((l, i) => {
    const t = byId('ln' + i)
      .value.trim()
      .slice(0, 800);
    if (t) l.t = t;
  });
  if (!del)
    for (const q of [p, ...also]) {
      const t = scriptLineOf(q)?.t || '',
        n = has(t, nw) ? nw : nouns(t).find(x => x.t === type)?.w;
      if (n) become(q, n, type);
      else if (q === p) {
        swap(q, type);
        q.name = TYPES[type][0];
        if (has(t, w)) q.off = true;
        else {
          q.word = '';
          q.off = false;
        }
      }
    }
  commitChange(false, del ? 'Piece removed and script saved.' : 'Set and script now match.');
}

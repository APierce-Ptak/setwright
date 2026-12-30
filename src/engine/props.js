// Hand props: things actors carry or use, each linked to the script line that calls for it.
// Props are not built, so they have no parts and no place in the cut list. Set pieces come from VOC
// (link.js);
// a word that names a set piece is never also found as a prop.
import { SCRIPT_WORDS, findWord, hasWord, capitalize, pieceWords } from './link.js';

// Words the tool recognizes as props. Each group is one prop name, then the words that mean it.
const GROUPS = {
  letter: 'letter letters note envelope envelopes telegram',
  newspaper: 'newspaper newspapers paper',
  book: 'book books bible diary notebook ledger',
  pen: 'pen quill',
  glass: 'glass glasses goblet goblets',
  cup: 'cup cups teacup teacups mug',
  bottle: 'bottle bottles decanter flask',
  tray: 'tray',
  teapot: 'teapot kettle',
  plate: 'plate plates dish',
  cake: 'cake cakes',
  bread: 'bread loaf',
  sandwiches: 'sandwich sandwiches',
  macaroons: 'macaroon macaroons',
  muffins: 'muffin muffins',
  food: 'food supper',
  wine: 'wine champagne sherry',
  basket: 'basket baskets',
  flowers: 'flowers flower bouquet posy',
  'watering can': 'watering-can watering_can',
  knife: 'knife',
  dagger: 'dagger daggers',
  sword: 'sword swords',
  pistol: 'pistol revolver gun',
  umbrella: 'umbrella',
  'walking stick': 'cane walking-stick walking_stick',
  hat: 'hat hats bonnet',
  coat: 'coat cloak shawl',
  gloves: 'gloves glove',
  handkerchief: 'handkerchief',
  fan: 'fan',
  purse: 'purse handbag bag',
  money: 'money coins coin',
  key: 'key keys',
  ring: 'ring',
  necklace: 'necklace locket',
  watch: 'watch',
  candle: 'candle candles candlestick taper',
  matches: 'match matches',
  cigarette: 'cigarette cigarettes cigar',
  pipe: 'pipe',
  crown: 'crown',
  sceptre: 'sceptre scepter',
  cushion: 'cushion pillow',
  blanket: 'blanket rug_throw',
  toy: 'toy toys doll',
  drum: 'drum',
  telephone: 'telephone phone',
  'christmas tree': 'christmas_tree',
  parcel: 'parcel parcels package',
};
export const PROP_VOC = {};
for (const [name, ws] of Object.entries(GROUPS))
  for (const w of ws.split(' ')) {
    const k = w.replace('_', ' ');
    if (!SCRIPT_WORDS[k]) PROP_VOC[k] = name;
  }

// Props named in one line of text: longest word wins, so "christmas tree" is not also a "tree",
// and a word inside a longer set piece's name ("basket chairs", "book-case") is left to the set.
export function propWords(t) {
  const over = (a, b) => a.i < b.i + b.w.length && b.i < a.i + a.w.length,
    pieces = pieceWords(t);
  const hits = Object.keys(PROP_VOC)
    .map(w => ({ w, i: findWord(t, w), name: PROP_VOC[w] }))
    .filter(q => q.i >= 0 && !pieces.some(p => over(p, q) && p.w.length >= q.w.length));
  const best = hits
    .filter(
      q =>
        !hits.some(
          b =>
            b !== q &&
            b.w.length > q.w.length &&
            b.i <= q.i &&
            b.i + b.w.length >= q.i + q.w.length,
        ),
    )
    .sort((a, b) => a.i - b.i);
  // one of each prop per line
  return best.filter((q, k) => best.findIndex(b => b.name === q.name) === k);
}
// Find props in a scene's script lines. One prop per name per scene: it links to the first line
// that names it,
// and later lines are listed in also. Props already in have are not found again.
// Returns new props (without ids): {name, line, word, also, who, preset, notes, owned, src, why}.
export function findProps(text, have = []) {
  const out = [],
    key = n => n.toLowerCase();
  for (const l of text)
    for (const q of propWords(l.t)) {
      const word = l.t.substr(q.i, q.w.length),
        name = capitalize(q.name),
        known = have.concat(out).find(p => key(p.name) === key(name));
      if (known) {
        if (known.line !== l.id && out.includes(known) && !known.also.includes(l.id))
          known.also.push(l.id);
        if (!known.who && out.includes(known)) known.who = speaker(l.t);
        continue;
      }
      out.push({
        name,
        line: l.id,
        word,
        also: [],
        who: speaker(l.t),
        preset: '',
        notes: '',
        owned: false,
        src: 'script',
        why: '',
      });
    }
  return out;
}
// The character who likely handles a prop: "NORA: Here is the key." or "EDITH burns the letter."
const NOT_NAMES =
  /^(INT|EXT|ACT|SCENE|THE|A|AN|AT|IN|ON|ENTER|EXIT|EXEUNT|MUSIC|LIGHTS|CURTAIN|END|DAY|NIGHT)$/;
export const speaker = t => {
  const m = /^([A-Z][A-Z.'-]+(?: [A-Z][A-Z.'-]+){0,2})(?::| [a-z])/.exec(t);
  if (!m) return '';
  const n = m[1].replace(/\.$/, '');
  if (n.split(' ').some(w => NOT_NAMES.test(w)) || n.length < 2) return '';
  return n.toLowerCase().replace(/(^|[ '-])\w/g, c => c.toUpperCase());
};

// A prop whose word no longer appears in its line.
export const propBroken = (p, text) =>
  !!p.word && (p.off || !hasWord(text.find(l => l.id === p.line)?.t || '', p.word));

// Bound and tidy props from any source (saved file, AI answer). Ids come from next().
export const cleanProps = (list, next) =>
  (Array.isArray(list) ? list : [])
    .filter(p => p && typeof p === 'object')
    .slice(0, 200)
    .map(p => ({
      id: next(),
      name: String(p.name || 'Prop').slice(0, 60),
      line: Number.isFinite(+p.line) ? +p.line : 0,
      word: String(p.word || '').slice(0, 40),
      also: (Array.isArray(p.also) ? p.also : []).map(Number).filter(Number.isFinite).slice(0, 50),
      who: String(p.who || '').slice(0, 60),
      preset: String(p.preset || '').slice(0, 120),
      notes: String(p.notes || '').slice(0, 300),
      owned: !!p.owned,
      src: p.src === 'script' ? 'script' : 'idea',
      why: String(p.why || '').slice(0, 300),
      off: !!p.off,
    }));

// The props list as CSV, one row per prop. Cells that start like a formula get an apostrophe so a
// spreadsheet won't run them.
const cell = v => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};
export function propsCsv(scenes) {
  const rows = [
    ['Scene', 'Prop', 'Used by', 'Script line', 'Starts at', 'Notes', 'In stock', 'Status'],
  ];
  for (const s of scenes)
    for (const p of s.props || []) {
      const l = s.text.find(x => x.id === p.line);
      rows.push([
        s.title,
        p.name,
        p.who,
        (l ? `${l.id}: ${l.t}` : '') + (p.also?.length ? ` (also lines ${p.also.join(', ')})` : ''),
        p.preset,
        p.notes || p.why,
        p.owned ? 'Yes' : 'No',
        propBroken(p, s.text) ? 'Check script' : p.word ? 'Named in script' : 'Suggested',
      ]);
    }
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

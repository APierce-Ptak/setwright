// Hand props: things actors carry or use, each linked to the script line that calls for it. Props
// are not built, so they have no parts and no place in the cut list. Set pieces come from
// SCRIPT_WORDS (link.js); a word that names a set piece is never also found as a prop. No DOM.
import { SCRIPT_WORDS, findWord, hasWord, capitalize, pieceWords, longestMatches } from './link.js';
import { csvCell } from './units.js';

// Words the tool recognizes as props. Each group is one prop name, then the words that mean it.
const PROP_GROUPS = {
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
// Prop word to prop name. An underscore stands for a space. Words that name set pieces are left
// out.
export const PROP_WORDS = {};
for (const [name, words] of Object.entries(PROP_GROUPS))
  for (const word of words.split(' ')) {
    const spaced = word.replace('_', ' ');
    if (!SCRIPT_WORDS[spaced]) PROP_WORDS[spaced] = name;
  }

// Props named in one line of text: longest word wins, so "christmas tree" is not also a "tree",
// and a word inside a longer set piece's name ("basket chairs", "book-case") is left to the set.
// Returns [{ w: the word, i: where it starts, name: the prop }], in order, one of each prop.
export function propWords(text) {
  const overlap = (a, b) => a.i < b.i + b.w.length && b.i < a.i + a.w.length;
  const pieces = pieceWords(text);
  const leftToSet = hit =>
    pieces.some(piece => overlap(piece, hit) && piece.w.length >= hit.w.length);
  const hits = Object.keys(PROP_WORDS)
    .map(word => ({ w: word, i: findWord(text, word), name: PROP_WORDS[word] }))
    .filter(hit => hit.i >= 0 && !leftToSet(hit));
  const best = longestMatches(hits).sort((a, b) => a.i - b.i);
  return best.filter((hit, index) => best.findIndex(other => other.name === hit.name) === index);
}
// Find props in a scene's script lines. One prop per name per scene: it links to the first line
// that names it, and later lines are listed in also. Props already in have are not found again.
// Returns new props (without ids): {name, line, word, also, who, preset, notes, owned, src, why}.
export function findProps(text, have = []) {
  const out = [];
  const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
  const reading = directions(text);
  for (const [index, line] of text.entries()) {
    const { who } = reading[index];
    for (const hit of namedThings(reading[index], propWords)) {
      const word = line.t.substr(hit.i, hit.w.length);
      const name = capitalize(hit.name);
      const known = have.concat(out).find(prop => sameName(prop.name, name));
      if (known) {
        const foundHere = out.includes(known);
        if (known.line !== line.id && foundHere && !known.also.includes(line.id))
          known.also.push(line.id);
        if (!known.who && foundHere) known.who = who;
        continue;
      }
      out.push({
        name,
        line: line.id,
        word,
        also: [],
        who,
        preset: '',
        notes: '',
        owned: false,
        src: 'script',
        why: '',
      });
    }
  }
  return out;
}
// The character who likely handles a prop: "NORA: Here is the key." or "EDITH burns the letter."
const NOT_NAMES =
  /^(INT|EXT|ACT|SCENE|THE|A|AN|AT|IN|ON|ENTER|EXIT|EXEUNT|MUSIC|LIGHTS|CURTAIN|END|DAY|NIGHT)$/;
// Up to three capitalized words at the start of a line, followed by a colon ("NORA: ..."), a full
// stop as stage plays write it ("FREDDY. ...", "MRS. HIGGINS. ..."), or a lowercase verb ("EDITH
// burns ...").
export const speaker = text => {
  const match =
    /^([A-Z][A-Z.'-]*[A-Z'-](?:\.? [A-Z][A-Z.'-]*[A-Z'-]){0,2})(?:[.:](?:\s|$)| [a-z])/.exec(text);
  if (!match) return '';
  const name = match[1].replace(/\.$/, '');
  if (name.split(' ').some(word => NOT_NAMES.test(word)) || name.length < 2) return '';
  return name.toLowerCase().replace(/(^|[ '-])\w/g, letter => letter.toUpperCase());
};

// Everyone who speaks or acts in these lines, in order of first appearance.
export const charactersIn = text => [
  ...new Set(
    directions(text)
      .map(line => line.who)
      .filter(Boolean),
  ),
];

// Reading a script once, top to bottom: for each line, the text that is stage direction (where
// props are named) and who is speaking or acting. Dialogue is left out: "the blanket of the dark"
// is not a prop. A cue alone on its line ("FIRST WITCH.") or "NAME." starts a speech that carries
// on over wrapped lines; "NAME: ..." is one line, as screenplays write it. Text in [brackets] or
// (parentheses) is direction even inside a speech, also when it runs over several lines. "Enter
// ...", "EDITH burns the letter" and anything outside a speech are direction.
export function directions(text) {
  let speaking = '';
  let depth = 0; // brackets open from earlier lines
  return text.map(line => {
    const cue = cueLine(line.t);
    if (cue) {
      speaking = cue;
      return { direction: '', who: cue };
    }
    const speech = speechStart(line.t);
    const action =
      !speech && depth === 0 && (speaker(line.t) || entering(line.t) || ENTRANCE.test(line.t));
    if (speech) speaking = speech.carriesOn ? speech.name : '';
    if (action) speaking = '';
    const inSpeech = speech || (speaking && !action);
    let direction = '';
    let dialogue = '';
    for (const char of line.t) {
      if (char === '[' || char === '(') depth++;
      // Both keep every position, so a word's place is its place in the line.
      const isDirection = depth > 0 || !inSpeech;
      direction += isDirection ? char : ' ';
      dialogue += isDirection ? ' ' : char;
      if ((char === ']' || char === ')') && depth > 0) depth--;
    }
    const who = speech?.name || speaker(line.t) || entering(line.t) || speaking;
    return { direction, dialogue, who };
  });
}

// The words wordsIn finds in one line read by directions(): all of them in stage directions, and
// in dialogue only those named as a thing. Each hit gains spoken: true when it is from dialogue.
export const namedThings = ({ direction, dialogue }, wordsIn) => [
  ...wordsIn(direction),
  ...wordsIn(dialogue)
    .filter(hit => namedAsObject(dialogue, hit))
    .map(hit => ({ ...hit, spoken: true })),
];

// In dialogue, a word counts only as a thing: right after the, a, my, his and the like (one
// word between is allowed, "my keen knife"), and not followed by "of" ("the blanket of the dark").
const DETERMINER =
  /\b(the|a|an|this|that|these|those|my|your|his|her|its|our|their|thy|thine)\s+(\S+\s+)?$/i;
const namedAsObject = (text, hit) =>
  DETERMINER.test(text.slice(0, hit.i)) && !/^\s+of\b/i.test(text.slice(hit.i + hit.w.length));

const ENTRANCE = /^\s*_?\[?_?(Enter|Exit|Exeunt|Re-enter)\b/;

// "NAME. speech" or "NAME: speech" at the start of a line: { name, carriesOn } (only the stage-play
// "NAME." form carries on over wrapped lines), else null.
function speechStart(text) {
  const match = /^([A-Z][A-Z.'-]*[A-Z'-](?:\.? [A-Z][A-Z.'-]*[A-Z'-]){0,2})([.:])(?:\s|$)/.exec(
    text,
  );
  const name = match && speaker(text);
  return name ? { name, carriesOn: match[2] === '.' } : null;
}

// A character's cue alone on its line, as Shakespeare is printed ("FIRST WITCH."): the name,
// else ''.
const cueLine = text => {
  const name = speaker(text);
  return name && text.trim().replace(/[.:]$/, '').toUpperCase() === name.toUpperCase() ? name : '';
};

// The character a stage direction brings on: "Enter Lady Macbeth, reading a letter."
const entering = text => /\bEnters? ([A-Z][a-z]+(?: [A-Z][a-z]+)?)/.exec(text)?.[1] || '';

// A prop whose word no longer appears in its line.
export const propBroken = (prop, text) =>
  !!prop.word &&
  (prop.off || !hasWord(text.find(line => line.id === prop.line)?.t || '', prop.word));

// Bound and tidy props from any source (saved file, AI answer): hostile data, like clean(). Ids
// come from next().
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

// The props list as CSV, one row per prop, formula-safe.
export function propsCsv(scenes) {
  const rows = [
    ['Scene', 'Prop', 'Used by', 'Script line', 'Starts at', 'Notes', 'In stock', 'Status'],
  ];
  for (const scene of scenes)
    for (const prop of scene.props || []) {
      const line = scene.text.find(l => l.id === prop.line);
      const lineText = line ? `${line.id}: ${line.t}` : '';
      const also = prop.also?.length ? ` (also lines ${prop.also.join(', ')})` : '';
      const status = propBroken(prop, scene.text)
        ? 'Check script'
        : prop.word
          ? 'Named in script'
          : 'Suggested';
      rows.push([
        scene.title,
        prop.name,
        prop.who,
        lineText + also,
        prop.preset,
        prop.notes || prop.why,
        prop.owned ? 'Yes' : 'No',
        status,
      ]);
    }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

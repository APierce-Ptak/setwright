// The two-way link between script words and the set. Script edits are carried to the pieces and
// props they name. Set edits are carried to the script only after asking, and the person sees and
// can edit every changed line first (CLAUDE.md: changing the script from the set always asks).
import {
  hasWord,
  findWord,
  pieceWords,
  linkToWord,
  capitalize,
  changeType,
  wordPattern,
  SCRIPT_WORDS,
} from '../engine/link.js';
import { TYPES } from '../engine/parts.js';
import { propWords } from '../engine/props.js';
import { esc } from '../engine/units.js';
import { showDialog, typeOptions, byId } from './dom.js';
import { each } from './html.js';
import { currentScene, app, draw, commitChange, sceneProps, scriptLineOf } from './state.js';

const MAX_LINE_LENGTH = 800;
const KEPT_REASON = 'Kept by the designer after the script changed.';

// ---------- script to set ----------

// A script line was edited to newText. Pieces whose word is gone follow the nearest new word for a
// piece; pieces with no word to follow, and pieces from a deleted line, are asked about.
export function editLine(line, newText) {
  const scene = currentScene();
  const oldText = line.t;
  const text = newText.trim().slice(0, MAX_LINE_LENGTH);
  app.editingLineId = 0;
  if (text === oldText) return draw();
  const linked = scene.pieces.filter(piece => piece.line === line.id && piece.word);
  if (!text) return deleteLine(scene, line, linked);

  line.t = text;
  const messages = [];
  const lost = [];
  const takenWords = new Set();
  for (const word of new Set(linked.map(piece => piece.word))) {
    const group = linked.filter(piece => piece.word === word);
    if (hasWord(text, word)) {
      group.forEach(piece => (piece.off = false));
      continue;
    }
    const replacement = nearestNewWord(pieceWords(text), oldText, word, takenWords);
    if (!replacement) {
      lost.push(...group);
      continue;
    }
    takenWords.add(replacement.w);
    group.forEach(piece => linkToWord(piece, replacement.w, replacement.t));
    messages.push(followedMessage(scene, word, replacement.w));
    app.selectedPieceId = group[0].id;
  }
  messages.push(propsAfterEdit(scene, line, oldText, text));
  commitChange(messages.filter(Boolean).join(' '));
  if (lost.length) askAboutLostPieces(lost, false);
}

function deleteLine(scene, line, linked) {
  scene.text = scene.text.filter(l => l !== line);
  for (const piece of scene.pieces) if (piece.line === line.id && !piece.word) piece.line = 0;
  commitChange(propsAfterEdit(scene, line, line.t, ''));
  if (linked.length) askAboutLostPieces(linked, true);
}

// Of the words in the new text (from nouns() or propWords()), the one nearest to where the old
// word was, skipping words the old text already had and words already taken.
function nearestNewWord(candidates, oldText, oldWord, taken = new Set()) {
  const oldAt = findWord(oldText, oldWord);
  return candidates
    .filter(c => !hasWord(oldText, c.w) && !taken.has(c.w))
    .sort((a, b) => Math.abs(a.i - oldAt) - Math.abs(b.i - oldAt))[0];
}

function followedMessage(scene, oldWord, newWord) {
  const others = scene.text.filter(l => hasWord(l.t, oldWord)).length;
  const stillSay =
    others > 1 ? `${others} other lines still say` : others ? '1 other line still says' : '';
  return (
    `The script now says “${newWord}”, so the ${oldWord} on stage changed to match.` +
    (stillSay ? ` ${stillSay} “${oldWord}”.` : '')
  );
}

// "a envelope" becomes "an envelope", and the other way round, keeping a capital A.
export const fixArticle = (text, word) =>
  text.replace(
    new RegExp('\\b(an?) (?=' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b)', 'gi'),
    (match, article) => {
      const right = /^[aeiou]/i.test(word) ? 'an' : 'a';
      return (article[0] === 'A' ? capitalize(right) : right) + ' ';
    },
  );

// The script line changed: carry it to the props linked to that line. A prop follows the nearest
// new prop word; a prop whose word is gone is flagged. Returns a message for the person, or ''.
function propsAfterEdit(scene, line, oldText, text) {
  const messages = [];
  for (const prop of sceneProps(scene).filter(p => p.line === line.id)) {
    if (!text) {
      prop.line = 0;
      prop.word = '';
      messages.push(`The line for the prop ${prop.name} was deleted. It is now unlinked.`);
      continue;
    }
    if (!prop.word || hasWord(text, prop.word)) {
      prop.off = false;
      continue;
    }
    const replacement = nearestNewWord(propWords(text), oldText, prop.word);
    if (!replacement) {
      messages.push(
        `The script no longer says “${prop.word}”, so the prop ${prop.name} is flagged ` +
          'on the Props tab.',
      );
      continue;
    }
    const word = text.substr(replacement.i, replacement.w.length);
    const name = capitalize(word.toLowerCase());
    messages.push(`The script now says “${word}”, so the prop ${prop.name} is now ${name}.`);
    prop.word = word;
    prop.name = name;
  }
  return messages.join(' ');
}

// Pieces whose script word is gone (lineDeleted false) or whose line was deleted: change them,
// keep them unlinked from the word, or take them off the stage. Closing the dialog changes nothing.
async function askAboutLostPieces(pieces, lineDeleted) {
  const scene = currentScene();
  const first = pieces[0];
  const names = pieces.map(piece => esc(piece.name)).join(', ');
  const choice = await showDialog(
    lineDeleted
      ? 'That line put a piece on stage'
      : `The script no longer says “${esc(first.word)}”`,
    `<p>${names} ${pieces.length > 1 ? 'were' : 'was'} linked to it.
      What should happen on stage?</p>${
        lineDeleted
          ? ''
          : `<label>Change it to<select id="lostT">${typeOptions(first.type)}</select></label>`
      }`,
    [
      ...(lineDeleted ? [] : [['chg', 'Change the piece']]),
      ['keep', 'Keep it as is'],
      ['del', 'Remove from the set'],
    ],
  );
  if (choice === 'del') {
    scene.pieces = scene.pieces.filter(piece => !pieces.includes(piece));
    app.selectedPieceId = 0;
  } else if (choice === 'chg') {
    const type = byId('lostT').value;
    for (const piece of pieces) {
      changeType(piece, type);
      piece.name = TYPES[type][0];
      piece.word = '';
      piece.off = false;
    }
    app.selectedPieceId = first.id;
  } else if (choice === 'keep') {
    for (const piece of pieces) {
      piece.word = '';
      piece.src = 'idea';
      piece.why = piece.why || KEPT_REASON;
      if (lineDeleted) piece.line = 0;
    }
  } else {
    return draw();
  }
  commitChange();
}

// ---------- set to script ----------

// A piece the script names is being changed to newType, or removed (newType empty). Ask whether to
// change the script too, showing every line with the word as it would read, editable.
export async function askScript(piece, newType) {
  const scene = currentScene();
  const word = piece.word;
  const removing = !newType;
  const newWord = removing ? '' : Object.keys(SCRIPT_WORDS).find(w => SCRIPT_WORDS[w] === newType);
  const lines = scene.text.filter(line => hasWord(line.t, word));
  const alsoLinked = scene.pieces.filter(
    other => other !== piece && other.word === word && lines.some(l => l.id === other.line),
  );
  const proposed = text => (removing ? text : renameInLine(text, word, newWord));

  const choice = await showDialog(
    removing ? 'The script still mentions this' : 'Change the matching script too?',
    askScriptBody(piece, newType, word, lines, alsoLinked, proposed),
    removing
      ? [
          ['both', 'Remove and save script'],
          ['set', 'Remove from set only'],
          ['cancel', 'Cancel'],
        ]
      : [
          ['both', 'Change set and script'],
          ['set', 'Change set only'],
          ['cancel', 'Cancel'],
        ],
  );
  if (choice !== 'both' && choice !== 'set') return draw();

  if (removing) {
    scene.pieces = scene.pieces.filter(p => p !== piece);
    app.selectedPieceId = 0;
    // Set only: the script stays as it was, even if a line was edited in the dialog.
    if (choice === 'set') return commitChange('Piece removed. The script is unchanged.');
  } else if (choice === 'set') {
    changeType(piece, newType);
    piece.name = TYPES[newType][0];
    piece.off = true;
    const flagged = `Set changed. The script still says “${word}”, so this piece is flagged.`;
    return commitChange(flagged);
  }
  saveEditedLines(lines);
  if (!removing)
    for (const linked of [piece, ...alsoLinked])
      followNewType(linked, piece, newType, word, newWord);
  commitChange(removing ? 'Piece removed and script saved.' : 'Set and script now match.');
}

function askScriptBody(piece, newType, word, lines, alsoLinked, proposed) {
  const removing = !newType;
  const intro = removing
    ? `You're removing <b>${esc(piece.name)}</b>, but the script says “${esc(word)}”. Edit the
      wording if it should go.`
    : `You're changing <b>${esc(piece.name)}</b> to <b>${esc(TYPES[newType][0].toLowerCase())}</b>.
      The script says “${esc(word)}”.`;
  const lineBoxes = each(
    lines,
    (line, i) =>
      `<label>${removing ? 'Script line' : `Was: ${esc(line.t)}`}
        <textarea id="ln${i}" rows="2">${esc(proposed(line.t))}</textarea></label>`,
  );
  const alsoNote =
    alsoLinked.length && !removing
      ? `<p class="s">Also linked to this wording: ${alsoLinked.map(p => esc(p.name)).join(', ')}.
        ${alsoLinked.length > 1 ? 'They' : 'It'} will change too if you update the script.</p>`
      : '';
  return `<p>${intro}</p>${lineBoxes}${alsoNote}`;
}

// The line with every oldWord replaced by newWord in the same case (ALL CAPS, Capitalized or
// lower), and a/an fixed before it.
function renameInLine(text, oldWord, newWord) {
  const sameCase = found =>
    found === found.toUpperCase()
      ? newWord.toUpperCase()
      : found[0] === found[0].toUpperCase()
        ? capitalize(newWord)
        : newWord;
  const renamed = text.replace(
    new RegExp(wordPattern(oldWord).source, 'giu'),
    (match, before, found) => before + sameCase(found),
  );
  return fixArticle(renamed, newWord);
}

// Save the lines as the person left them in the dialog. An emptied box keeps the line.
function saveEditedLines(lines) {
  lines.forEach((line, i) => {
    const text = byId('ln' + i)
      .value.trim()
      .slice(0, MAX_LINE_LENGTH);
    if (text) line.t = text;
  });
}

// After the script changed: a piece links to its line's new word for the type. If the line has
// none, the changed piece takes the new type anyway; it is flagged if the line still says the old
// word, and unlinked from the word otherwise.
function followNewType(linkedPiece, changedPiece, newType, oldWord, newWord) {
  const text = scriptLineOf(linkedPiece)?.t || '';
  const word = hasWord(text, newWord) ? newWord : pieceWords(text).find(n => n.t === newType)?.w;
  if (word) return linkToWord(linkedPiece, word, newType);
  if (linkedPiece !== changedPiece) return;
  changeType(linkedPiece, newType);
  linkedPiece.name = TYPES[newType][0];
  if (hasWord(text, oldWord)) linkedPiece.off = true;
  else {
    linkedPiece.word = '';
    linkedPiece.off = false;
  }
}

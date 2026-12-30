// When the script changes, the set follows: pieces and props take the nearest new word for their
// kind, and what cannot follow is reported. Shared by editing a line and pasting a revised scene.
// No DOM.

import { capitalize, findWord, hasWord, linkToWord, pieceWords } from './link.js';
import { propWords } from './props.js';

// Of the words in the new text (from nouns() or propWords()), the one nearest to where the old
// word was, skipping words the old text already had and words already taken.
export function nearestNewWord(candidates, oldText, oldWord, taken = new Set()) {
  const oldAt = findWord(oldText, oldWord);
  return candidates
    .filter(c => !hasWord(oldText, c.w) && !taken.has(c.w))
    .sort((a, b) => Math.abs(a.i - oldAt) - Math.abs(b.i - oldAt))[0];
}
export function followedMessage(scene, oldWord, newWord) {
  const others = scene.text.filter(l => hasWord(l.t, oldWord)).length;
  const stillSay =
    others > 1 ? `${others} other lines still say` : others ? '1 other line still says' : '';
  return (
    `The script now says “${newWord}”, so the ${oldWord} on stage changed to match.` +
    (stillSay ? ` ${stillSay} “${oldWord}”.` : '')
  );
}
// The script line changed: carry it to the props linked to that line. A prop follows the nearest
// new prop word; a prop whose word is gone is flagged. Returns a message for the person, or ''.
export function propsAfterEdit(scene, line, oldText, text) {
  const messages = [];
  for (const prop of propsOf(scene).filter(p => p.line === line.id)) {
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

// The scene's props list, created empty if the scene has none yet.
const propsOf = scene => scene.props || (scene.props = []);

// The text of a line changed from oldText to text (already set on the line). Pieces whose word is
// gone follow the nearest new word for a piece; props likewise. Returns { messages, lost: pieces
// with no word to follow, followedId: the last piece that followed, or 0 }.
export function followLineEdit(scene, line, oldText, text) {
  const linked = scene.pieces.filter(piece => piece.line === line.id && piece.word);
  const messages = [];
  const lost = [];
  const takenWords = new Set();
  let followedId = 0;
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
    followedId = group[0].id;
  }
  messages.push(propsAfterEdit(scene, line, oldText, text));
  return { messages: messages.filter(Boolean), lost, followedId };
}

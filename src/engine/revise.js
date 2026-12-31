// A revised script for a scene: compare it with the current lines, keep what is unchanged, and let
// the set follow what changed, by the same rules as editing one line (follow.js). Pieces that
// cannot follow keep their word, so they show "Check script", and are listed, not asked about one
// by one. A line moved elsewhere in the scene keeps its id. Works on a copy and reports what it
// did, so the person sees a summary before anything changes. No DOM.
import { followLineEdit, propsAfterEdit } from './follow.js';

const SIMILAR = 0.4; // share of words in common for a new line to count as a revision of an old one

// reviseScene(scene, rows): { scene: the revised copy, report: { counts: { kept, changed, added,
// removed, moved }, messages, flagged: names of pieces that could not follow } }.
export function reviseScene(original, rows) {
  const scene = JSON.parse(JSON.stringify(original));
  const oldLines = scene.text;
  const newTexts = rows.map(row => String(row).trim()).filter(Boolean);
  const plan = alignLines(
    oldLines.map(line => line.t),
    newTexts,
  );
  let nextId = Math.max(0, ...oldLines.map(line => line.id)) + 1;
  const messages = [];
  const lost = new Set();
  const text = [];
  const counts = { kept: 0, changed: 0, added: 0, removed: 0, moved: 0 };
  for (const step of plan) {
    if (step.kind === 'kept' || step.kind === 'moved') {
      counts[step.kind]++;
      text.push(oldLines[step.old]);
    } else if (step.kind === 'changed') {
      counts.changed++;
      const line = oldLines[step.old];
      const oldText = line.t;
      line.t = newTexts[step.new];
      const result = followLineEdit(scene, line, oldText, line.t);
      messages.push(...result.messages);
      result.lost.forEach(piece => lost.add(piece));
      text.push(line);
    } else if (step.kind === 'added') {
      counts.added++;
      text.push({ id: nextId++, t: newTexts[step.new] });
    } else {
      counts.removed++;
      removeLine(scene, oldLines[step.old], lost, messages);
    }
  }
  scene.text = text;
  const flagged = [...lost].map(piece => piece.name);
  return { scene, report: { counts, messages: messages.filter(Boolean), flagged } };
}

// What a revision changes, in words, such as "1 changed, 1 added, 1 removed, 2 moved", or '' if it
// changes nothing. Moved lines are named only when there are some.
export function revisionSummary({ changed, added, removed, moved }) {
  if (!changed && !added && !removed && !moved) return '';
  return `${changed} changed, ${added} added, ${removed} removed${moved ? `, ${moved} moved` : ''}`;
}

// A removed line: pieces named in it are flagged; others linked to it are unlinked; props on it
// are unlinked with a message.
function removeLine(scene, line, lost, messages) {
  for (const piece of scene.pieces) {
    if (piece.line !== line.id) continue;
    if (piece.word) lost.add(piece);
    else piece.line = 0;
  }
  messages.push(propsAfterEdit(scene, line, line.t, ''));
}

// The steps from old lines to new: { kind: kept | changed | added | removed | moved, old, new } in
// the new order (removed lines where they were). Unchanged lines are matched in order (longest
// common run); between them, a new line similar enough to a removed one is that line, changed.
// Lines still left over may have moved past an unchanged line (pairMoves).
function alignLines(oldTexts, newTexts) {
  const common = longestCommon(oldTexts, newTexts);
  const steps = [];
  let o = 0;
  let n = 0;
  for (const [oldIndex, newIndex] of [...common, [oldTexts.length, newTexts.length]]) {
    const removed = range(o, oldIndex);
    const added = range(n, newIndex);
    steps.push(...pairSimilar(removed, added, oldTexts, newTexts));
    if (oldIndex < oldTexts.length) steps.push({ kind: 'kept', old: oldIndex, new: newIndex });
    o = oldIndex + 1;
    n = newIndex + 1;
  }
  return pairMoves(steps, oldTexts, newTexts);
}

// Within one gap: each added line takes the most similar removed line, if similar enough.
function pairSimilar(removed, added, oldTexts, newTexts) {
  const free = new Set(removed);
  const steps = [];
  for (const newIndex of added) {
    const best = closest([...free], oldIndex => oldTexts[oldIndex], newTexts[newIndex]);
    if (best) {
      free.delete(best.candidate);
      steps.push({ kind: 'changed', old: best.candidate, new: newIndex });
    } else steps.push({ kind: 'added', new: newIndex });
  }
  for (const oldIndex of free) steps.push({ kind: 'removed', old: oldIndex });
  return steps;
}

// Added and removed lines left after matching in order, anywhere in the scene: an added line with
// the same text as a removed one is that line, moved; then one similar enough is that line, moved
// and changed. The paired removed steps are dropped, so each old line appears once.
function pairMoves(steps, oldTexts, newTexts) {
  const removed = new Set(steps.filter(step => step.kind === 'removed'));
  const sameText = (a, b) => (a === b ? 1 : 0);
  let paired = steps;
  for (const [kind, score] of [
    ['moved', sameText],
    ['changed', similarity],
  ])
    paired = paired.map(step => {
      if (step.kind !== 'added') return step;
      const best = closest([...removed], gone => oldTexts[gone.old], newTexts[step.new], score);
      if (!best) return step;
      removed.delete(best.candidate);
      return { kind, old: best.candidate.old, new: step.new };
    });
  return paired.filter(step => step.kind !== 'removed' || removed.has(step));
}

// The candidate whose old text scores highest against text, if it scores at least SIMILAR:
// { candidate, value } or null.
function closest(candidates, oldTextOf, text, score = similarity) {
  let best = null;
  for (const candidate of candidates) {
    const value = score(oldTextOf(candidate), text);
    if (value >= SIMILAR && (!best || value > best.value)) best = { candidate, value };
  }
  return best;
}

// Share of distinct words two lines have in common (0 to 1).
function similarity(a, b) {
  const words = text => new Set(text.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []);
  const left = words(a);
  const right = words(b);
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / Math.max(1, new Set([...left, ...right]).size);
}

// Index pairs [old, new] of the longest common subsequence of equal lines.
function longestCommon(a, b) {
  const lengths = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lengths[i][j] =
        a[i] === b[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;)
    if (a[i] === b[j]) pairs.push([i++, j++]);
    else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++;
    else j++;
  return pairs;
}

const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

// A revised script for a scene: compare it with the current lines, keep what is unchanged, and let
// the set follow what changed, by the same rules as editing one line (follow.js). Pieces that
// cannot follow are flagged ("Check script"), not asked about one by one. Works on a copy and
// reports what it did, so the person sees a summary before anything changes. No DOM.
import { followLineEdit, propsAfterEdit } from './follow.js';

const SIMILAR = 0.4; // share of words in common for a new line to count as a revision of an old one

// reviseScene(scene, rows): { scene: the revised copy, report: { counts: { kept, changed, added,
// removed }, messages, flagged: names of pieces that could not follow } }.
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
  const counts = { kept: 0, changed: 0, added: 0, removed: 0 };
  for (const step of plan) {
    if (step.kind === 'kept') {
      counts.kept++;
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
  for (const piece of lost) piece.off = true;
  const flagged = [...lost].map(piece => piece.name);
  return { scene, report: { counts, messages: messages.filter(Boolean), flagged } };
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

// The steps from old lines to new: { kind: kept | changed | added | removed, old, new } in the new
// order (removed lines where they were). Unchanged lines are matched in order (longest common run);
// between them, a new line similar enough to a removed one is that line, changed.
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
  return steps;
}

// Within one gap: each added line takes the most similar removed line, if similar enough.
function pairSimilar(removed, added, oldTexts, newTexts) {
  const free = new Set(removed);
  const steps = [];
  for (const newIndex of added) {
    let best = null;
    for (const oldIndex of free) {
      const score = similarity(oldTexts[oldIndex], newTexts[newIndex]);
      if (score >= SIMILAR && (!best || score > best.score)) best = { oldIndex, score };
    }
    if (best) {
      free.delete(best.oldIndex);
      steps.push({ kind: 'changed', old: best.oldIndex, new: newIndex });
    } else steps.push({ kind: 'added', new: newIndex });
  }
  for (const oldIndex of free) steps.push({ kind: 'removed', old: oldIndex });
  return steps;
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

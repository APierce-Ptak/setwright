// The benchmark: scores a scene against its test play's answer key, and passes the test plays
// (test-plays.js) through for callers. The answer keys and first drafts must never be changed to
// raise a score (CLAUDE.md). No DOM.
import { hasWord } from './link.js';
import { ingest } from './project.js';
import { clashes, blocked, offStage, takesFloorSpace } from './check.js';
import { TESTS } from './test-plays.js';
export { TESTS };

// The questions a person answers, 1 to 5, after comparing a set with the production video.
export const RATING_QUESTIONS = [
  'Layout',
  'Entrances',
  'Light and mood',
  'Period look',
  'Main focus',
];

// A test play's stored first draft, as a scene linked to its script lines.
export const testScene = name => {
  const play = TESTS[name];
  const scene = {
    title: play.title,
    mood: play.mood,
    from: 1,
    to: play.rows.length,
    pieces: play.pieces(),
  };
  ingest({ scenes: [scene] }, play.rows);
  return { ...scene, test: name };
};

// The scene's score out of 100: the average of four shares, each [got, of]:
//   found: answer-key items on stage; placed: in the right place; linked: tied to their script
//   line; design: the five design checks passed.
// Returns { key: per item, design: per check, g: the four shares, old: items the first version of
// the tool could build, all: the score }.
export function score(scene, stage = [360, 240]) {
  const play = TESTS[scene.test];
  const ofType = type => scene.pieces.filter(piece => piece.type === type);
  // Each answer-key entry: [name, script line, types ('|'-separated, or '*' for a rule about the
  // whole set), placement rule, how many are needed, buildable by the first version].
  const key = play.key.map(([name, line, types, placedRule, minimum, old]) => {
    if (types === '*') {
      const placed = placedRule(null, ofType, scene);
      return { n: name, l: line, found: true, placed, linked: true, old: 1, any: 1 };
    }
    const candidates = types.split('|').flatMap(ofType);
    const inPlace = placedRule
      ? candidates.filter(piece => placedRule(piece, ofType, scene))
      : candidates;
    const linked = (inPlace.length ? inPlace : candidates).some(
      piece => (piece.word && !linkBrokenInScene(piece, scene)) || piece.line === line,
    );
    return {
      n: name,
      l: line,
      found: candidates.length >= minimum,
      placed: inPlace.length >= minimum,
      linked,
      old,
    };
  });
  const design = designChecks(scene, stage);
  const count = (list, field) => list.filter(item => item[field]).length;
  const total = key.length;
  const shares = {
    found: [count(key, 'found'), total],
    placed: [count(key, 'placed'), total],
    linked: [key.filter(item => item.found && item.linked).length, total],
    design: [count(design, 'ok'), design.length],
  };
  const average = Object.values(shares).reduce((sum, [got, of]) => sum + got / of, 0) / 4;
  return { key, design, g: shares, old: count(key, 'old'), all: Math.round(average * 100) };
}

// Five checks that the set works on a stage, each { n: name, b: what fails, ok }. Overlaps,
// blocked doors and pieces off the stage use the set checker's own rules (check.js).
function designChecks(scene, stage) {
  const solid = scene.pieces.filter(takesFloorSpace);
  const overlapping = clashes(scene).map(([a, b]) => a.name + ' and ' + b.name);
  const blocking = blocked(scene).map(([piece, door]) => piece.name + ' blocks ' + door.name);
  const offTheStage = offStage(scene, stage).map(piece => piece.name);
  // Tall pieces near the middle of the downstage area hide the actors.
  const hiding = solid
    .filter(piece => piece.z > 10 && Math.abs(piece.x) < 100 && piece.y + piece.h > 56)
    .map(piece => piece.name);
  const unlinked = scene.pieces
    .filter(piece => !scene.text.some(line => line.id === piece.line))
    .map(piece => piece.name);
  return [
    ['Nothing overlaps', overlapping],
    ['Doors and archways are clear', blocking],
    ['Everything fits on the stage', offTheStage],
    ['Nothing tall hides the action', hiding],
    ['Every piece links to a script line', unlinked],
  ].map(([name, failing]) => ({ n: name, b: failing, ok: !failing.length }));
}

// The piece's script word is flagged, or no longer in its line.
export const linkBrokenInScene = (piece, scene) =>
  piece.off || !hasWord(scene.text.find(line => line.id === piece.line)?.t || '', piece.word);

// Repairing a drafted scene. The set checker finds the problems; the AI may only move, turn or
// resize existing pieces (least power); code applies the moves within each piece's limits and
// checks again. A repair is kept only if it leaves fewer problems. Pieces are never added or
// removed, so script links hold. No DOM.
import { TYPES } from './parts.js';
import { clamp, numberOr } from './units.js';
import { checkScene, standingHeight } from './check.js';

export const REPAIR_ROUNDS = 2; // repair attempts per scene

// The shape of the AI's answer: moves only, each naming an existing piece by id.
export function repairSchema() {
  const number = { type: 'number' };
  const move = {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'x', 'z', 'rot', 'w', 'd'],
    properties: {
      id: { type: 'integer' },
      x: number,
      z: number,
      rot: number,
      w: number,
      d: number,
    },
  };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['moves'],
    properties: { moves: { type: 'array', items: move } },
  };
}

// The prompt: the problems the checker found, and every piece with its position and size limits.
export function repairPrompt(scene, [width, depth], problems) {
  const rows = scene.pieces.map(piece => {
    const [, , smallest, largest] = TYPES[piece.type];
    return (
      `${piece.id}: ${piece.name} (${piece.type}) ` +
      `x ${Math.round(piece.x)}, z ${Math.round(piece.z)}, ` +
      `rot ${Math.round(piece.rot)}, w ${piece.w}, d ${piece.d}, h ${piece.h}, y ${piece.y}; ` +
      `w ${smallest[0]}-${largest[0]}, d ${smallest[2]}-${largest[2]}`
    );
  });
  return [
    'You are a theater set designer fixing problems in a drafted set. Move, turn or resize ' +
      'pieces so every problem below is solved without creating new ones.',
    `Units are inches. The stage is ${width} wide (x from ${-width / 2} to ${width / 2}, right ` +
      `positive as the audience sees it) and ${depth} deep (z from ${-depth / 2} at the back to ` +
      `${depth / 2} nearest the audience). x,z is a piece's center; rot is degrees about the ` +
      'vertical axis, 0 faces the audience. Keep every piece inside the stage, keep walls ' +
      'edge to ' +
      "edge, keep the audience's view of entrances open, and keep each piece near where it was " +
      'unless a problem needs it moved. Do not add or remove pieces. Size limits are given per ' +
      'piece.',
    'Return a move for each piece you change, with all of id, x, z, rot, w and d. Leave out ' +
      'pieces you do not change.',
    'PROBLEMS:',
    problems.map(problem => '- ' + problem.text).join('\n'),
    'PIECES:',
    rows.join('\n'),
  ].join('\n');
}

const MAX_MOVES = 200;

// Apply moves to a copy of the scene. Unknown ids and nonsense values are ignored; sizes and
// positions are kept within limits. Then code settles each moved piece: on top of the platform
// under it, or on the floor. Platforms, steps and pictures stay at their height.
export function applyMoves(scene, moves, [width, depth]) {
  const out = { ...scene, pieces: scene.pieces.map(piece => ({ ...piece })) };
  for (const move of Array.isArray(moves) ? moves.slice(0, MAX_MOVES) : []) {
    const piece = out.pieces.find(p => p.id === move?.id);
    if (!piece) continue;
    const [, , smallest, largest] = TYPES[piece.type];
    piece.w = clamp(numberOr(move.w, piece.w), smallest[0], largest[0]);
    piece.d = clamp(numberOr(move.d, piece.d), smallest[2], largest[2]);
    piece.x = clamp(numberOr(move.x, piece.x), -width / 2, width / 2);
    piece.z = clamp(numberOr(move.z, piece.z), -depth / 2, depth / 2);
    piece.rot = ((numberOr(move.rot, piece.rot) % 360) + 360) % 360;
    piece.moved = true;
  }
  for (const piece of out.pieces)
    if (piece.moved) {
      delete piece.moved;
      if (!['platform', 'steps', 'picture'].includes(piece.type))
        piece.y = standingHeight(out, piece);
    }
  return out;
}

// How bad a scene is: each problem that must be fixed counts 10, each one to look at counts 1.
// Unlinked pieces do not count: moving pieces cannot fix a link.
export const badness = (scene, stage) => {
  const checks = checkScene(scene, stage);
  const mustFix = checks.filter(check => check.fix).length;
  const toLookAt = checks.filter(check => !check.fix && check.kind !== 'link').length;
  return mustFix * 10 + toLookAt;
};

// A bounded copy of a scene sent by the page, keeping piece ids so moves can be matched. The main
// process uses it: the page is not trusted either.
export function safeScene(scene) {
  if (!scene || typeof scene !== 'object') return null;
  const within = (value, fallback, low, high) => clamp(numberOr(value, fallback), low, high);
  return {
    title: String(scene.title || '').slice(0, 120),
    text: (Array.isArray(scene.text) ? scene.text : [])
      .slice(0, 1500)
      .map(line => ({ id: numberOr(line?.id, 0), t: String(line?.t ?? '').slice(0, 800) })),
    pieces: (Array.isArray(scene.pieces) ? scene.pieces : [])
      .filter(piece => piece && Object.hasOwn(TYPES, piece.type) && Number.isInteger(piece.id))
      .slice(0, 60)
      .map(piece => {
        const [, defaultSize, smallest, largest] = TYPES[piece.type];
        return {
          id: piece.id,
          type: piece.type,
          name: String(piece.name || '').slice(0, 60),
          x: within(piece.x, 0, -400, 400),
          z: within(piece.z, 0, -300, 300),
          y: within(piece.y, 0, 0, 120),
          rot: numberOr(piece.rot, 0) % 360,
          w: within(piece.w, defaultSize[0], smallest[0], largest[0]),
          h: within(piece.h, defaultSize[1], smallest[1], largest[1]),
          d: within(piece.d, defaultSize[2], smallest[2], largest[2]),
          line: numberOr(piece.line, 0),
          word: String(piece.word || '').slice(0, 40),
        };
      }),
  };
}

// Repair one scene: up to rounds requests, each kept only if the scene gets less bad; stop at the
// first that does not help. ask(scene) returns the AI's { moves }. Returns { scene, before, after,
// rounds }.
export async function repairScene(scene, stage, ask, rounds = REPAIR_ROUNDS) {
  let best = scene;
  let score = badness(scene, stage);
  const before = score;
  let used = 0;
  for (let i = 0; i < rounds && score > 0; i++) {
    const problems = checkScene(best, stage).filter(check => check.kind !== 'link');
    if (!problems.length) break;
    used++;
    const answer = await ask(best);
    const next = applyMoves(best, answer?.moves, stage);
    const nextScore = badness(next, stage);
    if (nextScore >= score) break; // no better: stop and keep what we had
    best = next;
    score = nextScore;
  }
  return { scene: best, before, after: score, rounds: used };
}

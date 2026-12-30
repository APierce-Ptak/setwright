// Repairing a drafted scene. The set checker finds the problems; the AI may only move, turn or
// resize
// existing pieces to fix them; code applies the moves within each piece's limits and checks again.
// A repair is kept only if it leaves fewer problems. Pieces are never added or removed, so script
// links hold.
import { TYPES } from './parts.js';
import { clamp, numberOr } from './units.js';
import { checkScene, standingHeight } from './check.js';

export const REPAIR_ROUNDS = 2; // repair attempts per scene

export function repairSchema() {
  const n = { type: 'number' };
  const move = {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'x', 'z', 'rot', 'w', 'd'],
    properties: { id: { type: 'integer' }, x: n, z: n, rot: n, w: n, d: n },
  };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['moves'],
    properties: { moves: { type: 'array', items: move } },
  };
}

export function repairPrompt(s, [W, Dp], problems) {
  const rows = s.pieces.map(p => {
    const [, , a, b] = TYPES[p.type];
    return `${p.id}: ${p.name} (${p.type}) x ${Math.round(p.x)}, z ${Math.round(p.z)}, rot ${Math.round(p.rot)}, w ${p.w}, d ${p.d}, h ${p.h}, y ${p.y}; w ${a[0]}-${b[0]}, d ${a[2]}-${b[2]}`;
  });
  return `You are a theater set designer fixing problems in a drafted set. Move, turn or resize pieces so every problem below is solved without creating new ones.
Units are inches. The stage is ${W} wide (x from ${-W / 2} to ${W / 2}, right positive as the audience sees it) and ${Dp} deep (z from ${-Dp / 2} at the back to ${Dp / 2} nearest the audience). x,z is a piece's center; rot is degrees about the vertical axis, 0 faces the audience. Keep every piece inside the stage, keep walls edge to edge, keep the audience's view of entrances open, and keep each piece near where it was unless a problem needs it moved. Do not add or remove pieces. Size limits are given per piece.
Return a move for each piece you change, with all of id, x, z, rot, w and d. Leave out pieces you do not change.
PROBLEMS:
${problems.map(p => '- ' + p.text).join('\n')}
PIECES:
${rows.join('\n')}`;
}

// Apply moves to a copy of the scene. Unknown ids and nonsense values are ignored; sizes and
// positions are clamped.
export function applyMoves(s, moves, [W, Dp]) {
  const out = { ...s, pieces: s.pieces.map(p => ({ ...p })) };
  for (const m of Array.isArray(moves) ? moves.slice(0, 200) : []) {
    const p = out.pieces.find(q => q.id === m?.id);
    if (!p) continue;
    const [, , a, b] = TYPES[p.type];
    p.w = clamp(numberOr(m.w, p.w), a[0], b[0]);
    p.d = clamp(numberOr(m.d, p.d), a[2], b[2]);
    p.x = clamp(numberOr(m.x, p.x), -W / 2, W / 2);
    p.z = clamp(numberOr(m.z, p.z), -Dp / 2, Dp / 2);
    p.rot = ((numberOr(m.rot, p.rot) % 360) + 360) % 360;
    p.moved = true;
  }
  // Code settles moved pieces: on top of the platform under them, or on the floor. Platforms and
  // pictures stay put.
  for (const p of out.pieces)
    if (p.moved) {
      delete p.moved;
      if (!['platform', 'steps', 'picture'].includes(p.type)) p.y = standingHeight(out, p);
    }
  return out;
}

// How bad a scene is: problems that must be fixed count far more than those to look at.
export const badness = (s, stage) => {
  const c = checkScene(s, stage);
  return c.filter(x => x.fix).length * 10 + c.filter(x => !x.fix && x.kind !== 'link').length;
};

// A bounded copy of a scene from the page, keeping piece ids so moves can be matched. Used by the
// main process.
export function safeScene(s) {
  const n = (v, d, a, b) => clamp(numberOr(v, d), a, b);
  if (!s || typeof s !== 'object') return null;
  return {
    title: String(s.title || '').slice(0, 120),
    text: (Array.isArray(s.text) ? s.text : [])
      .slice(0, 1500)
      .map(l => ({ id: numberOr(l?.id, 0), t: String(l?.t ?? '').slice(0, 800) })),
    pieces: (Array.isArray(s.pieces) ? s.pieces : [])
      .filter(p => p && Object.hasOwn(TYPES, p.type) && Number.isInteger(p.id))
      .slice(0, 60)
      .map(p => {
        const [, v, a, b] = TYPES[p.type];
        return {
          id: p.id,
          type: p.type,
          name: String(p.name || '').slice(0, 60),
          x: n(p.x, 0, -400, 400),
          z: n(p.z, 0, -300, 300),
          y: n(p.y, 0, 0, 120),
          rot: numberOr(p.rot, 0) % 360,
          w: n(p.w, v[0], a[0], b[0]),
          h: n(p.h, v[1], a[1], b[1]),
          d: n(p.d, v[2], a[2], b[2]),
          line: numberOr(p.line, 0),
          word: String(p.word || '').slice(0, 40),
        };
      }),
  };
}

// Repair one scene. ask(scene) returns the AI's {moves} for that scene. Returns {scene, before,
// after, rounds}.
export async function repairScene(s, stage, ask, rounds = REPAIR_ROUNDS) {
  let best = s,
    score = badness(s, stage);
  const before = score;
  let used = 0;
  for (let i = 0; i < rounds && score > 0; i++) {
    const problems = checkScene(best, stage).filter(x => x.kind !== 'link');
    if (!problems.length) break;
    used++;
    const j = await ask(best);
    const next = applyMoves(best, j?.moves, stage),
      ns = badness(next, stage);
    if (ns < score) {
      best = next;
      score = ns;
    } else break; // no better: stop and keep what we had
  }
  return { scene: best, before, after: score, rounds: used };
}

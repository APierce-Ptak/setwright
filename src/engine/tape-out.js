// The rehearsal tape-out: where to put spike tape on a rehearsal room floor so the set's outline
// is there before the set is. Each piece's footprint corners, measured from the center line (stage
// left or right, as the actor faces the audience) and upstage from the front edge of the stage.
// No DOM.
import { footprint } from './geom.js';
import { csvCell, feetAndInches } from './units.js';

// [{ piece, corner (1-4), across, upstage }] for one scene on a stage [width, depth].
export function tapeOut(scene, [, depth]) {
  return scene.pieces.flatMap(piece =>
    footprint(piece).map(([x, z], i) => ({
      piece: piece.name,
      corner: i + 1,
      across: Math.abs(x) < 0.5 ? 'center' : `${feetAndInches(Math.abs(x))} ${x > 0 ? 'SL' : 'SR'}`,
      upstage: feetAndInches(depth / 2 - z),
    })),
  );
}

// Every scene's tape-out as CSV, formula-safe.
export function tapeOutCsv(scenes, stage) {
  const rows = [
    ['Scene', 'Piece', 'Corner', 'From center', 'Upstage of the front edge'],
    ...scenes.flatMap(scene =>
      tapeOut(scene, stage).map(mark => [
        scene.title,
        mark.piece,
        mark.corner,
        mark.across,
        mark.upstage,
      ]),
    ),
  ];
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

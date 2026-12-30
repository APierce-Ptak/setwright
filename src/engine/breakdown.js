// The scene breakdown a stage manager keeps: for each scene, its script lines, the characters in
// it, the set pieces and the props, and any piece not yet linked to the script. Read from the
// project; nothing is guessed. No DOM.
import { charactersIn } from './props.js';
import { csvCell } from './units.js';

export function sceneBreakdown(scenes) {
  return scenes.map(scene => {
    const ids = scene.text.map(line => line.id);
    const lines = ids.length ? `${Math.min(...ids)}-${Math.max(...ids)}` : '';
    const linked = id => scene.text.some(line => line.id === id);
    return {
      scene: scene.title,
      lines,
      characters: charactersIn(scene.text),
      pieces: scene.pieces.map(piece => piece.name),
      unlinked: scene.pieces.filter(piece => !linked(piece.line)).map(piece => piece.name),
      props: (scene.props || []).map(prop => (prop.who ? `${prop.name} (${prop.who})` : prop.name)),
    };
  });
}

// The breakdown as CSV, one row per scene, formula-safe.
export function breakdownCsv(scenes) {
  const rows = [
    ['Scene', 'Lines', 'Characters', 'Set pieces', 'Props', 'Pieces not linked to the script'],
    ...sceneBreakdown(scenes).map(row => [
      row.scene,
      row.lines,
      row.characters.join('; '),
      row.pieces.join('; '),
      row.props.join('; '),
      row.unlinked.join('; '),
    ]),
  ];
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

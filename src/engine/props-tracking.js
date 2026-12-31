// Props that travel: the same prop followed from scene to scene, matched by name. For each scene
// and prop, who uses it, whether it is new, carried over from the scene before, or back after
// skipping scenes, where it starts (its preset, or where it was carried from), and whether
// it leaves after the scene, so the crew strikes or resets it. A preset sheet for the whole
// show. No DOM.
import { csvCell } from './units.js';

// Which side's props table a prop is preset on, from the preset text the person typed. A prop
// carried from the scene before is already out, so it has none.
export function presetSide(preset, carried) {
  if (carried) return '';
  if (/\b(SL|stage left)\b/i.test(preset)) return 'Stage left';
  if (/\b(SR|stage right)\b/i.test(preset)) return 'Stage right';
  return preset.trim() ? 'On stage' : 'Not placed';
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function propsTracking(scenes) {
  const rows = [];
  const startedAt = new Map(); // lowercase name: where the prop starts, carried scene to scene
  const lastSeenIn = new Map(); // lowercase name: the title of the last scene that used it
  scenes.forEach((scene, i) => {
    const before = scenes[i - 1]?.props || [];
    const after = scenes[i + 1]?.props || [];
    for (const prop of scene.props || []) {
      const key = prop.name.trim().toLowerCase();
      const carried = before.some(other => sameName(other.name, prop.name));
      if (!carried || prop.preset) startedAt.set(key, prop.preset || '');
      // A prop seen before, but not in the scene just before, was struck and comes back.
      const status = carried
        ? `Carried from ${scenes[i - 1].title}`
        : lastSeenIn.has(key)
          ? `Back from ${lastSeenIn.get(key)}`
          : 'New';
      lastSeenIn.set(key, scene.title);
      rows.push({
        scene: scene.title,
        prop: prop.name,
        who: prop.who || '',
        status,
        startsAt: startedAt.get(key) || '',
        leavesAfter: !after.some(other => sameName(other.name, prop.name)),
        side: presetSide(prop.preset || '', carried),
      });
    }
  });
  return rows;
}

// The tracking sheet as CSV, one row per prop per scene, formula-safe.
export function propsTrackingCsv(scenes) {
  const rows = [
    ['Scene', 'Prop', 'Used by', 'Status', 'Starts at', 'Preset side', 'After this scene'],
    ...propsTracking(scenes).map(row => [
      row.scene,
      row.prop,
      row.who,
      row.status,
      row.startsAt,
      row.side,
      row.leavesAfter ? 'Strike or reset' : 'Stays for the next scene',
    ]),
  ];
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

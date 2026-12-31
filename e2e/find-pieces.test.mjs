// Find set pieces in the script: on an emptied scene the button adds pieces linked to the script,
// says how many, and one Undo takes them all away.
import { run, ok, eq, wait, waitFor, click, note, tab } from './harness.mjs';

const pieceCount = `import('./ui/state.js').then(({ app }) =>
  app.project.scenes[app.sceneIndex].pieces.length)`;
const linked = `import('./ui/state.js').then(({ app }) =>
  app.project.scenes[app.sceneIndex].pieces.every(p => p.line > 0 && p.word && p.src === 'script'))`;

await run(async ({ js }) => {
  await js(tab('set'));
  await js(`import('./ui/state.js').then(({ app, commitChange }) => {
    app.project.scenes[app.sceneIndex].pieces = []; commitChange('Emptied'); })`);
  await wait(100);
  eq(await js(pieceCount), 0, 'the scene starts empty');
  await js(click('[data-a=findpieces]'));
  const count = await js(pieceCount);
  ok(count >= 3, `pieces found: ${count}`);
  ok(await js(linked), 'every piece is linked to a script line and word');
  await waitFor(js, note, `Found ${count} set pieces in the script.`);
  eq(await js(note), `Found ${count} set pieces in the script.`, 'the note says how many');
  await js(click('[data-a=findpieces]'));
  await wait(100);
  eq(await js(pieceCount), count, 'pressing again adds nothing new');
  await js(click('#undo'));
  await wait(100);
  eq(await js(pieceCount), 0, 'one Undo takes them all away');
});

// The two-way link between script words and set pieces, in the sample's garden scene.
// Script to set: "bushes" becomes "tree" and the piece follows; a word with no replacement asks
// what to do; a deleted line asks too. Set to script: changing or removing a piece the script
// names asks before the script changes, with the a/an fixed.
import { run, ok, eq, wait, waitFor, click, note, asked } from './harness.mjs';

// Answer the page's own (HTML) dialog.
const answer = value => click(`#dlg button[value=${value}]`);
const dialogTitle = `document.getElementById('dlg').open?document.getElementById('dh').textContent:''`;
const lineText = id => `document.getElementById('L${id}').innerText`;
const editLine = (id, text) => [
  click(`#L${id} [data-a=edit]`),
  `(()=>{document.getElementById('le').value=${JSON.stringify(text)};` +
    `document.querySelector('[data-a=saveLine]').click()})()`,
];
const choose = (selector, value) =>
  `(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};` +
  `e.dispatchEvent(new Event('change',{bubbles:true}))})()`;
const selectPiece = name =>
  `[...document.querySelectorAll('.list [data-find]')].find(b=>b.textContent.includes(${JSON.stringify(name)})).click()`;
const pieceNames = `[...document.querySelectorAll('.list [data-find]')].map(b=>b.querySelector('span:nth-child(2)').textContent)`;

await run(async ({ js }) => {
  const steps = async (...scripts) => {
    for (const s of scripts.flat()) {
      await js(s);
      await wait(120);
    }
  };
  await steps(choose('#scene', '2'), click('nav [data-t=script]'));

  // Script to set: the word changes and the piece follows.
  await steps(editLine(4, 'BOB is hiding behind the tree.'));
  eq(
    await js(note),
    'The script now says “tree”, so the bushes on stage changed to match. ' +
      '1 other line still says “bushes”.',
    'bushes became tree',
  );
  await steps(click('nav [data-t=set]'));
  // The same piece, still selected, is now a tree.
  eq(
    await js(
      `[document.querySelector('#panel h2').textContent, document.getElementById('chg').value]`,
    ),
    ['Tree', 'tree'],
    'the bushes piece itself became a tree',
  );
  await steps(click('#undo'), click('nav [data-t=script]'));
  ok((await js(lineText(4))).startsWith('BOB is hiding in the bushes.'), 'undo restores the line');

  // Script to set: no word to follow, so it asks. Keep leaves the piece, unlinked from the word.
  await steps(editLine(5, 'EDITH stops in the garden.'));
  eq(await js(dialogTitle), 'The script no longer says “fence”', 'asks about the lost word');
  await steps(answer('keep'));
  eq(
    await waitFor(
      js,
      `[document.getElementById('dlg').open, document.getElementById('dlg').returnValue]`,
      [false, 'keep'],
    ),
    [false, 'keep'],
    'the dialog closed with Keep',
  );
  await steps(click('nav [data-t=set]'));
  const fenceState = await js(`import('./ui/state.js').then(({ app }) => JSON.stringify({
    scene: app.sceneIndex, history: app.historyIndex, entries: app.history.length, message: app.message,
    fences: app.project.scenes[app.sceneIndex].pieces.filter(p => /fence/i.test(p.name)).map(p => [p.id, p.name, p.word, p.line, p.off]),
    line5: app.project.scenes[app.sceneIndex].text.find(l => l.id === 5)?.t }))`);
  const fenceLink = `[...document.querySelectorAll('.list [data-find]')].find(b=>b.textContent.includes('Garden fence')).querySelector('small').textContent`;
  eq(
    await waitFor(js, fenceLink, 'Suggested'),
    'Suggested',
    'keep leaves the fence on stage, no longer tied to the word ' + fenceState,
  );

  // Script to set: deleting a line that put a piece on stage asks; Remove takes it off.
  await steps(click('nav [data-t=script]'), editLine(3, ''));
  eq(await js(dialogTitle), 'That line put a piece on stage', 'asks about the deleted line');
  await steps(answer('del'), click('nav [data-t=set]'));
  const benchState = await js(`import('./ui/state.js').then(({ app }) => JSON.stringify({
    history: app.historyIndex, entries: app.history.length, message: app.message,
    benches: app.project.scenes[app.sceneIndex].pieces.filter(p => /bench/i.test(p.name)).map(p => [p.id, p.word, p.line]),
    line3: app.project.scenes[app.sceneIndex].text.find(l => l.id === 3)?.t ?? 'deleted' }))`);
  ok(
    !(await js(pieceNames)).includes('Garden bench'),
    'remove takes the bench off stage ' + benchState,
  );

  // Set to script: changing the lantern to an armchair asks first, and fixes "A" to "An".
  await steps(selectPiece('Garden lantern'), choose('#chg', 'armchair'));
  eq(await js(dialogTitle), 'Change the matching script too?', 'changing a piece asks first');
  eq(
    await js(`document.getElementById('ln0').value`),
    'An armchair glows by the gap in the fence.',
    'proposed line, with a/an fixed',
  );
  await steps(answer('both'));
  eq(await js(note), 'Set and script now match.', 'set and script changed together');
  await steps(click('nav [data-t=script]'));
  ok((await js(lineText(2))).startsWith('An armchair glows'), 'the script line changed');

  // Set to script: removing a piece the script names asks; Cancel keeps it and the script.
  await steps(click('nav [data-t=set]'), selectPiece('Bushes'), click('[data-a=del]'));
  eq(await js(dialogTitle), 'The script still mentions this', 'removing asks first');
  await steps(answer('cancel'), click('[data-a=none]'));
  ok((await js(pieceNames)).includes('Bushes'), 'cancel keeps the bushes');

  // "Remove from set only" removes the piece and leaves the script alone, even if a line was
  // edited in the dialog.
  await steps(selectPiece('Bushes'), click('[data-a=del]'));
  await steps(`document.getElementById('ln0').value='BOB is hiding somewhere.'`, answer('set'));
  await steps(click('nav [data-t=script]'));
  ok(
    (await js(lineText(4))).startsWith('BOB is hiding in the bushes.'),
    'set only leaves the script as it was',
  );
  await steps(click('nav [data-t=set]'));
  ok(!(await js(pieceNames)).includes('Bushes'), 'set only removes the piece');

  ok(!asked.length, 'no native dialogs');
});

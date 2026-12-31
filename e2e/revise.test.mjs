// Script revisions: paste a revised scene, see a summary, and only Apply changes the set (Undo
// brings the old version back). In the sample's garden scene.
import { run, ok, eq, wait, waitFor, click, note, asked } from './harness.mjs';

const dialogText = `document.getElementById('dlg').open?document.getElementById('dlg').innerText:''`;
const choose = (selector, value) =>
  `(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};` +
  `e.dispatchEvent(new Event('change',{bubbles:true}))})()`;
const lineCount = `document.querySelectorAll('.scr .ln').length`;
const pieceRow = name =>
  `[...document.querySelectorAll('.list [data-find][aria-current]')].find(b=>b.textContent.includes(${JSON.stringify(name)}))?.textContent??''`;

const REVISED = [
  'THE HALLORAN GARDEN, 1892. DUSK.',
  'A lantern glows by the gap in the fence.',
  'THOMAS sits on the bench, reading the letter.',
  'BOB is hiding behind the tree.',
  'EDITH: Who is there?',
  'BOB (whispering): Nobody. Only the bushes.',
  'THOMAS folds the letter.',
].join('\n');

await run(async ({ js }) => {
  await js(choose('#scene', '2'));
  await js(click('nav [data-t=script]'));
  await wait(100);
  const linesBefore = await js(lineCount);
  await js(`document.querySelector('.scr ~ details, details:has(#revision)').open = true`);
  await js(`document.getElementById('revision').value = ${JSON.stringify(REVISED)}`);
  await js(click('[data-a=revise]'));
  const summary = await waitFor(js, `!!document.getElementById('dlg').open`, true).then(() =>
    js(dialogText),
  );
  ok(
    summary.includes('Lines: 1 changed, 1 added, 1 removed, 5 unchanged.'),
    'the summary counts the changes: ' + summary,
  );
  ok(summary.includes('Garden fence, left'), 'and names the piece that is flagged');
  eq(await js(lineCount), linesBefore, 'nothing has changed yet');

  await js(click('#dlg button[value=apply]'));
  await waitFor(js, note, 'Script revised: 1 changed, 1 added, 1 removed.');
  eq(await js(note), 'Script revised: 1 changed, 1 added, 1 removed.', 'applied');
  eq(await js(lineCount), linesBefore, 'one line removed and one added');
  await js(click('nav [data-t=set]'));
  await wait(100);
  ok((await js(pieceRow('Tree'))).includes('Script'), 'the bushes became the tree');
  const fenceData = await js(
    `import('./ui/state.js').then(({ app }) => JSON.stringify(app.project.scenes[app.sceneIndex].pieces.filter(p => /fence/i.test(p.name)).map(p => [p.name, p.word, p.line, p.off])))`,
  );
  ok(
    (await js(pieceRow('Garden fence, left'))).includes('Check script'),
    'the fence is flagged: ' + (await js(pieceRow('Garden fence, left'))) + ' ' + fenceData,
  );

  await js(click('#undo'));
  await wait(100);
  ok((await js(pieceRow('Bushes'))).length > 0, 'undo brings back the bushes');
  ok(!asked.length, 'no native dialogs');
});

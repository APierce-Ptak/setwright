// Work is not lost quietly: an unreadable saved project is kept aside and reported, and the test
// plays do not open when the project cannot be put aside first.
import { run, ok, eq, wait, click, note, asked } from './harness.mjs';

await run(async ({ w, js }) => {
  // An unreadable saved project: reported, and a copy kept.
  await js(`localStorage.setItem('setbuilder.v2', '{not a project')`);
  w.webContents.reload();
  await new Promise(resolve => w.webContents.once('did-finish-load', resolve));
  await wait(1200);
  ok((await js(note)).includes('could not be read'), 'an unreadable project is reported');
  eq(await js(`localStorage.getItem('setbuilder.unreadable')`), '{not a project', 'a copy is kept');

  // Storage that refuses writes: the test plays stay closed and the project stays open.
  const name = await js(`document.querySelector('#scene option').textContent`);
  await js(`void (Storage.prototype.setItem = () => { throw new Error('full') })`);
  await js(click('nav [data-t=score]'));
  await js(click('[data-a=tests]'));
  await wait(100);
  ok((await js(note)).includes('could not be put aside'), 'the switch is refused, with a reason');
  eq(
    await js(`document.querySelector('#scene option').textContent`),
    name,
    'the project stays open',
  );
  ok(!asked.length, 'no native dialogs');
});

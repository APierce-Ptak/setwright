// Save, Save again (keeps a .bak), Save As, close prompt (Cancel, then Save), Open.
import { app } from 'electron';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { run, answers, asked, menu, wait, ok, eq, fail, profile } from './harness.mjs';

const f1 = join(profile, 'My show project.json'),
  f2 = join(profile, 'Copy.json');
const add = type =>
  `(()=>{document.querySelector('nav [data-t=set]').click();const s=document.getElementById('addp');s.value='${type}';s.dispatchEvent(new Event('change',{bubbles:true}))})()`;
const count = f => JSON.parse(readFileSync(f, 'utf8')).scenes.flatMap(s => s.pieces).length;

await run(
  async ({ w, js }) => {
    eq(w.getTitle(), 'Untitled - Setwright', 'fresh title');
    await js(add('stool'));
    await wait(200);
    eq(w.getTitle(), 'Untitled • - Setwright', 'title after a change');

    answers.save.push(f1);
    menu('Save');
    await wait(600);
    ok(existsSync(f1), 'Save wrote the file');
    ok(/ project\.json$/.test(asked.find(a => a[0] === 'save')[1]), 'suggested name');
    eq(w.getTitle(), 'My show project.json - Setwright', 'title after save');
    const n1 = count(f1);

    await js(add('chair'));
    await wait(200);
    menu('Save');
    await wait(600);
    eq(asked.filter(a => a[0] === 'save').length, 1, 'second Save asks nothing');
    eq(count(f1), n1 + 1, 'second Save wrote the new piece');
    ok(existsSync(f1 + '.bak') && count(f1 + '.bak') === n1, 'previous version kept as .bak');

    answers.save.push(f2);
    menu('Save As…');
    await wait(600);
    ok(existsSync(f2), 'Save As wrote the copy');
    eq(w.getTitle(), 'Copy.json - Setwright', 'title after Save As');

    await js(add('crate'));
    await wait(200);
    answers.box.push(2);
    w.close();
    await wait(500);
    ok(!w.isDestroyed(), 'Cancel keeps the window open');

    answers.open.push(f1);
    menu('Open…');
    await wait(800);
    eq(w.getTitle(), 'My show project.json - Setwright', 'title after Open');

    // Close with Save: writes the latest and quits, leaving no recovery copy.
    await js(add('table'));
    await wait(1800);
    app.once('will-quit', () => {
      try {
        eq(count(f1), n1 + 2, 'close with Save wrote the latest');
        ok(!existsSync(join(profile, 'recovery.json')), 'no recovery copy after a clean close');
        ok(
          !asked.some(a => a[0] === 'error'),
          'no error dialogs: ' + JSON.stringify(asked.filter(a => a[0] === 'error')),
        );
        console.log('E2E PASS');
      } catch (e) {
        fail(String(e));
      }
    });
    answers.box.push(0);
    w.close();
  },
  { keepOpen: true },
);

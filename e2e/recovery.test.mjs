// Crash recovery: phase 1 makes a change and dies without closing; phase 2 relaunches and restores
// it.
import { app } from 'electron';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, answers, asked, wait, ok, eq, profile } from './harness.mjs';

const rec = join(profile, 'recovery.json'),
  phase = process.env.E2E_PHASE || '1';
const add = `(()=>{document.querySelector('nav [data-t=set]').click();const s=document.getElementById('addp');s.value='stool';s.dispatchEvent(new Event('change',{bubbles:true}))})()`;
// Stools across every scene: restoring opens the first scene, while the stool went into the scene
// that was showing.
const stools = `(()=>{const s=document.getElementById('scene');let n=0;for(let i=0;i<s.options.length;i++){s.value=i;s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('nav [data-t=set]').click();n+=[...document.querySelectorAll('#panel .list button[data-find]')].filter(b=>/Stool/.test(b.textContent)).length}return n})()`;

if (phase === '1')
  await run(
    async ({ w, js }) => {
      await js(add);
      await wait(2500); // the recovery copy is written 1.5 s after a change
      ok(existsSync(rec), 'recovery copy written');
      ok(
        JSON.parse(readFileSync(rec, 'utf8')).json.includes('Stool'),
        'recovery copy holds the change',
      );
      eq(w.getTitle(), 'Untitled • - Setwright', 'unsaved before the crash');
      console.log('E2E NEXT ' + profile);
      app.exit(0); // no close events: like a crash
    },
    { keepOpen: true },
  );
else {
  answers.box.push(0); // Restore: the offer comes as soon as the page is ready, so answer up front
  await run(async ({ w, js }) => {
    await wait(800);
    ok(
      asked.some(a => a[0] === 'box' && /closed before your changes were saved/.test(a[1])),
      'asked to restore',
    );
    await js(`document.querySelector('nav [data-t=set]').click()`);
    await wait(200);
    ok((await js(stools)) >= 1, 'the stool is back');
    eq(w.getTitle(), 'Untitled • - Setwright', 'restored work is unsaved');
  });
}

// Props: found in the script, followed when the script changes, and the script changed only after
// asking.
import { run, asked, ok, eq, wait, click, note } from './harness.mjs';
await run(async ({ js }) => {
  await js(
    `(()=>{const s=document.getElementById('scene');s.value=0;s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  );
  await js(click('nav [data-t=props]'));
  await js(click('[data-pa=find]'));
  await wait(200);
  eq(await js(note), 'Found 2 props in the script.', 'found');
  await js(click('nav [data-t=script]'));
  eq(
    await js(`[...document.querySelectorAll('.lk.pr')].map(b=>b.textContent).join()`),
    'letter,ledger',
    'dotted words',
  );
  await js(click('#L5 [data-a=edit]'));
  await js(
    `document.getElementById('le').value='A telegram lies on the table.';document.querySelector('[data-a=saveLine]').click()`,
  );
  await wait(200);
  eq(
    await js(note),
    'The script now says “telegram”, so the prop Letter is now Telegram.',
    'script edit carried to the prop',
  );
  await js(click('.lk.pr'));
  await wait(100);
  // Renaming asks first. The page's own dialog is HTML, so answer it in the page.
  await js(
    `const i=document.querySelector('[data-pp=name]');i.value='Envelope';i.dispatchEvent(new Event('change',{bubbles:true}))`,
  );
  await wait(200);
  eq(
    await js(`document.getElementById('pln').value`),
    'An envelope lies on the table.',
    'proposed line, with a/an fixed',
  );
  await js(click('#dlg button[value=both]'));
  await wait(200);
  await js(click('nav [data-t=script]'));
  ok(
    (await js(`document.getElementById('L5').innerText`)).startsWith(
      'An envelope lies on the table.',
    ),
    'line changed',
  );
  await js(click('#undo'));
  await wait(100);
  ok(
    (await js(`document.getElementById('L5').innerText`)).startsWith('A telegram'),
    'undo restores the line',
  );
  ok(!asked.length, 'no native dialogs');
});

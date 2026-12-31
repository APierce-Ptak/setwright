// Props: found in the script, followed when the script changes, and the script changed only after
// asking.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, asked, answers, profile, ok, eq, wait, waitFor, click, note } from './harness.mjs';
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
  // Waits for the change instead of a fixed time: on a busy computer the redraw can be late.
  const lineStarts = text => `document.getElementById('L5')?.innerText.startsWith('${text}')`;
  ok(await waitFor(js, lineStarts('An envelope lies on the table.'), true), 'line changed');
  await js(click('#undo'));
  ok(await waitFor(js, lineStarts('A telegram'), true), 'undo restores the line');
  // A script word must be in the linked line.
  await js(click('nav [data-t=props]'));
  await js(
    `[...document.querySelectorAll('[data-prop]')].find(b=>b.textContent.includes('Telegram')).click()`,
  );
  await wait(100);
  await js(
    `(()=>{const i=document.querySelector('[data-pp=word]');i.value='zebra';i.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  );
  await wait(100);
  eq(await js(note), '“zebra” is not in that line.', 'word must be in the line');
  // Removing a prop the script still names asks first; Cancel keeps it.
  const propCount = `document.querySelectorAll('.list [data-prop]').length`;
  const before = await js(propCount);
  await js(click('[data-pa=del]'));
  await wait(100);
  ok(await js(`document.getElementById('dlg').open`), 'removing asks first');
  await js(click('#dlg button[value=cancel]'));
  await wait(100);
  eq(await js(propCount), before, 'cancel keeps the prop');
  await js(click('[data-pa=del]'));
  await wait(100);
  await js(click('#dlg button[value=del]'));
  await wait(100);
  eq(await js(propCount), before - 1, 'confirming removes the prop');
  ok(
    (
      await js(
        `document.querySelector('nav [data-t=script]').click(),document.getElementById('L5').innerText`,
      )
    ).startsWith('A telegram'),
    'removing a prop leaves the script alone',
  );
  // The scene breakdown saves as a spreadsheet file with a row per scene.
  const file = join(profile, 'breakdown.csv');
  answers.save.push(file);
  await js(click('nav [data-t=props]'));
  await js(click('[data-pa=breakdown]'));
  await wait(500);
  asked.length = 0;
  const csv = readFileSync(file, 'utf8');
  ok(csv.includes('"Scene","Lines","Characters"'), 'the breakdown has its header');
  ok(csv.includes('"Thomas; Edith"'), 'and the characters of the first scene');
  // Props tracking saves as a spreadsheet file with a row per prop per scene.
  const trackingFile = join(profile, 'tracking.csv');
  answers.save.push(trackingFile);
  await js(click('[data-pa=tracking]'));
  await wait(500);
  asked.length = 0;
  ok(
    readFileSync(trackingFile, 'utf8').includes('"Scene","Prop","Used by","Status"'),
    'the tracking sheet has its header',
  );
  ok(!asked.length, 'no native dialogs');
});

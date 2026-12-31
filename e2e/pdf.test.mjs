// A PDF script opens into the draft box; ground plans save as a PDF with one page per scene;
// build sheets and props tables save as PDFs too.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { run, answers, ok, eq, wait, click, profile, ROOT } from './harness.mjs';
const out = join(profile, 'plans.pdf'),
  out2 = join(profile, 'sheets.pdf'),
  out3 = join(profile, 'props-tables.pdf');
await run(async ({ js }) => {
  answers.open.push(join(ROOT, 'test', 'fixtures', 'script.pdf'));
  await js(click('nav [data-t=script]'));
  await js(click('[data-a=open]'));
  await wait(2500);
  const d = await js(`document.getElementById('draft').value`);
  ok(d.startsWith('INT. PARLOR, 1892 - NIGHT\n'), 'PDF text in the draft box: ' + d.slice(0, 40));
  ok(
    /^THOMAS: .*I meant to tell you at Christmas\.$/m.test(d),
    'speech joined across the page break',
  );
  answers.save.push(out);
  await js(click('nav [data-t=build]'));
  await js(click('[data-a=planpdf]'));
  for (let i = 0; i < 30 && !existsSync(out); i++) await wait(300);
  await wait(300);
  const pages = f =>
    (
      readFileSync(f)
        .toString('latin1')
        .match(/\/Type\s*\/Page[^s]/g) || []
    ).length;
  const b = readFileSync(out);
  eq(b.slice(0, 5).toString(), '%PDF-', 'a PDF');
  eq(pages(out), 3, 'one page per scene');
  answers.save.push(out2);
  await js(click('[data-a=sheetpdf]'));
  for (let i = 0; i < 40 && !existsSync(out2); i++) await wait(300);
  await wait(500);
  ok(
    existsSync(out2) && pages(out2) >= 20,
    'build sheets PDF, one page per piece: ' + (existsSync(out2) ? pages(out2) : 'none'),
  );
  answers.save.push(out3);
  await js(click('nav [data-t=props]'));
  await js(click('[data-pa=propstable]'));
  for (let i = 0; i < 30 && !existsSync(out3); i++) await wait(300);
  await wait(300);
  ok(
    existsSync(out3) && readFileSync(out3).slice(0, 5).toString() === '%PDF-' && pages(out3) >= 1,
    'props tables PDF: ' + (existsSync(out3) ? pages(out3) + ' pages' : 'none'),
  );
});

// A PDF script opens into the draft box; ground plans save as a PDF with one page per scene.
import{readFileSync,existsSync}from'node:fs';
import{join}from'node:path';
import{run,answers,ok,eq,wait,click,profile,ROOT}from'./harness.mjs';
const out=join(profile,'plans.pdf');
await run(async({js})=>{
  answers.open.push(join(ROOT,'test','fixtures','script.pdf'));
  await js(click('nav [data-t=script]'));await js(click('[data-a=open]'));await wait(2500);
  const d=await js(`document.getElementById('draft').value`);
  ok(d.startsWith('INT. PARLOR, 1892 - NIGHT\n'),'PDF text in the draft box: '+d.slice(0,40));ok(/^THOMAS: .*I meant to tell you at Christmas\.$/m.test(d),'speech joined across the page break');
  answers.save.push(out);await js(click('nav [data-t=build]'));await js(click('[data-a=planpdf]'));
  for(let i=0;i<30&&!existsSync(out);i++)await wait(300);await wait(300);
  const b=readFileSync(out);eq(b.slice(0,5).toString(),'%PDF-','a PDF');eq((b.toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length,3,'one page per scene');
});

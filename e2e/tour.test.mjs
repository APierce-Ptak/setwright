// Tour: open every scene and every tab, select pieces, edit a light, use every view button and
// drag in 3D. It checks little by itself; its job is to reach every panel and control so that any
// page error (a missed rename, a broken handler) fails the run. Add a step when a panel is added.
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, ok, eq, wait, click, tab, asked, answers, ROOT, profile } from './harness.mjs';

const { parseFeetAndInches } = await import(pathToFileURL(ROOT + '/src/engine/units.js').href);

const TABS = ['script', 'set', 'props', 'light', 'build', 'score'];

// Fire an input's change event after setting its value, as a person editing it would.
const change = (selector, value) =>
  `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return false;` +
  `e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));` +
  `e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;

// A pointer drag across the 3D view: orbit when nothing is under the pointer, move a piece if one
// is.
const dragCanvas = (
  dx,
  dy,
) => `(()=>{const c=document.getElementById('cv'),r=c.getBoundingClientRect();
  const at=(type,x,y)=>c.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,isPrimary:true,
    button:0,buttons:type==='pointerup'?0:1,clientX:r.left+x,clientY:r.top+y}));
  const x=r.width/2,y=r.height/2;at('pointerdown',x,y);at('pointermove',x+${dx}/2,y+${dy}/2);
  at('pointermove',x+${dx},y+${dy});at('pointerup',x+${dx},y+${dy});
  c.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-120,clientX:r.left+x,clientY:r.top+y}));
  c.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'ArrowLeft'}))})()`;

await run(
  async ({ js }) => {
    const scenes = await js(`document.getElementById('scene').options.length`);
    ok(scenes > 0, 'there are scenes');
    for (let scene = 0; scene < scenes; scene++) {
      await js(change('#scene', String(scene)));
      for (const name of TABS) {
        await js(tab(name));
        await wait(50);
        ok(
          (await js(`document.getElementById('panel').textContent.trim().length`)) > 20,
          `scene ${scene} ${name} tab shows something`,
        );
      }
      // Set tab: select the first piece, then edit it through its panel.
      await js(tab('set'));
      if (await js(`!!document.querySelector('[data-find]')`)) {
        await js(click('[data-find]'));
        await wait(50);
        await js(change('[data-p=rot]', '90'));
        await js(`document.querySelector('[data-c]')?.click()`);
      }
      // Lights tab: pick the first light, change its color and brightness.
      await js(tab('light'));
      if (await js(`!!document.querySelector('[data-li]')`)) {
        await js(click('[data-li]'));
        await js(`document.querySelector('[data-g]')?.click()`);
        await js(change('[data-l=i]', '0.5'));
      }
      // Build tab: both scopes.
      await js(tab('build'));
      await js(change('#scope', 'all'));
      await js(change('#scope', 'scene'));
    }
    // 3D view: every preset, zoom, the toggles, then drags and keys.
    for (const button of await js(
      `[...document.querySelectorAll('#views button')].map((b,i)=>i)`,
    )) {
      await js(`document.querySelectorAll('#views button')[${button}].click()`);
      await wait(30);
    }
    await js(dragCanvas(120, 40));
    await js(dragCanvas(-60, -20));
    await wait(200);
    // An arrow key moves the selected piece one 3 in step stage left (toward x < 0).
    await js(change('#scene', '0'));
    await js(tab('set'));
    await js(click('[data-find]'));
    await wait(50);
    const pieceX = `document.getElementById('f-x').value`;
    const startX = await js(pieceX);
    await js(
      `document.getElementById('cv').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'ArrowLeft'}))`,
    );
    await wait(50);
    const endX = await js(pieceX);
    ok(
      parseFeetAndInches(startX) - parseFeetAndInches(endX) === 3 ||
        parseFeetAndInches(startX) <= -150,
      `arrow key moved the piece 3 in (from ${startX} to ${endX})`,
    );
    // Approval: a light change keeps the scene approved for build; a piece change clears it.
    const buildHeading = `(document.querySelector('nav [data-t=build]').click(),document.querySelector('#panel h2').textContent)`;
    await js(tab('build'));
    if ((await js(buildHeading)) !== 'Approved for build') await js(click('[data-a=ok]'));
    await wait(50);
    eq(await js(buildHeading), 'Approved for build', 'the set can be approved');
    await js(tab('light'));
    await js(click('[data-g]'));
    await wait(50);
    eq(await js(buildHeading), 'Approved for build', 'a light change keeps the approval');
    await js(tab('set'));
    await js(click('[data-find]'));
    await js(click('[data-a=copy]'));
    await wait(50);
    eq(await js(buildHeading), 'Draft build list', 'a piece change clears the approval');
    // Screenshot: renders a frame without the selection, then asks where to save (cancelled here).
    answers.save.push(null);
    await js(click('#shot'));
    await wait(500);
    eq(
      asked.map(([kind]) => kind),
      ['save'],
      'the screenshot asked where to save',
    );
    asked.length = 0;
    // The Undo button in the message after a change undoes that change.
    await js(change('#scene', '0'));
    await js(tab('props'));
    const props = `document.querySelectorAll('.list [data-prop]').length`;
    const before = await js(props);
    await js(click('[data-pa=find]'));
    await wait(50);
    ok((await js(props)) > before, 'props found in the first scene');
    await js(click('#panel [data-a=undo]'));
    await wait(50);
    eq(await js(props), before, 'the message Undo button undoes the change');
    // The rehearsal tape-out saves every scene's corners.
    const tapeFile = join(profile, 'tape-out.csv');
    answers.save.push(tapeFile);
    await js(tab('build'));
    await js(click('[data-a=tapeout]'));
    await wait(500);
    asked.length = 0;
    ok(
      readFileSync(tapeFile, 'utf8').includes('"Upstage of the front edge"'),
      'the tape-out saves',
    );
    ok(
      /Shop time: about \d+(\.5)? hours/.test(
        await js(`document.getElementById('panel').textContent`),
      ),
      'shop time is shown',
    );
    // A budget far below the total says how far over, and the cost drivers list pieces.
    await js(change('#budget', '$100'));
    await wait(50);
    ok((await js(`document.getElementById('panel').textContent`)).includes('over budget'), 'over');
    await js(click('[data-a=drivers]'));
    ok((await js(`document.querySelectorAll('#drivers tbody tr').length`)) > 0, 'cost drivers');
    await js(change('#budget', ''));
    await wait(50);
    ok(
      !(await js(`document.getElementById('panel').textContent`)).includes('Whole show:'),
      'cleared',
    );
    // A shop crew turns the shop hours into working days and pay, and the budget includes it.
    const panelText = `document.getElementById('panel').textContent`;
    const crewDays = async () =>
      +((await js(panelText)).match(/With your crew: about ([\d.]+) working days/) || [])[1];
    await js(click('[data-wa=add][data-role=carpenter]'));
    await wait(50);
    ok((await js(panelText)).includes('pay not entered'), 'a new role has no pay assumed');
    ok((await js(panelText)).includes('No one on the crew does painting'), 'no painter yet');
    await js(change('[data-wf="0:rate"]', '$30'));
    await js(click('[data-wa=add][data-role=painter]'));
    await wait(50);
    await js(change('[data-wf="1:rate"]', '25'));
    await js(change('#budget', '100'));
    await wait(50);
    const standard = await crewDays();
    ok(standard > 0, 'days with the crew: ' + standard);
    ok(/labor about \$\d/.test(await js(panelText)), 'crew pay shown');
    ok(!(await js(panelText)).includes('No one on the crew does'), 'all work covered');
    ok(/materials \+ \$[\d,]+ labor = /.test(await js(panelText)), 'budget includes labor');
    await js(change('[data-wf="0:count"]', '2'));
    await wait(50);
    const twoCarpenters = await crewDays();
    ok(twoCarpenters <= standard, `more carpenters, no more days: ${twoCarpenters}`);
    await js(change('[data-wf="0:speed"]', '0.5'));
    await wait(50);
    ok((await crewDays()) > twoCarpenters, 'a student crew takes longer');
    await js(click('[data-wa=rm][data-i="1"]'));
    await js(click('[data-wa=rm][data-i="0"]'));
    await js(change('#budget', ''));
    await wait(50);
    ok(!(await js(panelText)).includes('With your crew'), 'crew cleared');
    // Stock the shop owns comes off the build list, and removing it puts the cost back.
    const total = `document.getElementById('tot').textContent`;
    const built = await js(total);
    await js(click('[data-a=ownsize]'));
    await wait(50);
    ok((await js(`document.querySelector('#panel summary').textContent`)) !== '', 'stock box');
    ok(
      (await js(`document.getElementById('panel').textContent`)).match(
        /[1-9]\d* units? from stock/,
      ),
      'units come from stock',
    );
    ok((await js(total)) !== built, 'stock lowers the total');
    await js(click('[data-a=rmstock]'));
    await wait(50);
    eq(await js(total), built, 'removing the stock puts the cost back');
    // Fit to stock: 4 x 11 ft stock flats offer to make the 8 x 10 ft back wall 11 ft tall.
    await js(click('[data-a=addstock][data-kind=flat]'));
    await js(change('[data-sk="0:height"]', `11'`));
    await js(change('[data-sk="0:count"]', '20'));
    await wait(50);
    await js(click('[data-a=fitstock]'));
    await wait(50);
    ok(
      (await js(`document.getElementById('panel').textContent`)).includes('resized to fit stock'),
      'a wall is resized to fit stock',
    );
    await js(click('#panel [data-a=undo]'));
    await js(click('[data-a=rmstock]'));
    await wait(50);
    eq(await js(total), built, 'undo and removing the stock put the cost back');
    // Scene changes show a rough time, and a crew too small for a piece is flagged.
    await js(change('#scope', 'all'));
    await wait(50);
    const changes = `[...document.querySelectorAll('#panel summary')].map(s => s.textContent).join()`;
    ok((await js(changes)).includes('about 7 min'), 'a scene change has a time');
    await js(change('#crew', '1'));
    await wait(50);
    ok((await js(changes)).includes('needs 4 crew'), 'too small a crew is flagged');
    await js(change('#crew', '4'));
    await js(change('#scope', 'scene'));
    // Undo and redo everything the tour changed.
    for (let i = 0; i < 5; i++) await js(`document.getElementById('undo').click()`);
    for (let i = 0; i < 5; i++) await js(`document.getElementById('redo').click()`);
    await wait(100);
    ok(!asked.length, 'no native dialogs');
  },
  { timeout: 90000 },
);

// Record the exact HTML of every side-panel tab in many states, to prove a rewrite of the panel
// code changes nothing on screen. Run before and after, then compare.
//
// Usage:
//   npx electron tools/panel-snapshot.mjs <out.json>
//   node tools/panel-snapshot.mjs --compare <before.json> <after.json>
//
// States, for the sample project, the sample with props found, and the three test plays: every
// scene; every tab with nothing selected; each piece, light and prop selected; both Build
// scopes; a script line being edited; reading in progress; an error message.
// Whitespace between tags, runs of spaces and space before a closing > are ignored, since
// template line breaks do not change what is shown.
import fs from 'node:fs';

if (process.argv[2] === '--compare') compare(process.argv[3], process.argv[4]);
else await record(process.argv[2]);

async function record(out) {
  if (!out) throw Error('Give the output file: npx electron tools/panel-snapshot.mjs out.json');
  const { run } = await import('../e2e/harness.mjs');
  await run(async ({ js }) => {
    const shots = await js(`(async () => {
      const { PANELS, drawScreen } = await import('./ui/panels.js');
      const { app } = await import('./ui/state.js');
      const shots = {};
      const takeTab = (name, tab) => { shots[name + ' / ' + tab] = PANELS[tab](); };
      const take = name => { for (const tab of Object.keys(PANELS)) takeTab(name, tab); };
      const reset = () => {
        app.selectedPieceId = 0; app.selectedPropId = 0; app.lightIndex = 0;
        app.buildScope = 'scene'; app.editingLineId = 0;
        app.scriptStatus = ''; app.readProgress = '';
      };
      // Every state of every scene in the open project.
      const pass = prefix => {
        app.project.scenes.forEach((scene, i) => {
          const at = prefix + ' scene ' + i;
          app.sceneIndex = i; reset();
          take(at);
          for (const piece of scene.pieces) {
            app.selectedPieceId = piece.id;
            takeTab(at + ' piece ' + piece.id, 'set');
          }
          app.selectedPieceId = 0;
          scene.l.forEach((_, n) => { app.lightIndex = n; takeTab(at + ' light ' + n, 'light'); });
          app.lightIndex = 0;
          for (const prop of scene.props || []) {
            app.selectedPropId = prop.id;
            takeTab(at + ' prop ' + prop.id, 'props');
          }
          app.selectedPropId = 0;
          app.buildScope = 'all'; takeTab(at + ' all scenes', 'build'); app.buildScope = 'scene';
          if (scene.text.length) {
            app.editingLineId = scene.text[0].id;
            takeTab(at + ' editing', 'script');
            app.editingLineId = 0;
          }
        });
        app.sceneIndex = 0; reset();
        app.scriptStatus = 'read'; app.readProgress = 'Reading part 2 of 3.';
        takeTab(prefix + ' reading', 'script'); takeTab(prefix + ' reading', 'score');
        app.scriptStatus = 'Something went wrong.'; app.readProgress = '';
        takeTab(prefix + ' error', 'script'); takeTab(prefix + ' error', 'score');
        reset();
      };
      // Find props in every scene, through the Props tab's own button.
      const findProps = () => app.project.scenes.forEach((_, i) => {
        app.sceneIndex = i; app.tab = 'props'; reset(); drawScreen();
        document.querySelector('[data-pa=find]')?.click();
      });
      const click = selector => { drawScreen(); document.querySelector(selector).click(); };
      pass('sample');
      findProps();
      pass('sample with props');
      app.sceneIndex = 0; app.tab = 'score'; click('[data-a=tests]');
      findProps();
      pass('tests');
      return shots;
    })()`);
    const normal = Object.fromEntries(
      Object.entries(shots).map(([k, v]) => [k, v.replace(/>\s+</g, '><').replace(/\s+/g, ' ')]),
    );
    fs.writeFileSync(out, JSON.stringify(normal, null, 1));
    console.log(`${Object.keys(normal).length} panel states written to ${out}`);
  });
}

function compare(beforeFile, afterFile) {
  // Space before a tag's closing > is not shown either: <option value="a" > is <option value="a">.
  const load = file =>
    Object.fromEntries(
      Object.entries(JSON.parse(fs.readFileSync(file, 'utf8'))).map(([k, v]) => [
        k,
        v.replace(/\s+>/g, '>'),
      ]),
    );
  const before = load(beforeFile);
  const after = load(afterFile);
  let differences = 0;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[key] === after[key]) continue;
    differences++;
    if (differences > 5) continue;
    const [a = '', b = ''] = [before[key], after[key]];
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    console.log(`DIFFERENT: ${key}`);
    console.log(`  before: …${a.slice(Math.max(0, i - 60), i + 80)}`);
    console.log(`  after:  …${b.slice(Math.max(0, i - 60), i + 80)}`);
  }
  console.log(
    differences
      ? `${differences} of ${Object.keys(before).length} states differ.`
      : `All ${Object.keys(before).length} states are identical.`,
  );
  process.exit(differences ? 1 : 0);
}

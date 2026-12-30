// Fingerprint what the 3D view draws in many states, to prove a rewrite of the 3D code changes no
// pixel. Run before and after on the same computer (graphics drivers differ), then compare.
//
// Usage:
//   npx electron tools/view-snapshot.mjs <out.json> [--images <folder>]
//   node tools/view-snapshot.mjs --compare <before.json> <after.json>
//
// States, for the sample project and the test plays: every scene from every camera preset; a
// piece selected; the Lights tab (lights drawn as boxes); the floor grid; work lights; the actor
// figure off. --images also saves each state as a PNG, to look at what differs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

if (process.argv[2] === '--compare') compare(process.argv[3], process.argv[4]);
else await record(process.argv[2], process.argv[process.argv.indexOf('--images') + 1]);

async function record(out, imageFolder) {
  if (!out) throw Error('Give the output file: npx electron tools/view-snapshot.mjs out.json');
  const saveImages = process.argv.includes('--images');
  const { run } = await import('../e2e/harness.mjs');
  await run(
    async ({ w, js }) => {
      w.setContentSize(1200, 800); // the page's size, whatever the window frame
      // A hidden window may not draw, so show it, but off-screen, without taking focus: the
      // check must not pop up on the person's screen while they work.
      w.setPosition(-4000, -4000);
      w.showInactive();
      await new Promise(r => setTimeout(r, 500));
      const shots = await js(`(async () => {
        const { app } = await import('./ui/state.js');
        const { scene3d, renderNow, canvas } = await import('./ui/view-3d.js');
        const { drawScreen } = await import('./ui/panels.js');
        const shots = {};
        const take = name => {
          scene3d();
          renderNow();
          shots[name] = canvas.toDataURL('image/png');
        };
        const preset = name => document.querySelector('#views [data-v=' + name + ']').click();
        const pass = prefix => app.project.scenes.forEach((scene, i) => {
          app.sceneIndex = i; app.selectedPieceId = 0; app.tab = 'set'; drawScreen();
          for (const view of ['house', 'three', 'plan', 'side', 'back']) {
            preset(view); take(prefix + ' scene ' + i + ' ' + view);
          }
          preset('three');
          if (scene.pieces[0]) {
            app.selectedPieceId = scene.pieces[0].id;
            take(prefix + ' scene ' + i + ' selected');
          }
          app.selectedPieceId = 0;
          app.tab = 'light'; app.lightIndex = 0; take(prefix + ' scene ' + i + ' lights tab');
          // From above, the light markers (hung over the stage) are in view, the selected one
          // tinted.
          // Each light selected in turn, since some hang outside the frame.
          preset('plan');
          scene.l.forEach((_, n) => {
            app.lightIndex = n;
            take(prefix + ' scene ' + i + ' light ' + n + ' from above');
          });
          app.lightIndex = 0; preset('three');
          app.tab = 'set';
          for (const option of ['grid', 'work', 'man']) {
            app.viewOptions[option] = !app.viewOptions[option];
            take(prefix + ' scene ' + i + ' ' + option + ' toggled');
            app.viewOptions[option] = !app.viewOptions[option];
          }
        });
        pass('sample');
        app.tab = 'score'; drawScreen(); document.querySelector('[data-a=tests]').click();
        pass('tests');
        return shots;
      })()`);
      const hashes = {};
      for (const [name, url] of Object.entries(shots)) {
        const png = Buffer.from(url.split(',')[1], 'base64');
        hashes[name] = crypto.createHash('sha256').update(png).digest('hex');
        if (saveImages) {
          fs.mkdirSync(imageFolder, { recursive: true });
          fs.writeFileSync(path.join(imageFolder, name.replace(/\W+/g, '-') + '.png'), png);
        }
      }
      fs.writeFileSync(out, JSON.stringify(hashes, null, 1));
      const blank = Object.values(shots).filter(u => u.length < 5000).length;
      console.log(`${Object.keys(hashes).length} views fingerprinted to ${out}`);
      if (blank) console.log(`Warning: ${blank} views look blank (very small images).`);
    },
    { timeout: 120000 },
  );
}

function compare(beforeFile, afterFile) {
  const before = JSON.parse(fs.readFileSync(beforeFile, 'utf8'));
  const after = JSON.parse(fs.readFileSync(afterFile, 'utf8'));
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const differ = keys.filter(k => before[k] !== after[k]);
  for (const k of differ.slice(0, 10)) console.log(`DIFFERENT: ${k}`);
  console.log(
    differ.length
      ? `${differ.length} of ${keys.length} views differ. Rerun with --images to see them.`
      : `All ${keys.length} views are identical, pixel for pixel.`,
  );
  process.exit(differ.length ? 1 : 0);
}

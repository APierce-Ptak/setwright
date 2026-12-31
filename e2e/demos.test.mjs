// Try a demo: without a sign-in, a Macbeth scene goes into the script box and the app says to sign
// in; the set drafted without AI opens, after asking, with all 28 scenes.
import { run, ok, eq, waitFor, click, note, tab } from './harness.mjs';

const draftText = `document.getElementById('draft')?.value ?? ''`;
const sceneCount = `document.querySelectorAll('#scene option').length`;

await run(async ({ js }) => {
  await js(tab('script'));
  await js(`document.querySelector('[data-da=banquet]').closest('details').open = true`);
  await js(click('[data-da=banquet]'));
  await waitFor(js, `(${draftText}).startsWith('SCENE IV.')`, true);
  ok((await js(draftText)).startsWith('SCENE IV. The same. A Room of state'), 'banquet scene in');
  ok((await js(draftText)).includes('The table’s full.'), 'with its lines');
  ok((await js(note)).includes('Sign in with Claude'), 'and says to sign in first');

  await js(click('[data-da=drafted]'));
  await waitFor(js, `!!document.getElementById('dlg').open`, true);
  await js(click('#dlg button[value=open]'));
  await waitFor(js, sceneCount, 28, 5000);
  eq(await js(sceneCount), 28, 'all of Macbeth opened');
});

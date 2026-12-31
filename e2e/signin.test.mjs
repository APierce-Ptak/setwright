// Sign in with Claude: the sign-in page opens in the person's browser (recorded here, never
// opened), and when the browser comes back to the sign-in tool (a stand-in, e2e/fake-ant.mjs) the
// app is signed in and can read scripts. Sign out, opening the page again, and Cancel.
import { join } from 'node:path';
import { run, ok, eq, wait, waitFor, click, note, tab, opened, ROOT } from './harness.mjs';

process.env.SETWRIGHT_ANT = join(ROOT, 'e2e', 'fake-ant.mjs');

const summary =
  `[...document.querySelectorAll('#panel summary')].map(s => s.textContent)` +
  `.find(t => t.startsWith('AI service')) ?? ''`;
const canRead = `!document.querySelector('[data-a=read]')?.disabled`;
const waitForOpened = async count => {
  for (let i = 0; i < 50 && opened.length < count; i++) await wait(100);
  return opened[count - 1];
};
// What the browser does: open Anthropic's page, approve, and follow the link back.
async function approveInBrowser(address) {
  const page = await (await fetch(address)).text();
  const back = /href="([^"]+)"/.exec(page)[1];
  await fetch(back);
}

await run(async ({ js }) => {
  await js(tab('script'));
  await wait(200);
  ok(!(await js(canRead)), 'no key and not signed in: cannot read scripts');

  await js(click('[data-sa=start]'));
  const address = await waitForOpened(1);
  ok(address?.includes('/oauth/authorize'), 'the sign-in page opened in the browser: ' + address);
  ok(await js(`document.querySelector('[data-sa=cancel]') !== null`), 'Cancel is offered');
  await js(click('[data-sa=browser]'));
  eq(await waitForOpened(2), address, 'Open the sign-in page again opens the same page');

  await approveInBrowser(address);
  await waitFor(js, note, 'Signed in to your Anthropic account.', 5000);
  eq(await js(note), 'Signed in to your Anthropic account.', 'signed in');
  ok((await js(summary)).includes('Claude, signed in'), 'the AI service says signed in');
  ok(await js(canRead), 'signed in: can read scripts');

  await js(click('[data-sa=out]'));
  await waitFor(js, note, 'Signed out.', 5000);
  eq(await js(note), 'Signed out.', 'signed out');
  ok(!(await js(canRead)), 'signed out: cannot read scripts');

  await js(click('[data-sa=start]'));
  await waitForOpened(3);
  await js(click('[data-sa=cancel]'));
  await waitFor(js, note, 'Sign-in canceled.', 5000);
  eq(await js(note), 'Sign-in canceled.', 'Cancel stops the sign-in');
});

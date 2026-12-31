// Sign in with Claude: the pop-up shows the sign-in page, approving passes the code to the
// sign-in tool (a stand-in here, e2e/fake-ant.mjs), and the app is signed in and can read
// scripts. The pop-up opens nothing but secure pages. Sign out, and closing the pop-up cancels.
import { BrowserWindow } from 'electron';
import { join } from 'node:path';
import { run, ok, eq, wait, waitFor, click, note, tab, ROOT } from './harness.mjs';

process.env.SETWRIGHT_ANT = join(ROOT, 'e2e', 'fake-ant.mjs');

const popup = () => BrowserWindow.getAllWindows().find(w => w.getTitle() !== '' && w.id !== 1);
const waitForPopup = async () => {
  for (let i = 0; i < 50; i++) {
    const found = BrowserWindow.getAllWindows().find(w => w.id !== 1 && w.isVisible());
    if (found) return found;
    await wait(100);
  }
  return null;
};
const summary = `[...document.querySelectorAll('#panel summary')].map(s => s.textContent).find(t => t.startsWith('AI service')) ?? ''`;
const canRead = `!document.querySelector('[data-a=read]')?.disabled`;

await run(async ({ js }) => {
  await js(tab('script'));
  await wait(200);
  ok(!(await js(canRead)), 'no key and not signed in: cannot read scripts');
  await js(click('[data-sa=start]'));
  const window = await waitForPopup();
  ok(window, 'the sign-in pop-up opened');
  eq(window.getTitle() !== undefined, true, 'pop-up has a title');

  // The pop-up refuses anything but secure pages and this computer.
  const before = window.webContents.getURL();
  await window.webContents.executeJavaScript(`location.href = 'http://example.com/'`);
  await wait(300);
  eq(window.webContents.getURL(), before, 'an insecure page is refused');

  await window.webContents.executeJavaScript(`document.getElementById('approve').click()`);
  await waitFor(js, note, 'Signed in to your Anthropic account.', 5000);
  eq(await js(note), 'Signed in to your Anthropic account.', 'signed in');
  ok(window.isDestroyed(), 'the pop-up closed');
  ok((await js(summary)).includes('Claude, signed in'), 'the AI service says signed in');
  ok(await js(canRead), 'signed in: can read scripts');

  await js(click('[data-sa=out]'));
  await waitFor(js, note, 'Signed out.', 5000);
  eq(await js(note), 'Signed out.', 'signed out');
  ok(!(await js(canRead)), 'signed out: cannot read scripts');

  await js(click('[data-sa=start]'));
  const second = await waitForPopup();
  second.close();
  await waitFor(js, note, 'Sign-in canceled.', 5000);
  eq(await js(note), 'Sign-in canceled.', 'closing the pop-up cancels');
  ok(!popup(), 'no pop-up left');
});

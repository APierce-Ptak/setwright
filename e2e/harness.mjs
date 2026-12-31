// End-to-end harness: runs the real desktop app (main process, window, page) in Electron with a
// throwaway profile, answers dialogs automatically, and fails loudly. Used by e2e/*.test.mjs via
// e2e/run.mjs.
import { app, dialog, Menu, shell } from 'electron';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const profile = process.env.E2E_PROFILE || mkdtempSync(join(tmpdir(), 'setstage-e2e-'));
app.getAppPath = () => ROOT;
app.setPath('userData', profile);
// Test windows sit off-screen, where Chromium counts them as covered and slows their timers and
// queued tasks (a dialog's close event arrived seconds late, so some answers seemed lost: about
// one run in seven). Tests only: the app itself is never run with these.
for (const flag of [
  'disable-renderer-backgrounding',
  'disable-backgrounding-occluded-windows',
  'disable-background-timer-throttling',
])
  app.commandLine.appendSwitch(flag);

// Dialog answers. Tests push answers; each dialog call takes the next one. An unexpected dialog
// fails the test.
export const answers = { save: [], open: [], box: [] };
export const asked = [];
dialog.showSaveDialog = async (_, o) => {
  asked.push(['save', o?.defaultPath]);
  const a = answers.save.shift();
  if (a === undefined) fail('unexpected save dialog');
  return a === null ? { canceled: true } : { canceled: false, filePath: a };
};
dialog.showOpenDialog = async (_, o) => {
  asked.push(['open']);
  const a = answers.open.shift();
  if (a === undefined) fail('unexpected open dialog');
  return a === null ? { canceled: true, filePaths: [] } : { canceled: false, filePaths: [a] };
};
dialog.showMessageBox = async (_, o) => {
  asked.push(['box', o?.message]);
  const a = answers.box.shift();
  if (a === undefined) fail('unexpected message: ' + o?.message);
  return { response: a };
};
dialog.showErrorBox = (t, m) => {
  asked.push(['error', t + ': ' + m]);
};

// Links the app hands to the normal browser. Recorded, never opened: a test must not touch the
// user's own browser or anything else outside the test.
export const opened = [];
shell.openExternal = async url => {
  opened.push(url);
};

let done = false;
export function fail(msg) {
  if (done) return;
  done = true;
  console.log('E2E FAIL: ' + msg);
  app.exit(1);
}
export function ok(cond, msg) {
  if (!cond) fail(msg);
  return !!cond;
}
export function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b))
    fail(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}
export const menu = label => {
  for (const top of Menu.getApplicationMenu().items)
    for (const it of top.submenu?.items || []) if (it.label === label) return it.click();
  fail('no menu item ' + label);
};

// Tests must not pop up on the person's screen while they work. A window is shown (a window never
// shown skips drawing, and dialogs and screenshots depend on it), but off-screen, off the taskbar,
// and without taking focus. E2E_VISIBLE=1 keeps windows on screen, to watch a run.
function keepOffScreen(w) {
  if (process.env.E2E_VISIBLE) return;
  w.setSkipTaskbar(true);
  w.show = () => {
    w.setPosition(-4000, -4000);
    w.showInactive();
  };
}

// Start the app, then run test({w, js}) once the page has loaded. Ends with exit code 0 when test
// returns.
// allow: page errors a test expects (a blocked request logs one), so they don't fail it.
export async function run(test, { timeout = 60000, keepOpen = false, allow = null } = {}) {
  const timer = setTimeout(() => fail('timed out'), timeout);
  app.on('browser-window-created', (_, w) => {
    // Other windows: hidden helpers (PDF printing) and the sign-in pop-up, kept off-screen too.
    if (w.id !== 1) return keepOffScreen(w);
    keepOffScreen(w);
    w.webContents.on('console-message', e => {
      if (e.level === 'error' && !/fonts\.googleapis/.test(e.message) && !allow?.test(e.message))
        fail('page error: ' + e.message);
    });
    w.webContents.once('did-finish-load', async () => {
      const js = s => w.webContents.executeJavaScript(s);
      try {
        await wait(1200);
        await test({ w, js });
        if (!done && !keepOpen) {
          done = true;
          clearTimeout(timer);
          console.log('E2E PASS');
          app.exit(0);
        }
      } catch (e) {
        fail(e.stack || String(e));
      }
    });
  });
  await import(pathToFileURL(join(ROOT, 'desktop', 'main.mjs')).href);
}
// Page helpers, as strings to run in the page.
export const click = sel =>
  `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw Error('no '+${JSON.stringify(sel)});e.click()})()`;
export const tab = t => click(`nav [data-t=${t}]`);
export const text = sel => `document.querySelector(${JSON.stringify(sel)})?.textContent??null`;
export const note = `document.querySelector('#panel [role=status] span')?.textContent??''`;

// Wait until a page expression returns the expected value (polling), rather than guessing a delay:
// the app finishes some changes a moment later, after a dialog's close event. Returns the last
// value, so the test's own check reports what was there if it never arrived.
export async function waitFor(js, expression, expected, timeout = 3000) {
  const until = Date.now() + timeout;
  let value;
  while (Date.now() < until) {
    value = await js(expression);
    if (JSON.stringify(value) === JSON.stringify(expected)) return value;
    await wait(50);
  }
  return value;
}
